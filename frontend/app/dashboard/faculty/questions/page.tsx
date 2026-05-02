'use client';

import { useEffect, useState, useRef, useCallback } from 'react';
import { api, apiUpload, getImageUrl } from '@/lib/api';
import { motion } from 'framer-motion';

type QuestionType = 'mcq' | 'descriptive' | 'coding';
const OPTION_LABELS = ['A', 'B', 'C', 'D'] as const;
type OptionLabel = (typeof OPTION_LABELS)[number];

interface Subject {
  id: number;
  name: string;
  code: string | null;
}

interface Question {
  id: number;
  subject_id: number;
  topic_name?: string | null;
  question_type: string;
  question_text: string;
  image_url?: string | null;
  option_a?: string | null;
  option_b?: string | null;
  option_c?: string | null;
  option_d?: string | null;
  correct_option: string | null;
  correct_options?: string[] | null;
  marks: number;
  difficulty: string | null;
  subject_name: string;
  sample_input?: string | null;
  sample_output?: string | null;
  allowed_languages?: string | null;
}

interface ParsedQuestion {
  question_text: string;
  option_a?: string;
  option_b?: string;
  option_c?: string;
  option_d?: string;
  correct_option?: 'A' | 'B' | 'C' | 'D';
}

interface TestCase {
  id: number;
  question_id: number;
  input_text: string | null;
  expected_output: string;
}

const QUESTION_TYPES: { value: QuestionType; label: string }[] = [
  { value: 'mcq', label: 'MCQ' },
  { value: 'descriptive', label: 'Descriptive' },
  { value: 'coding', label: 'Coding' },
];

const normalizeOptionLabels = (values: string[]): OptionLabel[] => {
  const unique = Array.from(new Set(values.map((v) => v.trim().toUpperCase())));
  return OPTION_LABELS.filter((label) => unique.includes(label));
};

const getQuestionCorrectOptions = (q: Question): OptionLabel[] => {
  const listFromArray = Array.isArray(q.correct_options) ? normalizeOptionLabels(q.correct_options.map(String)) : [];
  if (listFromArray.length > 0) return listFromArray;
  return q.correct_option && OPTION_LABELS.includes(q.correct_option as OptionLabel)
    ? [q.correct_option as OptionLabel]
    : [];
};

export default function FacultyQuestionsPage() {
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [loading, setLoading] = useState(true);
  const [subjectFilter, setSubjectFilter] = useState<number | ''>('');
  const [topicFilter, setTopicFilter] = useState('');
  const [topicOptions, setTopicOptions] = useState<string[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({
    subject_id: 0,
    topic_name: 'General',
    question_type: 'mcq' as QuestionType,
    question_text: '',
    image_url: '',
    option_a: '',
    option_b: '',
    option_c: '',
    option_d: '',
    correct_options: [] as OptionLabel[],
    allow_multiple_correct: false,
    marks: 1,
    difficulty: '' as '' | 'easy' | 'medium' | 'hard',
    sample_input: '',
    sample_output: '',
    allowed_languages: 'python,javascript,cpp',
  });
  const [error, setError] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const editImageInputRef = useRef<HTMLInputElement>(null);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [importing, setImporting] = useState(false);
  const [parsedList, setParsedList] = useState<ParsedQuestion[] | null>(null);
  const [importSubjectId, setImportSubjectId] = useState(0);
  const [importTopicName, setImportTopicName] = useState('General');
  const [savingImport, setSavingImport] = useState(false);
  const [testCasesModal, setTestCasesModal] = useState<{ questionId: number } | null>(null);
  const [testCases, setTestCases] = useState<TestCase[]>([]);
  const [tcInput, setTcInput] = useState('');
  const [tcExpected, setTcExpected] = useState('');
  const [addingTc, setAddingTc] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [editQuestion, setEditQuestion] = useState<Question | null>(null);
  const [editForm, setEditForm] = useState({
    topic_name: 'General',
    question_type: 'mcq' as QuestionType,
    question_text: '',
    image_url: '',
    option_a: '',
    option_b: '',
    option_c: '',
    option_d: '',
    correct_options: [] as OptionLabel[],
    allow_multiple_correct: false,
    marks: 1,
    difficulty: '' as '' | 'easy' | 'medium' | 'hard',
    sample_input: '',
    sample_output: '',
    allowed_languages: 'python,javascript,cpp',
  });
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState('');
  const [formTopicOptions, setFormTopicOptions] = useState<string[]>(['General']);
  const [importTopicOptions, setImportTopicOptions] = useState<string[]>(['General']);
  const [editTopicOptions, setEditTopicOptions] = useState<string[]>(['General']);
  const [newFormTopic, setNewFormTopic] = useState('');
  const [newImportTopic, setNewImportTopic] = useState('');
  const [newEditTopic, setNewEditTopic] = useState('');
  const [addingTopicTarget, setAddingTopicTarget] = useState<null | 'form' | 'import' | 'edit'>(null);

  const loadSubjects = () => {
    api<{ subjects: Subject[] }>('/faculty/subjects').then((d) => setSubjects(d.subjects || [])).catch(() => setSubjects([]));
  };

  const loadQuestions = useCallback(() => {
    setLoadError(null);
    setLoading(true);
    const params = new URLSearchParams();
    if (subjectFilter) params.set('subject_id', String(subjectFilter));
    if (topicFilter) params.set('topic', topicFilter);
    const q = params.toString() ? `?${params.toString()}` : '';
    const timeout = window.setTimeout(() => {
      setLoading(false);
      setLoadError('Request timed out. Make sure the backend is running and try again.');
    }, 10000);
    api<{ questions?: Question[] }>(`/faculty/questions${q}`)
      .then((d) => {
        setQuestions(Array.isArray(d.questions) ? d.questions : []);
        setLoadError(null);
      })
      .catch((err) => {
        setQuestions([]);
        setLoadError(err instanceof Error ? err.message : 'Could not load questions.');
      })
      .finally(() => {
        window.clearTimeout(timeout);
        setLoading(false);
      });
  }, [subjectFilter, topicFilter]);

  const fetchTopics = useCallback(async (subjectId?: number | ''): Promise<string[]> => {
    const params = new URLSearchParams();
    if (subjectId) params.set('subject_id', String(subjectId));
    const q = params.toString() ? `?${params.toString()}` : '';
    try {
      const d = await api<{ topics?: string[] }>(`/faculty/topics${q}`);
      const clean = Array.from(
        new Set((Array.isArray(d.topics) ? d.topics : []).map((t) => t.trim()).filter(Boolean))
      );
      return clean.length ? clean.sort((a, b) => a.localeCompare(b)) : ['General'];
    } catch {
      return ['General'];
    }
  }, []);

  useEffect(() => {
    loadSubjects();
  }, []);

  useEffect(() => {
    loadQuestions();
  }, [loadQuestions]);

  useEffect(() => {
    fetchTopics(subjectFilter).then((topics) => {
      setTopicOptions(topics);
      if (topicFilter && !topics.includes(topicFilter)) setTopicFilter('');
    });
  }, [fetchTopics, subjectFilter, topicFilter]);

  useEffect(() => {
    if (!form.subject_id) {
      setFormTopicOptions(['General']);
      return;
    }
    fetchTopics(form.subject_id).then((topics) => {
      setFormTopicOptions(topics);
      setForm((f) => ({
        ...f,
        topic_name: topics.includes(f.topic_name) ? f.topic_name : (topics[0] || 'General'),
      }));
    });
  }, [fetchTopics, form.subject_id]);

  useEffect(() => {
    if (!importSubjectId) {
      setImportTopicOptions(['General']);
      return;
    }
    fetchTopics(importSubjectId).then((topics) => {
      setImportTopicOptions(topics);
      setImportTopicName((prev) => (topics.includes(prev) ? prev : (topics[0] || 'General')));
    });
  }, [fetchTopics, importSubjectId]);

  useEffect(() => {
    if (!editQuestion?.subject_id) {
      setEditTopicOptions(['General']);
      return;
    }
    fetchTopics(editQuestion.subject_id).then((topics) => {
      setEditTopicOptions(topics);
      setEditForm((f) => ({
        ...f,
        topic_name: topics.includes(f.topic_name) ? f.topic_name : (topics[0] || 'General'),
      }));
    });
  }, [fetchTopics, editQuestion?.subject_id]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!form.subject_id) {
      setError('Select a subject');
      return;
    }
    if (!form.topic_name.trim()) {
      setError('Enter a topic/folder name');
      return;
    }
    if (!form.question_text.trim() && !form.image_url) {
      setError('Provide question text and/or upload an image');
      return;
    }
    const normalizedCreateCorrect = normalizeOptionLabels(form.correct_options);
    try {
      await api('/faculty/questions', {
        method: 'POST',
        body: {
          subject_id: form.subject_id,
          topic_name: form.topic_name.trim(),
          question_type: form.question_type,
          question_text: form.question_text.trim() || '',
          image_url: form.image_url || undefined,
          option_a: form.question_type === 'mcq' ? (form.option_a.trim() || undefined) : undefined,
          option_b: form.question_type === 'mcq' ? (form.option_b.trim() || undefined) : undefined,
          option_c: form.question_type === 'mcq' ? (form.option_c.trim() || undefined) : undefined,
          option_d: form.question_type === 'mcq' ? (form.option_d.trim() || undefined) : undefined,
          correct_options: form.question_type === 'mcq' ? normalizedCreateCorrect : undefined,
          correct_option: form.question_type === 'mcq' && normalizedCreateCorrect.length === 1 ? normalizedCreateCorrect[0] : undefined,
          marks: form.marks,
          difficulty: form.difficulty || undefined,
          sample_input: form.question_type === 'coding' ? form.sample_input || undefined : undefined,
          sample_output: form.question_type === 'coding' ? form.sample_output || undefined : undefined,
          allowed_languages: form.question_type === 'coding' ? form.allowed_languages || undefined : undefined,
        },
      });
      setForm({
        subject_id: subjects[0]?.id ?? 0,
        topic_name: 'General',
        question_type: 'mcq',
        question_text: '',
        image_url: '',
        option_a: '',
        option_b: '',
        option_c: '',
        option_d: '',
        correct_options: [],
        allow_multiple_correct: false,
        marks: 1,
        difficulty: '',
        sample_input: '',
        sample_output: '',
        allowed_languages: 'python,javascript,cpp',
      });
      setShowForm(false);
      loadQuestions();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed');
    }
  };

  const handleDelete = async (id: number) => {
    if (!confirm('Delete this question?')) return;
    try {
      await api(`/faculty/questions/${id}`, { method: 'DELETE' });
      loadQuestions();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed');
    }
  };

  const openEdit = (q: Question) => {
    setEditQuestion(q);
    setEditError('');
    const correctOptions = getQuestionCorrectOptions(q);
    setEditForm({
      topic_name: q.topic_name?.trim() || 'General',
      question_type: (q.question_type as QuestionType) || 'mcq',
      question_text: q.question_text ?? '',
      image_url: q.image_url ?? '',
      option_a: q.option_a ?? '',
      option_b: q.option_b ?? '',
      option_c: q.option_c ?? '',
      option_d: q.option_d ?? '',
      correct_options: correctOptions,
      allow_multiple_correct: correctOptions.length > 1,
      marks: q.marks ?? 1,
      difficulty: (q.difficulty as '' | 'easy' | 'medium' | 'hard') ?? '',
      sample_input: q.sample_input ?? '',
      sample_output: q.sample_output ?? '',
      allowed_languages: q.allowed_languages ?? 'python,javascript,cpp',
    });
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editQuestion) return;
    setEditError('');
    if (!editForm.topic_name.trim()) {
      setEditError('Enter a topic/folder name');
      return;
    }
    const normalizedEditCorrect = normalizeOptionLabels(editForm.correct_options);
    setSavingEdit(true);
    try {
      await api(`/faculty/questions/${editQuestion.id}`, {
        method: 'PATCH',
        body: {
          topic_name: editForm.topic_name.trim(),
          question_type: editForm.question_type,
          question_text: editForm.question_text,
          image_url: editForm.image_url || undefined,
          option_a: editForm.question_type === 'mcq' ? (editForm.option_a.trim() || undefined) : undefined,
          option_b: editForm.question_type === 'mcq' ? (editForm.option_b.trim() || undefined) : undefined,
          option_c: editForm.question_type === 'mcq' ? (editForm.option_c.trim() || undefined) : undefined,
          option_d: editForm.question_type === 'mcq' ? (editForm.option_d.trim() || undefined) : undefined,
          correct_options: editForm.question_type === 'mcq' ? normalizedEditCorrect : undefined,
          correct_option: editForm.question_type === 'mcq' && normalizedEditCorrect.length === 1 ? normalizedEditCorrect[0] : undefined,
          marks: editForm.marks,
          difficulty: editForm.difficulty || undefined,
          sample_input: editForm.question_type === 'coding' ? editForm.sample_input || undefined : undefined,
          sample_output: editForm.question_type === 'coding' ? editForm.sample_output || undefined : undefined,
          allowed_languages: editForm.question_type === 'coding' ? editForm.allowed_languages || undefined : undefined,
        },
      });
      setEditQuestion(null);
      loadQuestions();
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Update failed');
    } finally {
      setSavingEdit(false);
    }
  };

  const addTopic = async (subjectId: number, rawName: string, target: 'form' | 'import' | 'edit') => {
    const name = rawName.trim();
    if (!subjectId) {
      const msg = 'Select a subject first';
      if (target === 'edit') setEditError(msg);
      else setError(msg);
      return;
    }
    if (!name) {
      const msg = 'Enter a topic name';
      if (target === 'edit') setEditError(msg);
      else setError(msg);
      return;
    }
    setAddingTopicTarget(target);
    if (target === 'edit') setEditError('');
    else setError('');
    try {
      await api('/faculty/topics', {
        method: 'POST',
        body: { subject_id: subjectId, name },
      });
      const topics = await fetchTopics(subjectId);
      if (target === 'form') {
        setFormTopicOptions(topics);
        setForm((f) => ({ ...f, topic_name: name }));
        setNewFormTopic('');
      } else if (target === 'import') {
        setImportTopicOptions(topics);
        setImportTopicName(name);
        setNewImportTopic('');
      } else {
        setEditTopicOptions(topics);
        setEditForm((f) => ({ ...f, topic_name: name }));
        setNewEditTopic('');
      }
      const refreshedFilterTopics = await fetchTopics(subjectFilter);
      setTopicOptions(refreshedFilterTopics);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to add topic';
      if (target === 'edit') setEditError(msg);
      else setError(msg);
    } finally {
      setAddingTopicTarget(null);
    }
  };

  const handleImportClick = () => {
    fileInputRef.current?.click();
  };

  const handleQuestionImageChange = async (e: React.ChangeEvent<HTMLInputElement>, isEdit: boolean) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !/^image\/(jpeg|jpg|png|gif|webp)$/i.test(file.type)) {
      setError('Please select an image (JPEG, PNG, GIF, or WebP, max 5MB)');
      return;
    }
    setUploadingImage(true);
    setError('');
    try {
      const data = await apiUpload<{ image_url: string }>('/faculty/questions/upload-image', file, 'image');
      if (isEdit) setEditForm((f) => ({ ...f, image_url: data.image_url }));
      else setForm((f) => ({ ...f, image_url: data.image_url }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Image upload failed');
    } finally {
      setUploadingImage(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImporting(true);
    setError('');
    try {
      const data = await apiUpload<{ parsed: ParsedQuestion[] }>('/faculty/questions/import', file);
      setParsedList(data.parsed || []);
      setImportSubjectId(subjects[0]?.id ?? 0);
      setImportTopicName('General');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Import failed');
    } finally {
      setImporting(false);
    }
  };

  const saveImportedQuestions = async () => {
    if (!parsedList?.length || !importSubjectId || !importTopicName.trim()) return;
    setSavingImport(true);
    setError('');
    try {
      for (const p of parsedList) {
        const isMcq = p.option_a != null && p.option_b != null;
        await api('/faculty/questions', {
          method: 'POST',
          body: {
            subject_id: importSubjectId,
            topic_name: importTopicName.trim(),
            question_type: isMcq ? 'mcq' : 'descriptive',
            question_text: p.question_text,
            option_a: p.option_a,
            option_b: p.option_b,
            option_c: p.option_c,
            option_d: p.option_d,
            correct_options: isMcq ? [p.correct_option || 'A'] : undefined,
            correct_option: isMcq ? (p.correct_option || 'A') : undefined,
            marks: 1,
          },
        });
      }
      setParsedList(null);
      loadQuestions();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSavingImport(false);
    }
  };

  const openTestCases = (questionId: number) => {
    setTestCasesModal({ questionId });
    setTestCases([]);
    setTcInput('');
    setTcExpected('');
    api<{ testCases: TestCase[] }>(`/faculty/questions/${questionId}/test-cases`)
      .then((d) => setTestCases(d.testCases || []))
      .catch(() => setTestCases([]));
  };

  const addTestCase = async () => {
    if (!testCasesModal || tcExpected.trim() === '') return;
    setAddingTc(true);
    try {
      const data = await api<{ testCase: TestCase }>(`/faculty/questions/${testCasesModal.questionId}/test-cases`, {
        method: 'POST',
        body: { input_text: tcInput.trim() || null, expected_output: tcExpected.trim() },
      });
      setTestCases((prev) => [...prev, data.testCase]);
      setTcInput('');
      setTcExpected('');
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed');
    } finally {
      setAddingTc(false);
    }
  };

  const deleteTestCase = async (tcId: number) => {
    if (!testCasesModal) return;
    try {
      await api(`/faculty/questions/${testCasesModal.questionId}/test-cases/${tcId}`, { method: 'DELETE' });
      setTestCases((prev) => prev.filter((tc) => tc.id !== tcId));
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed');
    }
  };

  const typeLabel = (t: string) => (t === 'mcq' ? 'MCQ' : t === 'coding' ? 'Coding' : 'Descriptive');

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.3 }}
      className="space-y-6"
    >
      {loadError && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 flex items-center justify-between gap-4 shadow-sm">
          <p className="text-amber-800 text-sm">{loadError}</p>
          <button type="button" onClick={() => loadQuestions()} className="btn-secondary text-sm rounded-xl">Retry</button>
        </div>
      )}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <p className="text-sm text-gray-500 uppercase tracking-wide">Content</p>
          <h1 className="text-2xl md:text-3xl font-bold text-navy mt-0.5">Question Bank</h1>
        </div>
        <div className="flex gap-2 items-center flex-wrap">
          <select
            value={subjectFilter}
            onChange={(e) => {
              setSubjectFilter(e.target.value === '' ? '' : Number(e.target.value));
              setTopicFilter('');
            }}
            className="input-field w-auto rounded-xl"
          >
            <option value="">All subjects</option>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
          <select
            value={topicFilter}
            onChange={(e) => setTopicFilter(e.target.value)}
            className="input-field w-auto rounded-xl"
          >
            <option value="">All topics</option>
            {topicOptions.map((topic) => (
              <option key={topic} value={topic}>{topic}</option>
            ))}
          </select>
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.doc,.docx"
            className="hidden"
            onChange={handleFileChange}
          />
          <button type="button" onClick={handleImportClick} disabled={importing} className="btn-secondary rounded-xl">
            {importing ? 'Importing...' : 'Import from PDF/Word'}
          </button>
          <button type="button" onClick={() => setShowForm(!showForm)} className="btn-primary rounded-xl">
            {showForm ? 'Cancel' : 'Add question'}
          </button>
        </div>
      </div>

      {error && <p className="text-red-600 text-sm">{error}</p>}

      {parsedList !== null && parsedList.length > 0 && (
        <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm space-y-4">
          <h2 className="font-semibold text-navy">Imported questions — review and save</h2>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Save to subject</label>
            <select
              value={importSubjectId}
              onChange={(e) => setImportSubjectId(Number(e.target.value))}
              className="input-field w-64 rounded-xl"
            >
              <option value={0}>Select subject</option>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Topic / folder</label>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={importTopicName}
                onChange={(e) => setImportTopicName(e.target.value)}
                className="input-field w-64 rounded-xl"
              >
                {importTopicOptions.map((topic) => (
                  <option key={topic} value={topic}>{topic}</option>
                ))}
              </select>
              <input
                type="text"
                value={newImportTopic}
                onChange={(e) => setNewImportTopic(e.target.value)}
                className="input-field w-48 rounded-xl"
                placeholder="New topic"
              />
              <button
                type="button"
                onClick={() => addTopic(importSubjectId, newImportTopic, 'import')}
                disabled={addingTopicTarget === 'import'}
                className="btn-secondary rounded-xl text-sm"
              >
                {addingTopicTarget === 'import' ? 'Adding...' : 'Add topic'}
              </button>
            </div>
          </div>
          <div className="max-h-64 overflow-auto rounded-xl border border-gray-200 p-3 space-y-2 bg-gray-50/50">
            {parsedList.map((pq, idx) => (
              <div key={idx} className="text-sm p-2.5 bg-white rounded-xl border border-gray-200">
                <p className="font-medium text-navy line-clamp-2">{pq.question_text}</p>
                {pq.option_a != null && (
                  <p className="text-gray-500 mt-1">Options: A–D detected (MCQ)</p>
                )}
              </div>
            ))}
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={saveImportedQuestions} disabled={savingImport || !importSubjectId || !importTopicName.trim()} className="btn-primary rounded-xl">
              {savingImport ? 'Saving...' : 'Save all'}
            </button>
            <button type="button" onClick={() => setParsedList(null)} className="btn-secondary rounded-xl">Cancel</button>
          </div>
        </div>
      )}

      {showForm && (
        <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-semibold text-navy mb-4">New question</h2>
          <form onSubmit={handleCreate} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Subject</label>
              <select
                value={form.subject_id}
                onChange={(e) => setForm((f) => ({ ...f, subject_id: Number(e.target.value) }))}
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
              <label className="block text-sm font-medium text-gray-700 mb-1">Question type</label>
              <select
                value={form.question_type}
                onChange={(e) => setForm((f) => ({ ...f, question_type: e.target.value as QuestionType }))}
                className="input-field w-40 rounded-xl"
              >
                {QUESTION_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>{t.label}</option>
                ))}
              </select>
              <p className="text-xs text-gray-500 mt-1">Use Descriptive for proof/subjective questions. For MCQ, options are optional.</p>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Topic / folder</label>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={form.topic_name}
                  onChange={(e) => setForm((f) => ({ ...f, topic_name: e.target.value }))}
                  className="input-field rounded-xl min-w-[220px]"
                  required
                >
                  {formTopicOptions.map((topic) => (
                    <option key={topic} value={topic}>{topic}</option>
                  ))}
                </select>
                <input
                  type="text"
                  value={newFormTopic}
                  onChange={(e) => setNewFormTopic(e.target.value)}
                  className="input-field w-52 rounded-xl"
                  placeholder="New topic"
                />
                <button
                  type="button"
                  onClick={() => addTopic(form.subject_id, newFormTopic, 'form')}
                  disabled={addingTopicTarget === 'form'}
                  className="btn-secondary rounded-xl text-sm"
                >
                  {addingTopicTarget === 'form' ? 'Adding...' : 'Add topic'}
                </button>
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Question (text and/or image)</label>
              <textarea
                value={form.question_text}
                onChange={(e) => setForm((f) => ({ ...f, question_text: e.target.value }))}
                className="input-field min-h-[80px] rounded-xl"
                placeholder="Type the question or upload an image below (e.g. diagram, screenshot)"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Question image (optional)</label>
              <input
                ref={imageInputRef}
                type="file"
                accept="image/jpeg,image/jpg,image/png,image/gif,image/webp"
                className="hidden"
                onChange={(e) => handleQuestionImageChange(e, false)}
              />
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => imageInputRef.current?.click()}
                  disabled={uploadingImage}
                  className="btn-secondary rounded-xl text-sm"
                >
                  {uploadingImage ? 'Uploading...' : 'Upload image'}
                </button>
                {form.image_url && (
                  <div className="flex items-center gap-2">
                    <img src={getImageUrl(form.image_url)!} alt="Question" className="max-h-24 rounded-lg border border-gray-200 object-contain" />
                    <button type="button" onClick={() => setForm((f) => ({ ...f, image_url: '' }))} className="text-red-600 text-sm font-medium hover:underline">
                      Remove
                    </button>
                  </div>
                )}
              </div>
              <p className="text-xs text-gray-500 mt-1">JPEG, PNG, GIF or WebP, max 5MB. Use when the question is easier to show as a picture.</p>
            </div>
            {form.question_type === 'mcq' && (
              <>
                <div className="grid grid-cols-2 gap-4">
                  {(['A', 'B', 'C', 'D'] as const).map((opt) => (
                    <div key={opt}>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Option {opt}</label>
                      <input
                        type="text"
                        value={form[`option_${opt.toLowerCase()}` as keyof typeof form] as string}
                        onChange={(e) => setForm((f) => ({ ...f, [`option_${opt.toLowerCase()}`]: e.target.value }))}
                        className="input-field rounded-xl"
                      />
                    </div>
                  ))}
                </div>
                <div>
                  <label className="flex items-center gap-2 text-sm font-medium text-gray-700 mb-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.allow_multiple_correct}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setForm((f) => ({
                          ...f,
                          allow_multiple_correct: checked,
                          correct_options: checked ? f.correct_options : (f.correct_options[0] ? [f.correct_options[0]] : []),
                        }));
                      }}
                    />
                    Allow multiple correct options
                  </label>
                  <p className="text-sm text-gray-600 mb-2">Select the option(s).</p>
                  <div className="flex flex-wrap gap-2">
                    {OPTION_LABELS.map((opt) => {
                      const checked = form.correct_options.includes(opt);
                      return (
                        <label key={opt} className="inline-flex items-center gap-2 rounded-lg border border-gray-200 px-3 py-2 text-sm cursor-pointer hover:bg-gray-50">
                          <input
                            type={form.allow_multiple_correct ? 'checkbox' : 'radio'}
                            name="new-correct-option"
                            checked={checked}
                            onChange={() => {
                              setForm((f) => {
                                if (f.allow_multiple_correct) {
                                  const next = checked
                                    ? f.correct_options.filter((item) => item !== opt)
                                    : [...f.correct_options, opt];
                                  return { ...f, correct_options: normalizeOptionLabels(next) };
                                }
                                return { ...f, correct_options: [opt] };
                              });
                            }}
                          />
                          <span>{opt}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              </>
            )}
            {form.question_type === 'coding' && (
              <>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Sample input (optional)</label>
                  <textarea
                    value={form.sample_input}
                    onChange={(e) => setForm((f) => ({ ...f, sample_input: e.target.value }))}
                    className="input-field min-h-[60px] font-mono text-sm rounded-xl"
                    placeholder="e.g. 5 10"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Sample output (optional)</label>
                  <textarea
                    value={form.sample_output}
                    onChange={(e) => setForm((f) => ({ ...f, sample_output: e.target.value }))}
                    className="input-field min-h-[60px] font-mono text-sm rounded-xl"
                    placeholder="e.g. 15"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Allowed languages (comma-separated)</label>
                  <input
                    type="text"
                    value={form.allowed_languages}
                    onChange={(e) => setForm((f) => ({ ...f, allowed_languages: e.target.value }))}
                    className="input-field rounded-xl"
                    placeholder="python,javascript,cpp"
                  />
                </div>
              </>
            )}
            <div className="flex gap-4 flex-wrap">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Marks</label>
                <input
                  type="number"
                  min={1}
                  value={form.marks}
                  onChange={(e) => setForm((f) => ({ ...f, marks: Number(e.target.value) }))}
                  className="input-field w-20 rounded-xl"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Difficulty</label>
                <select
                  value={form.difficulty}
                  onChange={(e) => setForm((f) => ({ ...f, difficulty: e.target.value as '' | 'easy' | 'medium' | 'hard' }))}
                  className="input-field w-32 rounded-xl"
                >
                  <option value="">—</option>
                  <option value="easy">Easy</option>
                  <option value="medium">Medium</option>
                  <option value="hard">Hard</option>
                </select>
              </div>
            </div>
            <button type="submit" className="btn-primary rounded-xl">Add question</button>
          </form>
        </div>
      )}

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-20 bg-gray-200/80 rounded-2xl animate-pulse" />
          ))}
        </div>
      ) : questions.length === 0 ? (
        <div className="rounded-2xl border border-gray-200 bg-white p-10 text-center shadow-sm">
          <p className="text-gray-600 font-medium mb-1">No questions yet</p>
          <p className="text-gray-500 text-sm mb-4">
            {subjects.length === 0
              ? 'Add a subject first (Subjects in the sidebar), then add questions here or import from a PDF/Word file.'
              : 'Add questions manually with "Add question" or import from PDF/Word using the button above.'}
          </p>
          <div className="flex gap-2 justify-center flex-wrap">
            <button type="button" onClick={() => setShowForm(true)} className="btn-primary rounded-xl">
              Add question
            </button>
            <button type="button" onClick={handleImportClick} className="btn-secondary rounded-xl">
              Import from PDF/Word
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {questions.map((q, i) => (
            <motion.div
              key={q.id}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.02 }}
              className="rounded-2xl border border-gray-200 bg-white p-4 flex justify-between items-start gap-4 shadow-sm hover:shadow-md transition-shadow"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-medium px-2.5 py-0.5 rounded-lg bg-primary/10 text-primary">{typeLabel(q.question_type)}</span>
                  <p className="text-sm text-gray-500">{q.subject_name}</p>
                  <span className="text-xs font-medium px-2 py-0.5 rounded-lg bg-gray-100 text-gray-600">
                    {q.topic_name?.trim() || 'General'}
                  </span>
                  {q.image_url && (
                    <span className="text-xs font-medium px-2 py-0.5 rounded-lg bg-gray-100 text-gray-600">Image</span>
                  )}
                </div>
                <div className="flex gap-2 mt-1 items-start">
                  {q.image_url && (
                    <img src={getImageUrl(q.image_url)!} alt="Question" className="h-12 w-16 rounded object-cover border border-gray-200 shrink-0" />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-navy line-clamp-2">{q.question_text || '(Image question)'}</p>
                  </div>
                </div>
                <p className="text-sm text-gray-500 mt-1">
                  {q.question_type === 'mcq' && `Correct: ${getQuestionCorrectOptions(q).join(', ') || 'Not set'} · `}
                  {q.marks} mark(s)
                </p>
              </div>
              <div className="flex gap-2 shrink-0">
                <button type="button" onClick={() => openEdit(q)} className="text-sm text-primary font-medium hover:bg-primary/10 px-2.5 py-1 rounded-lg transition-colors">
                  Edit
                </button>
                {q.question_type === 'coding' && (
                  <button type="button" onClick={() => openTestCases(q.id)} className="text-sm text-primary font-medium hover:bg-primary/10 px-2.5 py-1 rounded-lg transition-colors">
                    Test cases
                  </button>
                )}
                <button type="button" onClick={() => handleDelete(q.id)} className="text-red-600 text-sm font-medium hover:bg-red-50 px-2.5 py-1 rounded-lg transition-colors">
                  Delete
                </button>
              </div>
            </motion.div>
          ))}
        </div>
      )}

      {editQuestion && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4 overflow-y-auto" onClick={() => setEditQuestion(null)}>
          <div className="bg-white rounded-2xl border border-gray-200 shadow-xl max-w-2xl w-full my-8 max-h-[90vh] overflow-hidden flex flex-col" onClick={(e) => e.stopPropagation()}>
            <div className="p-4 border-b border-gray-200 flex justify-between items-center">
              <h3 className="font-semibold text-navy">Edit question</h3>
              <button type="button" onClick={() => setEditQuestion(null)} className="text-gray-500 hover:text-navy p-1 rounded-lg hover:bg-gray-100">✕</button>
            </div>
            <form onSubmit={handleSaveEdit} className="p-4 space-y-4 overflow-auto flex-1">
              <p className="text-sm text-gray-500">Subject: <span className="font-medium text-gray-700">{editQuestion.subject_name}</span></p>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Question type</label>
                <select
                  value={editForm.question_type}
                  onChange={(e) => setEditForm((f) => ({ ...f, question_type: e.target.value as QuestionType }))}
                  className="input-field w-40 rounded-xl"
                >
                  {QUESTION_TYPES.map((t) => (
                    <option key={t.value} value={t.value}>{t.label}</option>
                  ))}
                </select>
                <p className="text-xs text-gray-500 mt-1">Use Descriptive for proof/subjective questions. For MCQ, options are optional.</p>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Topic / folder</label>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={editForm.topic_name}
                    onChange={(e) => setEditForm((f) => ({ ...f, topic_name: e.target.value }))}
                    className="input-field rounded-xl min-w-[220px]"
                    required
                  >
                    {editTopicOptions.map((topic) => (
                      <option key={topic} value={topic}>{topic}</option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={newEditTopic}
                    onChange={(e) => setNewEditTopic(e.target.value)}
                    className="input-field w-52 rounded-xl"
                    placeholder="New topic"
                  />
                  <button
                    type="button"
                    onClick={() => addTopic(editQuestion.subject_id, newEditTopic, 'edit')}
                    disabled={addingTopicTarget === 'edit'}
                    className="btn-secondary rounded-xl text-sm"
                  >
                    {addingTopicTarget === 'edit' ? 'Adding...' : 'Add topic'}
                  </button>
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Question</label>
                <textarea
                  value={editForm.question_text}
                  onChange={(e) => setEditForm((f) => ({ ...f, question_text: e.target.value }))}
                  className="input-field min-h-[80px] w-full rounded-xl"
                  placeholder="Text and/or use image below"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Question image (optional)</label>
                <input
                  ref={editImageInputRef}
                  type="file"
                  accept="image/jpeg,image/jpg,image/png,image/gif,image/webp"
                  className="hidden"
                  onChange={(e) => handleQuestionImageChange(e, true)}
                />
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => editImageInputRef.current?.click()}
                    disabled={uploadingImage}
                    className="btn-secondary rounded-xl text-sm"
                  >
                    {uploadingImage ? 'Uploading...' : editForm.image_url ? 'Replace image' : 'Upload image'}
                  </button>
                  {editForm.image_url && (
                    <div className="flex items-center gap-2">
                      <img src={getImageUrl(editForm.image_url)!} alt="Question" className="max-h-24 rounded-lg border border-gray-200 object-contain" />
                      <button type="button" onClick={() => setEditForm((f) => ({ ...f, image_url: '' }))} className="text-red-600 text-sm font-medium hover:underline">
                        Remove
                      </button>
                    </div>
                  )}
                </div>
              </div>
              {editForm.question_type === 'mcq' && (
                <>
                  <div className="grid grid-cols-2 gap-4">
                    {(['A', 'B', 'C', 'D'] as const).map((opt) => (
                      <div key={opt}>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Option {opt}</label>
                        <input
                          type="text"
                          value={editForm[`option_${opt.toLowerCase()}` as keyof typeof editForm] as string}
                          onChange={(e) => setEditForm((f) => ({ ...f, [`option_${opt.toLowerCase()}`]: e.target.value }))}
                          className="input-field rounded-xl"
                        />
                      </div>
                    ))}
                  </div>
                  <div>
                    <label className="flex items-center gap-2 text-sm font-medium text-gray-700 mb-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={editForm.allow_multiple_correct}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setEditForm((f) => ({
                            ...f,
                            allow_multiple_correct: checked,
                            correct_options: checked ? f.correct_options : (f.correct_options[0] ? [f.correct_options[0]] : []),
                          }));
                        }}
                      />
                      Allow multiple correct options
                    </label>
                    <p className="text-sm text-gray-600 mb-2">Select the option(s).</p>
                    <div className="flex flex-wrap gap-2">
                      {OPTION_LABELS.map((opt) => {
                        const checked = editForm.correct_options.includes(opt);
                        return (
                          <label key={opt} className="inline-flex items-center gap-2 rounded-lg border border-gray-200 px-3 py-2 text-sm cursor-pointer hover:bg-gray-50">
                            <input
                              type={editForm.allow_multiple_correct ? 'checkbox' : 'radio'}
                              name="edit-correct-option"
                              checked={checked}
                              onChange={() => {
                                setEditForm((f) => {
                                  if (f.allow_multiple_correct) {
                                    const next = checked
                                      ? f.correct_options.filter((item) => item !== opt)
                                      : [...f.correct_options, opt];
                                    return { ...f, correct_options: normalizeOptionLabels(next) };
                                  }
                                  return { ...f, correct_options: [opt] };
                                });
                              }}
                            />
                            <span>{opt}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                </>
              )}
              {editForm.question_type === 'coding' && (
                <>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Sample input (optional)</label>
                  <textarea
                    value={editForm.sample_input}
                    onChange={(e) => setEditForm((f) => ({ ...f, sample_input: e.target.value }))}
                    className="input-field min-h-[60px] w-full font-mono text-sm rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Sample output (optional)</label>
                  <textarea
                    value={editForm.sample_output}
                    onChange={(e) => setEditForm((f) => ({ ...f, sample_output: e.target.value }))}
                    className="input-field min-h-[60px] w-full font-mono text-sm rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Allowed languages (comma-separated)</label>
                  <input
                    type="text"
                    value={editForm.allowed_languages}
                    onChange={(e) => setEditForm((f) => ({ ...f, allowed_languages: e.target.value }))}
                    className="input-field rounded-xl"
                  />
                  </div>
                </>
              )}
              <div className="flex gap-4 flex-wrap">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Marks</label>
                  <input
                    type="number"
                    min={1}
                    value={editForm.marks}
                    onChange={(e) => setEditForm((f) => ({ ...f, marks: Number(e.target.value) }))}
                    className="input-field w-20 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Difficulty</label>
                  <select
                    value={editForm.difficulty}
                    onChange={(e) => setEditForm((f) => ({ ...f, difficulty: e.target.value as '' | 'easy' | 'medium' | 'hard' }))}
                    className="input-field w-32 rounded-xl"
                  >
                    <option value="">—</option>
                    <option value="easy">Easy</option>
                    <option value="medium">Medium</option>
                    <option value="hard">Hard</option>
                  </select>
                </div>
              </div>
              {editError && <p className="text-red-600 text-sm">{editError}</p>}
              <div className="flex gap-2 pt-2">
                <button type="submit" disabled={savingEdit} className="btn-primary rounded-xl">{savingEdit ? 'Saving...' : 'Save changes'}</button>
                <button type="button" onClick={() => setEditQuestion(null)} className="btn-secondary rounded-xl">Cancel</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {testCasesModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4" onClick={() => setTestCasesModal(null)}>
          <div className="bg-white rounded-2xl border border-gray-200 shadow-xl max-w-2xl w-full max-h-[90vh] overflow-hidden flex flex-col" onClick={(e) => e.stopPropagation()}>
            <div className="p-4 border-b border-gray-200 flex justify-between items-center">
              <h3 className="font-semibold text-navy">Coding test cases</h3>
              <button type="button" onClick={() => setTestCasesModal(null)} className="text-gray-500 hover:text-navy p-1 rounded-lg hover:bg-gray-100">✕</button>
            </div>
            <div className="p-4 space-y-3 overflow-auto flex-1">
              <div className="flex gap-2 flex-wrap items-end">
                <div className="flex-1 min-w-[120px]">
                  <label className="block text-xs text-gray-500 mb-0.5">Input (optional)</label>
                  <input
                    type="text"
                    value={tcInput}
                    onChange={(e) => setTcInput(e.target.value)}
                    className="input-field text-sm rounded-xl"
                    placeholder="stdin"
                  />
                </div>
                <div className="flex-1 min-w-[120px]">
                  <label className="block text-xs text-gray-500 mb-0.5">Expected output</label>
                  <input
                    type="text"
                    value={tcExpected}
                    onChange={(e) => setTcExpected(e.target.value)}
                    className="input-field text-sm rounded-xl"
                    placeholder="required"
                  />
                </div>
                <button type="button" onClick={addTestCase} disabled={addingTc || !tcExpected.trim()} className="btn-primary text-sm rounded-xl">
                  {addingTc ? 'Adding...' : 'Add'}
                </button>
              </div>
              <ul className="space-y-2">
                {testCases.map((tc) => (
                  <li key={tc.id} className="flex justify-between items-start gap-2 p-2.5 bg-gray-50 rounded-xl border border-gray-200 text-sm">
                    <span className="truncate">In: {tc.input_text ?? '(none)'} → Out: {tc.expected_output}</span>
                    <button type="button" onClick={() => deleteTestCase(tc.id)} className="text-red-600 font-medium hover:bg-red-50 px-2 py-0.5 rounded shrink-0">Delete</button>
                  </li>
                ))}
              </ul>
              {testCases.length === 0 && <p className="text-gray-500 text-sm">No test cases yet. Add input/expected output and click Add.</p>}
            </div>
          </div>
        </div>
      )}
    </motion.div>
  );
}
