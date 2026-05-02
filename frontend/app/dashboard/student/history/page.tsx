'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { api } from '@/lib/api';
import { motion } from 'framer-motion';

interface Attempt {
  id: number;
  quiz_id: number;
  title: string;
  subject_name: string;
  score: number;
  total_marks: number;
  pass_marks: number;
  submitted_at: string;
  time_spent_seconds: number;
  status: string;
}

const container = {
  hidden: { opacity: 0 },
  show: { opacity: 1, transition: { staggerChildren: 0.05 } },
};

const item = {
  hidden: { opacity: 0, y: 8 },
  show: { opacity: 1, y: 0 },
};

export default function StudentHistoryPage() {
  const [attempts, setAttempts] = useState<Attempt[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api<{ attempts: Attempt[] }>('/student/attempts/history')
      .then((d) => setAttempts(d.attempts || []))
      .catch(() => setAttempts([]))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-10 w-48 bg-gray-200/80 rounded-xl animate-pulse" />
        <div className="space-y-3">
          {[1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="h-20 bg-gray-200/80 rounded-2xl animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <motion.div
      initial="hidden"
      animate="show"
      variants={container}
      className="space-y-6"
    >
      <motion.div variants={item}>
        <p className="text-sm text-gray-500 uppercase tracking-wide">History</p>
        <h1 className="text-2xl md:text-3xl font-bold text-navy mt-0.5">Attempt History</h1>
      </motion.div>
      {attempts.length === 0 ? (
        <motion.div variants={item} className="rounded-2xl border border-gray-200 bg-white p-10 text-center text-gray-500 shadow-sm">
          No attempts yet.
        </motion.div>
      ) : (
        <motion.div variants={container} className="space-y-3">
          {attempts.map((a, i) => {
            const mins = Math.floor(a.time_spent_seconds / 60);
            const secs = a.time_spent_seconds % 60;
            const passed = a.score >= a.pass_marks;
            return (
              <motion.div
                key={a.id}
                variants={item}
                className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm hover:shadow-md transition-shadow flex flex-wrap items-center justify-between gap-4"
              >
                <div>
                  <h2 className="font-semibold text-navy text-lg">{a.title}</h2>
                  <p className="text-gray-600 text-sm">{a.subject_name}</p>
                  <p className="text-sm text-gray-500 mt-1">
                    {new Date(a.submitted_at).toLocaleString()} · Time: {mins}m {secs}s
                  </p>
                  <span className={`inline-block mt-2 text-sm font-medium ${passed ? 'text-green-600' : 'text-red-600'}`}>
                    Score: {a.score} / {a.total_marks} {passed ? '(Passed)' : '(Not passed)'}
                  </span>
                </div>
                <Link
                  href={`/dashboard/student/result/${a.id}`}
                  className="btn-primary rounded-xl px-4 py-2 text-sm shrink-0"
                >
                  View submission
                </Link>
              </motion.div>
            );
          })}
        </motion.div>
      )}
    </motion.div>
  );
}
