'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { api } from '@/lib/api';
import { motion } from 'framer-motion';
import { useAuth } from '@/contexts/AuthContext';

interface Stats {
  subjects: number;
  questions: number;
  quizzes: number;
}

const container = {
  hidden: { opacity: 0 },
  show: {
    opacity: 1,
    transition: { staggerChildren: 0.08 },
  },
};

const item = {
  hidden: { opacity: 0, y: 12 },
  show: { opacity: 1, y: 0 },
};

export default function FacultyDashboardPage() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);
  const { user } = useAuth();

  useEffect(() => {
    api<{ stats: Stats }>('/faculty/dashboard')
      .then((d) => setStats(d.stats ?? null))
      .catch(() => setStats(null))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="space-y-8">
        <div className="h-10 w-64 bg-gray-200/80 rounded-xl animate-pulse" />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-36 bg-gray-200/80 rounded-2xl animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  const s = stats ?? { subjects: 0, questions: 0, quizzes: 0 };
  const name = user?.loginType === 'faculty' ? (user.name || user.email) : 'Faculty';

  const cards = [
    {
      href: '/dashboard/faculty/subjects',
      label: 'Subjects',
      value: s.subjects,
      desc: 'Manage',
      accent: 'primary',
      icon: (
        <svg className="w-8 h-8 text-primary/80" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
        </svg>
      ),
    },
    {
      href: '/dashboard/faculty/questions',
      label: 'Questions',
      value: s.questions,
      desc: 'Question bank',
      accent: 'navy',
      icon: (
        <svg className="w-8 h-8 text-navy/80" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M8.228 9c.549-1.165 2.03-2 3.772-2 2.21 0 4 1.343 4 3 0 1.4-1.278 2.575-3.006 2.907-.542.104-.994.54-.994 1.093m0 3h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
      ),
    },
    {
      href: '/dashboard/faculty/quizzes',
      label: 'Quizzes',
      value: s.quizzes,
      desc: 'Manage quizzes',
      accent: 'primary',
      icon: (
        <svg className="w-8 h-8 text-primary/80" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01" />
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
      <motion.div variants={item} className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <p className="text-sm text-gray-500 uppercase tracking-wide">Faculty Dashboard</p>
          <h1 className="text-2xl md:text-3xl font-bold text-navy mt-0.5">
            Welcome, {name}
          </h1>
        </div>
      </motion.div>

      <motion.div variants={container} className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {cards.map((c, i) => (
          <motion.div key={c.href} variants={item}>
            <Link
              href={c.href}
              className="block group"
            >
              <div
                className={`
                  relative overflow-hidden rounded-2xl border bg-white p-6
                  shadow-sm transition-all duration-300
                  hover:shadow-xl hover:-translate-y-0.5
                  ${c.accent === 'primary'
                    ? 'border-primary/20 hover:border-primary/40'
                    : 'border-navy/10 hover:border-navy/30'
                  }
                `}
              >
                <div className="absolute top-4 right-4 opacity-80 group-hover:opacity-100 transition-opacity">
                  {c.icon}
                </div>
                <p className="text-sm font-medium text-gray-500">{c.label}</p>
                <p className={`text-3xl font-bold mt-1 ${c.accent === 'primary' ? 'text-primary' : 'text-navy'}`}>
                  {c.value}
                </p>
                <span className="inline-flex items-center gap-1.5 mt-3 text-sm font-medium text-primary group-hover:gap-2 transition-all">
                  {c.desc}
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                  </svg>
                </span>
              </div>
            </Link>
          </motion.div>
        ))}
      </motion.div>

      <motion.div variants={item} className="rounded-2xl border border-gray-200 bg-gradient-to-br from-primary/5 to-primary/10 p-6">
        <h2 className="text-lg font-semibold text-navy mb-2">Quick links</h2>
        <div className="flex flex-wrap gap-3">
          <Link
            href="/dashboard/faculty/subjects"
            className="px-4 py-2 rounded-lg bg-white border border-gray-200 text-sm font-medium text-navy hover:border-primary/50 hover:text-primary transition-colors"
          >
            Subjects
          </Link>
          <Link
            href="/dashboard/faculty/questions"
            className="px-4 py-2 rounded-lg bg-white border border-gray-200 text-sm font-medium text-navy hover:border-primary/50 hover:text-primary transition-colors"
          >
            Question Bank
          </Link>
          <Link
            href="/dashboard/faculty/quizzes"
            className="px-4 py-2 rounded-lg bg-white border border-gray-200 text-sm font-medium text-navy hover:border-primary/50 hover:text-primary transition-colors"
          >
            Quizzes
          </Link>
          <Link
            href="/dashboard/faculty/students"
            className="px-4 py-2 rounded-lg bg-white border border-gray-200 text-sm font-medium text-navy hover:border-primary/50 hover:text-primary transition-colors"
          >
            Students
          </Link>
          <Link
            href="/dashboard/faculty/profile"
            className="px-4 py-2 rounded-lg bg-white border border-gray-200 text-sm font-medium text-navy hover:border-primary/50 hover:text-primary transition-colors"
          >
            Profile
          </Link>
        </div>
      </motion.div>
    </motion.div>
  );
}
