'use client';

import { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { api } from '@/lib/api';
import { motion } from 'framer-motion';

interface Stats {
  students: number;
  faculties: number;
  quizzes: number;
  attempts: number;
}

interface PendingStudent {
  user_id: number;
  email: string;
  enrollment_no: string;
  name: string;
  phone: string;
  year: number;
  semester: number;
  batch: string;
  created_at: string;
  rejected_at: string | null;
}

interface PendingFaculty {
  user_id: number;
  email: string;
  enrollment_no: string;
  name: string;
  phone: string;
  created_at: string;
  rejected_at: string | null;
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

const PENDING_SHOW_MAX = 5;

export default function AdminDashboardPage() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);
  const [pendingStudents, setPendingStudents] = useState<PendingStudent[]>([]);
  const [pendingFaculties, setPendingFaculties] = useState<PendingFaculty[]>([]);
  const [pendingLoading, setPendingLoading] = useState(true);
  const [acting, setActing] = useState<number | null>(null);

  useEffect(() => {
    api<{ stats: Stats }>('/admin/stats')
      .then((d) => setStats(d.stats ?? null))
      .catch(() => setStats(null))
      .finally(() => setLoading(false));
  }, []);

  const loadPending = useCallback(() => {
    setPendingLoading(true);
    api<{ pendingStudents: PendingStudent[]; pendingFaculties: PendingFaculty[] }>('/admin/pending-users')
      .then((d) => {
        setPendingStudents(d.pendingStudents || []);
        setPendingFaculties(d.pendingFaculties || []);
      })
      .catch(() => {
        setPendingStudents([]);
        setPendingFaculties([]);
      })
      .finally(() => setPendingLoading(false));
  }, []);

  useEffect(() => {
    loadPending();
  }, [loadPending]);

  const handleVerify = async (userId: number, approved: boolean) => {
    setActing(userId);
    try {
      await api('/admin/verify-user', { method: 'POST', body: { userId, approved } });
      loadPending();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed');
    } finally {
      setActing(null);
    }
  };

  if (loading) {
    return (
      <div className="space-y-8">
        <div className="h-10 w-64 bg-gray-200/80 rounded-xl animate-pulse" />
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-36 bg-gray-200/80 rounded-2xl animate-pulse" />
          ))}
        </div>
        <div className="h-32 bg-gray-200/80 rounded-2xl animate-pulse" />
      </div>
    );
  }

  const s = stats ?? { students: 0, faculties: 0, quizzes: 0, attempts: 0 };

  const statCards = [
    { label: 'Students', value: s.students, accent: 'primary' as const, href: '/dashboard/admin/verified' },
    { label: 'Faculties', value: s.faculties, accent: 'navy' as const, href: '/dashboard/admin/verified' },
    { label: 'Quizzes', value: s.quizzes, accent: 'primary' as const },
    { label: 'Total Attempts', value: s.attempts, accent: 'navy' as const },
  ];

  return (
    <motion.div
      initial="hidden"
      animate="show"
      variants={container}
      className="space-y-8"
    >
      <motion.div variants={item}>
        <p className="text-sm text-gray-500 uppercase tracking-wide">Admin Dashboard</p>
        <h1 className="text-2xl md:text-3xl font-bold text-navy mt-0.5">Overview</h1>
      </motion.div>

      <motion.div variants={container} className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
        {statCards.map((c) => (
          <motion.div key={c.label} variants={item}>
            {c.href ? (
              <Link href={c.href} className="block group">
                <div
                  className={`
                    relative overflow-hidden rounded-2xl border bg-white p-6
                    shadow-sm transition-all duration-300
                    hover:shadow-md hover:-translate-y-0.5
                    ${c.accent === 'primary' ? 'border-primary/20 hover:border-primary/40' : 'border-navy/10 hover:border-navy/30'}
                  `}
                >
                  <p className="text-sm font-medium text-gray-500">{c.label}</p>
                  <p className={`text-3xl font-bold mt-1 ${c.accent === 'primary' ? 'text-primary' : 'text-navy'}`}>
                    {c.value}
                  </p>
                  <span className="inline-flex items-center gap-1.5 mt-3 text-sm font-medium text-primary group-hover:gap-2 transition-all">
                    View
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                    </svg>
                  </span>
                </div>
              </Link>
            ) : (
              <div
                className={`
                  rounded-2xl border bg-white p-6 shadow-sm
                  ${c.accent === 'primary' ? 'border-primary/20' : 'border-navy/10'}
                `}
              >
                <p className="text-sm font-medium text-gray-500">{c.label}</p>
                <p className={`text-3xl font-bold mt-1 ${c.accent === 'primary' ? 'text-primary' : 'text-navy'}`}>
                  {c.value}
                </p>
              </div>
            )}
          </motion.div>
        ))}
      </motion.div>

      <motion.div variants={item}>
        <div className="rounded-2xl border border-gray-200 bg-white shadow-sm overflow-hidden">
          <div className="px-6 py-4 border-b border-gray-100 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-semibold text-navy">Pending approval</h2>
            {(pendingStudents.length > 0 || pendingFaculties.length > 0) && (
              <Link
                href="/dashboard/admin/verify"
                className="text-sm font-medium text-primary hover:underline"
              >
                View all ({pendingStudents.length + pendingFaculties.length}) →
              </Link>
            )}
          </div>
          <div className="p-6">
            {pendingLoading ? (
              <div className="space-y-3">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="h-14 bg-gray-100 rounded-xl animate-pulse" />
                ))}
              </div>
            ) : pendingStudents.length === 0 && pendingFaculties.length === 0 ? (
              <p className="text-gray-500 text-sm py-2">No users pending approval.</p>
            ) : (
              <div className="space-y-6">
                {pendingStudents.length > 0 && (
                  <div>
                    <p className="text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">
                      Students ({pendingStudents.length})
                    </p>
                    <ul className="space-y-2">
                      {pendingStudents.slice(0, PENDING_SHOW_MAX).map((s) => (
                        <li
                          key={s.user_id}
                          className="flex flex-wrap items-center justify-between gap-2 py-2.5 px-4 rounded-xl bg-gray-50/80 hover:bg-gray-100/80 transition-colors"
                        >
                          <div className="min-w-0">
                            <p className="font-medium text-navy truncate">{s.name}</p>
                            <p className="text-sm text-gray-500 truncate">{s.email}</p>
                          </div>
                          <div className="flex gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleVerify(s.user_id, true)}
                              disabled={acting === s.user_id}
                              className="btn-primary rounded-xl text-sm py-1.5 px-3 disabled:opacity-50"
                            >
                              {acting === s.user_id ? '…' : 'Approve'}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleVerify(s.user_id, false)}
                              disabled={acting === s.user_id}
                              className="bg-red-100 text-red-700 hover:bg-red-200 font-medium py-1.5 px-3 rounded-xl text-sm disabled:opacity-50"
                            >
                              Reject
                            </button>
                          </div>
                        </li>
                      ))}
                    </ul>
                    {pendingStudents.length > PENDING_SHOW_MAX && (
                      <Link href="/dashboard/admin/verify" className="inline-block mt-2 text-sm text-primary font-medium hover:underline">
                        +{pendingStudents.length - PENDING_SHOW_MAX} more students →
                      </Link>
                    )}
                  </div>
                )}
                {pendingFaculties.length > 0 && (
                  <div>
                    <p className="text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">
                      Faculties ({pendingFaculties.length})
                    </p>
                    <ul className="space-y-2">
                      {pendingFaculties.slice(0, PENDING_SHOW_MAX).map((f) => (
                        <li
                          key={f.user_id}
                          className="flex flex-wrap items-center justify-between gap-2 py-2.5 px-4 rounded-xl bg-gray-50/80 hover:bg-gray-100/80 transition-colors"
                        >
                          <div className="min-w-0">
                            <p className="font-medium text-navy truncate">{f.name}</p>
                            <p className="text-sm text-gray-500 truncate">{f.email}</p>
                          </div>
                          <div className="flex gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleVerify(f.user_id, true)}
                              disabled={acting === f.user_id}
                              className="btn-primary rounded-xl text-sm py-1.5 px-3 disabled:opacity-50"
                            >
                              {acting === f.user_id ? '…' : 'Approve'}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleVerify(f.user_id, false)}
                              disabled={acting === f.user_id}
                              className="bg-red-100 text-red-700 hover:bg-red-200 font-medium py-1.5 px-3 rounded-xl text-sm disabled:opacity-50"
                            >
                              Reject
                            </button>
                          </div>
                        </li>
                      ))}
                    </ul>
                    {pendingFaculties.length > PENDING_SHOW_MAX && (
                      <Link href="/dashboard/admin/verify" className="inline-block mt-2 text-sm text-primary font-medium hover:underline">
                        +{pendingFaculties.length - PENDING_SHOW_MAX} more faculties →
                      </Link>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </motion.div>

      <motion.div variants={item} className="rounded-2xl border border-gray-200 bg-gradient-to-br from-primary/5 to-primary/10 p-6">
        <h2 className="text-lg font-semibold text-navy mb-2">Quick links</h2>
        <div className="flex flex-wrap gap-3">
          <Link
            href="/dashboard/admin/verify"
            className="px-4 py-2 rounded-xl bg-white border border-gray-200 text-sm font-medium text-navy hover:border-primary/50 hover:text-primary transition-colors shadow-sm"
          >
            Verify Users
          </Link>
          <Link
            href="/dashboard/admin/verified"
            className="px-4 py-2 rounded-xl bg-white border border-gray-200 text-sm font-medium text-navy hover:border-primary/50 hover:text-primary transition-colors shadow-sm"
          >
            Verified Users
          </Link>
          <Link
            href="/dashboard/admin/deleted"
            className="px-4 py-2 rounded-xl bg-white border border-gray-200 text-sm font-medium text-navy hover:border-primary/50 hover:text-primary transition-colors shadow-sm"
          >
            Deleted Users
          </Link>
          <Link
            href="/dashboard/admin/profile"
            className="px-4 py-2 rounded-xl bg-white border border-gray-200 text-sm font-medium text-navy hover:border-primary/50 hover:text-primary transition-colors shadow-sm"
          >
            Profile
          </Link>
        </div>
      </motion.div>
    </motion.div>
  );
}
