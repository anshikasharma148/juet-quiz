'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { api } from '@/lib/api';
import { motion } from 'framer-motion';

interface Attempt {
  id: number;
  student_id: number;
  student_name: string;
  enrollment_no: string;
  started_at: string;
  submitted_at: string | null;
  time_spent_seconds: number | null;
  score: number | null;
  status: string;
  ip_address: string | null;
  unfair_means_flag?: boolean;
  violation_events?: string | null;
}

interface EligibleStudent {
  student_id: number;
  name: string;
  enrollment_no: string;
  year: number;
  semester: number;
  batch: string;
  attempted: boolean;
  attempt_id: number | null;
  score: number | null;
  submitted_at: string | null;
  unfair_means_flag?: boolean;
  violation_events?: string | null;
}

export default function FacultyQuizAttemptsPage() {
  const params = useParams();
  const id = Number(params?.id);
  const [attempts, setAttempts] = useState<Attempt[]>([]);
  const [eligibleStudents, setEligibleStudents] = useState<EligibleStudent[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'attempts' | 'eligible'>('attempts');

  useEffect(() => {
    if (!id) return;
    api<{ attempts: Attempt[] }>(`/faculty/quizzes/${id}/attempts`)
      .then((d) => setAttempts(d.attempts || []))
      .catch(() => setAttempts([]));
    api<{ eligible_students: EligibleStudent[] }>(`/faculty/quizzes/${id}/eligible-students`)
      .then((d) => setEligibleStudents(d.eligible_students || []))
      .catch(() => setEligibleStudents([]))
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-10 w-48 bg-gray-200/80 rounded-xl animate-pulse" />
        <div className="flex gap-2">
          <div className="h-10 w-24 bg-gray-200/80 rounded-xl animate-pulse" />
          <div className="h-10 w-32 bg-gray-200/80 rounded-xl animate-pulse" />
        </div>
        <div className="space-y-3">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-14 bg-gray-200/80 rounded-2xl animate-pulse" />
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
      <div className="flex flex-col sm:flex-row sm:items-center gap-4">
        <Link
          href="/dashboard/faculty/quizzes"
          className="text-primary font-medium hover:underline inline-flex items-center gap-1 w-fit"
        >
          ← Quizzes
        </Link>
        <div>
          <p className="text-sm text-gray-500 uppercase tracking-wide">Quiz</p>
          <h1 className="text-2xl md:text-3xl font-bold text-navy mt-0.5">Attempts & eligible students</h1>
        </div>
      </div>

      <div className="flex gap-2 p-1 rounded-xl bg-gray-100 w-fit">
        <button
          type="button"
          onClick={() => setTab('attempts')}
          className={`px-4 py-2.5 rounded-lg font-medium transition-colors ${tab === 'attempts' ? 'bg-white text-navy shadow-sm' : 'text-gray-600 hover:text-navy'}`}
        >
          Attempts
        </button>
        <button
          type="button"
          onClick={() => setTab('eligible')}
          className={`px-4 py-2.5 rounded-lg font-medium transition-colors ${tab === 'eligible' ? 'bg-white text-navy shadow-sm' : 'text-gray-600 hover:text-navy'}`}
        >
          Eligible students
        </button>
      </div>

      {tab === 'attempts' && (
        <>
          {attempts.length === 0 ? (
            <div className="rounded-2xl border border-gray-200 bg-white p-10 text-center text-gray-500 shadow-sm">
              No attempts yet.
            </div>
          ) : (
            <div className="rounded-2xl border border-gray-200 bg-white overflow-hidden shadow-sm">
              <table className="w-full">
                <thead className="bg-gray-50 border-b border-gray-200">
                  <tr>
                    <th className="text-left py-3.5 px-4 font-semibold text-navy text-sm">Student</th>
                    <th className="text-left py-3.5 px-4 font-semibold text-navy text-sm">Enrollment</th>
                    <th className="text-left py-3.5 px-4 font-semibold text-navy text-sm">Started</th>
                    <th className="text-left py-3.5 px-4 font-semibold text-navy text-sm">Submitted</th>
                    <th className="text-left py-3.5 px-4 font-semibold text-navy text-sm">Score</th>
                    <th className="text-left py-3.5 px-4 font-semibold text-navy text-sm">Status</th>
                    <th className="text-left py-3.5 px-4 font-semibold text-navy text-sm">Unfair means</th>
                    <th className="text-left py-3.5 px-4 font-semibold text-navy text-sm">IP</th>
                    <th className="text-left py-3.5 px-4 font-semibold text-navy text-sm">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {attempts.map((a, i) => {
                    let violationTypes: string[] = [];
                    try {
                      if (a.violation_events) {
                        const events = JSON.parse(a.violation_events) as { type: string }[];
                        violationTypes = [...new Set(events.map((e) => e.type))];
                      }
                    } catch {
                      // ignore
                    }
                    return (
                      <motion.tr
                        key={a.id}
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        transition={{ delay: i * 0.02 }}
                        className="border-b border-gray-100 last:border-0 hover:bg-gray-50/80 transition-colors"
                      >
                        <td className="py-3.5 px-4 font-medium text-navy">{a.student_name}</td>
                        <td className="py-3.5 px-4 text-gray-600">{a.enrollment_no}</td>
                        <td className="py-3.5 px-4 text-sm">{new Date(a.started_at).toLocaleString()}</td>
                        <td className="py-3.5 px-4 text-sm">{a.submitted_at ? new Date(a.submitted_at).toLocaleString() : '—'}</td>
                        <td className="py-3.5 px-4 font-medium">{a.score != null ? a.score : '—'}</td>
                        <td className="py-3.5 px-4">
                          <span className={`px-2.5 py-0.5 rounded-lg text-sm font-medium ${
                            a.status === 'submitted' ? 'bg-green-100 text-green-800' :
                            a.status === 'in_progress' ? 'bg-amber-100 text-amber-800' : 'bg-gray-100 text-gray-600'
                          }`}>
                            {a.status}
                          </span>
                        </td>
                        <td className="py-3.5 px-4" title={violationTypes.length ? violationTypes.join(', ') : ''}>
                          {a.unfair_means_flag ? (
                            <span className="px-2.5 py-0.5 rounded-lg text-sm font-medium bg-red-100 text-red-800">
                              Flagged
                            </span>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-sm text-gray-500">{a.ip_address || '—'}</td>
                        <td className="py-3.5 px-4">
                          <Link
                            href={`/dashboard/faculty/quizzes/${id}/submission/${a.id}`}
                            className="text-sm font-medium text-primary hover:underline"
                          >
                            View submission
                          </Link>
                        </td>
                      </motion.tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
      {tab === 'eligible' && (
        <>
          {eligibleStudents.length === 0 ? (
            <div className="rounded-2xl border border-gray-200 bg-white p-10 text-center text-gray-500 shadow-sm">
              No eligible students for this quiz&apos;s target.
            </div>
          ) : (
            <div className="rounded-2xl border border-gray-200 bg-white overflow-hidden shadow-sm">
              <table className="w-full">
                <thead className="bg-gray-50 border-b border-gray-200">
                  <tr>
                    <th className="text-left py-3.5 px-4 font-semibold text-navy text-sm">Student</th>
                    <th className="text-left py-3.5 px-4 font-semibold text-navy text-sm">Enrollment</th>
                    <th className="text-left py-3.5 px-4 font-semibold text-navy text-sm">Year</th>
                    <th className="text-left py-3.5 px-4 font-semibold text-navy text-sm">Semester</th>
                    <th className="text-left py-3.5 px-4 font-semibold text-navy text-sm">Batch</th>
                    <th className="text-left py-3.5 px-4 font-semibold text-navy text-sm">Status</th>
                    <th className="text-left py-3.5 px-4 font-semibold text-navy text-sm">Unfair means</th>
                    <th className="text-left py-3.5 px-4 font-semibold text-navy text-sm">Score</th>
                    <th className="text-left py-3.5 px-4 font-semibold text-navy text-sm">Submitted</th>
                    <th className="text-left py-3.5 px-4 font-semibold text-navy text-sm">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {eligibleStudents.map((s, i) => (
                    <motion.tr
                      key={s.student_id}
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      transition={{ delay: i * 0.02 }}
                      className="border-b border-gray-100 last:border-0 hover:bg-gray-50/80 transition-colors"
                    >
                      <td className="py-3.5 px-4 font-medium text-navy">{s.name}</td>
                      <td className="py-3.5 px-4 text-gray-600">{s.enrollment_no}</td>
                      <td className="py-3.5 px-4">{s.year}</td>
                      <td className="py-3.5 px-4">{s.semester}</td>
                      <td className="py-3.5 px-4">
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-lg text-xs font-medium bg-primary/10 text-primary">
                          {s.batch}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        <span className={`px-2.5 py-0.5 rounded-lg text-sm font-medium ${s.attempted ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-600'}`}>
                          {s.attempted ? 'Completed' : 'Not attempted'}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        {s.attempted && s.unfair_means_flag ? (
                          <span className="px-2.5 py-0.5 rounded-lg text-sm font-medium bg-red-100 text-red-800">
                            Flagged
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="py-3.5 px-4 font-medium">{s.attempted && s.score != null ? s.score : '—'}</td>
                      <td className="py-3.5 px-4 text-sm">{s.submitted_at ? new Date(s.submitted_at).toLocaleString() : '—'}</td>
                      <td className="py-3.5 px-4">
                        {s.attempted && s.attempt_id ? (
                          <Link
                            href={`/dashboard/faculty/quizzes/${id}/submission/${s.attempt_id}`}
                            className="text-sm font-medium text-primary hover:underline"
                          >
                            View submission
                          </Link>
                        ) : (
                          '—'
                        )}
                      </td>
                    </motion.tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </motion.div>
  );
}
