'use client';

import { useEffect, useState, useCallback } from 'react';
import { api } from '@/lib/api';
import { motion } from 'framer-motion';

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

export default function AdminVerifyPage() {
  const [pendingStudents, setPendingStudents] = useState<PendingStudent[]>([]);
  const [pendingFaculties, setPendingFaculties] = useState<PendingFaculty[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'students' | 'faculties'>('students');
  const [acting, setActing] = useState<number | null>(null);
  const [bulkActing, setBulkActing] = useState(false);
  const [selectedStudents, setSelectedStudents] = useState<Set<number>>(new Set());
  const [selectedFaculties, setSelectedFaculties] = useState<Set<number>>(new Set());
  const [loadError, setLoadError] = useState<string | null>(null);

  const load = useCallback(() => {
    setLoadError(null);
    setLoading(true);
    const timeout = window.setTimeout(() => {
      setLoading(false);
      setLoadError('Request timed out. Make sure the backend is running and try again.');
    }, 10000);
    api<{ pendingStudents: PendingStudent[]; pendingFaculties: PendingFaculty[] }>('/admin/pending-users')
      .then((d) => {
        setPendingStudents(d.pendingStudents || []);
        setPendingFaculties(d.pendingFaculties || []);
        setSelectedStudents(new Set());
        setSelectedFaculties(new Set());
        setLoadError(null);
      })
      .catch((err) => {
        setPendingStudents([]);
        setPendingFaculties([]);
        setLoadError(err instanceof Error ? err.message : 'Could not load pending users.');
      })
      .finally(() => {
        window.clearTimeout(timeout);
        setLoading(false);
      });
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleVerify = async (userId: number, approved: boolean) => {
    setActing(userId);
    try {
      await api('/admin/verify-user', { method: 'POST', body: { userId, approved } });
      load();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed');
    } finally {
      setActing(null);
    }
  };

  const toggleStudent = (userId: number) => {
    setSelectedStudents((prev) => {
      const next = new Set(prev);
      if (next.has(userId)) next.delete(userId);
      else next.add(userId);
      return next;
    });
  };
  const toggleFaculty = (userId: number) => {
    setSelectedFaculties((prev) => {
      const next = new Set(prev);
      if (next.has(userId)) next.delete(userId);
      else next.add(userId);
      return next;
    });
  };
  const selectAllStudents = () => {
    if (selectedStudents.size === pendingStudents.length) setSelectedStudents(new Set());
    else setSelectedStudents(new Set(pendingStudents.map((s) => s.user_id)));
  };
  const selectAllFaculties = () => {
    if (selectedFaculties.size === pendingFaculties.length) setSelectedFaculties(new Set());
    else setSelectedFaculties(new Set(pendingFaculties.map((f) => f.user_id)));
  };

  const handleBulkVerify = async (approved: boolean) => {
    const ids = tab === 'students' ? Array.from(selectedStudents) : Array.from(selectedFaculties);
    if (ids.length === 0) {
      alert('Select at least one user.');
      return;
    }
    setBulkActing(true);
    try {
      await api<{ updated?: number }>('/admin/verify-users', { method: 'POST', body: { userIds: ids, approved } });
      load();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed');
    } finally {
      setBulkActing(false);
    }
  };

  if (loading && !loadError) {
    return (
      <div className="space-y-6">
        <div className="h-10 w-48 bg-gray-200/80 rounded-xl animate-pulse" />
        <div className="space-y-3">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-24 bg-gray-200/80 rounded-2xl animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.3 }} className="space-y-6">
      <div>
        <p className="text-sm text-gray-500 uppercase tracking-wide">Users</p>
        <h1 className="text-2xl md:text-3xl font-bold text-navy mt-0.5">Verify Users</h1>
      </div>
      {loadError && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 flex items-center justify-between gap-4 shadow-sm">
          <p className="text-amber-800 text-sm">{loadError}</p>
          <button type="button" onClick={() => load()} className="btn-secondary rounded-xl text-sm py-1.5 px-3">Retry</button>
        </div>
      )}
      <div className="flex gap-2 p-1 rounded-xl bg-gray-100 w-fit">
        <button
          type="button"
          onClick={() => setTab('students')}
          className={`px-4 py-2.5 rounded-lg font-medium transition-colors ${tab === 'students' ? 'bg-white text-navy shadow-sm' : 'text-gray-600 hover:text-navy'}`}
        >
          Pending Students ({pendingStudents.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('faculties')}
          className={`px-4 py-2.5 rounded-lg font-medium transition-colors ${tab === 'faculties' ? 'bg-white text-navy shadow-sm' : 'text-gray-600 hover:text-navy'}`}
        >
          Pending Faculties ({pendingFaculties.length})
        </button>
      </div>
      {tab === 'students' && (
        <div className="space-y-3">
          {pendingStudents.length === 0 ? (
            <div className="rounded-2xl border border-gray-200 bg-white p-10 text-center text-gray-500 shadow-sm">No pending students.</div>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-4 pb-2">
                <label className="flex items-center gap-2 cursor-pointer font-medium text-navy">
                  <input
                    type="checkbox"
                    checked={pendingStudents.length > 0 && selectedStudents.size === pendingStudents.length}
                    onChange={selectAllStudents}
                    className="rounded border-gray-300 text-primary focus:ring-primary"
                  />
                  Select all ({pendingStudents.length})
                </label>
                <button
                  type="button"
                  onClick={() => handleBulkVerify(true)}
                  disabled={bulkActing || selectedStudents.size === 0}
                  className="btn-primary rounded-xl text-sm py-1.5 px-3 disabled:opacity-50"
                >
                  {bulkActing ? '...' : `Approve selected (${selectedStudents.size})`}
                </button>
                <button
                  type="button"
                  onClick={() => handleBulkVerify(false)}
                  disabled={bulkActing || selectedStudents.size === 0}
                  className="bg-red-100 text-red-700 hover:bg-red-200 font-medium py-1.5 px-3 rounded-xl text-sm disabled:opacity-50"
                >
                  Reject selected
                </button>
              </div>
              {pendingStudents.map((s) => (
                <div key={s.user_id} className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm flex flex-wrap items-center justify-between gap-4 hover:shadow-md transition-shadow">
                  <div className="flex items-start gap-3">
                    <input
                      type="checkbox"
                      checked={selectedStudents.has(s.user_id)}
                      onChange={() => toggleStudent(s.user_id)}
                      className="mt-1 rounded border-gray-300 text-primary focus:ring-primary"
                    />
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="font-medium text-navy">{s.name}</p>
                        {s.rejected_at && (
                          <span className="px-2 py-0.5 rounded text-xs font-medium bg-amber-100 text-amber-800">Rejected</span>
                        )}
                      </div>
                      <p className="text-gray-500 text-sm">{s.email}</p>
                      <p className="text-sm text-gray-600">Enrollment: {s.enrollment_no} · Batch {s.batch ?? '—'} · Year {s.year}, Sem {s.semester} · {s.phone}</p>
                      <p className="text-xs text-gray-400 mt-1">Registered: {new Date(s.created_at).toLocaleString()}</p>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => handleVerify(s.user_id, true)}
                      disabled={acting === s.user_id}
                      className="btn-primary rounded-xl text-sm py-1.5 px-3 disabled:opacity-50"
                    >
                      {acting === s.user_id ? '...' : 'Approve'}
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
                </div>
              ))}
            </>
          )}
        </div>
      )}
      {tab === 'faculties' && (
        <div className="space-y-3">
          {pendingFaculties.length === 0 ? (
            <div className="rounded-2xl border border-gray-200 bg-white p-10 text-center text-gray-500 shadow-sm">No pending faculties.</div>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-4 pb-2">
                <label className="flex items-center gap-2 cursor-pointer font-medium text-navy">
                  <input
                    type="checkbox"
                    checked={pendingFaculties.length > 0 && selectedFaculties.size === pendingFaculties.length}
                    onChange={selectAllFaculties}
                    className="rounded border-gray-300 text-primary focus:ring-primary"
                  />
                  Select all ({pendingFaculties.length})
                </label>
                <button
                  type="button"
                  onClick={() => handleBulkVerify(true)}
                  disabled={bulkActing || selectedFaculties.size === 0}
                  className="btn-primary rounded-xl text-sm py-1.5 px-3 disabled:opacity-50"
                >
                  {bulkActing ? '...' : `Approve selected (${selectedFaculties.size})`}
                </button>
                <button
                  type="button"
                  onClick={() => handleBulkVerify(false)}
                  disabled={bulkActing || selectedFaculties.size === 0}
                  className="bg-red-100 text-red-700 hover:bg-red-200 font-medium py-1.5 px-3 rounded-xl text-sm disabled:opacity-50"
                >
                  Reject selected
                </button>
              </div>
              {pendingFaculties.map((f) => (
                <div key={f.user_id} className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm flex flex-wrap items-center justify-between gap-4 hover:shadow-md transition-shadow">
                  <div className="flex items-start gap-3">
                    <input
                      type="checkbox"
                      checked={selectedFaculties.has(f.user_id)}
                      onChange={() => toggleFaculty(f.user_id)}
                      className="mt-1 rounded border-gray-300 text-primary focus:ring-primary"
                    />
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="font-medium text-navy">{f.name}</p>
                        {f.rejected_at && (
                          <span className="px-2 py-0.5 rounded text-xs font-medium bg-amber-100 text-amber-800">Rejected</span>
                        )}
                      </div>
                      <p className="text-gray-500 text-sm">{f.email}</p>
                      <p className="text-sm text-gray-600">Enrollment: {f.enrollment_no} · {f.phone}</p>
                      <p className="text-xs text-gray-400 mt-1">Registered: {new Date(f.created_at).toLocaleString()}</p>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => handleVerify(f.user_id, true)}
                      disabled={acting === f.user_id}
                      className="btn-primary rounded-xl text-sm py-1.5 px-3 disabled:opacity-50"
                    >
                      {acting === f.user_id ? '...' : 'Approve'}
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
                </div>
              ))}
            </>
          )}
        </div>
      )}
    </motion.div>
  );
}
