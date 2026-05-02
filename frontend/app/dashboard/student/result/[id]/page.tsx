'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { api } from '@/lib/api';
import { motion } from 'framer-motion';

interface ResultData {
  success: boolean;
  attempt: { id: number; score: number; time_spent_seconds: number };
  quiz: { title: string; total_marks: number; pass_marks: number };
  passed: boolean;
  answers?: { question_text: string; selected_option: string | null; is_correct: number; marks: number }[];
}

export default function ResultPage() {
  const params = useParams();
  const id = Number(params?.id);
  const router = useRouter();
  const [data, setData] = useState<ResultData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!id) return;
    api<ResultData>(`/student/attempts/${id}/result`)
      .then((d) => setData(d))
      .catch(() => router.replace('/dashboard/student'))
      .finally(() => setLoading(false));
  }, [id, router]);

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[40vh]">
        <div className="animate-pulse text-navy font-medium">Loading...</div>
      </div>
    );
  }

  if (!data) return null;

  const { quiz } = data;

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className="max-w-2xl mx-auto space-y-6"
    >
      <div>
        <p className="text-sm text-gray-500 uppercase tracking-wide">Quiz</p>
        <h1 className="text-2xl md:text-3xl font-bold text-navy mt-0.5">Submission complete</h1>
      </div>

      <div className="rounded-2xl border border-gray-200 bg-white p-8 shadow-sm text-center">
        <h2 className="text-xl font-semibold text-navy mb-2">{quiz.title}</h2>
        <p className="text-gray-600">Your answers have been submitted successfully.</p>
      </div>

      <div className="flex gap-4 justify-center flex-wrap">
        <Link href="/dashboard/student/quizzes" className="btn-primary rounded-xl px-5 py-2.5">
          Back to Quizzes
        </Link>
        <Link href="/dashboard/student/history" className="btn-secondary rounded-xl px-5 py-2.5">
          Attempt History
        </Link>
      </div>
    </motion.div>
  );
}
