'use client';

import { useEffect, useState, useCallback } from 'react';
import { api } from '@/lib/api';
import { motion } from 'framer-motion';

interface DeletedStudent {
  user_id: number;
  email: string;
  enrollment_no: string | null;
  name: string | null;
  phone: string | null;
  year: number | null;
  semester: number | null;
  batch: string | null;
  deleted_at: string;
}

interface DeletedFaculty {
  user_id: number;
  email: string;
  enrollment_no: string | null;
  name: string | null;
  phone: string | null;
  deleted_at: string;
}

export default function AdminDeletedUsersPage() {
  const [students, setStudents] = useState<DeletedStudent[]>([]);
  const [faculties, setFaculties] = useState<DeletedFaculty[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'students' | 'faculties'>('students');
  const [reactivating, setReactivating] = useState<number | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const load = useCallback(() => {
    setLoadError(null);
    setLoading(true);
    api<{ deletedStudents: DeletedStudent[]; deletedFaculties: DeletedFaculty[] }>('/admin/deleted-users')
      .then((d) => {
        setStudents((d.deletedStudents || []).map((s) => ({
          ...s,
          enrollment_no: (s as any).enrollment_no ?? null,
          name: (s as any).name ?? null,
          phone: (s as any).phone ?? null,
          year: (s as any).year ?? null,
          semester: (s as any).semester ?? null,
          batch: (s as any).batch ?? null,
        })));
        setFaculties((d.deletedFaculties || []).map((f) => ({
          ...f,
          enrollment_no: (f as any).enrollment_no ?? null,
          name: (f as any).name ?? null,
          phone: (f as any).phone ?? null,
        })));
      })
      .catch((err) => {
        setStudents([]);
        setFaculties([]);
        setLoadError(err instanceof Error ? err.message : 'Could not load deleted users.');
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleReactivate = async (userId: number) => {
    setReactivating(userId);
    try {
      await api('/admin/reactivate-user', { method: 'POST', body: { userId } });
      load();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to reactivate user');
    } finally {
      setReactivating(null);
    }
  };

  if (loading) {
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
        <h1 className="text-2xl md:text-3xl font-bold text-navy mt-0.5">Deleted Users</h1>
      </div>
      <p className="text-gray-600 text-sm max-w-2xl">
        Users removed by admin. Reactivating moves them back to the pending list for verification. Quiz attempts for deleted students stay removed.
      </p>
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
          Students ({students.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('faculties')}
          className={`px-4 py-2.5 rounded-lg font-medium transition-colors ${tab === 'faculties' ? 'bg-white text-navy shadow-sm' : 'text-gray-600 hover:text-navy'}`}
        >
          Faculties ({faculties.length})
        </button>
      </div>

      {tab === 'students' && (
        <>
          {students.length === 0 ? (
            <div className="rounded-2xl border border-gray-200 bg-white p-10 text-center text-gray-500 shadow-sm">No deleted students.</div>
          ) : (
            <div className="rounded-2xl border border-gray-200 bg-white overflow-hidden shadow-sm">
              <table className="w-full">
                <thead className="bg-gray-50 border-b border-gray-200">
                  <tr>
                    <th className="text-left py-3.5 px-4 font-medium text-navy">Name</th>
                    <th className="text-left py-3.5 px-4 font-medium text-navy">Email</th>
                    <th className="text-left py-3.5 px-4 font-medium text-navy">Enrollment</th>
                    <th className="text-left py-3.5 px-4 font-medium text-navy">Year / Sem / Batch</th>
                    <th className="text-left py-3.5 px-4 font-medium text-navy">Deleted at</th>
                    <th className="text-left py-3.5 px-4 font-medium text-navy">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {students.map((s) => (
                    <tr key={s.user_id} className="border-b border-gray-100 last:border-0 hover:bg-gray-50/80">
                      <td className="py-3.5 px-4 font-medium text-navy">{s.name ?? '—'}</td>
                      <td className="py-3.5 px-4 text-gray-600">{s.email}</td>
                      <td className="py-3.5 px-4 text-gray-600">{s.enrollment_no ?? '—'}</td>
                      <td className="py-3.5 px-4 text-gray-600">
                        {s.year ?? '—'} / {s.semester ?? '—'} / {s.batch ?? '—'}
                      </td>
                      <td className="py-3.5 px-4 text-sm text-gray-500">
                        {s.deleted_at ? new Date(s.deleted_at).toLocaleString() : '—'}
                      </td>
                      <td className="py-3.5 px-4">
                        <button
                          type="button"
                          onClick={() => handleReactivate(s.user_id)}
                          disabled={reactivating === s.user_id}
                          className="btn-primary rounded-xl text-sm py-1.5 px-3 disabled:opacity-50"
                        >
                          {reactivating === s.user_id ? 'Reactivating...' : 'Reactivate'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      {tab === 'faculties' && (
        <>
          {faculties.length === 0 ? (
            <div className="rounded-2xl border border-gray-200 bg-white p-10 text-center text-gray-500 shadow-sm">No deleted faculties.</div>
          ) : (
            <div className="rounded-2xl border border-gray-200 bg-white overflow-hidden shadow-sm">
              <table className="w-full">
                <thead className="bg-gray-50 border-b border-gray-200">
                  <tr>
                    <th className="text-left py-3.5 px-4 font-medium text-navy">Name</th>
                    <th className="text-left py-3.5 px-4 font-medium text-navy">Email</th>
                    <th className="text-left py-3.5 px-4 font-medium text-navy">Enrollment</th>
                    <th className="text-left py-3.5 px-4 font-medium text-navy">Deleted at</th>
                    <th className="text-left py-3.5 px-4 font-medium text-navy">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {faculties.map((f) => (
                    <tr key={f.user_id} className="border-b border-gray-100 last:border-0 hover:bg-gray-50/80">
                      <td className="py-3.5 px-4 font-medium text-navy">{f.name ?? '—'}</td>
                      <td className="py-3.5 px-4 text-gray-600">{f.email}</td>
                      <td className="py-3.5 px-4 text-gray-600">{f.enrollment_no ?? '—'}</td>
                      <td className="py-3.5 px-4 text-sm text-gray-500">
                        {f.deleted_at ? new Date(f.deleted_at).toLocaleString() : '—'}
                      </td>
                      <td className="py-3.5 px-4">
                        <button
                          type="button"
                          onClick={() => handleReactivate(f.user_id)}
                          disabled={reactivating === f.user_id}
                          className="btn-primary rounded-xl text-sm py-1.5 px-3 disabled:opacity-50"
                        >
                          {reactivating === f.user_id ? 'Reactivating...' : 'Reactivate'}
                        </button>
                      </td>
                    </tr>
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

