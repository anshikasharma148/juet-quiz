'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { api, getImageUrl } from '@/lib/api';
import { motion } from 'framer-motion';

interface Answer {
  question_id: number;
  question_type: string;
  topic_name?: string;
  question_text: string;
  image_url: string | null;
  options: { label: string; text: string }[];
  correct_option: string | null;
  correct_options?: string[];
  marks: number;
  sample_input: string | null;
  sample_output: string | null;
  allowed_languages: string[];
  selected_option: string | null;
  selected_options?: string[];
  answer_text: string | null;
  is_correct: boolean | null;
}

interface SubmissionData {
  success: boolean;
  attempt: {
    id: number;
    student_id: number;
    student_name: string;
    enrollment_no: string;
    score: number | null;
    submitted_at: string | null;
    time_spent_seconds: number | null;
  };
  quiz: { title: string; total_marks: number; pass_marks: number };
  answers: Answer[];
}

export default function FacultySubmissionPage() {
  const params = useParams();
  const router = useRouter();
  const quizId = Number(params?.id);
  const attemptId = Number(params?.attemptId);
  const [data, setData] = useState<SubmissionData | null>(null);
  const [loading, setLoading] = useState(true);
  const [scoreInput, setScoreInput] = useState('');
  const [savingScore, setSavingScore] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (!quizId || !attemptId) return;
    api<SubmissionData>(`/faculty/quizzes/${quizId}/attempts/${attemptId}/submission`)
      .then((d) => {
        setData(d);
        setScoreInput(d.attempt.score != null ? String(d.attempt.score) : '');
      })
      .catch(() => router.replace(`/dashboard/faculty/quizzes/${quizId}`))
      .finally(() => setLoading(false));
  }, [quizId, attemptId, router]);

  const handleSaveScore = async () => {
    const score = Number(scoreInput);
    if (Number.isNaN(score) || score < 0) {
      setMessage('Enter a valid score (0 or more).');
      return;
    }
    setSavingScore(true);
    setMessage('');
    try {
      await api<{ success: boolean; score: number }>(`/faculty/quizzes/${quizId}/attempts/${attemptId}/score`, {
        method: 'PATCH',
        body: { score },
      });
      setData((prev) => prev ? {
        ...prev,
        attempt: { ...prev.attempt, score },
      } : null);
      setMessage('Score updated.');
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Failed to update score');
    } finally {
      setSavingScore(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[40vh]">
        <div className="animate-pulse text-navy font-medium">Loading submission...</div>
      </div>
    );
  }

  if (!data) return null;

  const { attempt, quiz, answers } = data;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.3 }}
      className="space-y-6"
    >
      <div className="flex flex-col sm:flex-row sm:items-center gap-4">
        <Link
          href={`/dashboard/faculty/quizzes/${quizId}`}
          className="text-primary font-medium hover:underline inline-flex items-center gap-1 w-fit"
        >
          ← Back to attempts
        </Link>
        <div>
          <p className="text-sm text-gray-500 uppercase tracking-wide">Submission</p>
          <h1 className="text-2xl md:text-3xl font-bold text-navy mt-0.5">
            {attempt.student_name} — {quiz.title}
          </h1>
          <p className="text-sm text-gray-600 mt-0.5">
            {attempt.enrollment_no} · Submitted {attempt.submitted_at ? new Date(attempt.submitted_at).toLocaleString() : '—'}
            {attempt.time_spent_seconds != null && ` · Time: ${Math.floor(attempt.time_spent_seconds / 60)}m ${attempt.time_spent_seconds % 60}s`}
          </p>
        </div>
      </div>

      <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-end gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Total score</label>
            <input
              type="number"
              min={0}
              step={0.01}
              value={scoreInput}
              onChange={(e) => setScoreInput(e.target.value)}
              className="input-field rounded-xl w-32"
            />
          </div>
          <button
            type="button"
            onClick={handleSaveScore}
            disabled={savingScore}
            className="btn-primary rounded-xl px-4 py-2 disabled:opacity-70"
          >
            {savingScore ? 'Saving…' : 'Update score'}
          </button>
          <span className="text-sm text-gray-500">/ {quiz.total_marks} (Pass: {quiz.pass_marks})</span>
          {message && (
            <span className={`text-sm font-medium ${message.startsWith('Score updated') ? 'text-green-600' : 'text-red-600'}`}>
              {message}
            </span>
          )}
        </div>
      </div>

      <div className="space-y-4">
        <h2 className="text-lg font-semibold text-navy">Questions &amp; answers</h2>
        {answers.map((ans, idx) => (
          <div key={ans.question_id} className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
            <div className="flex items-center gap-2 mb-2">
              <span className="text-sm font-medium text-gray-500">Q{idx + 1}</span>
              <span className="text-xs font-medium px-2 py-0.5 rounded bg-gray-200 text-gray-700">
                {ans.question_type === 'mcq' ? 'MCQ' : ans.question_type === 'coding' ? 'Coding' : 'Descriptive'}
              </span>
              <span className="text-sm text-gray-500">({ans.marks} mark{ans.marks !== 1 ? 's' : ''})</span>
            </div>
            {ans.image_url && getImageUrl(ans.image_url) && (
              <img
                src={getImageUrl(ans.image_url)!}
                alt="Question"
                className="max-w-full rounded-xl border border-gray-200 mb-3 object-contain max-h-48 bg-gray-50"
              />
            )}
            <p className="text-navy font-medium whitespace-pre-wrap mb-4">{ans.question_text}</p>

            {ans.question_type === 'mcq' && (
              <div className="space-y-2 mb-4">
                <p className="text-sm font-medium text-gray-700">Options</p>
                <ul className="list-disc list-inside space-y-1 text-sm">
                  {ans.options.map((opt) => (
                    <li key={opt.label} className={(ans.correct_options ?? (ans.correct_option ? [ans.correct_option] : [])).includes(opt.label) ? 'text-green-700 font-medium' : ''}>
                      {opt.label}. {opt.text}
                      {(ans.correct_options ?? (ans.correct_option ? [ans.correct_option] : [])).includes(opt.label) && ' (correct)'}
                    </li>
                  ))}
                </ul>
                <p className="text-sm mt-2">
                  <span className="text-gray-600">Student selected: </span>
                  <span className="font-medium">
                    {Array.isArray(ans.selected_options) && ans.selected_options.length > 0
                      ? ans.selected_options.join(', ')
                      : (ans.selected_option ?? '—')}
                  </span>
                  {ans.is_correct !== null && (
                    <span className={ans.is_correct ? ' text-green-600 ml-2' : ' text-red-600 ml-2'}>
                      {ans.is_correct ? 'Correct' : 'Incorrect'}
                    </span>
                  )}
                </p>
              </div>
            )}

            {(ans.question_type === 'descriptive' || ans.question_type === 'coding') && (
              <>
                {ans.question_type === 'coding' && (ans.sample_input != null || ans.sample_output != null) && (
                  <div className="mb-3 p-3 bg-gray-50 rounded-lg text-sm">
                    <p className="font-medium text-gray-700 mb-1">Sample</p>
                    {ans.sample_input != null && <p><span className="text-gray-500">Input:</span> <pre className="inline whitespace-pre-wrap font-mono">{ans.sample_input}</pre></p>}
                    {ans.sample_output != null && <p><span className="text-gray-500">Output:</span> <pre className="inline whitespace-pre-wrap font-mono">{ans.sample_output}</pre></p>}
                  </div>
                )}
                <p className="text-sm font-medium text-gray-700 mb-1">Student answer / solution</p>
                <pre className="p-4 bg-gray-50 rounded-xl border border-gray-200 text-sm font-mono whitespace-pre-wrap overflow-auto max-h-80">
                  {ans.answer_text?.trim() || '(No answer)'}
                </pre>
              </>
            )}
          </div>
        ))}
      </div>
    </motion.div>
  );
}
