import 'dotenv/config';
import path from 'path';
import fs from 'fs/promises';
import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import { FRONTEND_URL } from './config/env';
import authRoutes from './routes/auth';
import adminRoutes from './routes/admin';
import facultyRoutes from './routes/faculty';
import studentRoutes from './routes/student';

const app = express();
const PORT = process.env.PORT || 4000;

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin) return callback(null, true);
      if (origin === FRONTEND_URL) return callback(null, true);
      if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)) {
        return callback(null, true);
      }
      return callback(new Error('Not allowed by CORS'));
    },
    credentials: true,
  })
);
app.use(express.json());
app.use(cookieParser());

// Serve uploaded question images (public read)
app.use('/uploads', express.static(path.join(process.cwd(), 'uploads')));

// General API: allow high traffic per IP (e.g. lab with 200+ students). 15k per 15 min ≈ 1000/min.
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: parseInt(process.env.RATE_LIMIT_MAX_PER_IP || '15000', 10),
  message: { success: false, message: 'Too many requests. Please try again later.' },
  standardHeaders: true,
  legacyHeaders: false,
});
app.use(apiLimiter);
// Stricter limit for login only (brute-force protection). 500 per 15 min per IP allows lab logins.
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: parseInt(process.env.RATE_LIMIT_AUTH_MAX || '500', 10),
  message: { success: false, message: 'Too many login attempts. Try again later.' },
  standardHeaders: true,
  legacyHeaders: false,
});
app.use('/auth/login', authLimiter);
app.use('/auth/register', authLimiter);

app.use('/auth', authRoutes);
app.use('/admin', adminRoutes);
app.use('/faculty', facultyRoutes);
app.use('/student', studentRoutes);

app.get('/health', (_req, res) => res.json({ ok: true }));

process.on('unhandledRejection', (reason, promise) => {
  console.error('Unhandled Rejection at:', promise, 'reason:', reason);
});
process.on('uncaughtException', (err) => {
  console.error('Uncaught Exception:', err);
});

fs.mkdir('uploads', { recursive: true }).catch(() => {});

app.listen(PORT, () => {
  console.log(`Backend running on http://localhost:${PORT}`);
});
