import { Router } from 'express';
import bcrypt from 'bcrypt';
import pool from '../config/db';
import { authMiddleware, requireRole, AuthRequest } from '../middleware/auth';
import { z } from 'zod';

const router = Router();
router.use(authMiddleware);
router.use(requireRole('admin'));

router.get('/pending-users', async (_req, res) => {
  try {
    const [students] = await pool.query(
      `SELECT u.id as user_id, u.email, u.created_at, u.rejected_at, s.enrollment_no, s.name, s.phone, s.year, s.semester, s.batch
       FROM users u
       JOIN students s ON s.user_id = u.id
       WHERE u.login_type = 'student' AND u.is_verified = FALSE AND u.deleted_at IS NULL
       ORDER BY u.rejected_at IS NOT NULL, u.created_at DESC`
    );
    const [faculties] = await pool.query(
      `SELECT u.id as user_id, u.email, u.created_at, u.rejected_at, f.enrollment_no, f.name, f.phone
       FROM users u
       JOIN faculties f ON f.user_id = u.id
       WHERE u.login_type = 'faculty' AND u.is_verified = FALSE AND u.deleted_at IS NULL
       ORDER BY u.rejected_at IS NOT NULL, u.created_at DESC`
    );
    return res.json({
      success: true,
      pendingStudents: students,
      pendingFaculties: faculties,
    });
  } catch (e) {
    console.error('Admin pending-users error:', e);
    return res.status(500).json({
      success: false,
      message: e instanceof Error ? e.message : 'Failed to load pending users',
    });
  }
});

router.post('/verify-user', async (req, res) => {
  try {
    const { userId, approved } = req.body;
    if (typeof userId !== 'number' && typeof userId !== 'string') {
      return res.status(400).json({ success: false, message: 'userId required' });
    }
    const id = typeof userId === 'string' ? parseInt(userId, 10) : userId;
    if (isNaN(id)) return res.status(400).json({ success: false, message: 'Invalid userId' });
    const [rows] = await pool.query('SELECT id, login_type FROM users WHERE id = ?', [id]);
    const users = rows as { id: number; login_type: string }[];
    if (!users.length) return res.status(404).json({ success: false, message: 'User not found' });
    const u = users[0];
    if (u.login_type === 'admin') {
      return res.status(400).json({ success: false, message: 'Cannot verify admin' });
    }
    await pool.query(
      'UPDATE users SET is_verified = ?, rejected_at = ? WHERE id = ?',
      [!!approved, approved ? null : new Date(), id]
    );
    return res.json({ success: true, message: approved ? 'User verified' : 'User rejected' });
  } catch (e) {
    throw e;
  }
});

router.post('/verify-users', async (req, res) => {
  try {
    const { userIds, approved } = req.body as { userIds?: number[]; approved?: boolean };
    if (!Array.isArray(userIds) || userIds.length === 0 || typeof approved !== 'boolean') {
      return res.status(400).json({ success: false, message: 'userIds array and approved boolean required' });
    }
    const ids = userIds.map((x) => (typeof x === 'string' ? parseInt(x, 10) : x)).filter((x) => !isNaN(x));
    if (ids.length === 0) return res.status(400).json({ success: false, message: 'No valid userIds' });
    const [rows] = await pool.query(
      'SELECT id FROM users WHERE id IN (?) AND login_type != ?',
      [ids, 'admin']
    );
    const allowed = (rows as { id: number }[]).map((r) => r.id);
    if (allowed.length === 0) return res.json({ success: true, message: 'No users to update', updated: 0 });
    await pool.query(
      'UPDATE users SET is_verified = ?, rejected_at = ? WHERE id IN (?)',
      [!!approved, approved ? null : new Date(), allowed]
    );
    return res.json({ success: true, message: approved ? 'Users approved' : 'Users rejected', updated: allowed.length });
  } catch (e) {
    throw e;
  }
});

router.get('/verified-users', async (_req, res) => {
  try {
    const [students] = await pool.query(
      `SELECT u.id as user_id, u.email, u.created_at, s.id as student_id, s.enrollment_no, s.name, s.phone, s.year, s.semester, s.batch
       FROM users u
       JOIN students s ON s.user_id = u.id
       WHERE u.login_type = 'student' AND u.is_verified = TRUE AND u.deleted_at IS NULL
       ORDER BY s.name`
    );
    const [faculties] = await pool.query(
      `SELECT u.id as user_id, u.email, u.created_at, f.id as faculty_id, f.enrollment_no, f.name, f.phone
       FROM users u
       JOIN faculties f ON f.user_id = u.id
       WHERE u.login_type = 'faculty' AND u.is_verified = TRUE AND u.deleted_at IS NULL
       ORDER BY f.name`
    );
    return res.json({
      success: true,
      students,
      faculties,
    });
  } catch (e) {
    throw e;
  }
});

const BATCHES = ['B1', 'B2', 'B3', 'B4', 'B5', 'B6', 'B7', 'B8', 'B9', 'B10', 'B11', 'B12'] as const;
const updateStudentSchema = z.object({ name: z.string().min(1), year: z.number().int().min(1).max(6), semester: z.number().int().min(1).max(12), batch: z.enum(BATCHES), phone: z.string().min(10) });
const updateFacultySchema = z.object({ name: z.string().min(1), phone: z.string().min(10) });
const createStudentSchema = z.object({
  email: z.string().email().refine((e) => e.endsWith('@juetguna.in'), 'Email must be @juetguna.in'),
  password: z.string().min(8),
  enrollment_no: z.string().min(1),
  name: z.string().min(1),
  year: z.number().int().min(1).max(6),
  semester: z.number().int().min(1).max(12),
  batch: z.enum(BATCHES),
  phone: z.string().min(10),
});
const createFacultySchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
  enrollment_no: z.string().min(1),
  name: z.string().min(1),
  phone: z.string().min(10),
});

router.patch('/students/:userId', async (req, res) => {
  try {
    const userId = parseInt(req.params.userId, 10);
    if (isNaN(userId)) return res.status(400).json({ success: false, message: 'Invalid userId' });
    const body = updateStudentSchema.parse(req.body);
    const [rows] = await pool.query('SELECT id FROM students WHERE user_id = ?', [userId]);
    const students = rows as { id: number }[];
    if (!students.length) return res.status(404).json({ success: false, message: 'Student not found' });
    await pool.query(
      'UPDATE students SET name = ?, year = ?, semester = ?, batch = ?, phone = ? WHERE user_id = ?',
      [body.name, body.year, body.semester, body.batch, body.phone, userId]
    );
    return res.json({ success: true });
  } catch (e) {
    if (e instanceof z.ZodError) return res.status(400).json({ success: false, message: e.errors.map((x) => x.message).join('; ') });
    throw e;
  }
});

router.patch('/faculties/:userId', async (req, res) => {
  try {
    const userId = parseInt(req.params.userId, 10);
    if (isNaN(userId)) return res.status(400).json({ success: false, message: 'Invalid userId' });
    const body = updateFacultySchema.parse(req.body);
    const [rows] = await pool.query('SELECT id FROM faculties WHERE user_id = ?', [userId]);
    const faculties = rows as { id: number }[];
    if (!faculties.length) return res.status(404).json({ success: false, message: 'Faculty not found' });
    await pool.query('UPDATE faculties SET name = ?, phone = ? WHERE user_id = ?', [body.name, body.phone, userId]);
    return res.json({ success: true });
  } catch (e) {
    if (e instanceof z.ZodError) return res.status(400).json({ success: false, message: e.errors.map((x) => x.message).join('; ') });
    throw e;
  }
});

router.delete('/students/:userId', async (req, res) => {
  try {
    const userId = parseInt(req.params.userId, 10);
    if (isNaN(userId)) return res.status(400).json({ success: false, message: 'Invalid userId' });
    const [rows] = await pool.query('SELECT id, login_type FROM users WHERE id = ?', [userId]);
    const users = rows as { id: number; login_type: string }[];
    if (!users.length || users[0].login_type !== 'student') return res.status(404).json({ success: false, message: 'Student not found' });
    // Delete all quiz attempts (and answers via ON DELETE CASCADE) for this student
    const [studentRows] = await pool.query('SELECT id FROM students WHERE user_id = ?', [userId]);
    const stu = studentRows as { id: number }[];
    if (stu.length > 0) {
      await pool.query('DELETE FROM quiz_attempts WHERE student_id = ?', [stu[0].id]);
    }
    // Soft delete the user account so it can be listed in deleted-users
    // and optionally reactivated later.
    await pool.query('UPDATE users SET deleted_at = NOW(), is_verified = FALSE WHERE id = ?', [userId]);
    return res.json({ success: true });
  } catch (e) {
    throw e;
  }
});

router.delete('/faculties/:userId', async (req, res) => {
  try {
    const userId = parseInt(req.params.userId, 10);
    if (isNaN(userId)) return res.status(400).json({ success: false, message: 'Invalid userId' });
    const [rows] = await pool.query('SELECT id, login_type FROM users WHERE id = ?', [userId]);
    const users = rows as { id: number; login_type: string }[];
    if (!users.length || users[0].login_type !== 'faculty') return res.status(404).json({ success: false, message: 'Faculty not found' });
    // Soft delete faculty user. Their subjects/questions/quizzes remain, but
    // the account moves out of verified lists and into deleted-users.
    await pool.query('UPDATE users SET deleted_at = NOW(), is_verified = FALSE WHERE id = ?', [userId]);
    return res.json({ success: true });
  } catch (e) {
    throw e;
  }
});

router.get('/deleted-users', async (_req, res) => {
  try {
    const [students] = await pool.query(
      `SELECT u.id as user_id, u.email, u.login_type, u.deleted_at,
              s.enrollment_no, s.name, s.phone, s.year, s.semester, s.batch
       FROM users u
       LEFT JOIN students s ON s.user_id = u.id
       WHERE u.deleted_at IS NOT NULL AND u.login_type = 'student'
       ORDER BY u.deleted_at DESC`
    );
    const [faculties] = await pool.query(
      `SELECT u.id as user_id, u.email, u.login_type, u.deleted_at,
              f.enrollment_no, f.name, f.phone
       FROM users u
       LEFT JOIN faculties f ON f.user_id = u.id
       WHERE u.deleted_at IS NOT NULL AND u.login_type = 'faculty'
       ORDER BY u.deleted_at DESC`
    );
    return res.json({
      success: true,
      deletedStudents: students,
      deletedFaculties: faculties,
    });
  } catch (e) {
    console.error('Admin deleted-users error:', e);
    return res.status(500).json({
      success: false,
      message: e instanceof Error ? e.message : 'Failed to load deleted users',
    });
  }
});

router.post('/reactivate-user', async (req: AuthRequest, res) => {
  try {
    const { userId } = req.body as { userId?: number | string };
    if (typeof userId !== 'number' && typeof userId !== 'string') {
      return res.status(400).json({ success: false, message: 'userId required' });
    }
    const id = typeof userId === 'string' ? parseInt(userId, 10) : userId;
    if (isNaN(id)) return res.status(400).json({ success: false, message: 'Invalid userId' });
    const [rows] = await pool.query('SELECT id, login_type, deleted_at FROM users WHERE id = ?', [id]);
    const users = rows as { id: number; login_type: string; deleted_at: Date | null }[];
    if (!users.length || users[0].deleted_at == null) {
      return res.status(404).json({ success: false, message: 'Deleted user not found' });
    }
    if (users[0].login_type === 'admin') {
      return res.status(400).json({ success: false, message: 'Cannot reactivate admin via this endpoint' });
    }
    await pool.query(
      'UPDATE users SET deleted_at = NULL, rejected_at = NULL, is_verified = FALSE WHERE id = ?',
      [id]
    );
    return res.json({ success: true, message: 'User reactivated. Please verify from the pending users list.' });
  } catch (e) {
    console.error('Admin reactivate-user error:', e);
    return res.status(500).json({
      success: false,
      message: e instanceof Error ? e.message : 'Failed to reactivate user',
    });
  }
});

router.post('/students', async (req, res) => {
  try {
    const data = createStudentSchema.parse(req.body);
    const [existing] = await pool.query('SELECT id FROM users WHERE email = ?', [data.email]);
    if (Array.isArray(existing) && (existing as { id: number }[]).length > 0) return res.status(400).json({ success: false, message: 'Email already registered' });
    const [existingEnroll] = await pool.query('SELECT id FROM students WHERE enrollment_no = ?', [data.enrollment_no]);
    if (Array.isArray(existingEnroll) && (existingEnroll as { id: number }[]).length > 0) return res.status(400).json({ success: false, message: 'Enrollment already registered' });
    const hash = await bcrypt.hash(data.password, 12);
    const [ins] = await pool.query('INSERT INTO users (email, password_hash, login_type, is_verified) VALUES (?, ?, ?, TRUE)', [data.email, hash, 'student']);
    const userId = (ins as { insertId: number }).insertId;
    await pool.query(
      'INSERT INTO students (user_id, enrollment_no, name, year, semester, batch, phone) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [userId, data.enrollment_no, data.name, data.year, data.semester, data.batch, data.phone]
    );
    return res.status(201).json({ success: true, user_id: userId });
  } catch (e) {
    if (e instanceof z.ZodError) return res.status(400).json({ success: false, message: e.errors.map((x) => x.message).join('; ') });
    throw e;
  }
});

router.post('/faculties', async (req, res) => {
  try {
    const data = createFacultySchema.parse(req.body);
    const [existing] = await pool.query('SELECT id FROM users WHERE email = ?', [data.email]);
    if (Array.isArray(existing) && (existing as { id: number }[]).length > 0) return res.status(400).json({ success: false, message: 'Email already registered' });
    const [existingEnroll] = await pool.query('SELECT id FROM faculties WHERE enrollment_no = ?', [data.enrollment_no]);
    if (Array.isArray(existingEnroll) && (existingEnroll as { id: number }[]).length > 0) return res.status(400).json({ success: false, message: 'Enrollment already registered' });
    const hash = await bcrypt.hash(data.password, 12);
    const [ins] = await pool.query('INSERT INTO users (email, password_hash, login_type, is_verified) VALUES (?, ?, ?, TRUE)', [data.email, hash, 'faculty']);
    const userId = (ins as { insertId: number }).insertId;
    await pool.query('INSERT INTO faculties (user_id, enrollment_no, name, phone) VALUES (?, ?, ?, ?)', [userId, data.enrollment_no, data.name, data.phone]);
    return res.status(201).json({ success: true, user_id: userId });
  } catch (e) {
    if (e instanceof z.ZodError) return res.status(400).json({ success: false, message: e.errors.map((x) => x.message).join('; ') });
    throw e;
  }
});

router.get('/stats', async (_req, res) => {
  try {
    const [rowsS] = await pool.query('SELECT COUNT(*) as c FROM students');
    const [rowsF] = await pool.query('SELECT COUNT(*) as c FROM faculties');
    const [rowsQ] = await pool.query('SELECT COUNT(*) as c FROM quizzes');
    const [rowsA] = await pool.query('SELECT COUNT(*) as c FROM quiz_attempts');
    const s = (rowsS as { c: number }[])[0];
    const f = (rowsF as { c: number }[])[0];
    const q = (rowsQ as { c: number }[])[0];
    const a = (rowsA as { c: number }[])[0];
    return res.json({
      success: true,
      stats: {
        students: s?.c ?? 0,
        faculties: f?.c ?? 0,
        quizzes: q?.c ?? 0,
        attempts: a?.c ?? 0,
      },
    });
  } catch (e) {
    throw e;
  }
});

export default router;
