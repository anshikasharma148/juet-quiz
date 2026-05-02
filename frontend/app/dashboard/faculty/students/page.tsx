'use client';

import { useEffect, useState, useCallback } from 'react';
import { api } from '@/lib/api';
import { motion } from 'framer-motion';

interface StudentRow {
  id: number;
  enrollment_no: string;
  name: string;
  year: number;
  semester: number;
  batch: string;
}

export default function FacultyStudentsPage() {
  const [students, setStudents] = useState<StudentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [year, setYear] = useState<string>('');
  const [semester, setSemester] = useState<string>('');
  const [batch, setBatch] = useState<string>('');

  const load = useCallback(() => {
    setLoading(true);
    const params = new URLSearchParams();
    if (year) params.set('year', year);
    if (semester) params.set('semester', semester);
    if (batch) params.set('batch', batch);
    const q = params.toString();
    api<{ students: StudentRow[] }>(`/faculty/students${q ? `?${q}` : ''}`)
      .then((d) => setStudents(d.students || []))
      .catch(() => setStudents([]))
      .finally(() => setLoading(false));
  }, [year, semester, batch]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.3 }}
      className="space-y-6"
    >
      <div>
        <p className="text-sm text-gray-500 uppercase tracking-wide">Directory</p>
        <h1 className="text-2xl md:text-3xl font-bold text-navy mt-0.5">Students</h1>
        <p className="text-gray-600 text-sm mt-1">Verified students. Filter by year, semester, or batch.</p>
      </div>

      <div className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-end gap-4">
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">Year</label>
            <select
              value={year}
              onChange={(e) => setYear(e.target.value)}
              className="input-field w-32 rounded-xl"
            >
              <option value="">All</option>
              {[1, 2, 3, 4].map((y) => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">Semester</label>
            <select
              value={semester}
              onChange={(e) => setSemester(e.target.value)}
              className="input-field w-32 rounded-xl"
            >
              <option value="">All</option>
              {[1, 2, 3, 4, 5, 6, 7, 8].map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">Batch</label>
            <select
              value={batch}
              onChange={(e) => setBatch(e.target.value)}
              className="input-field w-36 rounded-xl"
            >
              <option value="">All</option>
              <option value="BX">BX (B1–B4)</option>
              <option value="BY">BY (B5–B8)</option>
              <option value="BZ">BZ (B9–B12)</option>
              {['B1','B2','B3','B4','B5','B6','B7','B8','B9','B10','B11','B12'].map((b) => (
                <option key={b} value={b}>{b}</option>
              ))}
            </select>
          </div>
          <button type="button" onClick={() => load()} className="btn-secondary rounded-xl px-4 py-2.5">
            Apply
          </button>
        </div>
      </div>

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="h-14 bg-gray-200/80 rounded-2xl animate-pulse" />
          ))}
        </div>
      ) : students.length === 0 ? (
        <div className="rounded-2xl border border-gray-200 bg-white p-10 text-center text-gray-500 shadow-sm">
          No students match the filters.
        </div>
      ) : (
        <div className="rounded-2xl border border-gray-200 bg-white overflow-hidden shadow-sm">
          <table className="w-full">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                <th className="text-left py-3.5 px-4 font-semibold text-navy text-sm">Name</th>
                <th className="text-left py-3.5 px-4 font-semibold text-navy text-sm">Enrollment</th>
                <th className="text-left py-3.5 px-4 font-semibold text-navy text-sm">Year</th>
                <th className="text-left py-3.5 px-4 font-semibold text-navy text-sm">Semester</th>
                <th className="text-left py-3.5 px-4 font-semibold text-navy text-sm">Batch</th>
              </tr>
            </thead>
            <tbody>
              {students.map((s, i) => (
                <motion.tr
                  key={s.id}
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
                </motion.tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </motion.div>
  );
}
