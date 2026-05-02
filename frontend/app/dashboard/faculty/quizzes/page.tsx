'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { api } from '@/lib/api';
import { motion, AnimatePresence } from 'framer-motion';

interface Subject {
  id: number;
  name: string;
}

interface Question {
  id: number;
  subject_id: number;
  topic_name?: string | null;
  question_text: string;
  subject_name: string;
  question_type?: string;
}

interface Quiz {
  id: number;
  subject_id: number;
  title: string;
  subject_name: string;
  total_marks: number;
  duration_minutes: number;
  pass_marks: number;
  questions_count: number;
  topic_names?: string[];
  target_batches?: string;
  target_years?: string;
  target_semesters?: string;
  is_published: boolean;
  created_at: string;
}

export default function FacultyQuizzesPage() {
  const [quizzes, setQuizzes] = useState<Quiz[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editQuizId, setEditQuizId] = useState<number | null>(null);
  const [loadingEdit, setLoadingEdit] = useState(false);
  const [form, setForm] = useState({
    subject_id: 0,
    title: '',
    total_marks: 30,
    duration_minutes: 30,
    pass_marks: 12,
    questions_count: 1,
    question_ids: [] as number[],
    topic_names: [] as string[],
    target_batches: '*',
    target_years: '*',
    target_semesters: '*',
  });
  const [error, setError] = useState('');

  const loadQuizzes = () => {
    api<{ quizzes: Quiz[] }>('/faculty/quizzes')
      .then((d) => setQuizzes(d.quizzes || []))
      .catch(() => setQuizzes([]))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadQuizzes();
    api<{ subjects: Subject[] }>('/faculty/subjects').then((d) => setSubjects(d.subjects || [])).catch(() => setSubjects([]));
  }, []);

  useEffect(() => {
    if (form.subject_id) {
      api<{ questions: Question[] }>(`/faculty/questions?subject_id=${form.subject_id}`)
        .then((d) => setQuestions(d.questions || []))
        .catch(() => setQuestions([]));
    } else {
      setQuestions([]);
    }
  }, [form.subject_id]);

  const availableTopics = Array.from(
    new Set(
      questions.map((q) => (q.topic_name && q.topic_name.trim() ? q.topic_name.trim() : 'General'))
    )
  ).sort((a, b) => a.localeCompare(b));

  const filteredQuestions = form.topic_names.length > 0
    ? questions.filter((q) => form.topic_names.includes((q.topic_name && q.topic_name.trim() ? q.topic_name.trim() : 'General')))
    : questions;

  const toggleQuestion = (qid: number) => {
    setForm((f) => ({
      ...f,
      question_ids: f.question_ids.includes(qid)
        ? f.question_ids.filter((id) => id !== qid)
        : [...f.question_ids, qid],
    }));
  };

  const allSelected = filteredQuestions.length > 0 && filteredQuestions.every((q) => form.question_ids.includes(q.id));
  const selectAll = () => {
    setForm((f) => ({
      ...f,
      question_ids: allSelected
        ? f.question_ids.filter((qid) => !filteredQuestions.some((q) => q.id === qid))
        : Array.from(new Set([...f.question_ids, ...filteredQuestions.map((q) => q.id)])),
    }));
  };

  const openEdit = (quiz: Quiz) => {
    setEditQuizId(quiz.id);
    setError('');
    setLoadingEdit(true);
    api<{ quiz: Quiz & { question_ids?: number[] } }>(`/faculty/quizzes/${quiz.id}`)
      .then((d) => {
        const q = d.quiz;
        setForm({
          subject_id: q.subject_id,
          title: q.title,
          total_marks: q.total_marks,
          duration_minutes: q.duration_minutes,
          pass_marks: q.pass_marks,
          questions_count: q.questions_count,
          question_ids: q.question_ids ?? [],
          topic_names: (q as Quiz & { topic_names?: string[] }).topic_names ?? [],
          target_batches: q.target_batches ?? '*',
          target_years: q.target_years ?? '*',
          target_semesters: q.target_semesters ?? '*',
        });
        setShowForm(true);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load quiz'))
      .finally(() => setLoadingEdit(false));
  };

  const closeForm = () => {
    setShowForm(false);
    setEditQuizId(null);
    setForm({
      subject_id: subjects[0]?.id ?? 0,
      title: '',
      total_marks: 30,
      duration_minutes: 30,
      pass_marks: 12,
      questions_count: 1,
      question_ids: [],
      topic_names: [],
      target_batches: '*',
      target_years: '*',
      target_semesters: '*',
    });
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (form.question_ids.length === 0) {
      setError('Select at least one question for the pool.');
      return;
    }
    if (form.questions_count > form.question_ids.length) {
      setError(`Questions per attempt (${form.questions_count}) cannot exceed the number of questions in the pool (${form.question_ids.length}).`);
      return;
    }
    try {
      if (editQuizId) {
        await api(`/faculty/quizzes/${editQuizId}`, {
          method: 'PATCH',
          body: {
            subject_id: form.subject_id,
            title: form.title,
            total_marks: form.total_marks,
            duration_minutes: form.duration_minutes,
            pass_marks: form.pass_marks,
            questions_count: form.questions_count,
            question_ids: form.question_ids,
            topic_names: form.topic_names,
            target_batches: form.target_batches,
            target_years: form.target_years,
            target_semesters: form.target_semesters,
          },
        });
        closeForm();
      } else {
        await api('/faculty/quizzes', {
          method: 'POST',
          body: {
            subject_id: form.subject_id,
            title: form.title,
            total_marks: form.total_marks,
            duration_minutes: form.duration_minutes,
            pass_marks: form.pass_marks,
            questions_count: form.questions_count,
            question_ids: form.question_ids,
            topic_names: form.topic_names,
            target_batches: form.target_batches,
            target_years: form.target_years,
            target_semesters: form.target_semesters,
          },
        });
        setForm({
          subject_id: subjects[0]?.id ?? 0,
          title: '',
          total_marks: 30,
          duration_minutes: 30,
          pass_marks: 12,
          questions_count: 1,
          question_ids: [],
          topic_names: [],
          target_batches: '*',
          target_years: '*',
          target_semesters: '*',
        });
        setShowForm(false);
      }
      loadQuizzes();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed');
    }
  };

  const handlePublish = async (id: number, is_published: boolean) => {
    try {
      await api(`/faculty/quizzes/${id}`, { method: 'PATCH', body: { is_published } });
      loadQuizzes();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed');
    }
  };

  const handleDelete = async (id: number) => {
    if (!confirm('Delete this quiz? Attempts will be lost.')) return;
    try {
      await api(`/faculty/quizzes/${id}`, { method: 'DELETE' });
      loadQuizzes();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed');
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
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.3 }}
      className="space-y-6"
    >
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <p className="text-sm text-gray-500 uppercase tracking-wide">Assessments</p>
          <h1 className="text-2xl md:text-3xl font-bold text-navy mt-0.5">Quizzes</h1>
        </div>
        <button
          type="button"
          onClick={() => {
            if (showForm) closeForm();
            else {
              setEditQuizId(null);
              setShowForm(true);
            }
          }}
          className="btn-primary rounded-xl px-5 py-2.5 shrink-0"
          disabled={loadingEdit}
        >
          {loadingEdit ? 'Loading...' : showForm ? 'Cancel' : 'Create quiz'}
        </button>
      </div>

      <AnimatePresence>
        {showForm && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden"
          >
            <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
              <h2 className="text-lg font-semibold text-navy mb-4">{editQuizId ? 'Edit quiz' : 'New quiz'}</h2>
              <form onSubmit={handleCreate} className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Subject</label>
                    <select
                      value={form.subject_id}
                      onChange={(e) => setForm((f) => ({ ...f, subject_id: Number(e.target.value), question_ids: [], topic_names: [] }))}
                      className="input-field rounded-xl"
                      required
                    >
                      <option value={0}>Select</option>
                      {subjects.map((s) => (
                        <option key={s.id} value={s.id}>{s.name}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Quiz title</label>
                    <input
                      type="text"
                      value={form.title}
                      onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                      className="input-field rounded-xl"
                      placeholder="e.g. Mid-term Quiz 1"
                      required
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Target batches</label>
                  <select
                    value={form.target_batches === '*' || ['BX','BY','BZ'].includes(form.target_batches) ? form.target_batches : 'custom'}
                    onChange={(e) => {
                      const v = e.target.value;
                      setForm((f) => ({ ...f, target_batches: v === 'custom' ? 'B1' : v }));
                    }}
                    className="input-field rounded-xl"
                  >
                    <option value="*">All batches</option>
                    <option value="BX">BX (B1–B4)</option>
                    <option value="BY">BY (B5–B8)</option>
                    <option value="BZ">BZ (B9–B12)</option>
                    <option value="custom">Specific batches…</option>
                  </select>
                  {(form.target_batches === 'custom' || (form.target_batches !== '*' && !['BX','BY','BZ'].includes(form.target_batches))) && (
                    <div className="mt-2 flex flex-wrap gap-2">
                      {['B1','B2','B3','B4','B5','B6','B7','B8','B9','B10','B11','B12'].map((b) => {
                        const selected = form.target_batches.split(',').map((s) => s.trim()).includes(b);
                        return (
                          <label key={b} className="flex items-center gap-1.5 cursor-pointer rounded-lg border border-gray-200 px-2.5 py-1.5 text-sm hover:bg-gray-50">
                            <input
                              type="checkbox"
                              checked={selected}
                              onChange={() => {
                                const list = form.target_batches.split(',').map((s) => s.trim()).filter(Boolean);
                                if (list.includes(b)) {
                                  setForm((f) => ({ ...f, target_batches: list.filter((x) => x !== b).join(',') || 'B1' }));
                                } else {
                                  setForm((f) => ({ ...f, target_batches: [...list, b].join(',') }));
                                }
                              }}
                            />
                            <span>{b}</span>
                          </label>
                        );
                      })}
                    </div>
                  )}
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Target years</label>
                  <div className="flex flex-wrap gap-2">
                    <label className="flex items-center gap-1.5 cursor-pointer rounded-lg border border-gray-200 px-2.5 py-1.5 text-sm hover:bg-gray-50">
                      <input
                        type="checkbox"
                        checked={form.target_years === '*'}
                        onChange={(e) => setForm((f) => ({ ...f, target_years: e.target.checked ? '*' : '1' }))}
                      />
                      <span>All</span>
                    </label>
                    {[1, 2, 3, 4].map((y) => {
                      const list = form.target_years === '*' ? [] : form.target_years.split(',').map((s) => s.trim()).filter(Boolean);
                      const checked = form.target_years === '*' || list.includes(String(y));
                      return (
                        <label key={y} className="flex items-center gap-1.5 cursor-pointer rounded-lg border border-gray-200 px-2.5 py-1.5 text-sm hover:bg-gray-50">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => {
                              if (form.target_years === '*') {
                                setForm((f) => ({ ...f, target_years: String(y) }));
                              } else {
                                const next = list.includes(String(y)) ? list.filter((x) => x !== String(y)) : [...list, String(y)];
                                setForm((f) => ({ ...f, target_years: next.length ? next.join(',') : '*' }));
                              }
                            }}
                          />
                          <span>Year {y}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Target semesters</label>
                  <div className="flex flex-wrap gap-2">
                    <label className="flex items-center gap-1.5 cursor-pointer rounded-lg border border-gray-200 px-2.5 py-1.5 text-sm hover:bg-gray-50">
                      <input
                        type="checkbox"
                        checked={form.target_semesters === '*'}
                        onChange={(e) => setForm((f) => ({ ...f, target_semesters: e.target.checked ? '*' : '1' }))}
                      />
                      <span>All</span>
                    </label>
                    {[1, 2, 3, 4, 5, 6, 7, 8].map((s) => {
                      const list = form.target_semesters === '*' ? [] : form.target_semesters.split(',').map((x) => x.trim()).filter(Boolean);
                      const checked = form.target_semesters === '*' || list.includes(String(s));
                      return (
                        <label key={s} className="flex items-center gap-1.5 cursor-pointer rounded-lg border border-gray-200 px-2.5 py-1.5 text-sm hover:bg-gray-50">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => {
                              if (form.target_semesters === '*') {
                                setForm((f) => ({ ...f, target_semesters: String(s) }));
                              } else {
                                const next = list.includes(String(s)) ? list.filter((x) => x !== String(s)) : [...list, String(s)];
                                setForm((f) => ({ ...f, target_semesters: next.length ? next.join(',') : '*' }));
                              }
                            }}
                          />
                          <span>Sem {s}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Total marks</label>
                    <input
                      type="number"
                      min={1}
                      value={form.total_marks}
                      onChange={(e) => setForm((f) => ({ ...f, total_marks: Number(e.target.value) }))}
                      className="input-field rounded-xl"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Duration (min)</label>
                    <input
                      type="number"
                      min={1}
                      value={form.duration_minutes}
                      onChange={(e) => setForm((f) => ({ ...f, duration_minutes: Number(e.target.value) }))}
                      className="input-field rounded-xl"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Pass marks</label>
                    <input
                      type="number"
                      min={0}
                      value={form.pass_marks}
                      onChange={(e) => setForm((f) => ({ ...f, pass_marks: Number(e.target.value) }))}
                      className="input-field rounded-xl"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Questions per attempt</label>
                    <input
                      type="number"
                      min={1}
                      value={form.questions_count}
                      onChange={(e) => setForm((f) => ({ ...f, questions_count: Math.max(1, Number(e.target.value) || 1) }))}
                      className="input-field rounded-xl"
                      title="How many questions each student gets when they take the quiz (from the pool)"
                    />
                  </div>
                </div>
                {form.subject_id > 0 && (
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Topic folder(s)</label>
                    <p className="text-xs text-gray-500 mb-2">
                      Choose one or more topics, then select questions from those topic folders.
                    </p>
                    <div className="flex flex-wrap gap-2 mb-3">
                      {availableTopics.map((topic) => {
                        const checked = form.topic_names.includes(topic);
                        return (
                          <label key={topic} className="inline-flex items-center gap-2 rounded-lg border border-gray-200 px-3 py-1.5 text-sm cursor-pointer hover:bg-gray-50">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => {
                                setForm((f) => {
                                  const next = checked
                                    ? f.topic_names.filter((name) => name !== topic)
                                    : [...f.topic_names, topic];
                                  return {
                                    ...f,
                                    topic_names: next,
                                    question_ids: f.question_ids.filter((qid) => {
                                      if (next.length === 0) return true;
                                      const found = questions.find((q) => q.id === qid);
                                      const qTopic = found?.topic_name?.trim() || 'General';
                                      return next.includes(qTopic);
                                    }),
                                  };
                                });
                              }}
                            />
                            <span>{topic}</span>
                          </label>
                        );
                      })}
                      {availableTopics.length === 0 && (
                        <p className="text-sm text-gray-500">No topics found yet. Add topic/folder names in Question Bank.</p>
                      )}
                    </div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Question pool
                    </label>
                    <p className="text-xs text-gray-500 mb-2">
                      Select questions for the pool. Each attempt draws &quot;Questions per attempt&quot; at random.
                    </p>
                    <div className="max-h-48 overflow-y-auto rounded-xl border border-gray-200 p-3 space-y-2 bg-gray-50/50">
                      {filteredQuestions.length > 0 && (
                        <label className="flex items-center gap-2 cursor-pointer pb-2 border-b border-gray-200 mb-2">
                          <input type="checkbox" checked={allSelected} onChange={selectAll} />
                          <span className="text-sm font-medium text-navy">Select all</span>
                        </label>
                      )}
                      {filteredQuestions.map((q) => (
                        <label key={q.id} className="flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={form.question_ids.includes(q.id)}
                            onChange={() => toggleQuestion(q.id)}
                          />
                          <span className="text-xs font-medium px-1.5 py-0.5 rounded-lg bg-primary/10 text-primary shrink-0">
                            {q.question_type === 'mcq' ? 'MCQ' : q.question_type === 'coding' ? 'Coding' : q.question_type === 'descriptive' ? 'Descriptive' : 'Q'}
                          </span>
                          <span className="text-[11px] font-medium px-1.5 py-0.5 rounded-lg bg-gray-100 text-gray-600 shrink-0">
                            {q.topic_name?.trim() || 'General'}
                          </span>
                          <span className="text-sm line-clamp-1">{q.question_text}</span>
                        </label>
                      ))}
                      {filteredQuestions.length === 0 && (
                        <p className="text-gray-500 text-sm">
                          {questions.length === 0
                            ? 'No questions in this subject.'
                            : 'No questions match the selected topic folder(s).'}
                        </p>
                      )}
                    </div>
                    <p className="text-sm text-gray-500 mt-1">Selected: {form.question_ids.length}</p>
                  </div>
                )}
                {error && <p className="text-red-600 text-sm">{error}</p>}
                <button type="submit" className="btn-primary rounded-xl">{editQuizId ? 'Save changes' : 'Create quiz'}</button>
              </form>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="space-y-3">
        {quizzes.length === 0 ? (
          <div className="rounded-2xl border border-gray-200 bg-white p-10 text-center text-gray-500 shadow-sm">
            No quizzes yet.
          </div>
        ) : (
          quizzes.map((q, i) => (
            <motion.div
              key={q.id}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.03 }}
              className="rounded-2xl border border-gray-200 bg-white p-4 flex flex-wrap items-center justify-between gap-4 shadow-sm hover:shadow-md transition-shadow"
            >
              <div className="flex items-center gap-3">
                <div className="h-12 w-12 rounded-xl bg-primary/10 flex items-center justify-center shrink-0">
                  <span className="text-primary font-bold text-lg">Q</span>
                </div>
                <div>
                  <h2 className="font-semibold text-navy">{q.title}</h2>
                  <p className="text-gray-500 text-sm">{q.subject_name}</p>
                  <p className="text-sm text-gray-600 mt-0.5">
                    {q.questions_count} questions · {q.duration_minutes} min · Pass: {q.pass_marks}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className={`px-2.5 py-1 rounded-lg text-sm font-medium ${q.is_published ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-600'}`}>
                  {q.is_published ? 'Published' : 'Draft'}
                </span>
                <button
                  type="button"
                  onClick={() => openEdit(q)}
                  className="text-sm text-navy font-medium hover:bg-gray-100 px-2.5 py-1 rounded-lg transition-colors"
                >
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => handlePublish(q.id, !q.is_published)}
                  className="text-sm text-primary font-medium hover:bg-primary/10 px-2.5 py-1 rounded-lg transition-colors"
                >
                  {q.is_published ? 'Unpublish' : 'Publish'}
                </button>
                <Link
                  href={`/dashboard/faculty/quizzes/${q.id}`}
                  className="text-sm text-navy font-medium hover:bg-gray-100 px-2.5 py-1 rounded-lg transition-colors"
                >
                  Attempts
                </Link>
                <button
                  type="button"
                  onClick={() => handleDelete(q.id)}
                  className="text-red-600 text-sm font-medium hover:bg-red-50 px-2.5 py-1 rounded-lg transition-colors"
                >
                  Delete
                </button>
              </div>
            </motion.div>
          ))
        )}
      </div>
    </motion.div>
  );
}
