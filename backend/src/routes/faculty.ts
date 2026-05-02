import { Router } from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs/promises';
import pool from '../config/db';
import { authMiddleware, requireRole, AuthRequest } from '../middleware/auth';
import { studentMatchesQuizTarget, resolveTargetBatches } from '../lib/targeting';
import { z } from 'zod';

const router = Router();
const upload = multer({ dest: 'uploads/', limits: { fileSize: 10 * 1024 * 1024 } });
const OPTION_LABELS = ['A', 'B', 'C', 'D'] as const;
type OptionLabel = (typeof OPTION_LABELS)[number];

const questionsUploadDir = 'uploads/questions';
const imageStorage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    fs.mkdir(questionsUploadDir, { recursive: true }).then(() => cb(null, questionsUploadDir)).catch((e) => cb(e as Error, ''));
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname) || '.png';
    const base = path.basename(file.originalname || 'image', ext).replace(/[^a-zA-Z0-9.-]/g, '_').slice(0, 60);
    cb(null, `${Date.now()}-${base}${ext}`);
  },
});
const imageUpload = multer({
  storage: imageStorage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ok = /^image\/(jpeg|jpg|png|gif|webp)$/i.test(file.mimetype);
    cb(null, !!ok);
  },
});

router.use(authMiddleware);
router.use(requireRole('faculty'));

async function getFacultyId(userId: number): Promise<number | null> {
  const [rows] = await pool.query('SELECT id FROM faculties WHERE user_id = ?', [userId]);
  const r = rows as { id: number }[];
  return r.length ? r[0].id : null;
}

async function ensureTopicExists(subjectId: number, facultyId: number, topicName: string): Promise<void> {
  const normalized = topicName.trim() || 'General';
  await pool.query(
    'INSERT IGNORE INTO question_topics (subject_id, created_by, name) VALUES (?, ?, ?)',
    [subjectId, facultyId, normalized]
  );
}

function normalizeOptionList(values: readonly string[]): OptionLabel[] {
  const unique = Array.from(
    new Set(
      values
        .map((v) => v.trim().toUpperCase())
        .filter((v): v is OptionLabel => OPTION_LABELS.includes(v as OptionLabel))
    )
  );
  return OPTION_LABELS.filter((label) => unique.includes(label));
}

function parseOptionCsv(csv: unknown): OptionLabel[] {
  if (typeof csv !== 'string' || !csv.trim()) return [];
  return normalizeOptionList(csv.split(','));
}

function toOptionCsv(options: readonly OptionLabel[]): string | null {
  if (options.length === 0) return null;
  return options.join(',');
}

router.get('/subjects', async (req: AuthRequest, res) => {
  try {
    const facultyId = await getFacultyId(req.user!.userId);
    const [rows] = await pool.query(
      'SELECT id, name, code, created_at FROM subjects WHERE created_by = ? ORDER BY name',
      [req.user!.userId]
    );
    return res.json({ success: true, subjects: rows });
  } catch (e) {
    throw e;
  }
});

const subjectSchema = z.object({ name: z.string().min(1), code: z.string().optional() });
router.post('/subjects', async (req: AuthRequest, res) => {
  try {
    const data = subjectSchema.parse(req.body);
    const [r] = await pool.query(
      'INSERT INTO subjects (name, code, created_by) VALUES (?, ?, ?)',
      [data.name, data.code || null, req.user!.userId]
    );
    const id = (r as { insertId: number }).insertId;
    return res.status(201).json({ success: true, subject: { id, name: data.name, code: data.code } });
  } catch (e) {
    if (e instanceof z.ZodError) return res.status(400).json({ success: false, message: e.errors.map((x) => x.message).join('; ') });
    throw e;
  }
});

router.patch('/subjects/:id', async (req: AuthRequest, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const data = subjectSchema.partial().parse(req.body);
    const [r] = await pool.query('UPDATE subjects SET name = COALESCE(?, name), code = COALESCE(?, code) WHERE id = ? AND created_by = ?',
      [data.name, data.code, id, req.user!.userId]);
    if ((r as { affectedRows: number }).affectedRows === 0) return res.status(404).json({ success: false, message: 'Subject not found' });
    return res.json({ success: true });
  } catch (e) {
    if (e instanceof z.ZodError) return res.status(400).json({ success: false, message: 'Invalid input' });
    throw e;
  }
});

router.delete('/subjects/:id', async (req: AuthRequest, res) => {
  const id = parseInt(req.params.id, 10);
  const [r] = await pool.query('DELETE FROM subjects WHERE id = ? AND created_by = ?', [id, req.user!.userId]);
  if ((r as { affectedRows: number }).affectedRows === 0) return res.status(404).json({ success: false, message: 'Subject not found' });
  return res.json({ success: true });
});

const topicSchema = z.object({
  subject_id: z.number().int().positive(),
  name: z.string().trim().min(1).max(150),
});

router.get('/topics', async (req: AuthRequest, res) => {
  try {
    const facultyId = await getFacultyId(req.user!.userId);
    if (!facultyId) return res.status(403).json({ success: false, message: 'Faculty profile not found' });
    const subjectIdRaw = req.query.subject_id;
    const subjectId = typeof subjectIdRaw === 'string' && subjectIdRaw.trim() ? Number(subjectIdRaw) : null;
    const params: (number | string)[] = [facultyId];
    let sql = 'SELECT name FROM question_topics WHERE created_by = ?';
    if (subjectId != null && Number.isFinite(subjectId) && subjectId > 0) {
      sql += ' AND subject_id = ?';
      params.push(subjectId);
    }
    sql += ' ORDER BY name';
    try {
      const [rows] = await pool.query(sql, params);
      const dbTopics = (rows as { name: string }[]).map((r) => r.name.trim()).filter(Boolean);
      const topics = Array.from(new Set(['General', ...dbTopics]));
      return res.json({ success: true, topics });
    } catch (queryErr) {
      const msg = queryErr instanceof Error ? queryErr.message : String(queryErr);
      if (msg.includes('question_topics')) {
        const fallbackParams: (number | string)[] = [facultyId];
        let fallbackSql = 'SELECT DISTINCT COALESCE(topic_name, \'General\') as topic_name FROM questions WHERE uploaded_by = ?';
        if (subjectId != null && Number.isFinite(subjectId) && subjectId > 0) {
          fallbackSql += ' AND subject_id = ?';
          fallbackParams.push(subjectId);
        }
        fallbackSql += ' ORDER BY topic_name';
        const [fallbackRows] = await pool.query(fallbackSql, fallbackParams);
        const fromQuestions = (fallbackRows as { topic_name: string }[]).map((r) => (r.topic_name || 'General').trim()).filter(Boolean);
        const topics = Array.from(new Set(['General', ...fromQuestions]));
        return res.json({ success: true, topics });
      }
      throw queryErr;
    }
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Failed to load topics';
    return res.status(500).json({ success: false, message });
  }
});

router.post('/topics', async (req: AuthRequest, res) => {
  try {
    const data = topicSchema.parse(req.body);
    const facultyId = await getFacultyId(req.user!.userId);
    if (!facultyId) return res.status(403).json({ success: false, message: 'Faculty profile not found' });
    const [subjectRows] = await pool.query(
      'SELECT id FROM subjects WHERE id = ? AND created_by = ?',
      [data.subject_id, req.user!.userId]
    );
    if ((subjectRows as { id: number }[]).length === 0) {
      return res.status(404).json({ success: false, message: 'Subject not found' });
    }
    try {
      await ensureTopicExists(data.subject_id, facultyId, data.name);
    } catch (insertErr) {
      const msg = insertErr instanceof Error ? insertErr.message : String(insertErr);
      if (msg.includes('question_topics')) {
        return res.status(400).json({
          success: false,
          message: 'Database update required. Run: mysql -u juetquiz -p juetquiz < backend/database/migration-question-topics-table.sql',
        });
      }
      throw insertErr;
    }
    return res.status(201).json({ success: true, topic: { subject_id: data.subject_id, name: data.name.trim() } });
  } catch (e) {
    if (e instanceof z.ZodError) {
      return res.status(400).json({ success: false, message: e.errors.map((x) => x.message).join('; ') });
    }
    const message = e instanceof Error ? e.message : 'Failed to add topic';
    return res.status(500).json({ success: false, message });
  }
});

const questionBaseSchema = z.object({
  subject_id: z.number().int().positive(),
  question_type: z.enum(['mcq', 'descriptive', 'coding']).default('mcq'),
  topic_name: z.string().trim().min(1).max(150).optional(),
  question_text: z.string(),
  image_url: z.string().max(512).optional(),
  option_a: z.string().optional(),
  option_b: z.string().optional(),
  option_c: z.string().optional(),
  option_d: z.string().optional(),
  correct_option: z.enum(['A', 'B', 'C', 'D']).optional(),
  correct_options: z.array(z.enum(['A', 'B', 'C', 'D'])).optional(),
  marks: z.number().int().min(1).default(1),
  difficulty: z.enum(['easy', 'medium', 'hard']).optional(),
  sample_input: z.string().optional(),
  sample_output: z.string().optional(),
  allowed_languages: z.string().optional(),
});
const questionSchema = questionBaseSchema
  .refine((d) => (d.question_text?.trim()?.length ?? 0) >= 1 || (d.image_url?.trim()?.length ?? 0) >= 1, { message: 'Provide question text and/or upload an image', path: ['question_text'] });
const questionPatchSchema = questionBaseSchema.partial().omit({ subject_id: true });

router.post('/questions/upload-image', imageUpload.single('image'), async (req: AuthRequest, res) => {
  try {
    if (!req.file) return res.status(400).json({ success: false, message: 'No image file' });
    const imageUrl = `/${req.file.path.replace(/\\/g, '/')}`;
    return res.json({ success: true, image_url: imageUrl });
  } catch (e) {
    return res.status(500).json({ success: false, message: e instanceof Error ? e.message : 'Upload failed' });
  }
});

router.get('/questions', async (req: AuthRequest, res) => {
  try {
    const facultyId = await getFacultyId(req.user!.userId);
    if (facultyId == null) {
      return res.status(403).json({ success: false, message: 'Faculty profile not found' });
    }
    const subjectId = req.query.subject_id;
    const topicName = typeof req.query.topic === 'string' ? req.query.topic.trim() : '';
    let sql = `
      SELECT q.id, q.subject_id, q.question_type, COALESCE(q.topic_name, 'General') as topic_name, q.question_text, q.image_url, q.option_a, q.option_b, q.option_c, q.option_d,
             q.correct_option, q.correct_options, q.marks, q.difficulty, q.sample_input, q.sample_output, q.allowed_languages, q.created_at, s.name as subject_name
      FROM questions q
      JOIN subjects s ON s.id = q.subject_id
      WHERE q.uploaded_by = ?
    `;
    const params: (number | string)[] = [facultyId];
    if (subjectId) {
      sql += ' AND q.subject_id = ?';
      params.push(Number(subjectId));
    }
    if (topicName) {
      sql += ' AND q.topic_name = ?';
      params.push(topicName);
    }
    sql += ' ORDER BY q.created_at DESC';
    let rows: Record<string, unknown>[];
    try {
      const [r] = await pool.query(sql, params);
      rows = r as Record<string, unknown>[];
    } catch (queryErr) {
      const msg = queryErr instanceof Error ? queryErr.message : String(queryErr);
      if (msg.includes('Unknown column') && (msg.includes('topic_name') || msg.includes('correct_options'))) {
        return res.status(400).json({
          success: false,
          message: 'Database update required. Run: mysql -u juetquiz -p juetquiz < backend/database/migration-topics-and-multi-mcq.sql',
        });
      }
      if (msg.includes('Unknown column') && msg.includes('image_url')) {
        sql = `
          SELECT q.id, q.subject_id, q.question_type, q.question_text, q.option_a, q.option_b, q.option_c, q.option_d,
                 q.correct_option, q.marks, q.difficulty, q.sample_input, q.sample_output, q.allowed_languages, q.created_at, s.name as subject_name
          FROM questions q
          JOIN subjects s ON s.id = q.subject_id
          WHERE q.uploaded_by = ?
        `;
        if (subjectId) sql += ' AND q.subject_id = ?';
        if (topicName) sql += ' AND q.topic_name = ?';
        sql += ' ORDER BY q.created_at DESC';
        const [r] = await pool.query(sql, params);
        rows = ((r as Record<string, unknown>[]).map((row) => ({
          ...row,
          image_url: null,
          topic_name: 'General',
          correct_options: row.correct_option ? [row.correct_option] : [],
        })));
      } else {
        throw queryErr;
      }
    }
    const formatted = rows.map((row) => {
      const legacy = row.correct_option ? [String(row.correct_option)] : [];
      const normalized = parseOptionCsv(row.correct_options);
      const correctOptions = normalizeOptionList(normalized.length > 0 ? normalized : legacy);
      return {
        ...row,
        topic_name: (typeof row.topic_name === 'string' && row.topic_name.trim()) ? row.topic_name : 'General',
        correct_options: correctOptions,
      };
    });
    return res.json({ success: true, questions: formatted });
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Failed to load questions';
    return res.status(500).json({ success: false, message });
  }
});

router.post('/questions', async (req: AuthRequest, res) => {
  try {
    const data = questionSchema.parse(req.body);
    const facultyId = await getFacultyId(req.user!.userId);
    if (!facultyId) return res.status(403).json({ success: false, message: 'Faculty profile not found' });
    const type = data.question_type || 'mcq';
    const topicName = data.topic_name?.trim() || 'General';
    const normalizedCorrect = type === 'mcq'
      ? normalizeOptionList(data.correct_options ?? (data.correct_option ? [data.correct_option] : []))
      : [];
    const singleCorrect = normalizedCorrect.length === 1 ? normalizedCorrect[0] : null;
    const correctOptionsCsv = toOptionCsv(normalizedCorrect);
    const questionText = (data.question_text ?? '').trim() || '';
    const normalizedOptionA = type === 'mcq' ? (data.option_a?.trim() ? data.option_a.trim() : null) : null;
    const normalizedOptionB = type === 'mcq' ? (data.option_b?.trim() ? data.option_b.trim() : null) : null;
    const normalizedOptionC = type === 'mcq' ? (data.option_c?.trim() ? data.option_c.trim() : null) : null;
    const normalizedOptionD = type === 'mcq' ? (data.option_d?.trim() ? data.option_d.trim() : null) : null;
    try {
      await ensureTopicExists(data.subject_id, facultyId, topicName);
    } catch (topicErr) {
      const msg = topicErr instanceof Error ? topicErr.message : String(topicErr);
      if (msg.includes('question_topics')) {
        return res.status(400).json({
          success: false,
          message: 'Database update required. Run: mysql -u juetquiz -p juetquiz < backend/database/migration-question-topics-table.sql',
        });
      }
      throw topicErr;
    }
    const insertParams = [
      data.subject_id, facultyId, type, topicName, questionText,
      normalizedOptionA,
      normalizedOptionB,
      normalizedOptionC,
      normalizedOptionD,
      type === 'mcq' ? singleCorrect : null,
      type === 'mcq' ? correctOptionsCsv : null,
      data.marks, data.difficulty || null,
      type === 'coding' ? (data.sample_input ?? null) : null,
      type === 'coding' ? (data.sample_output ?? null) : null,
      type === 'coding' ? (data.allowed_languages ?? 'python,javascript,cpp') : null,
    ];
    let r: { insertId: number };
    try {
      const [rows] = await pool.query(
        `INSERT INTO questions (subject_id, uploaded_by, question_type, topic_name, question_text, image_url, option_a, option_b, option_c, option_d, correct_option, correct_options, marks, difficulty, sample_input, sample_output, allowed_languages)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [data.subject_id, facultyId, type, topicName, questionText, data.image_url || null, ...insertParams.slice(5)]
      );
      r = rows as { insertId: number };
    } catch (insertErr) {
      const msg = insertErr instanceof Error ? insertErr.message : String(insertErr);
      if (msg.includes('Unknown column') && (msg.includes('topic_name') || msg.includes('correct_options'))) {
        return res.status(400).json({
          success: false,
          message: 'Database update required. Run: mysql -u juetquiz -p juetquiz < backend/database/migration-topics-and-multi-mcq.sql',
        });
      }
      if (msg.includes('Unknown column') && msg.includes('image_url')) {
        if (data.image_url?.trim()) {
          return res.status(400).json({
            success: false,
            message: 'Question images need a database update. Run: mysql -u root juetquiz < backend/database/migration-question-image.sql (or run the ALTER TABLE in that file).',
          });
        }
        const [rows] = await pool.query(
          `INSERT INTO questions (subject_id, uploaded_by, question_type, topic_name, question_text, option_a, option_b, option_c, option_d, correct_option, correct_options, marks, difficulty, sample_input, sample_output, allowed_languages)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          insertParams
        );
        r = rows as { insertId: number };
      } else {
        throw insertErr;
      }
    }
    const id = r.insertId;
    return res.status(201).json({
      success: true,
      question: {
        id,
        ...data,
        topic_name: topicName,
        correct_option: singleCorrect,
        correct_options: normalizedCorrect,
      },
    });
  } catch (e) {
    if (e instanceof z.ZodError) return res.status(400).json({ success: false, message: e.errors.map((x) => x.message).join('; ') });
    const message = e instanceof Error ? e.message : 'Failed to add question';
    return res.status(500).json({ success: false, message });
  }
});

router.patch('/questions/:id', async (req: AuthRequest, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const facultyId = await getFacultyId(req.user!.userId);
    if (!facultyId) return res.status(403).json({ success: false, message: 'Faculty profile not found' });
    const body = questionPatchSchema.parse(req.body);
    if (body.topic_name !== undefined) {
      const [subjectRows] = await pool.query('SELECT subject_id FROM questions WHERE id = ? AND uploaded_by = ?', [id, facultyId]);
      const question = (subjectRows as { subject_id: number }[])[0];
      if (!question) return res.status(404).json({ success: false, message: 'Question not found' });
      try {
        await ensureTopicExists(question.subject_id, facultyId, body.topic_name?.trim() || 'General');
      } catch (topicErr) {
        const msg = topicErr instanceof Error ? topicErr.message : String(topicErr);
        if (msg.includes('question_topics')) {
          return res.status(400).json({
            success: false,
            message: 'Database update required. Run: mysql -u juetquiz -p juetquiz < backend/database/migration-question-topics-table.sql',
          });
        }
        throw topicErr;
      }
    }
    const fields: string[] = [];
    const values: unknown[] = [];
    if (body.question_type != null) { fields.push('question_type = ?'); values.push(body.question_type); }
    if (body.topic_name !== undefined) { fields.push('topic_name = ?'); values.push(body.topic_name?.trim() || 'General'); }
    if (body.question_text != null) { fields.push('question_text = ?'); values.push(body.question_text); }
    if (body.image_url !== undefined) { fields.push('image_url = ?'); values.push(body.image_url || null); }
    if (body.option_a !== undefined) { fields.push('option_a = ?'); values.push(body.option_a?.trim() ? body.option_a.trim() : null); }
    if (body.option_b !== undefined) { fields.push('option_b = ?'); values.push(body.option_b?.trim() ? body.option_b.trim() : null); }
    if (body.option_c !== undefined) { fields.push('option_c = ?'); values.push(body.option_c?.trim() ? body.option_c.trim() : null); }
    if (body.option_d !== undefined) { fields.push('option_d = ?'); values.push(body.option_d?.trim() ? body.option_d.trim() : null); }
    if (body.correct_options !== undefined || body.correct_option !== undefined) {
      const normalized = normalizeOptionList(
        body.correct_options ??
        (body.correct_option ? [body.correct_option] : [])
      );
      fields.push('correct_option = ?');
      values.push(normalized.length === 1 ? normalized[0] : null);
      fields.push('correct_options = ?');
      values.push(toOptionCsv(normalized));
    }
    if (body.marks != null) { fields.push('marks = ?'); values.push(body.marks); }
    if (body.difficulty !== undefined) { fields.push('difficulty = ?'); values.push(body.difficulty); }
    if (body.sample_input !== undefined) { fields.push('sample_input = ?'); values.push(body.sample_input); }
    if (body.sample_output !== undefined) { fields.push('sample_output = ?'); values.push(body.sample_output); }
    if (body.allowed_languages !== undefined) { fields.push('allowed_languages = ?'); values.push(body.allowed_languages); }
    if (fields.length === 0) return res.status(400).json({ success: false, message: 'No fields to update' });
    values.push(id, facultyId);
    try {
      const [r] = await pool.query(
        `UPDATE questions SET ${fields.join(', ')} WHERE id = ? AND uploaded_by = ?`,
        values
      );
      if ((r as { affectedRows: number }).affectedRows === 0) return res.status(404).json({ success: false, message: 'Question not found' });
      return res.json({ success: true });
    } catch (updateErr) {
      const msg = updateErr instanceof Error ? updateErr.message : String(updateErr);
      if (msg.includes('Unknown column') && (msg.includes('topic_name') || msg.includes('correct_options'))) {
        return res.status(400).json({
          success: false,
          message: 'Database update required. Run: mysql -u juetquiz -p juetquiz < backend/database/migration-topics-and-multi-mcq.sql',
        });
      }
      if (msg.includes('Unknown column') && msg.includes('image_url') && body.image_url !== undefined && body.image_url !== null && String(body.image_url).trim()) {
        return res.status(400).json({
          success: false,
          message: 'Question images need a database update. Run: mysql -u root juetquiz < backend/database/migration-question-image.sql (or run the ALTER TABLE in that file).',
        });
      }
      throw updateErr;
    }
  } catch (e) {
    if (e instanceof z.ZodError) return res.status(400).json({ success: false, message: 'Invalid input' });
    const message = e instanceof Error ? e.message : 'Failed to update question';
    return res.status(500).json({ success: false, message });
  }
});

router.delete('/questions/:id', async (req: AuthRequest, res) => {
  const id = parseInt(req.params.id, 10);
  const facultyId = await getFacultyId(req.user!.userId);
  const [r] = await pool.query('DELETE FROM questions WHERE id = ? AND uploaded_by = ?', [id, facultyId]);
  if ((r as { affectedRows: number }).affectedRows === 0) return res.status(404).json({ success: false, message: 'Question not found' });
  return res.json({ success: true });
});

router.get('/questions/:id/test-cases', async (req: AuthRequest, res) => {
  try {
    const qId = parseInt(req.params.id, 10);
    const facultyId = await getFacultyId(req.user!.userId);
    const [q] = await pool.query('SELECT id FROM questions WHERE id = ? AND uploaded_by = ?', [qId, facultyId]);
    if (Array.isArray(q) && q.length === 0) return res.status(404).json({ success: false, message: 'Question not found' });
    const [rows] = await pool.query('SELECT id, question_id, input_text, expected_output FROM coding_test_cases WHERE question_id = ? ORDER BY id', [qId]);
    return res.json({ success: true, testCases: rows });
  } catch (e) {
    throw e;
  }
});

router.post('/questions/:id/test-cases', async (req: AuthRequest, res) => {
  try {
    const qId = parseInt(req.params.id, 10);
    const facultyId = await getFacultyId(req.user!.userId);
    const [q] = await pool.query('SELECT id FROM questions WHERE id = ? AND uploaded_by = ?', [qId, facultyId]);
    if (Array.isArray(q) && q.length === 0) return res.status(404).json({ success: false, message: 'Question not found' });
    const { input_text, expected_output } = req.body as { input_text?: string; expected_output?: string };
    if (expected_output === undefined) return res.status(400).json({ success: false, message: 'expected_output required' });
    const [r] = await pool.query('INSERT INTO coding_test_cases (question_id, input_text, expected_output) VALUES (?, ?, ?)', [qId, input_text ?? null, expected_output]);
    const id = (r as { insertId: number }).insertId;
    return res.status(201).json({ success: true, testCase: { id, question_id: qId, input_text: input_text ?? null, expected_output } });
  } catch (e) {
    throw e;
  }
});

router.delete('/questions/:questionId/test-cases/:tcId', async (req: AuthRequest, res) => {
  const qId = parseInt(req.params.questionId, 10);
  const tcId = parseInt(req.params.tcId, 10);
  const facultyId = await getFacultyId(req.user!.userId);
  const [q] = await pool.query('SELECT id FROM questions WHERE id = ? AND uploaded_by = ?', [qId, facultyId]);
  if (Array.isArray(q) && q.length === 0) return res.status(404).json({ success: false, message: 'Question not found' });
  const [r] = await pool.query('DELETE FROM coding_test_cases WHERE id = ? AND question_id = ?', [tcId, qId]);
  if ((r as { affectedRows: number }).affectedRows === 0) return res.status(404).json({ success: false, message: 'Test case not found' });
  return res.json({ success: true });
});

router.post('/questions/import', upload.single('file'), async (req: AuthRequest, res) => {
  const { parseQuestionsFromText, extractTextFromPdf, extractTextFromWord } = await import('../lib/parseImport');
  const file = req.file;
  if (!file) return res.status(400).json({ success: false, message: 'No file uploaded' });
  try {
    const ext = path.extname(file.originalname).toLowerCase();
    let text: string;
    if (ext === '.pdf') {
      text = await extractTextFromPdf(file.path);
    } else if (ext === '.docx' || ext === '.doc') {
      text = await extractTextFromWord(file.path);
    } else {
      await fs.unlink(file.path).catch(() => {});
      return res.status(400).json({ success: false, message: 'Only PDF and Word (.docx, .doc) files are supported' });
    }
    await fs.unlink(file.path).catch(() => {});
    const parsed = parseQuestionsFromText(text);
    return res.json({ success: true, parsed, rawLength: text.length });
  } catch (e) {
    await fs.unlink(file.path).catch(() => {});
    console.error('Import error:', e);
    return res.status(500).json({ success: false, message: e instanceof Error ? e.message : 'Import failed' });
  }
});

const BATCH_CODES = ['B1', 'B2', 'B3', 'B4', 'B5', 'B6', 'B7', 'B8', 'B9', 'B10', 'B11', 'B12'];
const targetBatchesSchema = z.string().optional().default('*').refine((v) => {
  if (v === '*') return true;
  if (['BX', 'BY', 'BZ'].includes(v)) return true;
  const parts = v.split(',').map((s) => s.trim()).filter(Boolean);
  return parts.length > 0 && parts.every((p) => BATCH_CODES.includes(p));
}, { message: 'target_batches must be *, BX/BY/BZ, or comma-separated B1–B12' });
const targetYearsSchema = z.string().optional().default('*').refine((v) => {
  if (v === '*') return true;
  const parts = v.split(',').map((s) => s.trim()).filter(Boolean);
  return parts.length > 0 && parts.every((p) => ['1', '2', '3', '4'].includes(p));
}, { message: 'target_years must be * or comma-separated 1–4' });
const targetSemestersSchema = z.string().optional().default('*').refine((v) => {
  if (v === '*') return true;
  const parts = v.split(',').map((s) => s.trim()).filter(Boolean);
  return parts.length > 0 && parts.every((p) => ['1', '2', '3', '4', '5', '6', '7', '8'].includes(p));
}, { message: 'target_semesters must be * or comma-separated 1–8' });

async function validateQuestionPool(
  facultyId: number,
  subjectId: number,
  questionIds: number[],
  topicNames: string[] = []
): Promise<{ ok: boolean; message?: string; questionIds: number[] }> {
  const uniqueIds = Array.from(new Set(questionIds));
  if (uniqueIds.length === 0) return { ok: false, message: 'Select at least one question for the pool', questionIds: [] };
  const placeholders = uniqueIds.map(() => '?').join(',');
  const [rows] = await pool.query(
    `SELECT id, COALESCE(topic_name, 'General') as topic_name
     FROM questions
     WHERE uploaded_by = ? AND subject_id = ? AND id IN (${placeholders})`,
    [facultyId, subjectId, ...uniqueIds]
  );
  const questions = rows as { id: number; topic_name: string }[];
  if (questions.length !== uniqueIds.length) {
    return { ok: false, message: 'Question pool contains invalid questions for this subject', questionIds: uniqueIds };
  }
  const normalizedTopics = Array.from(new Set(topicNames.map((t) => t.trim()).filter(Boolean)));
  if (normalizedTopics.length > 0) {
    const allowed = new Set(normalizedTopics);
    const outsideTopic = questions.some((q) => !allowed.has(q.topic_name || 'General'));
    if (outsideTopic) {
      return { ok: false, message: 'Some selected questions are outside the chosen topic folder(s)', questionIds: uniqueIds };
    }
  }
  return { ok: true, questionIds: uniqueIds };
}

const quizSchema = z.object({
  subject_id: z.number().int().positive(),
  title: z.string().min(1),
  total_marks: z.number().int().min(1),
  duration_minutes: z.number().int().min(1),
  pass_marks: z.number().int().min(0),
  questions_count: z.number().int().min(1),
  question_ids: z.array(z.number().int().positive()),
  topic_names: z.array(z.string().trim().min(1).max(150)).optional().default([]),
  target_batches: targetBatchesSchema,
  target_years: targetYearsSchema,
  target_semesters: targetSemestersSchema,
});

router.get('/quizzes', async (req: AuthRequest, res) => {
  try {
    const facultyId = await getFacultyId(req.user!.userId);
    const [rows] = await pool.query(
      `SELECT q.id, q.subject_id, q.title, q.total_marks, q.duration_minutes, q.pass_marks, q.questions_count,
              q.target_batches, q.target_years, q.target_semesters, q.is_published, q.created_at, s.name as subject_name
       FROM quizzes q
       JOIN subjects s ON s.id = q.subject_id
       WHERE q.created_by = ?
       ORDER BY q.created_at DESC`,
      [facultyId]
    );
    return res.json({ success: true, quizzes: rows });
  } catch (e) {
    throw e;
  }
});

router.get('/quizzes/:id', async (req: AuthRequest, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const facultyId = await getFacultyId(req.user!.userId);
    const [quizRows] = await pool.query(
      `SELECT q.id, q.subject_id, q.title, q.total_marks, q.duration_minutes, q.pass_marks, q.questions_count,
              q.target_batches, q.target_years, q.target_semesters, q.is_published, s.name as subject_name
       FROM quizzes q
       JOIN subjects s ON s.id = q.subject_id
       WHERE q.id = ? AND q.created_by = ?`,
      [id, facultyId]
    );
    const quizzes = quizRows as Record<string, unknown>[];
    if (!quizzes.length) return res.status(404).json({ success: false, message: 'Quiz not found' });
    const [poolRows] = await pool.query('SELECT question_id FROM quiz_question_pool WHERE quiz_id = ? ORDER BY id', [id]);
    const questionIds = (poolRows as { question_id: number }[]).map((r) => r.question_id);
    const topicNames: string[] = [];
    if (questionIds.length > 0) {
      const placeholders = questionIds.map(() => '?').join(',');
      const [topicRows] = await pool.query(
        `SELECT DISTINCT COALESCE(topic_name, 'General') as topic_name FROM questions WHERE id IN (${placeholders}) ORDER BY topic_name`,
        questionIds
      );
      topicNames.push(...(topicRows as { topic_name: string }[]).map((r) => r.topic_name || 'General'));
    }
    return res.json({ success: true, quiz: { ...quizzes[0], question_ids: questionIds, topic_names: topicNames } });
  } catch (e) {
    throw e;
  }
});

router.post('/quizzes', async (req: AuthRequest, res) => {
  try {
    const data = quizSchema.parse(req.body);
    const facultyId = await getFacultyId(req.user!.userId);
    if (!facultyId) return res.status(403).json({ success: false, message: 'Faculty profile not found' });
    const validatedPool = await validateQuestionPool(facultyId, data.subject_id, data.question_ids, data.topic_names ?? []);
    if (!validatedPool.ok) {
      return res.status(400).json({ success: false, message: validatedPool.message || 'Invalid question pool' });
    }
    if (validatedPool.questionIds.length < data.questions_count) {
      return res.status(400).json({ success: false, message: 'Questions per attempt cannot exceed the number of questions in the pool' });
    }
    const [r] = await pool.query(
      `INSERT INTO quizzes (subject_id, created_by, title, total_marks, duration_minutes, pass_marks, questions_count, target_batches, target_years, target_semesters, is_published)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, FALSE)`,
      [data.subject_id, facultyId, data.title, data.total_marks, data.duration_minutes, data.pass_marks, data.questions_count, data.target_batches ?? '*', data.target_years ?? '*', data.target_semesters ?? '*']
    );
    const quizId = (r as { insertId: number }).insertId;
    for (const qid of validatedPool.questionIds) {
      await pool.query('INSERT INTO quiz_question_pool (quiz_id, question_id) VALUES (?, ?)', [quizId, qid]);
    }
    return res.status(201).json({ success: true, quiz: { id: quizId, ...data, question_ids: validatedPool.questionIds } });
  } catch (e) {
    if (e instanceof z.ZodError) return res.status(400).json({ success: false, message: e.errors.map((x) => x.message).join('; ') });
    throw e;
  }
});

router.patch('/quizzes/:id', async (req: AuthRequest, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const facultyId = await getFacultyId(req.user!.userId);
    if (!facultyId) return res.status(403).json({ success: false, message: 'Faculty profile not found' });
    const raw = req.body as {
      is_published?: boolean; title?: string; duration_minutes?: number; pass_marks?: number; total_marks?: number;
      questions_count?: number; subject_id?: number; question_ids?: number[];
      topic_names?: string[];
      target_batches?: string; target_years?: string; target_semesters?: string;
    };
    if (raw.target_batches !== undefined) targetBatchesSchema.parse(raw.target_batches);
    if (raw.target_years !== undefined) targetYearsSchema.parse(raw.target_years);
    if (raw.target_semesters !== undefined) targetSemestersSchema.parse(raw.target_semesters);
    const body = raw;

    const [existing] = await pool.query('SELECT id FROM quizzes WHERE id = ? AND created_by = ?', [id, facultyId]);
    if (Array.isArray(existing) && existing.length === 0) return res.status(404).json({ success: false, message: 'Quiz not found' });

    if (body.is_published !== undefined) {
      await pool.query('UPDATE quizzes SET is_published = ? WHERE id = ? AND created_by = ?', [!!body.is_published, id, facultyId]);
    }

    const updates: string[] = [];
    const vals: unknown[] = [];
    if (body.title != null) { updates.push('title = ?'); vals.push(body.title); }
    if (body.duration_minutes != null) { updates.push('duration_minutes = ?'); vals.push(body.duration_minutes); }
    if (body.pass_marks != null) { updates.push('pass_marks = ?'); vals.push(body.pass_marks); }
    if (body.total_marks != null) { updates.push('total_marks = ?'); vals.push(body.total_marks); }
    if (body.questions_count != null) { updates.push('questions_count = ?'); vals.push(body.questions_count); }
    if (body.subject_id != null) { updates.push('subject_id = ?'); vals.push(body.subject_id); }
    if (body.target_batches !== undefined) { updates.push('target_batches = ?'); vals.push(body.target_batches); }
    if (body.target_years !== undefined) { updates.push('target_years = ?'); vals.push(body.target_years); }
    if (body.target_semesters !== undefined) { updates.push('target_semesters = ?'); vals.push(body.target_semesters); }
    if (updates.length > 0) {
      vals.push(id, facultyId);
      await pool.query(`UPDATE quizzes SET ${updates.join(', ')} WHERE id = ? AND created_by = ?`, vals);
    }

    if (Array.isArray(body.question_ids)) {
      const [subjectRows] = await pool.query('SELECT subject_id FROM quizzes WHERE id = ? AND created_by = ?', [id, facultyId]);
      const quizSubject = (subjectRows as { subject_id: number }[])[0]?.subject_id;
      const targetSubject = body.subject_id ?? quizSubject;
      if (!targetSubject) {
        return res.status(400).json({ success: false, message: 'Unable to resolve quiz subject for validation' });
      }
      const validatedPool = await validateQuestionPool(facultyId, targetSubject, body.question_ids, body.topic_names ?? []);
      if (!validatedPool.ok) {
        return res.status(400).json({ success: false, message: validatedPool.message || 'Invalid question pool' });
      }
      const requiredCount = body.questions_count != null ? body.questions_count : undefined;
      if (requiredCount != null && validatedPool.questionIds.length < requiredCount) {
        return res.status(400).json({ success: false, message: 'Questions per attempt cannot exceed the number of questions in the pool' });
      }
      await pool.query('DELETE FROM quiz_question_pool WHERE quiz_id = ?', [id]);
      for (const qid of validatedPool.questionIds) {
        await pool.query('INSERT INTO quiz_question_pool (quiz_id, question_id) VALUES (?, ?)', [id, qid]);
      }
    }

    return res.json({ success: true });
  } catch (e) {
    if (e instanceof z.ZodError) return res.status(400).json({ success: false, message: e.errors.map((x) => x.message).join('; ') });
    throw e;
  }
});

router.delete('/quizzes/:id', async (req: AuthRequest, res) => {
  const id = parseInt(req.params.id, 10);
  const facultyId = await getFacultyId(req.user!.userId);
  const [r] = await pool.query('DELETE FROM quizzes WHERE id = ? AND created_by = ?', [id, facultyId]);
  if ((r as { affectedRows: number }).affectedRows === 0) return res.status(404).json({ success: false, message: 'Quiz not found' });
  return res.json({ success: true });
});

router.get('/quizzes/:id/eligible-students', async (req: AuthRequest, res) => {
  try {
    const quizId = parseInt(req.params.id, 10);
    const facultyId = await getFacultyId(req.user!.userId);
    const [quizRows] = await pool.query(
      'SELECT id, target_batches, target_years, target_semesters FROM quizzes WHERE id = ? AND created_by = ?',
      [quizId, facultyId]
    );
    const quizzes = quizRows as { id: number; target_batches: string; target_years: string; target_semesters: string }[];
    if (!quizzes.length) return res.status(404).json({ success: false, message: 'Quiz not found' });
    const quiz = quizzes[0];
    const targetBatches = quiz.target_batches ?? '*';
    const targetYears = quiz.target_years ?? '*';
    const targetSemesters = quiz.target_semesters ?? '*';
    const [studentRows] = await pool.query(
      `SELECT s.id, s.enrollment_no, s.name, s.year, s.semester, s.batch
       FROM students s
       JOIN users u ON u.id = s.user_id
       WHERE u.login_type = 'student' AND u.is_verified = TRUE AND u.deleted_at IS NULL
       ORDER BY s.name`
    );
    const students = studentRows as { id: number; enrollment_no: string; name: string; year: number; semester: number; batch: string }[];
    const eligible = students.filter((st) =>
      studentMatchesQuizTarget(st.year, st.semester, st.batch, targetYears, targetSemesters, targetBatches)
    );
    const [attemptRows] = await pool.query(
      `SELECT student_id, id as attempt_id, score, submitted_at FROM quiz_attempts WHERE quiz_id = ? AND status = 'submitted'`,
      [quizId]
    );
    const byStudent = (attemptRows as { student_id: number; attempt_id: number; score: number | null; submitted_at: string | null }[]).reduce(
      (acc, row) => {
        acc[row.student_id] = {
          attempt_id: row.attempt_id,
          score: row.score,
          submitted_at: row.submitted_at,
        };
        return acc;
      },
      {} as Record<number, { attempt_id: number; score: number | null; submitted_at: string | null }>
    );
    const list = eligible.map((st) => {
      const att = byStudent[st.id];
      return {
        student_id: st.id,
        name: st.name,
        enrollment_no: st.enrollment_no,
        year: st.year,
        semester: st.semester,
        batch: st.batch,
        attempted: !!att,
        attempt_id: att?.attempt_id ?? null,
        score: att?.score ?? null,
        submitted_at: att?.submitted_at ?? null,
        unfair_means_flag: false,
        violation_events: null as string | null,
      };
    });
    return res.json({ success: true, eligible_students: list });
  } catch (e) {
    throw e;
  }
});

router.get('/quizzes/:id/attempts', async (req: AuthRequest, res) => {
  try {
    const quizId = parseInt(req.params.id, 10);
    const facultyId = await getFacultyId(req.user!.userId);
    const [quiz] = await pool.query('SELECT id FROM quizzes WHERE id = ? AND created_by = ?', [quizId, facultyId]);
    if (Array.isArray(quiz) && quiz.length === 0) return res.status(404).json({ success: false, message: 'Quiz not found' });
    const [rows] = await pool.query(
      `SELECT a.id, a.student_id, a.started_at, a.submitted_at, a.time_spent_seconds, a.score, a.status, a.ip_address,
              st.name as student_name, st.enrollment_no
       FROM quiz_attempts a
       JOIN students st ON st.id = a.student_id
       WHERE a.quiz_id = ?
       ORDER BY a.started_at DESC`,
      [quizId]
    );
    const attempts = (rows as Record<string, unknown>[]).map((r) => ({
      ...r,
      unfair_means_flag: false,
      violation_events: null as string | null,
    }));
    return res.json({ success: true, attempts });
  } catch (e) {
    throw e;
  }
});

router.get('/quizzes/:quizId/attempts/:attemptId/submission', async (req: AuthRequest, res) => {
  try {
    const quizId = parseInt(req.params.quizId, 10);
    const attemptId = parseInt(req.params.attemptId, 10);
    const facultyId = await getFacultyId(req.user!.userId);
    const [quizRows] = await pool.query(
      'SELECT id, title, total_marks, pass_marks FROM quizzes WHERE id = ? AND created_by = ?',
      [quizId, facultyId]
    );
    const quizzes = quizRows as { id: number; title: string; total_marks: number; pass_marks: number }[];
    if (!quizzes.length) return res.status(404).json({ success: false, message: 'Quiz not found' });
    const quiz = quizzes[0];
    const [attemptRows] = await pool.query(
      `SELECT a.id, a.student_id, a.score, a.submitted_at, a.time_spent_seconds, st.name as student_name, st.enrollment_no
       FROM quiz_attempts a
       JOIN students st ON st.id = a.student_id
       WHERE a.id = ? AND a.quiz_id = ? AND a.status = 'submitted'`,
      [attemptId, quizId]
    );
    const attempts = attemptRows as { id: number; student_id: number; score: number | null; submitted_at: string | null; time_spent_seconds: number | null; student_name: string; enrollment_no: string }[];
    if (!attempts.length) return res.status(404).json({ success: false, message: 'Attempt not found' });
    const attempt = attempts[0];
    let rows: Record<string, unknown>[];
    try {
      const [answerRows] = await pool.query(
        `SELECT aa.question_id, aa.selected_option, aa.selected_options, aa.answer_text, aa.is_correct,
                q.question_type, q.topic_name, q.question_text, q.image_url, q.option_a, q.option_b, q.option_c, q.option_d, q.correct_option, q.correct_options, q.marks,
                q.sample_input, q.sample_output, q.allowed_languages
         FROM attempt_answers aa
         JOIN questions q ON q.id = aa.question_id
         WHERE aa.attempt_id = ?
         ORDER BY aa.id`,
        [attemptId]
      );
      rows = answerRows as Record<string, unknown>[];
    } catch (queryErr) {
      const msg = queryErr instanceof Error ? queryErr.message : String(queryErr);
      if (msg.includes('Unknown column') && (msg.includes('topic_name') || msg.includes('correct_options') || msg.includes('selected_options'))) {
        return res.status(400).json({
          success: false,
          message: 'Database update required. Run: mysql -u juetquiz -p juetquiz < backend/database/migration-topics-and-multi-mcq.sql',
        });
      }
      if (msg.includes('Unknown column') && msg.includes('image_url')) {
        const [answerRows] = await pool.query(
          `SELECT aa.question_id, aa.selected_option, aa.answer_text, aa.is_correct,
                  q.question_type, q.question_text, q.option_a, q.option_b, q.option_c, q.option_d, q.correct_option, q.marks,
                  q.sample_input, q.sample_output, q.allowed_languages
           FROM attempt_answers aa
           JOIN questions q ON q.id = aa.question_id
           WHERE aa.attempt_id = ?
           ORDER BY aa.id`,
          [attemptId]
        );
        rows = (answerRows as Record<string, unknown>[]).map((r) => ({ ...r, image_url: null }));
      } else {
        throw queryErr;
      }
    }
    const answers = rows.map((r) => {
      const opts = [r.option_a, r.option_b, r.option_c, r.option_d];
      const options = ['A', 'B', 'C', 'D'].map((label, i) => ({ label, text: opts[i] ?? '' }));
      const normalizedCorrectOptions = normalizeOptionList(
        parseOptionCsv(r.correct_options).length > 0
          ? parseOptionCsv(r.correct_options)
          : (r.correct_option ? [String(r.correct_option)] : [])
      );
      const normalizedSelectedOptions = normalizeOptionList(
        parseOptionCsv(r.selected_options).length > 0
          ? parseOptionCsv(r.selected_options)
          : (r.selected_option ? [String(r.selected_option)] : [])
      );
      return {
        question_id: r.question_id,
        question_type: r.question_type,
        topic_name: (typeof r.topic_name === 'string' && r.topic_name.trim()) ? r.topic_name : 'General',
        question_text: r.question_text,
        image_url: r.image_url ?? null,
        options,
        correct_option: r.correct_option ?? null,
        correct_options: normalizedCorrectOptions,
        marks: r.marks ?? 0,
        sample_input: r.sample_input ?? null,
        sample_output: r.sample_output ?? null,
        allowed_languages: (r.allowed_languages as string)?.split(',').map((s: string) => s.trim()) ?? [],
        selected_option: r.selected_option ?? null,
        selected_options: normalizedSelectedOptions,
        answer_text: r.answer_text ?? null,
        is_correct: r.is_correct,
      };
    });
    return res.json({
      success: true,
      attempt: {
        id: attempt.id,
        student_id: attempt.student_id,
        student_name: attempt.student_name,
        enrollment_no: attempt.enrollment_no,
        score: attempt.score,
        submitted_at: attempt.submitted_at,
        time_spent_seconds: attempt.time_spent_seconds,
      },
      quiz: { title: quiz.title, total_marks: quiz.total_marks, pass_marks: quiz.pass_marks },
      answers,
    });
  } catch (e) {
    throw e;
  }
});

router.patch('/quizzes/:quizId/attempts/:attemptId/score', async (req: AuthRequest, res) => {
  try {
    const quizId = parseInt(req.params.quizId, 10);
    const attemptId = parseInt(req.params.attemptId, 10);
    const score = Number((req.body as { score?: unknown }).score);
    if (Number.isNaN(score) || score < 0) return res.status(400).json({ success: false, message: 'Invalid score' });
    const facultyId = await getFacultyId(req.user!.userId);
    const [quiz] = await pool.query('SELECT id FROM quizzes WHERE id = ? AND created_by = ?', [quizId, facultyId]);
    if (Array.isArray(quiz) && quiz.length === 0) return res.status(404).json({ success: false, message: 'Quiz not found' });
    const [attemptRows] = await pool.query(
      'SELECT id FROM quiz_attempts WHERE id = ? AND quiz_id = ? AND status = ?',
      [attemptId, quizId, 'submitted']
    );
    if (Array.isArray(attemptRows) && attemptRows.length === 0) return res.status(404).json({ success: false, message: 'Attempt not found' });
    await pool.query('UPDATE quiz_attempts SET score = ? WHERE id = ?', [score, attemptId]);
    return res.json({ success: true, score });
  } catch (e) {
    throw e;
  }
});

router.get('/students', async (req: AuthRequest, res) => {
  try {
    const year = req.query.year as string | undefined;
    const semester = req.query.semester as string | undefined;
    const batch = req.query.batch as string | undefined;
    let sql = `SELECT s.id, s.enrollment_no, s.name, s.year, s.semester, s.batch
       FROM students s
      JOIN users u ON u.id = s.user_id
      WHERE u.login_type = 'student' AND u.is_verified = TRUE AND u.deleted_at IS NULL`;
    const params: (string | number)[] = [];
    if (year) { sql += ' AND s.year = ?'; params.push(Number(year)); }
    if (semester) { sql += ' AND s.semester = ?'; params.push(Number(semester)); }
    if (batch) {
      if (['BX', 'BY', 'BZ'].includes(batch)) {
        const batches = resolveTargetBatches(batch);
        sql += ` AND s.batch IN (${batches.map(() => '?').join(',')})`;
        params.push(...batches);
      } else {
        sql += ' AND s.batch = ?';
        params.push(batch);
      }
    }
    sql += ' ORDER BY s.name';
    const [rows] = await pool.query(sql, params);
    return res.json({ success: true, students: rows });
  } catch (e) {
    throw e;
  }
});

router.get('/dashboard', async (req: AuthRequest, res) => {
  try {
    const facultyId = await getFacultyId(req.user!.userId);
    const [rowsSub] = await pool.query('SELECT COUNT(*) as c FROM subjects WHERE created_by = ?', [req.user!.userId]);
    const [rowsQ] = await pool.query('SELECT COUNT(*) as c FROM questions WHERE uploaded_by = ?', [facultyId]);
    const [rowsQuiz] = await pool.query('SELECT COUNT(*) as c FROM quizzes WHERE created_by = ?', [facultyId]);
    const subjectsCount = (rowsSub as { c: number }[])[0];
    const questionsCount = (rowsQ as { c: number }[])[0];
    const quizzesCount = (rowsQuiz as { c: number }[])[0];
    return res.json({
      success: true,
      stats: {
        subjects: subjectsCount?.c ?? 0,
        questions: questionsCount?.c ?? 0,
        quizzes: quizzesCount?.c ?? 0,
      },
    });
  } catch (e) {
    throw e;
  }
});

export default router;
