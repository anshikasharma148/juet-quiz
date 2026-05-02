'use client';

import { useEffect, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { api } from '@/lib/api';
import { motion } from 'framer-motion';

export default function FacultyProfilePage() {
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

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.3 }}
      className="space-y-8 max-w-2xl"
    >
      <div>
        <p className="text-sm text-gray-500 uppercase tracking-wide">Account</p>
        <h1 className="text-2xl md:text-3xl font-bold text-navy mt-0.5">Profile</h1>
      </div>

      <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
        <h2 className="font-semibold text-navy mb-4">Account details</h2>
        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
          <div className="rounded-xl bg-gray-50 p-3">
            <dt className="text-gray-500 text-xs uppercase tracking-wide">Email</dt>
            <dd className="font-medium text-navy mt-0.5">{user.email}</dd>
          </div>
          <div className="rounded-xl bg-gray-50 p-3">
            <dt className="text-gray-500 text-xs uppercase tracking-wide">Name</dt>
            <dd className="font-medium text-navy mt-0.5">{user.name ?? '—'}</dd>
          </div>
          <div className="rounded-xl bg-gray-50 p-3">
            <dt className="text-gray-500 text-xs uppercase tracking-wide">Enrollment No.</dt>
            <dd className="font-medium text-navy mt-0.5">{user.enrollment_no ?? '—'}</dd>
          </div>
          <div className="rounded-xl bg-gray-50 p-3">
            <dt className="text-gray-500 text-xs uppercase tracking-wide">Phone</dt>
            <dd className="font-medium text-navy mt-0.5">{user.phone ?? '—'}</dd>
          </div>
        </dl>
      </div>

      <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
        <h2 className="font-semibold text-navy mb-4">Change password</h2>
        <form onSubmit={handleChangePassword} className="space-y-4 max-w-md">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Current password</label>
            <input
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="input-field rounded-xl"
              required
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">New password</label>
            <input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="input-field rounded-xl"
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
              className="input-field rounded-xl"
              required
            />
          </div>
          {message && (
            <p className={message.startsWith('Password updated') ? 'text-green-600 text-sm' : 'text-red-600 text-sm'}>
              {message}
            </p>
          )}
          <button type="submit" disabled={loading} className="btn-primary rounded-xl">
            {loading ? 'Updating...' : 'Update password'}
          </button>
        </form>
      </div>
    </motion.div>
  );
}
