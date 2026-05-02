'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Oswald } from 'next/font/google';
import { api } from '@/lib/api';
import { motion } from 'framer-motion';

const oswald = Oswald({ weight: '700', subsets: ['latin'] });

interface Quiz {
  id: number;
  title: string;
  subject_name: string;
  faculty_name?: string | null;
  total_marks: number;
  duration_minutes: number;
  pass_marks: number;
  questions_count: number;
  already_attempted?: boolean;
  created_at?: string;
}

function formatQuizDate(createdAt: string | undefined): string {
  if (!createdAt) return '';
  try {
    const d = new Date(createdAt);
    return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
  } catch {
    return '';
  }
}

export default function StudentQuizzesPage() {
  const [quizzes, setQuizzes] = useState<Quiz[]>([]);
  const [loading, setLoading] = useState(true);
  const [startError, setStartError] = useState<string | null>(null);
  const [startingId, setStartingId] = useState<number | null>(null);
  const router = useRouter();

  useEffect(() => {
    api<{ quizzes: Quiz[] }>('/student/quizzes/available')
      .then((d) => setQuizzes(d.quizzes || []))
      .catch(() => setQuizzes([]))
      .finally(() => setLoading(false));
  }, []);

  const handleStart = async (quizId: number) => {
    setStartError(null);
    setStartingId(quizId);
    try {
      const d = await api<{ attempt?: { id: number }; questions?: unknown[] }>(`/student/quizzes/${quizId}/start`, {
        method: 'POST',
      });
      const attemptId = d.attempt?.id;
      if (attemptId != null) {
        router.push(`/dashboard/student/attempt/${attemptId}`);
        return;
      }
      setStartError('Invalid response from server. Please try again.');
    } catch (err) {
      setStartError(err instanceof Error ? err.message : 'Failed to start quiz');
    } finally {
      setStartingId(null);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-10 w-48 bg-gray-200/80 rounded-xl animate-pulse" />
        <div className="grid gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 bg-gray-200/80 rounded-2xl animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.3 }}
      className="space-y-6"
    >
      <div>
        <p className="text-sm text-gray-500 uppercase tracking-wide">Quizzes</p>
        <h1 className="text-2xl md:text-3xl font-bold text-navy mt-0.5">Available Quizzes</h1>
      </div>
      {startError && (
        <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 flex items-center justify-between gap-4 shadow-sm">
          <span>{startError}</span>
          <button type="button" onClick={() => setStartError(null)} className="text-red-600 hover:underline shrink-0 font-medium">Dismiss</button>
        </div>
      )}
      {quizzes.length === 0 ? (
        <div className="rounded-2xl border border-gray-200 bg-white p-10 text-center text-gray-500 shadow-sm">
          No quizzes available at the moment.
        </div>
      ) : (
        <div className="grid gap-4">
          {quizzes.map((q, i) => (
            <motion.div
              key={q.id}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.04 }}
              className={`rounded-2xl border shadow-sm p-6 flex items-center gap-6 transition-shadow hover:shadow-md ${
                q.already_attempted
                  ? 'bg-red-50/80 border-red-200'
                  : 'bg-green-50/80 border-green-200'
              }`}
            >
              <div className="min-w-0 flex-shrink-0 w-40 sm:w-48">
                <h2 className="font-semibold text-navy text-lg truncate" title={q.title}>{q.title}</h2>
                <p className="text-gray-600 text-sm mt-0.5 truncate">{q.subject_name}</p>
                <p className="text-xs text-gray-500 mt-1">
                  {q.questions_count} q · {q.duration_minutes} min · {q.total_marks} marks
                </p>
              </div>
              <div className="flex-1 flex justify-center items-center min-w-0 py-2">
                <span
                  style={{ transform: 'skewX(-8deg)' }}
                  className={`${oswald.className} inline-block text-2xl sm:text-3xl md:text-4xl font-bold uppercase tracking-[0.2em] text-center select-none ${
                    q.already_attempted
                      ? 'text-red-700 drop-shadow-[0 1px 2px rgba(185,28,28,0.2)]'
                      : 'text-green-700 drop-shadow-[0 1px 2px rgba(21,128,61,0.2)]'
                  }`}
                >
                  {q.already_attempted ? 'Attempted' : 'Not Attempted'}
                </span>
              </div>
              <div className="flex-shrink-0">
                {q.already_attempted ? (
                  <span className="px-4 py-2.5 rounded-xl bg-red-100 text-red-800 text-sm font-semibold">
                    Attempted
                  </span>
                ) : (
                  <button
                    onClick={() => handleStart(q.id)}
                    disabled={startingId !== null}
                    className="btn-primary rounded-xl px-5 py-2.5 disabled:opacity-70 disabled:cursor-not-allowed"
                  >
                    {startingId === q.id ? 'Starting…' : 'Start Quiz'}
                  </button>
                )}
              </div>
            </motion.div>
          ))}
        </div>
      )}
    </motion.div>
  );
}
