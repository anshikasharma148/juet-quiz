'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { motion } from 'framer-motion';

interface VerifiedStudent {
  user_id: number;
  student_id: number;
  email: string;
  enrollment_no: string;
  name: string;
  phone: string;
  year: number;
  semester: number;
  batch: string;
  created_at: string;
}

interface VerifiedFaculty {
  user_id: number;
  faculty_id: number;
  email: string;
  enrollment_no: string;
  name: string;
  phone: string;
  created_at: string;
}

export default function AdminVerifiedPage() {
  const [students, setStudents] = useState<VerifiedStudent[]>([]);
  const [faculties, setFaculties] = useState<VerifiedFaculty[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'students' | 'faculties'>('students');
  const [editing, setEditing] = useState<number | null>(null);
  const [deleting, setDeleting] = useState<number | null>(null);
  const [showAddStudent, setShowAddStudent] = useState(false);
  const [showAddFaculty, setShowAddFaculty] = useState(false);
  const [formError, setFormError] = useState('');

  const load = () => {
    api<{ students: VerifiedStudent[]; faculties: VerifiedFaculty[] }>('/admin/verified-users')
      .then((d) => {
        setStudents(d.students || []);
        setFaculties(d.faculties || []);
      })
      .catch(() => {
        setStudents([]);
        setFaculties([]);
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  const handleDeleteStudent = async (userId: number) => {
    if (!confirm('Remove this student from verified list? They will no longer be able to log in.')) return;
    setDeleting(userId);
    try {
      await api(`/admin/students/${userId}`, { method: 'DELETE' });
      load();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed');
    } finally {
      setDeleting(null);
    }
  };

  const handleDeleteFaculty = async (userId: number) => {
    if (!confirm('Remove this faculty from verified list? They will no longer be able to log in.')) return;
    setDeleting(userId);
    try {
      await api(`/admin/faculties/${userId}`, { method: 'DELETE' });
      load();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed');
    } finally {
      setDeleting(null);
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
        <h1 className="text-2xl md:text-3xl font-bold text-navy mt-0.5">Verified Users</h1>
      </div>
      <div className="flex gap-2 p-1 rounded-xl bg-gray-100 w-fit">
        <button
          type="button"
          onClick={() => { setTab('students'); setShowAddStudent(false); setShowAddFaculty(false); }}
          className={`px-4 py-2.5 rounded-lg font-medium transition-colors ${tab === 'students' ? 'bg-white text-navy shadow-sm' : 'text-gray-600 hover:text-navy'}`}
        >
          Students ({students.length})
        </button>
        <button
          type="button"
          onClick={() => { setTab('faculties'); setShowAddStudent(false); setShowAddFaculty(false); }}
          className={`px-4 py-2.5 rounded-lg font-medium transition-colors ${tab === 'faculties' ? 'bg-white text-navy shadow-sm' : 'text-gray-600 hover:text-navy'}`}
        >
          Faculties ({faculties.length})
        </button>
      </div>

      {tab === 'students' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button type="button" onClick={() => setShowAddStudent(true)} className="btn-primary rounded-xl">
              Add Student
            </button>
          </div>
          {showAddStudent && (
            <AddStudentForm
              onSuccess={() => { setShowAddStudent(false); setFormError(''); load(); }}
              onCancel={() => { setShowAddStudent(false); setFormError(''); }}
              formError={formError}
              setFormError={setFormError}
            />
          )}
          {students.length === 0 ? (
            <div className="rounded-2xl border border-gray-200 bg-white p-10 text-center text-gray-500 shadow-sm">No verified students.</div>
          ) : (
            <div className="space-y-3">
              {students.map((s) => (
                <StudentRow
                  key={s.user_id}
                  student={s}
                  editing={editing}
                  setEditing={setEditing}
                  onSave={load}
                  onDelete={handleDeleteStudent}
                  deleting={deleting}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'faculties' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button type="button" onClick={() => setShowAddFaculty(true)} className="btn-primary rounded-xl">
              Add Faculty
            </button>
          </div>
          {showAddFaculty && (
            <AddFacultyForm
              onSuccess={() => { setShowAddFaculty(false); setFormError(''); load(); }}
              onCancel={() => { setShowAddFaculty(false); setFormError(''); }}
              formError={formError}
              setFormError={setFormError}
            />
          )}
          {faculties.length === 0 ? (
            <div className="rounded-2xl border border-gray-200 bg-white p-10 text-center text-gray-500 shadow-sm">No verified faculties.</div>
          ) : (
            <div className="space-y-3">
              {faculties.map((f) => (
                <FacultyRow
                  key={f.user_id}
                  faculty={f}
                  editing={editing}
                  setEditing={setEditing}
                  onSave={load}
                  onDelete={handleDeleteFaculty}
                  deleting={deleting}
                />
              ))}
            </div>
          )}
        </div>
      )}
    </motion.div>
  );
}

function AddStudentForm({
  onSuccess,
  onCancel,
  formError,
  setFormError,
}: {
  onSuccess: () => void;
  onCancel: () => void;
  formError: string;
  setFormError: (s: string) => void;
}) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [enrollment_no, setEnrollment_no] = useState('');
  const [name, setName] = useState('');
  const [year, setYear] = useState(1);
  const [semester, setSemester] = useState(1);
  const [batch, setBatch] = useState('B1');
  const [phone, setPhone] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    setSubmitting(true);
    try {
      await api('/admin/students', {
        method: 'POST',
        body: { email, password, enrollment_no, name, year, semester, batch, phone },
      });
      onSuccess();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
      <h2 className="font-semibold text-navy mb-4">Add Student</h2>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div><label className="block text-sm font-medium text-gray-700 mb-1">Email (@juetguna.in)</label><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="input-field rounded-xl" placeholder="name@juetguna.in" required /></div>
        <div><label className="block text-sm font-medium text-gray-700 mb-1">Password</label><input type="password" value={password} onChange={(e) => setPassword(e.target.value)} className="input-field rounded-xl" minLength={8} required /></div>
        <div><label className="block text-sm font-medium text-gray-700 mb-1">Enrollment No.</label><input type="text" value={enrollment_no} onChange={(e) => setEnrollment_no(e.target.value)} className="input-field rounded-xl" required /></div>
        <div><label className="block text-sm font-medium text-gray-700 mb-1">Name</label><input type="text" value={name} onChange={(e) => setName(e.target.value)} className="input-field rounded-xl" required /></div>
        <div className="grid grid-cols-2 gap-4">
          <div><label className="block text-sm font-medium text-gray-700 mb-1">Year</label><select value={year} onChange={(e) => setYear(Number(e.target.value))} className="input-field rounded-xl">{[1, 2, 3, 4].map((y) => <option key={y} value={y}>{y}</option>)}</select></div>
          <div><label className="block text-sm font-medium text-gray-700 mb-1">Semester</label><select value={semester} onChange={(e) => setSemester(Number(e.target.value))} className="input-field rounded-xl">{[1, 2, 3, 4, 5, 6, 7, 8].map((s) => <option key={s} value={s}>{s}</option>)}</select></div>
        </div>
        <div><label className="block text-sm font-medium text-gray-700 mb-1">Batch</label><select value={batch} onChange={(e) => setBatch(e.target.value)} className="input-field rounded-xl">{['B1','B2','B3','B4','B5','B6','B7','B8','B9','B10','B11','B12'].map((b) => <option key={b} value={b}>{b}</option>)}</select></div>
        <div><label className="block text-sm font-medium text-gray-700 mb-1">Phone (10+ digits)</label><input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} className="input-field rounded-xl" minLength={10} required /></div>
        {formError && <p className="text-red-600 text-sm">{formError}</p>}
        <div className="flex gap-2"><button type="submit" disabled={submitting} className="btn-primary rounded-xl">Create</button><button type="button" onClick={onCancel} className="btn-secondary rounded-xl">Cancel</button></div>
      </form>
    </div>
  );
}

function AddFacultyForm({
  onSuccess,
  onCancel,
  formError,
  setFormError,
}: {
  onSuccess: () => void;
  onCancel: () => void;
  formError: string;
  setFormError: (s: string) => void;
}) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [enrollment_no, setEnrollment_no] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    setSubmitting(true);
    try {
      await api('/admin/faculties', { method: 'POST', body: { email, password, enrollment_no, name, phone } });
      onSuccess();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
      <h2 className="font-semibold text-navy mb-4">Add Faculty</h2>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div><label className="block text-sm font-medium text-gray-700 mb-1">Email</label><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="input-field rounded-xl" required /></div>
        <div><label className="block text-sm font-medium text-gray-700 mb-1">Password</label><input type="password" value={password} onChange={(e) => setPassword(e.target.value)} className="input-field rounded-xl" minLength={8} required /></div>
        <div><label className="block text-sm font-medium text-gray-700 mb-1">Enrollment No.</label><input type="text" value={enrollment_no} onChange={(e) => setEnrollment_no(e.target.value)} className="input-field rounded-xl" required /></div>
        <div><label className="block text-sm font-medium text-gray-700 mb-1">Name</label><input type="text" value={name} onChange={(e) => setName(e.target.value)} className="input-field rounded-xl" required /></div>
        <div><label className="block text-sm font-medium text-gray-700 mb-1">Phone (10+ digits)</label><input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} className="input-field rounded-xl" minLength={10} required /></div>
        {formError && <p className="text-red-600 text-sm">{formError}</p>}
        <div className="flex gap-2"><button type="submit" disabled={submitting} className="btn-primary rounded-xl">Create</button><button type="button" onClick={onCancel} className="btn-secondary rounded-xl">Cancel</button></div>
      </form>
    </div>
  );
}

function StudentRow({
  student,
  editing,
  setEditing,
  onSave,
  onDelete,
  deleting,
}: {
  student: VerifiedStudent;
  editing: number | null;
  setEditing: (id: number | null) => void;
  onSave: () => void;
  onDelete: (userId: number) => void;
  deleting: number | null;
}) {
  const [name, setName] = useState(student.name);
  const [year, setYear] = useState(student.year);
  const [semester, setSemester] = useState(student.semester);
  const [batch, setBatch] = useState(student.batch ?? 'B1');
  const [phone, setPhone] = useState(student.phone);
  const [saving, setSaving] = useState(false);

  const isEditing = editing === student.user_id;

  const handleSave = async () => {
    setSaving(true);
    try {
      await api(`/admin/students/${student.user_id}`, { method: 'PATCH', body: { name, year, semester, batch, phone } });
      setEditing(null);
      onSave();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm flex flex-wrap items-center justify-between gap-4 hover:shadow-md transition-shadow">
      <div className="min-w-0 flex-1">
        {!isEditing ? (
          <>
            <p className="font-medium text-navy">{student.name}</p>
            <p className="text-gray-500 text-sm">{student.email}</p>
            <p className="text-sm text-gray-600">Enrollment: {student.enrollment_no} · Batch {student.batch ?? '—'} · Year {student.year}, Sem {student.semester} · {student.phone}</p>
          </>
        ) : (
          <div className="grid grid-cols-2 gap-2 max-w-md">
            <input type="text" value={name} onChange={(e) => setName(e.target.value)} className="input-field rounded-xl col-span-2" placeholder="Name" />
            <select value={year} onChange={(e) => setYear(Number(e.target.value))} className="input-field rounded-xl"><option value={1}>1</option><option value={2}>2</option><option value={3}>3</option><option value={4}>4</option></select>
            <select value={semester} onChange={(e) => setSemester(Number(e.target.value))} className="input-field rounded-xl"><option value={1}>1</option><option value={2}>2</option><option value={3}>3</option><option value={4}>4</option><option value={5}>5</option><option value={6}>6</option><option value={7}>7</option><option value={8}>8</option></select>
            <select value={batch} onChange={(e) => setBatch(e.target.value)} className="input-field rounded-xl">{['B1','B2','B3','B4','B5','B6','B7','B8','B9','B10','B11','B12'].map((b) => <option key={b} value={b}>{b}</option>)}</select>
            <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} className="input-field rounded-xl" placeholder="Phone" />
          </div>
        )}
      </div>
      <div className="flex gap-2">
        {!isEditing ? (
          <>
            <button type="button" onClick={() => setEditing(student.user_id)} className="text-primary text-sm font-medium hover:underline">Edit</button>
            <button type="button" onClick={() => onDelete(student.user_id)} disabled={deleting === student.user_id} className="text-red-600 text-sm hover:underline disabled:opacity-50">{deleting === student.user_id ? '...' : 'Delete'}</button>
          </>
        ) : (
          <>
            <button type="button" onClick={handleSave} disabled={saving} className="btn-primary rounded-xl text-sm py-1.5 px-3">Save</button>
            <button type="button" onClick={() => { setEditing(null); setName(student.name); setYear(student.year); setSemester(student.semester); setBatch(student.batch ?? 'B1'); setPhone(student.phone); }} className="btn-secondary rounded-xl text-sm py-1.5 px-3">Cancel</button>
          </>
        )}
      </div>
    </div>
  );
}

function FacultyRow({
  faculty,
  editing,
  setEditing,
  onSave,
  onDelete,
  deleting,
}: {
  faculty: VerifiedFaculty;
  editing: number | null;
  setEditing: (id: number | null) => void;
  onSave: () => void;
  onDelete: (userId: number) => void;
  deleting: number | null;
}) {
  const [name, setName] = useState(faculty.name);
  const [phone, setPhone] = useState(faculty.phone);
  const [saving, setSaving] = useState(false);

  const isEditing = editing === faculty.user_id;

  const handleSave = async () => {
    setSaving(true);
    try {
      await api(`/admin/faculties/${faculty.user_id}`, { method: 'PATCH', body: { name, phone } });
      setEditing(null);
      onSave();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm flex flex-wrap items-center justify-between gap-4 hover:shadow-md transition-shadow">
      <div className="min-w-0 flex-1">
        {!isEditing ? (
          <>
            <p className="font-medium text-navy">{faculty.name}</p>
            <p className="text-gray-500 text-sm">{faculty.email}</p>
            <p className="text-sm text-gray-600">Enrollment: {faculty.enrollment_no} · {faculty.phone}</p>
          </>
        ) : (
          <div className="flex gap-2 flex-wrap">
            <input type="text" value={name} onChange={(e) => setName(e.target.value)} className="input-field rounded-xl w-48" placeholder="Name" />
            <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} className="input-field rounded-xl w-40" placeholder="Phone" />
          </div>
        )}
      </div>
      <div className="flex gap-2">
        {!isEditing ? (
          <>
            <button type="button" onClick={() => setEditing(faculty.user_id)} className="text-primary text-sm font-medium hover:underline">Edit</button>
            <button type="button" onClick={() => onDelete(faculty.user_id)} disabled={deleting === faculty.user_id} className="text-red-600 text-sm hover:underline disabled:opacity-50">{deleting === faculty.user_id ? '...' : 'Delete'}</button>
          </>
        ) : (
          <>
            <button type="button" onClick={handleSave} disabled={saving} className="btn-primary rounded-xl text-sm py-1.5 px-3">Save</button>
            <button type="button" onClick={() => { setEditing(null); setName(faculty.name); setPhone(faculty.phone); }} className="btn-secondary rounded-xl text-sm py-1.5 px-3">Cancel</button>
          </>
        )}
      </div>
    </div>
  );
}
