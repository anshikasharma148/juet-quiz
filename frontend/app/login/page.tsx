'use client';

import { useState, useEffect } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '@/contexts/AuthContext';
import type { LoginType } from '@/contexts/AuthContext';
import { motion } from 'framer-motion';

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loginType, setLoginType] = useState<LoginType>('student');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const { login, user } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (user) {
      router.replace(`/dashboard/${user.loginType}`);
    }
  }, [user, router]);

  if (user) {
    return null;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await login(email, password, loginType);
      router.replace(`/dashboard/${loginType}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-navy-dark via-navy to-primary-dark px-4 py-8 flex items-center justify-center">
      <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-2 gap-10 items-center">
        <motion.div
          initial={{ opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.5 }}
          className="text-white space-y-6"
        >
          <div className="text-left">
            <p className="text-xs uppercase tracking-[0.18em] text-primary-light whitespace-nowrap">
              Jaypee University of Engineering &amp; Technology
            </p>
            <h1 className="text-2xl font-semibold leading-snug mt-1">JUET Online Quiz Portal</h1>
          </div>
          <p className="text-sm text-slate-200/80 max-w-md">
            Secure, structured quizzes for JUET students and faculty. Sign in with your JUET credentials to create,
            assign, or attempt quizzes.
          </p>
          <div className="hidden lg:flex gap-4 text-xs text-slate-200/80">
            <div className="flex-1 border border-white/10 rounded-xl px-4 py-3 bg-white/5 backdrop-blur">
              <p className="font-semibold text-primary-light mb-1">For Students</p>
              <p>Attempt scheduled quizzes, track your attempts, and view results in one place.</p>
            </div>
            <div className="flex-1 border border-white/10 rounded-xl px-4 py-3 bg-white/5 backdrop-blur">
              <p className="font-semibold text-primary-light mb-1">For Faculty</p>
              <p>Create targeted quizzes by year, semester, and batch with rich question types.</p>
            </div>
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.1 }}
          className="w-full"
        >
          <div className="card p-8 lg:p-9 bg-white/95 backdrop-blur">
            <p className="text-sm font-medium text-primary mb-1">Welcome back</p>
            <h2 className="text-xl font-semibold text-navy mb-6">Sign in to your JUET account</h2>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Login as</label>
                <div className="grid grid-cols-3 gap-2">
                  {(['student', 'faculty', 'admin'] as LoginType[]).map((type) => (
                    <button
                      key={type}
                      type="button"
                      onClick={() => setLoginType(type)}
                      className={`py-2.5 rounded-lg text-sm font-medium border transition-all ${
                        loginType === type
                          ? 'bg-primary text-white border-primary shadow-sm'
                          : 'bg-white text-gray-600 border-gray-200 hover:border-primary/60'
                      }`}
                    >
                      {type.charAt(0).toUpperCase() + type.slice(1)}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Email</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="input-field"
                  placeholder={loginType === 'student' ? 'enrollment@juetguna.in' : 'email@example.com'}
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Password</label>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="input-field"
                  required
                />
              </div>
              {error && <p className="text-red-600 text-sm">{error}</p>}
              <button type="submit" disabled={loading} className="btn-primary w-full py-3">
                {loading ? 'Signing in...' : 'Sign in'}
              </button>
            </form>
            <p className="mt-6 text-center text-sm text-gray-600">
              Don&apos;t have an account?{' '}
              <Link href="/register" className="text-primary font-medium hover:underline">
                Register
              </Link>
            </p>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
