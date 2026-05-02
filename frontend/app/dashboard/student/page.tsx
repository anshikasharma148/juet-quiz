'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Oswald } from 'next/font/google';
import { api } from '@/lib/api';
import { motion } from 'framer-motion';
import { useAuth } from '@/contexts/AuthContext';

const oswald = Oswald({ weight: '700', subsets: ['latin'] });

interface QuizSummary {
  id: number;
  title: string;
  subject_name: string;
  faculty_name?: string | null;
  total_marks: number;
  duration_minutes: number;
  pass_marks: number;
  questions_count: number;
  created_at?: string;
}

interface DashboardData {
  stats: { available_quizzes: number; attempts_count: number; average_score: number };
  recent_attempts: { id: number; score: number; submitted_at: string; title: string; subject_name: string }[];
  latest_not_attempted_quizzes?: QuizSummary[];
}

const container = {
  hidden: { opacity: 0 },
  show: {
    opacity: 1,
    transition: { staggerChildren: 0.06 },
  },
};

const item = {
  hidden: { opacity: 0, y: 10 },
  show: { opacity: 1, y: 0 },
};

export default function StudentDashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [startError, setStartError] = useState<string | null>(null);
  const [startingId, setStartingId] = useState<number | null>(null);
  const { user } = useAuth();
  const router = useRouter();

  useEffect(() => {
    api<DashboardData>('/student/dashboard')
      .then((d) => setData(d as DashboardData))
      .catch(() => setData(null))
      .finally(() => setLoading(false));
  }, []);

  const handleStartQuiz = async (quizId: number) => {
    setStartError(null);
    setStartingId(quizId);
    try {
      const d = await api<{ attempt?: { id: number } }>(`/student/quizzes/${quizId}/start`, { method: 'POST' });
      const attemptId = d.attempt?.id;
      if (attemptId != null) {
        router.push(`/dashboard/student/attempt/${attemptId}`);
        return;
      }
      setStartError('Could not start quiz. Please try again.');
    } catch (err) {
      setStartError(err instanceof Error ? err.message : 'Failed to start quiz');
    } finally {
      setStartingId(null);
    }
  };

  if (loading) {
    return (
      <div className="space-y-8">
        <div className="h-10 w-64 bg-gray-200/80 rounded-xl animate-pulse" />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-36 bg-gray-200/80 rounded-2xl animate-pulse" />
          ))}
        </div>
        <div className="h-48 bg-gray-200/80 rounded-2xl animate-pulse" />
      </div>
    );
  }

  const stats = data?.stats ?? { available_quizzes: 0, attempts_count: 0, average_score: 0 };
  const recent = data?.recent_attempts ?? [];
  const latestNotAttempted = data?.latest_not_attempted_quizzes ?? [];
  const name = user?.loginType === 'student' ? (user.name || user.email) : 'Student';

  const statCards = [
    {
      href: '/dashboard/student/quizzes',
      label: 'Available Quizzes',
      value: stats.available_quizzes,
      accent: 'primary' as const,
      icon: (
        <svg className="w-8 h-8 text-primary/80" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
        </svg>
      ),
    },
    {
      href: '/dashboard/student/history',
      label: 'Attempts',
      value: stats.attempts_count,
      accent: 'navy' as const,
      icon: (
        <svg className="w-8 h-8 text-navy/80" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
      ),
    },
    {
      label: 'Average Score',
      value: Number(stats.average_score).toFixed(1),
      accent: 'primary' as const,
      icon: (
        <svg className="w-8 h-8 text-primary/80" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
        </svg>
      ),
    },
  ];

  return (
    <motion.div
      initial="hidden"
      animate="show"
      variants={container}
      className="space-y-8"
    >
      <motion.div variants={item}>
        <p className="text-sm text-gray-500 uppercase tracking-wide">Student Dashboard</p>
        <h1 className="text-2xl md:text-3xl font-bold text-navy mt-0.5">Welcome, {name}</h1>
      </motion.div>

      <motion.div variants={container} className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {statCards.map((c, i) => {
          const content = (
            <div
              className={`
                relative overflow-hidden rounded-2xl border bg-white p-6
                shadow-sm transition-all duration-300
                ${c.href ? 'hover:shadow-md hover:-translate-y-0.5 cursor-pointer' : ''}
                ${c.accent === 'primary' ? 'border-primary/20' : 'border-navy/10'}
              `}
            >
              <div className="absolute top-4 right-4 opacity-80">{c.icon}</div>
              <p className="text-sm font-medium text-gray-500">{c.label}</p>
              <p className={`text-3xl font-bold mt-1 ${c.accent === 'primary' ? 'text-primary' : 'text-navy'}`}>
                {c.value}
              </p>
              {c.href && (
                <span className="inline-flex items-center gap-1.5 mt-3 text-sm font-medium text-primary">
                  View
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                  </svg>
                </span>
              )}
            </div>
          );
          return (
            <motion.div key={c.label} variants={item}>
              {c.href ? <Link href={c.href} className="block">{content}</Link> : content}
            </motion.div>
          );
        })}
      </motion.div>

      {startError && (
        <motion.div variants={item} className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 flex items-center justify-between gap-4 shadow-sm">
          <span>{startError}</span>
          <button type="button" onClick={() => setStartError(null)} className="text-red-600 hover:underline shrink-0 font-medium">Dismiss</button>
        </motion.div>
      )}

      {latestNotAttempted.length > 0 && (
        <motion.div variants={item} className="space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <h2 className="text-lg font-semibold text-navy">Latest uploaded — Not attempted</h2>
            <Link href="/dashboard/student/quizzes" className="text-sm font-medium text-primary hover:underline">
              View all quizzes →
            </Link>
          </div>
          <div className="grid gap-4">
            {latestNotAttempted.map((q, i) => (
              <motion.div
                key={q.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.04 }}
                className="rounded-2xl border border-green-200 bg-green-50/80 shadow-sm p-6 flex items-center gap-6 transition-shadow hover:shadow-md"
              >
                <div className="min-w-0 flex-shrink-0 w-40 sm:w-48">
                  <h3 className="font-semibold text-navy text-lg truncate" title={q.title}>{q.title}</h3>
                  <p className="text-gray-600 text-sm mt-0.5 truncate">{q.subject_name}</p>
                  <p className="text-xs text-gray-500 mt-1">
                    {q.questions_count} q · {q.duration_minutes} min · {q.total_marks} marks
                  </p>
                </div>
                <div className="flex-1 flex justify-center items-center min-w-0 py-2">
                  <span
                    style={{ transform: 'skewX(-8deg)' }}
                    className={`${oswald.className} inline-block text-2xl sm:text-3xl md:text-4xl font-bold uppercase tracking-[0.2em] text-center select-none text-green-700 drop-shadow-[0 1px 2px rgba(21,128,61,0.2)]`}
                  >
                    Not Attempted
                  </span>
                </div>
                <div className="flex-shrink-0">
                  <button
                    onClick={() => handleStartQuiz(q.id)}
                    disabled={startingId !== null}
                    className="btn-primary rounded-xl px-5 py-2.5 disabled:opacity-70 disabled:cursor-not-allowed"
                  >
                    {startingId === q.id ? 'Starting…' : 'Start Quiz'}
                  </button>
                </div>
              </motion.div>
            ))}
          </div>
        </motion.div>
      )}

      <motion.div variants={item} className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-semibold text-navy mb-4">Recent Attempts</h2>
        {recent.length === 0 ? (
          <p className="text-gray-500">No attempts yet.</p>
        ) : (
          <ul className="space-y-3">
            {recent.map((a) => (
              <li
                key={a.id}
                className="flex justify-between items-center py-3 px-4 rounded-xl border border-gray-100 bg-gray-50/50 last:border-0"
              >
                <div>
                  <span className="font-medium text-navy">{a.title}</span>
                  <span className="text-gray-500 text-sm ml-2">({a.subject_name})</span>
                </div>
                <div className="flex items-center gap-4">
                  <span className="text-primary font-semibold">Score: {a.score}</span>
                  <Link
                    href={`/dashboard/student/result/${a.id}`}
                    className="text-sm font-medium text-primary hover:underline"
                  >
                    View result
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        )}
      </motion.div>

      <motion.div variants={item} className="rounded-2xl border border-gray-200 bg-gradient-to-br from-primary/5 to-primary/10 p-6">
        <h2 className="text-lg font-semibold text-navy mb-2">Quick links</h2>
        <div className="flex flex-wrap gap-3">
          <Link
            href="/dashboard/student/quizzes"
            className="px-4 py-2 rounded-xl bg-white border border-gray-200 text-sm font-medium text-navy hover:border-primary/50 hover:text-primary transition-colors shadow-sm"
          >
            Available Quizzes
          </Link>
          <Link
            href="/dashboard/student/history"
            className="px-4 py-2 rounded-xl bg-white border border-gray-200 text-sm font-medium text-navy hover:border-primary/50 hover:text-primary transition-colors shadow-sm"
          >
            Attempt History
          </Link>
          <Link
            href="/dashboard/student/profile"
            className="px-4 py-2 rounded-xl bg-white border border-gray-200 text-sm font-medium text-navy hover:border-primary/50 hover:text-primary transition-colors shadow-sm"
          >
            Profile
          </Link>
        </div>
      </motion.div>
    </motion.div>
  );
}
