'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { api } from '@/lib/api';

type RegType = 'student' | 'faculty';

export default function RegisterPage() {
  const [regType, setRegType] = useState<RegType>('student');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [enrollment_no, setEnrollment_no] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [year, setYear] = useState(1);
  const [semester, setSemester] = useState(1);
  const [batch, setBatch] = useState<string>('B1');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (password !== confirmPassword) {
      setError('Passwords do not match');
      return;
    }
    setLoading(true);
    try {
      if (regType === 'student') {
        await api('/auth/register', {
          method: 'POST',
          body: {
            login_type: 'student',
            email,
            password,
            confirm_password: confirmPassword,
            enrollment_no,
            name,
            year: Number(year),
            semester: Number(semester),
            batch,
            phone,
          },
        });
      } else {
        await api('/auth/register', {
          method: 'POST',
          body: {
            login_type: 'faculty',
            email,
            password,
            confirm_password: confirmPassword,
            enrollment_no,
            name,
            phone,
          },
        });
      }
      setSuccess(true);
      setTimeout(() => router.push('/login'), 2000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed');
    } finally {
      setLoading(false);
    }
  };

  if (success) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-navy-dark via-navy to-primary-dark px-4">
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className="card p-8 text-center max-w-md"
        >
          <p className="text-primary font-semibold">Registration successful.</p>
          <p className="text-gray-600 mt-2">Please wait for admin verification. Redirecting to login...</p>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-navy-dark via-navy to-primary-dark px-4 py-8 flex justify-center items-center overflow-x-hidden">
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
            <h1 className="text-2xl font-semibold leading-snug mt-1">Create your JUET account</h1>
          </div>
          <p className="text-sm text-slate-200/80 max-w-md">
            Register as a JUET student or faculty member to access secure online quizzes, attempts history, and
            powerful question management.
          </p>
          <div className="hidden lg:flex gap-4 text-xs text-slate-200/80">
            <div className="flex-1 border border-white/10 rounded-xl px-4 py-3 bg-white/5 backdrop-blur">
              <p className="font-semibold text-primary-light mb-1">Students</p>
              <p>Use your JUET email and enrollment number. Attempt quizzes assigned to your year, semester, and batch.</p>
            </div>
            <div className="flex-1 border border-white/10 rounded-xl px-4 py-3 bg-white/5 backdrop-blur">
              <p className="font-semibold text-primary-light mb-1">Faculty</p>
              <p>Register with your official email to create subjects, add questions, and conduct quizzes.</p>
            </div>
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
          className="w-full"
        >
          <div className="card p-8 lg:p-9 bg-white/95 backdrop-blur">
            <p className="text-sm font-medium text-primary mb-1">Create account</p>
            <h2 className="text-xl font-semibold text-navy mb-6">Register as Student or Faculty</h2>
            <div className="grid grid-cols-2 gap-2 mb-6">
              {(['student', 'faculty'] as RegType[]).map((type) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => setRegType(type)}
                  className={`py-2.5 rounded-lg text-sm font-medium border transition-all ${
                    regType === type
                      ? 'bg-primary text-white border-primary shadow-sm'
                      : 'bg-white text-gray-600 border-gray-200 hover:border-primary/60'
                  }`}
                >
                  {type.charAt(0).toUpperCase() + type.slice(1)}
                </button>
              ))}
            </div>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Email {regType === 'student' && '(must be @juetguna.in)'}
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="input-field"
                  placeholder={regType === 'student' ? 'enrollment@juetguna.in' : 'email@example.com'}
                  required
                />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Enrollment No.</label>
                  <input
                  type="text"
                  value={enrollment_no}
                  onChange={(e) => setEnrollment_no(e.target.value)}
                  className="input-field"
                  placeholder="e.g. 21IB054"
                  required
                />
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Name</label>
                  <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="input-field"
                  placeholder="Full name"
                  required
                />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Phone</label>
                  <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="input-field"
                  placeholder="10-digit mobile number"
                  required
                />
                </div>
              </div>
              {regType === 'student' && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Year</label>
                    <select value={year} onChange={(e) => setYear(Number(e.target.value))} className="input-field">
                      {[1, 2, 3, 4].map((y) => (
                        <option key={y} value={y}>{y}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Semester</label>
                    <select value={semester} onChange={(e) => setSemester(Number(e.target.value))} className="input-field">
                      {[1, 2, 3, 4, 5, 6, 7, 8].map((s) => (
                        <option key={s} value={s}>{s}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Batch</label>
                    <select value={batch} onChange={(e) => setBatch(e.target.value)} className="input-field">
                      {['B1', 'B2', 'B3', 'B4', 'B5', 'B6', 'B7', 'B8', 'B9', 'B10', 'B11', 'B12'].map((b) => (
                        <option key={b} value={b}>{b}</option>
                      ))}
                    </select>
                  </div>
                </div>
              )}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Password</label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="input-field pr-16"
                      minLength={8}
                      placeholder="At least 8 characters"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      className="absolute inset-y-0 right-2 flex items-center text-xs font-medium text-gray-500 hover:text-primary"
                    >
                      {showPassword ? 'Hide' : 'Show'}
                    </button>
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Confirm password</label>
                  <div className="relative">
                    <input
                      type={showConfirmPassword ? 'text' : 'password'}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      className="input-field pr-16"
                      placeholder="Re-type password"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword((v) => !v)}
                      className="absolute inset-y-0 right-2 flex items-center text-xs font-medium text-gray-500 hover:text-primary"
                    >
                      {showConfirmPassword ? 'Hide' : 'Show'}
                    </button>
                  </div>
                </div>
              </div>
              <p className="text-xs text-gray-500">Password must be at least 8 characters long.</p>
              {error && <p className="text-red-600 text-sm">{error}</p>}
              <button type="submit" disabled={loading} className="btn-primary w-full py-3">
                {loading ? 'Registering...' : 'Register'}
              </button>
            </form>
            <p className="mt-6 text-center text-sm text-gray-600">
              Already have an account? <Link href="/login" className="text-primary font-medium hover:underline">Sign in</Link>
            </p>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
