import { Router, Response } from 'express';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import pool from '../config/db';
import { JWT_SECRET, JWT_EXPIRES_IN, FRONTEND_URL } from '../config/env';
import { authMiddleware, AuthRequest, JwtPayload } from '../middleware/auth';
import { z } from 'zod';

const router = Router();

const BATCHES = ['B1', 'B2', 'B3', 'B4', 'B5', 'B6', 'B7', 'B8', 'B9', 'B10', 'B11', 'B12'] as const;
const studentRegisterSchema = z.object({
  login_type: z.literal('student'),
  email: z.string().email().refine((e) => e.endsWith('@juetguna.in'), 'Email must be JUET GSuite (@juetguna.in)'),
  password: z.string().min(8),
  confirm_password: z.string(),
  enrollment_no: z.string().min(1),
  name: z.string().min(1),
  year: z.number().int().min(1).max(6),
  semester: z.number().int().min(1).max(12),
  batch: z.enum(BATCHES),
  phone: z.string().min(10),
}).refine((d) => d.password === d.confirm_password, { message: 'Passwords do not match', path: ['confirm_password'] });

const facultyRegisterSchema = z.object({
  login_type: z.literal('faculty'),
  email: z.string().email(),
  password: z.string().min(8),
  confirm_password: z.string(),
  enrollment_no: z.string().min(1),
  name: z.string().min(1),
  phone: z.string().min(10),
}).refine((d) => d.password === d.confirm_password, { message: 'Passwords do not match', path: ['confirm_password'] });

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string(),
  login_type: z.enum(['student', 'faculty', 'admin']),
});

const changePasswordSchema = z.object({
  current_password: z.string(),
  new_password: z.string().min(8),
  confirm_password: z.string(),
}).refine((d) => d.new_password === d.confirm_password, { message: 'Passwords do not match', path: ['confirm_password'] });

function setTokenCookie(res: Response, payload: JwtPayload) {
  const token = jwt.sign(payload, JWT_SECRET, { expiresIn: 7 * 24 * 60 * 60 });
  res.cookie('token', token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: '/',
  });
}

router.post('/register', async (req, res) => {
  try {
    const raw = req.body;
    if (raw.login_type === 'student') {
      const data = studentRegisterSchema.parse(raw);
      const [existingRows] = await pool.query('SELECT id, deleted_at, login_type FROM users WHERE email = ?', [data.email]);
      const existing = existingRows as { id: number; deleted_at: Date | null; login_type: string }[];
      if (existing.length > 0) {
        const ex = existing[0];
        if (ex.deleted_at == null) {
          return res.status(400).json({ success: false, message: 'Email already registered' });
        }
        if (ex.login_type !== 'student') {
          return res.status(400).json({ success: false, message: 'Email was previously used for a different account type. Please use a different email.' });
        }
        const [enrollCheck] = await pool.query(
          'SELECT user_id FROM students s JOIN users u ON u.id = s.user_id WHERE s.enrollment_no = ? AND u.deleted_at IS NULL',
          [data.enrollment_no]
        );
        const enrollTaken = enrollCheck as { user_id: number }[];
        if (enrollTaken.length > 0 && enrollTaken[0].user_id !== ex.id) {
          return res.status(400).json({ success: false, message: 'Enrollment number already registered' });
        }
        const hash = await bcrypt.hash(data.password, 12);
        await pool.query(
          'UPDATE users SET deleted_at = NULL, password_hash = ?, rejected_at = NULL, is_verified = FALSE WHERE id = ?',
          [hash, ex.id]
        );
        const [studentRows] = await pool.query('SELECT id FROM students WHERE user_id = ?', [ex.id]);
        if (Array.isArray(studentRows) && studentRows.length > 0) {
          await pool.query(
            'UPDATE students SET enrollment_no = ?, name = ?, year = ?, semester = ?, batch = ?, phone = ? WHERE user_id = ?',
            [data.enrollment_no, data.name, data.year, data.semester, data.batch, data.phone, ex.id]
          );
        } else {
          await pool.query(
            'INSERT INTO students (user_id, enrollment_no, name, year, semester, batch, phone) VALUES (?, ?, ?, ?, ?, ?, ?)',
            [ex.id, data.enrollment_no, data.name, data.year, data.semester, data.batch, data.phone]
          );
        }
        return res.status(201).json({ success: true, message: 'Registration successful. Please wait for admin verification.' });
      }
      const [existingEnroll] = await pool.query(
        'SELECT s.id FROM students s JOIN users u ON u.id = s.user_id WHERE s.enrollment_no = ? AND u.deleted_at IS NULL',
        [data.enrollment_no]
      );
      if (Array.isArray(existingEnroll) && existingEnroll.length > 0) {
        return res.status(400).json({ success: false, message: 'Enrollment number already registered' });
      }
      const hash = await bcrypt.hash(data.password, 12);
      const [insertUser] = await pool.query(
        'INSERT INTO users (email, password_hash, login_type, is_verified) VALUES (?, ?, ?, FALSE)',
        [data.email, hash, 'student']
      );
      const userId = (insertUser as { insertId: number }).insertId;
      await pool.query(
        'INSERT INTO students (user_id, enrollment_no, name, year, semester, batch, phone) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [userId, data.enrollment_no, data.name, data.year, data.semester, data.batch, data.phone]
      );
      return res.status(201).json({ success: true, message: 'Registration successful. Please wait for admin verification.' });
    }
    if (raw.login_type === 'faculty') {
      const data = facultyRegisterSchema.parse(raw);
      const [existingRows] = await pool.query('SELECT id, deleted_at, login_type FROM users WHERE email = ?', [data.email]);
      const existing = existingRows as { id: number; deleted_at: Date | null; login_type: string }[];
      if (existing.length > 0) {
        const ex = existing[0];
        if (ex.deleted_at == null) {
          return res.status(400).json({ success: false, message: 'Email already registered' });
        }
        if (ex.login_type !== 'faculty') {
          return res.status(400).json({ success: false, message: 'Email was previously used for a different account type. Please use a different email.' });
        }
        const [enrollCheck] = await pool.query(
          'SELECT user_id FROM faculties f JOIN users u ON u.id = f.user_id WHERE f.enrollment_no = ? AND u.deleted_at IS NULL',
          [data.enrollment_no]
        );
        const enrollTaken = enrollCheck as { user_id: number }[];
        if (enrollTaken.length > 0 && enrollTaken[0].user_id !== ex.id) {
          return res.status(400).json({ success: false, message: 'Enrollment number already registered' });
        }
        const hash = await bcrypt.hash(data.password, 12);
        await pool.query(
          'UPDATE users SET deleted_at = NULL, password_hash = ?, rejected_at = NULL, is_verified = FALSE WHERE id = ?',
          [hash, ex.id]
        );
        const [facultyRows] = await pool.query('SELECT id FROM faculties WHERE user_id = ?', [ex.id]);
        if (Array.isArray(facultyRows) && facultyRows.length > 0) {
          await pool.query(
            'UPDATE faculties SET enrollment_no = ?, name = ?, phone = ? WHERE user_id = ?',
            [data.enrollment_no, data.name, data.phone, ex.id]
          );
        } else {
          await pool.query(
            'INSERT INTO faculties (user_id, enrollment_no, name, phone) VALUES (?, ?, ?, ?)',
            [ex.id, data.enrollment_no, data.name, data.phone]
          );
        }
        return res.status(201).json({ success: true, message: 'Registration successful. Please wait for admin verification.' });
      }
      const [existingEnroll] = await pool.query(
        'SELECT f.id FROM faculties f JOIN users u ON u.id = f.user_id WHERE f.enrollment_no = ? AND u.deleted_at IS NULL',
        [data.enrollment_no]
      );
      if (Array.isArray(existingEnroll) && existingEnroll.length > 0) {
        return res.status(400).json({ success: false, message: 'Enrollment number already registered' });
      }
      const hash = await bcrypt.hash(data.password, 12);
      const [insertUser] = await pool.query(
        'INSERT INTO users (email, password_hash, login_type, is_verified) VALUES (?, ?, ?, FALSE)',
        [data.email, hash, 'faculty']
      );
      const userId = (insertUser as { insertId: number }).insertId;
      await pool.query(
        'INSERT INTO faculties (user_id, enrollment_no, name, phone) VALUES (?, ?, ?, ?)',
        [userId, data.enrollment_no, data.name, data.phone]
      );
      return res.status(201).json({ success: true, message: 'Registration successful. Please wait for admin verification.' });
    }
    return res.status(400).json({ success: false, message: 'Invalid login type for registration' });
  } catch (e) {
    if (e instanceof z.ZodError) {
      const msg = e.errors.map((x) => x.message).join('; ');
      return res.status(400).json({ success: false, message: msg });
    }
    throw e;
  }
});

router.post('/login', async (req, res) => {
  try {
    const data = loginSchema.parse(req.body);
    const [rows] = await pool.query(
      'SELECT id, email, password_hash, login_type, is_verified FROM users WHERE email = ? AND login_type = ? AND deleted_at IS NULL',
      [data.email, data.login_type]
    );
    const users = rows as { id: number; email: string; password_hash: string; login_type: string; is_verified: boolean }[];
    if (!users.length) {
      return res.status(401).json({ success: false, message: 'Invalid email or login type' });
    }
    const user = users[0];
    const match = await bcrypt.compare(data.password, user.password_hash);
    if (!match) {
      return res.status(401).json({ success: false, message: 'Invalid password' });
    }
    if (user.login_type !== 'admin' && !user.is_verified) {
      return res.status(403).json({ success: false, message: 'Account pending verification by admin' });
    }
    const payload: JwtPayload = { userId: user.id, email: user.email, loginType: user.login_type as JwtPayload['loginType'] };
    setTokenCookie(res, payload);
    return res.json({
      success: true,
      user: { id: user.id, email: user.email, loginType: user.login_type },
    });
  } catch (e) {
    if (e instanceof z.ZodError) {
      return res.status(400).json({ success: false, message: 'Invalid input' });
    }
    throw e;
  }
});

router.post('/logout', (req, res) => {
  try {
    res.clearCookie('token', { path: '/', httpOnly: true });
    return res.json({ success: true });
  } catch (e) {
    console.error('Logout clearCookie error:', e);
    return res.status(500).json({ success: false, message: 'Logout failed' });
  }
});

router.get('/me', authMiddleware, async (req: AuthRequest, res) => {
  try {
    const user = req.user!;
    const [rows] = await pool.query(
      'SELECT id, email, login_type, is_verified FROM users WHERE id = ? AND deleted_at IS NULL',
      [user.userId]
    );
    const users = rows as { id: number; email: string; login_type: string; is_verified: boolean }[];
    if (!users.length) return res.status(401).json({ success: false, message: 'Account has been deactivated' });
    const u = users[0];
    let profile: Record<string, unknown> = { id: u.id, email: u.email, loginType: u.login_type };
    if (u.login_type === 'student') {
      const [s] = await pool.query('SELECT enrollment_no, name, year, semester, batch, phone FROM students WHERE user_id = ?', [user.userId]);
      profile = { ...profile, ...(s as Record<string, unknown>[])[0] };
    } else if (u.login_type === 'faculty') {
      const [f] = await pool.query('SELECT enrollment_no, name, phone FROM faculties WHERE user_id = ?', [user.userId]);
      profile = { ...profile, ...(f as Record<string, unknown>[])[0] };
    }
    return res.json({ success: true, user: profile });
  } catch (e) {
    throw e;
  }
});

router.patch('/password', authMiddleware, async (req: AuthRequest, res) => {
  try {
    const data = changePasswordSchema.parse(req.body);
    const [rows] = await pool.query('SELECT password_hash FROM users WHERE id = ? AND deleted_at IS NULL', [req.user!.userId]);
    const users = rows as { password_hash: string }[];
    if (!users.length) return res.status(401).json({ success: false, message: 'Account has been deactivated' });
    const match = await bcrypt.compare(data.current_password, users[0].password_hash);
    if (!match) return res.status(400).json({ success: false, message: 'Current password is incorrect' });
    const hash = await bcrypt.hash(data.new_password, 12);
    await pool.query('UPDATE users SET password_hash = ? WHERE id = ?', [hash, req.user!.userId]);
    return res.json({ success: true, message: 'Password updated' });
  } catch (e) {
    if (e instanceof z.ZodError) {
      return res.status(400).json({ success: false, message: e.errors.map((x) => x.message).join('; ') });
    }
    throw e;
  }
});

export default router;
