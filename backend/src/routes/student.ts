import { Router } from 'express';
import pool from '../config/db';
import { authMiddleware, requireRole, AuthRequest } from '../middleware/auth';
import { studentMatchesQuizTarget } from '../lib/targeting';

const router = Router();
router.use(authMiddleware);
router.use(requireRole('student'));
const OPTION_LABELS = ['A', 'B', 'C', 'D'] as const;
type OptionLabel = (typeof OPTION_LABELS)[number];

async function getStudentId(userId: number): Promise<number | null> {
  const [rows] = await pool.query('SELECT id FROM students WHERE user_id = ?', [userId]);
  const r = rows as { id: number }[];
  return r.length ? r[0].id : null;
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

function equalOptionSets(a: readonly OptionLabel[], b: readonly OptionLabel[]): boolean {
  if (a.length !== b.length) return false;
  return a.every((item, idx) => item === b[idx]);
}

function buildQuestionForClient(q: Record<string, unknown>): Record<string, unknown> {
  const type = (q.question_type as string) || 'mcq';
  const normalizedSelectedOptions = normalizeOptionList(
    parseOptionCsv(q.selected_options).length > 0
      ? parseOptionCsv(q.selected_options)
      : (q.selected_option ? [String(q.selected_option)] : [])
  );
  const normalizedCorrectOptions = normalizeOptionList(
    parseOptionCsv(q.correct_options).length > 0
      ? parseOptionCsv(q.correct_options)
      : (q.correct_option ? [String(q.correct_option)] : [])
  );
  const out: Record<string, unknown> = {
    id: q.id ?? q.question_id,
    question_type: type,
    topic_name: (typeof q.topic_name === 'string' && q.topic_name.trim()) ? q.topic_name : 'General',
    question_text: q.question_text ?? '',
    image_url: q.image_url ?? null,
    marks: q.marks,
    selected_option: q.selected_option ?? null,
    selected_options: normalizedSelectedOptions,
    is_multi_correct: normalizedCorrectOptions.length > 1,
    answer_text: q.answer_text ?? null,
  };
  if (type === 'mcq' && q.option_a != null) {
    const opts = [q.option_a, q.option_b, q.option_c, q.option_d];
    const labels = ['A', 'B', 'C', 'D'];
    out.options = labels.map((l, i) => ({ label: l, text: opts[i] ?? '' }));
  } else {
    out.options = [];
  }
  if (type === 'coding') {
    out.sample_input = q.sample_input ?? null;
    out.sample_output = q.sample_output ?? null;
    out.allowed_languages = (q.allowed_languages as string)?.split(',').map((s: string) => s.trim()) ?? ['python', 'javascript', 'cpp'];
  }
  return out;
}

router.get('/quizzes/available', async (req: AuthRequest, res) => {
  try {
    const studentId = await getStudentId(req.user!.userId);
    const [studentRows] = await pool.query(
      'SELECT id, year, semester, batch FROM students WHERE user_id = ?',
      [req.user!.userId]
    );
    const students = studentRows as { id: number; year: number; semester: number; batch: string }[];
    if (!students.length) return res.json({ success: true, quizzes: [] });
    const student = students[0];
    const [rows] = await pool.query(
      `SELECT q.id, q.subject_id, q.title, q.total_marks, q.duration_minutes, q.pass_marks, q.questions_count, q.created_at,
              q.target_batches, q.target_years, q.target_semesters,
              s.name as subject_name, f.name as faculty_name,
              EXISTS (SELECT 1 FROM quiz_attempts a WHERE a.quiz_id = q.id AND a.student_id = ? AND a.status = 'submitted') AS already_attempted
       FROM quizzes q
       JOIN subjects s ON s.id = q.subject_id
       LEFT JOIN faculties f ON f.user_id = q.created_by
       WHERE q.is_published = TRUE
       ORDER BY q.created_at DESC`,
      [studentId ?? 0]
    );
    const allQuizzes = rows as Record<string, unknown>[];
    const targetBatches = (q: Record<string, unknown>) => (q.target_batches as string) ?? '*';
    const targetYears = (q: Record<string, unknown>) => (q.target_years as string) ?? '*';
    const targetSemesters = (q: Record<string, unknown>) => (q.target_semesters as string) ?? '*';
    const filtered = allQuizzes.filter((q) =>
      studentMatchesQuizTarget(student.year, student.semester, student.batch, targetYears(q), targetSemesters(q), targetBatches(q))
    );
    const quizzes = filtered.map((q) => {
      const { target_batches: _tb, target_years: _ty, target_semesters: _ts, ...rest } = q;
      return rest;
    });
    return res.json({ success: true, quizzes });
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    if (message.includes('Unknown column') && message.includes('selected_options')) {
      return res.status(400).json({
        success: false,
        message: 'Database update required. Run: mysql -u juetquiz -p juetquiz < backend/database/migration-topics-and-multi-mcq.sql',
      });
    }
    throw e;
  }
});

router.post('/quizzes/:id/start', async (req: AuthRequest, res) => {
  try {
    const quizId = parseInt(req.params.id, 10);
    const studentId = await getStudentId(req.user!.userId);
    if (!studentId) return res.status(403).json({ success: false, message: 'Student profile not found' });
    const [studentRows] = await pool.query(
      'SELECT id, year, semester, batch FROM students WHERE user_id = ?',
      [req.user!.userId]
    );
    const students = studentRows as { id: number; year: number; semester: number; batch: string }[];
    if (!students.length) return res.status(403).json({ success: false, message: 'Student profile not found' });
    const student = students[0];
    const ip = (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() || req.socket.remoteAddress || '';
    const userAgent = (req.headers['user-agent'] || '').substring(0, 500);
    const [quizRows] = await pool.query(
      `SELECT id, duration_minutes, questions_count, target_batches, target_years, target_semesters
       FROM quizzes WHERE id = ? AND is_published = TRUE`,
      [quizId]
    );
    const quizzes = quizRows as { id: number; duration_minutes: number; questions_count: number; target_batches: string; target_years: string; target_semesters: string }[];
    if (!quizzes.length) return res.status(404).json({ success: false, message: 'Quiz not found or not published' });
    const quiz = quizzes[0];
    if (!studentMatchesQuizTarget(student.year, student.semester, student.batch, quiz.target_years ?? '*', quiz.target_semesters ?? '*', quiz.target_batches ?? '*')) {
      return res.status(403).json({ success: false, message: 'You are not eligible for this quiz (year/semester/batch does not match).' });
    }
    const [existing] = await pool.query(
      'SELECT id FROM quiz_attempts WHERE quiz_id = ? AND student_id = ? AND status = ?',
      [quizId, studentId, 'in_progress']
    );
    if (Array.isArray(existing) && existing.length > 0) {
      const attemptId = (existing[0] as { id: number }).id;
      let questionRows: Record<string, unknown>[];
      try {
        const [q] = await pool.query(
          `SELECT q.id, q.question_type, q.topic_name, q.question_text, q.image_url, q.option_a, q.option_b, q.option_c, q.option_d, q.correct_option, q.correct_options, q.marks, q.sample_input, q.sample_output, q.allowed_languages, aa.selected_option, aa.selected_options, aa.answer_text
           FROM attempt_answers aa
           JOIN questions q ON q.id = aa.question_id
           WHERE aa.attempt_id = ?
           ORDER BY aa.id`,
          [attemptId]
        );
        questionRows = q as Record<string, unknown>[];
      } catch (queryErr) {
        const msg = queryErr instanceof Error ? queryErr.message : String(queryErr);
        if (msg.includes('Unknown column') && (msg.includes('topic_name') || msg.includes('correct_options') || msg.includes('selected_options'))) {
          return res.status(400).json({
            success: false,
            message: 'Database update required. Run: mysql -u juetquiz -p juetquiz < backend/database/migration-topics-and-multi-mcq.sql',
          });
        }
        if (msg.includes('Unknown column') && msg.includes('image_url')) {
          const [q] = await pool.query(
            `SELECT q.id, q.question_type, q.question_text, q.option_a, q.option_b, q.option_c, q.option_d, q.marks, q.sample_input, q.sample_output, q.allowed_languages, aa.selected_option, aa.answer_text
             FROM attempt_answers aa
             JOIN questions q ON q.id = aa.question_id
             WHERE aa.attempt_id = ?
             ORDER BY aa.id`,
            [attemptId]
          );
          questionRows = ((q as Record<string, unknown>[]).map((row) => ({ ...row, image_url: null })));
        } else {
          throw queryErr;
        }
      }
      const [attemptRow] = await pool.query('SELECT started_at, duration_minutes FROM quiz_attempts a JOIN quizzes q ON q.id = a.quiz_id WHERE a.id = ?', [attemptId]);
      const att = (attemptRow as { started_at: Date; duration_minutes: number }[])[0];
      const withTypes = questionRows.map((q) => buildQuestionForClient(q));
      return res.json({
        success: true,
        attempt: { id: attemptId, started_at: att.started_at, duration_minutes: att.duration_minutes },
        questions: withTypes,
      });
    }
    const [poolRows] = await pool.query(
      'SELECT question_id FROM quiz_question_pool WHERE quiz_id = ? ORDER BY RAND() LIMIT ?',
      [quizId, quiz.questions_count]
    );
    const poolList = poolRows as { question_id: number }[];
    if (poolList.length < quiz.questions_count) {
      return res.status(400).json({ success: false, message: 'Quiz pool has insufficient questions' });
    }
    const [ins] = await pool.query(
      'INSERT INTO quiz_attempts (quiz_id, student_id, ip_address, user_agent) VALUES (?, ?, ?, ?)',
      [quizId, studentId, ip, userAgent]
    );
    const attemptId = (ins as { insertId: number }).insertId;
    for (const { question_id: qid } of poolList) {
      await pool.query(
        'INSERT INTO attempt_answers (attempt_id, question_id, selected_option, selected_options) VALUES (?, ?, NULL, NULL)',
        [attemptId, qid]
      );
    }
    let rawQs: Record<string, unknown>[];
    try {
      const [q] = await pool.query(
        `SELECT q.id, q.question_type, q.topic_name, q.question_text, q.image_url, q.option_a, q.option_b, q.option_c, q.option_d, q.correct_option, q.correct_options, q.marks, q.sample_input, q.sample_output, q.allowed_languages
         FROM attempt_answers aa
         JOIN questions q ON q.id = aa.question_id
         WHERE aa.attempt_id = ?
         ORDER BY aa.id`,
        [attemptId]
      );
      rawQs = q as Record<string, unknown>[];
    } catch (queryErr) {
      const msg = queryErr instanceof Error ? queryErr.message : String(queryErr);
      if (msg.includes('Unknown column') && (msg.includes('topic_name') || msg.includes('correct_options'))) {
        return res.status(400).json({
          success: false,
          message: 'Database update required. Run: mysql -u juetquiz -p juetquiz < backend/database/migration-topics-and-multi-mcq.sql',
        });
      }
      if (msg.includes('Unknown column') && msg.includes('image_url')) {
        const [q] = await pool.query(
          `SELECT q.id, q.question_type, q.question_text, q.option_a, q.option_b, q.option_c, q.option_d, q.marks, q.sample_input, q.sample_output, q.allowed_languages
           FROM attempt_answers aa
           JOIN questions q ON q.id = aa.question_id
           WHERE aa.attempt_id = ?
           ORDER BY aa.id`,
          [attemptId]
        );
        rawQs = (q as Record<string, unknown>[]).map((row) => ({ ...row, image_url: null }));
      } else {
        throw queryErr;
      }
    }
    const shuffledQs = rawQs.map((q) => {
      const built = buildQuestionForClient(q);
      if ((q.question_type as string) === 'mcq' && Array.isArray(built.options) && built.options.length === 4) {
        const perm = [0, 1, 2, 3].sort(() => Math.random() - 0.5);
        built.options = perm.map((p) => (built.options as Record<string, unknown>[])[p]);
      }
      return built;
    });
    const [attemptInfo] = await pool.query(
      'SELECT a.started_at, q.duration_minutes FROM quiz_attempts a JOIN quizzes q ON q.id = a.quiz_id WHERE a.id = ?',
      [attemptId]
    );
    const info = (attemptInfo as { started_at: Date; duration_minutes: number }[])[0];
    return res.status(201).json({
      success: true,
      attempt: { id: attemptId, started_at: info.started_at, duration_minutes: info.duration_minutes },
      questions: shuffledQs,
    });
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Failed to start quiz';
    return res.status(500).json({ success: false, message });
  }
});

router.get('/attempts/history', async (req: AuthRequest, res) => {
  try {
    const studentId = await getStudentId(req.user!.userId);
    const [rows] = await pool.query(
      `SELECT a.id, a.quiz_id, a.score, a.submitted_at, a.time_spent_seconds, a.status, q.title, q.total_marks, q.pass_marks, s.name as subject_name
       FROM quiz_attempts a
       JOIN quizzes q ON q.id = a.quiz_id
       JOIN subjects s ON s.id = q.subject_id
       WHERE a.student_id = ? AND a.status = 'submitted'
       ORDER BY a.submitted_at DESC`,
      [studentId]
    );
    return res.json({ success: true, attempts: rows });
  } catch (e) {
    throw e;
  }
});

router.get('/attempts/:id', async (req: AuthRequest, res) => {
  try {
    const attemptId = parseInt(req.params.id, 10);
    const studentId = await getStudentId(req.user!.userId);
    const [attemptRows] = await pool.query(
      'SELECT id, quiz_id, status, started_at FROM quiz_attempts WHERE id = ? AND student_id = ?',
      [attemptId, studentId]
    );
    const attempts = attemptRows as { id: number; quiz_id: number; status: string; started_at: Date }[];
    if (!attempts.length) return res.status(404).json({ success: false, message: 'Attempt not found' });
    const [quizRows] = await pool.query('SELECT duration_minutes FROM quizzes WHERE id = ?', [attempts[0].quiz_id]);
    const duration = (quizRows as { duration_minutes: number }[])[0]?.duration_minutes;
    let raw: Record<string, unknown>[];
    try {
      const [answers] = await pool.query(
        `SELECT aa.question_id, aa.selected_option, aa.selected_options, aa.answer_text, q.question_type, q.topic_name, q.question_text, q.image_url, q.option_a, q.option_b, q.option_c, q.option_d, q.correct_option, q.correct_options, q.marks, q.sample_input, q.sample_output, q.allowed_languages
         FROM attempt_answers aa
         JOIN questions q ON q.id = aa.question_id
         WHERE aa.attempt_id = ?
         ORDER BY aa.id`,
        [attemptId]
      );
      raw = answers as Record<string, unknown>[];
    } catch (queryErr) {
      const msg = queryErr instanceof Error ? queryErr.message : String(queryErr);
      if (msg.includes('Unknown column') && (msg.includes('topic_name') || msg.includes('correct_options') || msg.includes('selected_options'))) {
        return res.status(400).json({
          success: false,
          message: 'Database update required. Run: mysql -u juetquiz -p juetquiz < backend/database/migration-topics-and-multi-mcq.sql',
        });
      }
      if (msg.includes('Unknown column') && msg.includes('image_url')) {
        const [answers] = await pool.query(
          `SELECT aa.question_id, aa.selected_option, aa.answer_text, q.question_type, q.question_text, q.option_a, q.option_b, q.option_c, q.option_d, q.marks, q.sample_input, q.sample_output, q.allowed_languages
           FROM attempt_answers aa
           JOIN questions q ON q.id = aa.question_id
           WHERE aa.attempt_id = ?
           ORDER BY aa.id`,
          [attemptId]
        );
        raw = (answers as Record<string, unknown>[]).map((row) => ({ ...row, image_url: null }));
      } else {
        throw queryErr;
      }
    }
    const questions = raw.map((r) => buildQuestionForClient(r));
    return res.json({
      success: true,
      attempt: { id: attemptId, status: attempts[0].status, started_at: attempts[0].started_at, duration_minutes: duration },
      questions,
    });
  } catch (e) {
    throw e;
  }
});

router.post('/attempts/:id/answer', async (req: AuthRequest, res) => {
  try {
    const attemptId = parseInt(req.params.id, 10);
    const { question_id, selected_option, selected_options, answer_text } = req.body as {
      question_id: number;
      selected_option?: string;
      selected_options?: string[];
      answer_text?: string;
    };
    const studentId = await getStudentId(req.user!.userId);
    const [attemptRows] = await pool.query('SELECT id, status FROM quiz_attempts WHERE id = ? AND student_id = ?', [attemptId, studentId]);
    const attempts = attemptRows as { id: number; status: string }[];
    if (!attempts.length) return res.status(404).json({ success: false, message: 'Attempt not found' });
    if (attempts[0].status !== 'in_progress') return res.status(400).json({ success: false, message: 'Attempt already submitted' });
    if (selected_options !== undefined) {
      if (!Array.isArray(selected_options)) return res.status(400).json({ success: false, message: 'Invalid option list' });
      const normalized = normalizeOptionList(selected_options.map((v) => String(v)));
      await pool.query(
        'UPDATE attempt_answers SET selected_option = ?, selected_options = ?, answer_text = NULL WHERE attempt_id = ? AND question_id = ?',
        [normalized.length === 1 ? normalized[0] : null, toOptionCsv(normalized), attemptId, question_id]
      );
    } else if (selected_option !== undefined) {
      if (!['A', 'B', 'C', 'D'].includes(selected_option)) return res.status(400).json({ success: false, message: 'Invalid option' });
      await pool.query(
        'UPDATE attempt_answers SET selected_option = ?, selected_options = ?, answer_text = NULL WHERE attempt_id = ? AND question_id = ?',
        [selected_option, selected_option, attemptId, question_id]
      );
    } else if (answer_text !== undefined) {
      await pool.query(
        'UPDATE attempt_answers SET answer_text = ?, selected_option = NULL, selected_options = NULL WHERE attempt_id = ? AND question_id = ?',
        [String(answer_text).substring(0, 50000), attemptId, question_id]
      );
    } else {
      return res.status(400).json({ success: false, message: 'Provide selected_option, selected_options, or answer_text' });
    }
    return res.json({ success: true });
  } catch (e) {
    throw e;
  }
});

const VIOLATION_TYPES = ['copy', 'paste', 'fullscreen_exit', 'context_menu', 'tab_switch'] as const;

router.post('/attempts/:id/violation', async (req: AuthRequest, res) => {
  try {
    const attemptId = parseInt(req.params.id, 10);
    const studentId = await getStudentId(req.user!.userId);
    const type = req.body?.type as string;
    if (!VIOLATION_TYPES.includes(type as (typeof VIOLATION_TYPES)[number])) {
      return res.status(400).json({ success: false, message: 'Invalid violation type' });
    }
    const [attemptRows] = await pool.query(
      'SELECT id, unfair_means_flag, violation_events FROM quiz_attempts WHERE id = ? AND student_id = ? AND status = ?',
      [attemptId, studentId, 'in_progress']
    );
    const attempts = attemptRows as { id: number; unfair_means_flag: boolean; violation_events: string | null }[];
    if (!attempts.length) return res.status(404).json({ success: false, message: 'Attempt not found or not in progress' });
    const events: { type: string; at: string }[] = [];
    try {
      const existing = attempts[0].violation_events ? JSON.parse(attempts[0].violation_events) : null;
      if (Array.isArray(existing)) events.push(...existing);
    } catch {
      // ignore invalid JSON
    }
    events.push({ type, at: new Date().toISOString() });
    let setFlag = type !== 'fullscreen_exit' && type !== 'tab_switch';
    if (type === 'fullscreen_exit' || type === 'tab_switch') {
      const exitCount = events.filter((e) => e.type === type).length;
      setFlag = exitCount >= 2;
    }
    const newFlag = attempts[0].unfair_means_flag || setFlag;
    await pool.query(
      'UPDATE quiz_attempts SET unfair_means_flag = ?, violation_events = ? WHERE id = ?',
      [newFlag, JSON.stringify(events), attemptId]
    );
    return res.json({ success: true, unfair_means_flag: newFlag });
  } catch (e) {
    throw e;
  }
});

router.post('/attempts/:id/submit', async (req: AuthRequest, res) => {
  try {
    const attemptId = parseInt(req.params.id, 10);
    const studentId = await getStudentId(req.user!.userId);
    const [attemptRows] = await pool.query(
      'SELECT a.id, a.quiz_id, a.started_at, q.duration_minutes FROM quiz_attempts a JOIN quizzes q ON q.id = a.quiz_id WHERE a.id = ? AND a.student_id = ? AND a.status = ?',
      [attemptId, studentId, 'in_progress']
    );
    const attempts = attemptRows as { id: number; quiz_id: number; started_at: Date; duration_minutes: number }[];
    if (!attempts.length) return res.status(404).json({ success: false, message: 'Attempt not found or already submitted' });
    const started = new Date(attempts[0].started_at).getTime();
    const allowedMs = attempts[0].duration_minutes * 60 * 1000;
    const now = Date.now();
    const timeSpent = Math.floor((now - started) / 1000);
    if (timeSpent > allowedMs / 1000) {
      await pool.query(
        'UPDATE quiz_attempts SET status = ?, submitted_at = NOW(), time_spent_seconds = ? WHERE id = ?',
        ['submitted', Math.min(timeSpent, Math.floor(allowedMs / 1000)), attemptId]
      );
    }
    const [answers] = await pool.query(
      'SELECT aa.question_id, aa.selected_option, aa.selected_options, q.question_type, q.correct_option, q.correct_options, q.marks FROM attempt_answers aa JOIN questions q ON q.id = aa.question_id WHERE aa.attempt_id = ?',
      [attemptId]
    );
    const list = answers as {
      question_id: number;
      selected_option: string | null;
      selected_options: string | null;
      question_type: string;
      correct_option: string | null;
      correct_options: string | null;
      marks: number;
    }[];
    let score = 0;
    for (const row of list) {
      const correctSet = normalizeOptionList(
        parseOptionCsv(row.correct_options).length > 0
          ? parseOptionCsv(row.correct_options)
          : (row.correct_option ? [row.correct_option] : [])
      );
      const selectedSet = normalizeOptionList(
        parseOptionCsv(row.selected_options).length > 0
          ? parseOptionCsv(row.selected_options)
          : (row.selected_option ? [row.selected_option] : [])
      );
      const isMcq = row.question_type === 'mcq' && correctSet.length > 0;
      const isCorrect = isMcq ? equalOptionSets(selectedSet, correctSet) : null;
      if (isCorrect) score += row.marks;
      await pool.query(
        'UPDATE attempt_answers SET is_correct = ? WHERE attempt_id = ? AND question_id = ?',
        [isCorrect, attemptId, row.question_id]
      );
    }
    await pool.query(
      'UPDATE quiz_attempts SET status = ?, submitted_at = NOW(), time_spent_seconds = ?, score = ? WHERE id = ?',
      ['submitted', timeSpent, score, attemptId]
    );
    const [quizRows] = await pool.query('SELECT total_marks, pass_marks FROM quizzes WHERE id = ?', [attempts[0].quiz_id]);
    const quiz = (quizRows as { total_marks: number; pass_marks: number }[])[0];
    const { total_marks, pass_marks } = quiz ?? { total_marks: 0, pass_marks: 0 };
    return res.json({
      success: true,
      score,
      total_marks,
      pass_marks,
      passed: score >= pass_marks,
      time_spent_seconds: timeSpent,
    });
  } catch (e) {
    console.error('Submit attempt error:', e);
    return res.status(500).json({
      success: false,
      message: e instanceof Error ? e.message : 'Submission failed. Please try again.',
    });
  }
});

// Judge0 language IDs (https://ce.judge0.com/) - Piston public API is now whitelist-only
const JUDGE0_LANGUAGE_IDS: Record<string, number> = {
  python: 71,
  py: 71,
  javascript: 63,
  js: 63,
  node: 63,
  cpp: 76,
  c: 75,
  java: 62,
};

router.post('/run-code', async (req: AuthRequest, res) => {
  try {
    const { code, language, stdin } = req.body as { code?: string; language?: string; stdin?: string };
    if (!code || !language) return res.status(400).json({ success: false, message: 'code and language required' });
    const langLower = language.toLowerCase().trim();
    const languageId = JUDGE0_LANGUAGE_IDS[langLower];
    if (languageId == null) {
      return res.status(400).json({
        success: false,
        message: `Unsupported language "${language}". Use one of: python, javascript, cpp, c, java`,
      });
    }
    let response: Response;
    try {
      response = await fetch('https://ce.judge0.com/submissions?base64_encoded=false&wait=true', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          source_code: code,
          language_id: languageId,
          stdin: stdin || '',
        }),
      });
    } catch (fetchErr) {
      console.error('Run-code fetch error:', fetchErr);
      return res.status(502).json({
        success: false,
        message: 'Code execution service is temporarily unreachable. Check your internet connection and try again.',
      });
    }
    const text = await response.text();
    if (!response.ok) {
      console.error('Judge0 API error:', response.status, text?.slice(0, 300));
      return res.status(502).json({
        success: false,
        message: 'Code execution service is temporarily unavailable. Try again in a moment or submit your answer; your code is saved.',
      });
    }
    let data: {
      stdout?: string | null;
      stderr?: string | null;
      compile_output?: string | null;
      message?: string | null;
      status?: { id: number; description?: string };
    };
    try {
      data = JSON.parse(text) as typeof data;
    } catch {
      return res.status(502).json({ success: false, message: 'Invalid response from execution service.' });
    }
    const statusId = data.status?.id ?? 0;
    const accepted = statusId === 3;
    const combinedStderr = [data.stderr, data.compile_output, data.message].filter(Boolean).join('\n') || '';
    return res.json({
      success: true,
      stdout: data.stdout ?? '',
      stderr: combinedStderr || (accepted ? '' : (data.status?.description ?? 'Non-zero exit')),
      code: accepted ? 0 : 1,
    });
  } catch (e) {
    console.error('Run code error:', e);
    return res.status(500).json({ success: false, message: e instanceof Error ? e.message : 'Execution failed' });
  }
});

router.get('/attempts/:id/result', async (req: AuthRequest, res) => {
  try {
    const attemptId = parseInt(req.params.id, 10);
    const studentId = await getStudentId(req.user!.userId);
    const [attemptRows] = await pool.query(
      'SELECT a.id, a.score, a.time_spent_seconds, a.quiz_id FROM quiz_attempts a WHERE a.id = ? AND a.student_id = ? AND a.status = ?',
      [attemptId, studentId, 'submitted']
    );
    const attempts = attemptRows as { id: number; score: number; time_spent_seconds: number; quiz_id: number }[];
    if (!attempts.length) return res.status(404).json({ success: false, message: 'Result not found' });
    const [quizRows] = await pool.query('SELECT title, total_marks, pass_marks FROM quizzes WHERE id = ?', [attempts[0].quiz_id]);
    const quiz = (quizRows as { title: string; total_marks: number; pass_marks: number }[])[0];
    const [answers] = await pool.query(
      `SELECT q.question_text, aa.selected_option, aa.is_correct, q.marks
       FROM attempt_answers aa
       JOIN questions q ON q.id = aa.question_id
       WHERE aa.attempt_id = ?`,
      [attemptId]
    );
    return res.json({
      success: true,
      attempt: { id: attemptId, score: attempts[0].score, time_spent_seconds: attempts[0].time_spent_seconds },
      quiz: { title: quiz.title, total_marks: quiz.total_marks, pass_marks: quiz.pass_marks },
      passed: attempts[0].score >= quiz.pass_marks,
      answers: answers,
    });
  } catch (e) {
    throw e;
  }
});

router.get('/dashboard', async (req: AuthRequest, res) => {
  try {
    const studentId = await getStudentId(req.user!.userId);
    const [available] = await pool.query(
      'SELECT COUNT(*) as c FROM quizzes WHERE is_published = TRUE'
    );
    const [attempts] = await pool.query(
      'SELECT COUNT(*) as c FROM quiz_attempts WHERE student_id = ? AND status = ?',
      [studentId, 'submitted']
    );
    const [avg] = await pool.query(
      'SELECT COALESCE(AVG(score), 0) as avg FROM quiz_attempts WHERE student_id = ? AND status = ?',
      [studentId, 'submitted']
    );
    const [recent] = await pool.query(
      `SELECT a.id, a.score, a.submitted_at, q.title, s.name as subject_name
       FROM quiz_attempts a
       JOIN quizzes q ON q.id = a.quiz_id
       JOIN subjects s ON s.id = q.subject_id
       WHERE a.student_id = ? AND a.status = 'submitted'
       ORDER BY a.submitted_at DESC LIMIT 5`,
      [studentId]
    );

    let latestNotAttempted: Record<string, unknown>[] = [];
    if (studentId != null) {
      const [studentRows] = await pool.query(
        'SELECT id, year, semester, batch FROM students WHERE user_id = ?',
        [req.user!.userId]
      );
      const students = studentRows as { id: number; year: number; semester: number; batch: string }[];
      if (students.length > 0) {
        const student = students[0];
        const [notAttemptedRows] = await pool.query(
          `SELECT q.id, q.subject_id, q.title, q.total_marks, q.duration_minutes, q.pass_marks, q.questions_count, q.created_at,
                  q.target_batches, q.target_years, q.target_semesters,
                  s.name as subject_name, f.name as faculty_name
           FROM quizzes q
           JOIN subjects s ON s.id = q.subject_id
           LEFT JOIN faculties f ON f.user_id = q.created_by
           WHERE q.is_published = TRUE
           AND NOT EXISTS (SELECT 1 FROM quiz_attempts a WHERE a.quiz_id = q.id AND a.student_id = ? AND a.status = 'submitted')
           ORDER BY q.created_at DESC
           LIMIT 20`,
          [studentId]
        );
        const allNotAttempted = notAttemptedRows as Record<string, unknown>[];
        const targetBatches = (q: Record<string, unknown>) => (q.target_batches as string) ?? '*';
        const targetYears = (q: Record<string, unknown>) => (q.target_years as string) ?? '*';
        const targetSemesters = (q: Record<string, unknown>) => (q.target_semesters as string) ?? '*';
        const filtered = allNotAttempted.filter((q) =>
          studentMatchesQuizTarget(student.year, student.semester, student.batch, targetYears(q), targetSemesters(q), targetBatches(q))
        );
        latestNotAttempted = filtered.slice(0, 5).map((q) => {
          const { target_batches: _tb, target_years: _ty, target_semesters: _ts, ...rest } = q;
          return rest;
        });
      }
    }

    return res.json({
      success: true,
      stats: {
        available_quizzes: (available as { c: number }[])[0].c,
        attempts_count: (attempts as { c: number }[])[0].c,
        average_score: (avg as { avg: number }[])[0].avg,
      },
      recent_attempts: recent,
      latest_not_attempted_quizzes: latestNotAttempted,
    });
  } catch (e) {
    throw e;
  }
});

export default router;
