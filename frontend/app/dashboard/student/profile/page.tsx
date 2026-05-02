'use client';

import { useEffect, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { api } from '@/lib/api';
import { motion } from 'framer-motion';

const container = {
  hidden: { opacity: 0 },
  show: { opacity: 1, transition: { staggerChildren: 0.06 } },
};

const item = {
  hidden: { opacity: 0, y: 8 },
  show: { opacity: 1, y: 0 },
};

export default function StudentProfilePage() {
  const { user, refreshUser } = useAuth();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage('');
    if (newPassword !== confirmPassword) {
      setMessage('New passwords do not match');
      return;
    }
    setLoading(true);
    try {
      await api('/auth/password', {
        method: 'PATCH',
        body: { current_password: currentPassword, new_password: newPassword, confirm_password: confirmPassword },
      });
      setMessage('Password updated successfully.');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Failed to update password');
    } finally {
      setLoading(false);
    }
  };

  if (!user) return null;

  const fields = [
    { label: 'Email', value: user.email },
    { label: 'Name', value: user.name ?? '—' },
    { label: 'Enrollment No.', value: user.enrollment_no ?? '—' },
    { label: 'Year / Semester', value: `${user.year ?? '—'} / ${user.semester ?? '—'}` },
    { label: 'Batch', value: user.batch ?? '—' },
    { label: 'Phone', value: user.phone ?? '—' },
  ];

  return (
    <motion.div
      initial="hidden"
      animate="show"
      variants={container}
      className="space-y-8 max-w-2xl"
    >
      <motion.div variants={item}>
        <p className="text-sm text-gray-500 uppercase tracking-wide">Account</p>
        <h1 className="text-2xl md:text-3xl font-bold text-navy mt-0.5">Profile</h1>
      </motion.div>

      <motion.div variants={item} className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-semibold text-navy mb-4">Account details</h2>
        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {fields.map((f) => (
            <div key={f.label} className="rounded-xl border border-gray-100 bg-gray-50/50 p-3">
              <dt className="text-xs font-medium text-gray-500 uppercase tracking-wide">{f.label}</dt>
              <dd className="font-medium text-navy mt-0.5">{f.value}</dd>
            </div>
          ))}
        </dl>
      </motion.div>

      <motion.div variants={item} className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-semibold text-navy mb-4">Change password</h2>
        <form onSubmit={handleChangePassword} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Current password</label>
            <input
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="input-field rounded-xl w-full"
              required
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">New password</label>
            <input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="input-field rounded-xl w-full"
              minLength={8}
              required
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Confirm new password</label>
            <input
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="input-field rounded-xl w-full"
              required
            />
          </div>
          {message && (
            <p className={message.startsWith('Password updated') ? 'text-green-600 text-sm font-medium' : 'text-red-600 text-sm font-medium'}>
              {message}
            </p>
          )}
          <button type="submit" disabled={loading} className="btn-primary rounded-xl px-5 py-2.5">
            Update password
          </button>
        </form>
      </motion.div>
    </motion.div>
  );
}
