'use client';

import { useEffect, useState, useCallback, useRef } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { api, getImageUrl, getApiBaseUrl } from '@/lib/api';

interface Question {
  id: number;
  question_type: string;
  topic_name?: string;
  question_text: string;
  image_url?: string | null;
  options: { label: string; text: string }[];
  marks: number;
  is_multi_correct?: boolean;
  selected_option?: string | null;
  selected_options?: string[];
  answer_text?: string | null;
  sample_input?: string | null;
  sample_output?: string | null;
  allowed_languages?: string[];
}

const VIOLATION_TYPES = ['copy', 'paste', 'fullscreen_exit', 'context_menu', 'tab_switch'] as const;

export default function AttemptPage() {
  const params = useParams();
  const id = Number(params?.id);
  const router = useRouter();
  const [attempt, setAttempt] = useState<{ id: number; started_at: string; duration_minutes: number } | null>(null);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<number, string | string[]>>({});
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [timeLeft, setTimeLeft] = useState(0);
  const [runOutput, setRunOutput] = useState<{ stdout: string; stderr: string; code: number } | null>(null);
  const [running, setRunning] = useState(false);
  const [markedForReview, setMarkedForReview] = useState<Set<number>>(new Set());
  const [quizStarted, setQuizStarted] = useState(false);
  const [instructionsAgreed, setInstructionsAgreed] = useState(false);
  const [fullscreenExitCount, setFullscreenExitCount] = useState(0);
  const [visibilityBlurCount, setVisibilityBlurCount] = useState(0);
  const [fullscreenWarning, setFullscreenWarning] = useState<string | null>(null);
  const [violationReportedMsg, setViolationReportedMsg] = useState<string | null>(null);
  const [submitModalOpen, setSubmitModalOpen] = useState(false);
  const [submitModalStep, setSubmitModalStep] = useState<'summary' | 'confirm'>('summary');
  const containerRef = useRef<HTMLDivElement>(null);

  const getSelectedOptions = useCallback((questionId: number): string[] => {
    const value = answers[questionId];
    if (Array.isArray(value)) return value;
    if (typeof value === 'string' && value.trim()) return [value];
    return [];
  }, [answers]);

  const loadAttempt = useCallback(() => {
    if (!id) return;
    api<{ attempt: { id: number; started_at: string; duration_minutes: number }; questions: Question[] }>(`/student/attempts/${id}`)
      .then((d) => {
        setAttempt(d.attempt);
        const qs = d.questions || [];
        setQuestions(qs);
        const initial: Record<number, string | string[]> = {};
        qs.forEach((q) => {
          if (q.question_type === 'mcq') {
            if (Array.isArray(q.selected_options) && q.selected_options.length > 0) initial[q.id] = q.selected_options;
            else if (q.selected_option) initial[q.id] = [q.selected_option];
          }
          if ((q.question_type === 'descriptive' || q.question_type === 'coding') && q.answer_text) initial[q.id] = q.answer_text;
        });
        setAnswers((prev) => ({ ...initial, ...prev }));
        // Timer starts when user clicks Start quiz (see handleStartQuiz)
      })
      .catch(() => router.replace('/dashboard/student/quizzes'))
      .finally(() => setLoading(false));
  }, [id, router]);

  useEffect(() => {
    loadAttempt();
  }, [loadAttempt]);

  const reportViolation = useCallback((type: (typeof VIOLATION_TYPES)[number]) => {
    if (!id) return;
    api(`/student/attempts/${id}/violation`, { method: 'POST', body: { type } }).catch(() => {});
  }, [id]);

  useEffect(() => {
    if (!quizStarted || !attempt) return;
    const onFullscreenChange = () => {
      const isFs = !!(document.fullscreenElement ?? (document as unknown as { webkitFullscreenElement?: Element }).webkitFullscreenElement);
      if (isFs) return;
      setFullscreenExitCount((c) => {
        const next = c + 1;
        reportViolation('fullscreen_exit');
        if (next === 1) setFullscreenWarning('You left fullscreen. Next time will be reported to faculty.');
        else setViolationReportedMsg('Leaving fullscreen has been reported to faculty.');
        return next;
      });
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    document.addEventListener('webkitfullscreenchange', onFullscreenChange);
    return () => {
      document.removeEventListener('fullscreenchange', onFullscreenChange);
      document.removeEventListener('webkitfullscreenchange', onFullscreenChange);
    };
  }, [quizStarted, attempt, reportViolation]);

  useEffect(() => {
    if (!quizStarted || !attempt) return;
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') return;
      setVisibilityBlurCount((c) => {
        const next = c + 1;
        reportViolation('tab_switch');
        if (next === 1) setFullscreenWarning('You switched away from the quiz. Next time will be reported to faculty.');
        else setViolationReportedMsg('Switching tabs has been reported to faculty.');
        return next;
      });
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, [quizStarted, attempt, reportViolation]);

  useEffect(() => {
    if (!quizStarted) return;
    if (timeLeft <= 0 && !submitting && attempt && questions.length > 0) {
      setSubmitting(true);
      api(`/student/attempts/${id}/submit`, { method: 'POST' })
        .then(() => router.replace(`/dashboard/student/result/${id}`))
        .catch(() => setSubmitting(false));
      return;
    }
    if (timeLeft <= 0 || submitting) return;
    const t = setInterval(() => setTimeLeft((prev) => Math.max(0, prev - 1)), 1000);
    return () => clearInterval(t);
  }, [quizStarted, timeLeft, submitting, attempt, questions.length, id, router]);

  const saveAnswer = async (questionId: number, value: string | string[], kind: 'option' | 'options' | 'text') => {
    setAnswers((prev) => ({ ...prev, [questionId]: value }));
    try {
      if (kind === 'option') {
        await api(`/student/attempts/${id}/answer`, {
          method: 'POST',
          body: { question_id: questionId, selected_option: typeof value === 'string' ? value : (value[0] ?? '') },
        });
      } else if (kind === 'options') {
        await api(`/student/attempts/${id}/answer`, {
          method: 'POST',
          body: { question_id: questionId, selected_options: Array.isArray(value) ? value : [value] },
        });
      } else {
        await api(`/student/attempts/${id}/answer`, {
          method: 'POST',
          body: { question_id: questionId, answer_text: value },
        });
      }
    } catch {
      // ignore
    }
  };

  const handleRunCode = async (code: string, language: string, stdin: string) => {
    setRunning(true);
    setRunOutput(null);
    try {
      const data = await api<{ stdout: string; stderr: string; code: number }>('/student/run-code', {
        method: 'POST',
        body: { code, language, stdin },
      });
      setRunOutput({ stdout: data.stdout ?? '', stderr: data.stderr ?? '', code: data.code ?? 0 });
    } catch (err) {
      setRunOutput({ stdout: '', stderr: err instanceof Error ? err.message : 'Run failed', code: 1 });
    } finally {
      setRunning(false);
    }
  };

  const handleStartQuiz = async () => {
    if (!instructionsAgreed || !attempt) return;
    try {
      const doc = document.documentElement as unknown as { requestFullscreen?: () => Promise<void>; webkitRequestFullscreen?: () => Promise<void> };
      await (doc.requestFullscreen?.() ?? doc.webkitRequestFullscreen?.());
    } catch {
      // fullscreen may be blocked; allow quiz to start
    }
    const start = new Date(attempt.started_at).getTime();
    const end = start + attempt.duration_minutes * 60 * 1000;
    setTimeLeft(Math.max(0, Math.floor((end - Date.now()) / 1000)));
    setQuizStarted(true);
    setFullscreenWarning(null);
  };

  const handleSubmitClick = () => {
    setSubmitModalStep('summary');
    setSubmitModalOpen(true);
  };

  const handleSubmitConfirm = async () => {
    setSubmitModalOpen(false);
    setSubmitModalStep('summary');
    setSubmitting(true);
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 30000);
    try {
      const res = await fetch(`${getApiBaseUrl()}/student/attempts/${id}/submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        signal: controller.signal,
      });
      clearTimeout(timeoutId);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error((data as { message?: string }).message || res.statusText || 'Submission failed');
      }
      router.replace(`/dashboard/student/result/${id}`);
    } catch (err) {
      clearTimeout(timeoutId);
      const message = err instanceof Error ? err.message : 'Submit failed';
      alert(err instanceof Error && err.name === 'AbortError' ? 'Submission is taking too long. Please check your connection and try again.' : message);
      setSubmitting(false);
    }
  };

  const onCopy = useCallback((e: React.ClipboardEvent) => {
    e.preventDefault();
    reportViolation('copy');
  }, [reportViolation]);

  const onCut = useCallback((e: React.ClipboardEvent) => {
    e.preventDefault();
    reportViolation('copy');
  }, [reportViolation]);

  const onPaste = useCallback((e: React.ClipboardEvent) => {
    e.preventDefault();
    reportViolation('paste');
  }, [reportViolation]);

  const onContextMenu = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    reportViolation('context_menu');
  }, [reportViolation]);

  const onKeyDown = useCallback((e: React.KeyboardEvent) => {
    const key = e.key?.toLowerCase();
    if ((e.ctrlKey || e.metaKey) && (key === 'c' || key === 'v' || key === 'x')) {
      e.preventDefault();
      reportViolation(key === 'v' ? 'paste' : 'copy');
    }
  }, [reportViolation]);

  if (loading || !attempt) {
    return (
      <div className="flex items-center justify-center min-h-[40vh]">
        <div className="animate-pulse text-navy">Loading quiz...</div>
      </div>
    );
  }

  if (!quizStarted) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-6 bg-surface">
        <div className="max-w-xl w-full rounded-2xl border border-gray-200 bg-white shadow-sm p-8">
          <h1 className="text-xl font-bold text-navy mb-4">Quiz Instructions</h1>
          <ul className="list-disc list-inside space-y-2 text-gray-700 mb-6">
            <li>Do not copy, paste, or capture any part of the questions or answers.</li>
            <li>Keep the quiz in fullscreen. Do not switch tabs or leave the quiz window.</li>
            <li>Any attempt to cheat (copy, paste, leaving fullscreen, switching tabs) will be recorded and reported to your faculty.</li>
            <li>First time leaving fullscreen or switching tab: you will see a warning. Second time: it will be reported to faculty.</li>
            <li>Answer all questions to the best of your ability. You can mark questions for review before submitting.</li>
          </ul>
          <label className="flex items-center gap-2 mb-6 cursor-pointer">
            <input
              type="checkbox"
              checked={instructionsAgreed}
              onChange={(e) => setInstructionsAgreed(e.target.checked)}
              className="rounded border-gray-300 text-primary focus:ring-primary"
            />
            <span className="text-sm font-medium text-navy">I have read and agree to these instructions.</span>
          </label>
          <button
            type="button"
            onClick={handleStartQuiz}
            disabled={!instructionsAgreed}
            className="btn-primary rounded-xl px-6 py-3 disabled:opacity-50 disabled:cursor-not-allowed w-full"
          >
            Start quiz
          </button>
        </div>
      </div>
    );
  }

  const q = questions[currentIndex];
  const mins = Math.floor(timeLeft / 60);
  const secs = timeLeft % 60;
  const isCoding = q?.question_type === 'coding';
  const languages = q?.allowed_languages?.length ? q.allowed_languages : ['python', 'javascript', 'cpp'];

  const toggleMarkForReview = () => {
    if (!q) return;
    setMarkedForReview((prev) => {
      const next = new Set(prev);
      if (next.has(q.id)) next.delete(q.id);
      else next.add(q.id);
      return next;
    });
  };

  const getQuestionButtonClass = (i: number) => {
    const questionId = questions[i]?.id;
    const isCurrent = i === currentIndex;
    const value = questionId != null ? answers[questionId] : undefined;
    const answered = Array.isArray(value)
      ? value.length > 0
      : value != null && String(value).trim() !== '';
    const marked = questionId != null && markedForReview.has(questionId);
    if (isCurrent) return 'bg-primary text-white ring-2 ring-primary ring-offset-2';
    if (answered && marked) return 'bg-amber-100 text-amber-800 border border-amber-300';
    if (answered) return 'bg-primary/20 text-primary border border-primary/30';
    if (marked) return 'bg-amber-50 text-amber-700 border border-amber-200';
    return 'bg-gray-200 text-gray-600 hover:bg-gray-300';
  };

  const attemptedNumbers = questions
    .map((qu, i) => {
      const value = answers[qu.id];
      const answered = Array.isArray(value) ? value.length > 0 : value != null && String(value).trim() !== '';
      return answered ? i + 1 : null;
    })
    .filter((n): n is number => n != null);
  const markedNumbers = questions
    .map((qu, i) => (markedForReview.has(qu.id) ? i + 1 : null))
    .filter((n): n is number => n != null);

  return (
    <div
      ref={containerRef}
      className="max-w-6xl mx-auto space-y-4 p-6"
      onCopy={onCopy}
      onCut={onCut}
      onPaste={onPaste}
      onContextMenu={onContextMenu}
      onKeyDown={onKeyDown}
    >
      {fullscreenWarning && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 rounded-xl bg-amber-100 border border-amber-300 px-4 py-3 text-amber-900 text-sm font-medium shadow-lg max-w-md text-center">
          {fullscreenWarning}
          <button type="button" onClick={() => setFullscreenWarning(null)} className="ml-2 underline">Dismiss</button>
        </div>
      )}
      {violationReportedMsg && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 rounded-xl bg-red-100 border border-red-300 px-4 py-3 text-red-800 text-sm font-medium shadow-lg max-w-md text-center">
          {violationReportedMsg}
          <button type="button" onClick={() => setViolationReportedMsg(null)} className="ml-2 underline">Dismiss</button>
        </div>
      )}

      {submitModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50" onClick={() => setSubmitModalOpen(false)}>
          <div className="bg-white rounded-2xl shadow-xl max-w-md w-full p-6 space-y-4" onClick={(e) => e.stopPropagation()}>
            {submitModalStep === 'summary' ? (
              <>
                <h2 className="text-lg font-semibold text-navy">Submit quiz – Summary</h2>
                <p className="text-sm text-gray-600">
                  Total questions: <strong>{questions.length}</strong><br />
                  Attempted: <strong>{attemptedNumbers.length}</strong> — {attemptedNumbers.length ? 'Q' + attemptedNumbers.join(', Q') : '—'}<br />
                  Marked for review: <strong>{markedNumbers.length}</strong> — {markedNumbers.length ? 'Q' + markedNumbers.join(', Q') : '—'}
                </p>
                <div className="flex gap-3 pt-2">
                  <button type="button" onClick={() => setSubmitModalStep('confirm')} className="btn-primary rounded-xl flex-1">
                    Next
                  </button>
                  <button type="button" onClick={() => setSubmitModalOpen(false)} className="btn-secondary rounded-xl flex-1">
                    Cancel
                  </button>
                </div>
              </>
            ) : (
              <>
                <h2 className="text-lg font-semibold text-navy">Confirm submit</h2>
                <p className="text-sm text-gray-600">
                  Are you sure you want to submit? You cannot change answers after submission.
                </p>
                <div className="flex gap-3 pt-2">
                  <button type="button" onClick={handleSubmitConfirm} disabled={submitting} className="btn-primary rounded-xl flex-1 disabled:opacity-70">
                    {submitting ? 'Submitting…' : 'Confirm submit'}
                  </button>
                  <button type="button" onClick={() => setSubmitModalOpen(false)} className="btn-secondary rounded-xl flex-1">
                    Cancel
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      <div>
        <p className="text-sm text-gray-500 uppercase tracking-wide">Quiz</p>
        <p className="text-lg font-semibold text-navy mt-0.5">Attempt in progress</p>
      </div>
      <div className="flex justify-between items-center flex-wrap gap-2">
        <div className="text-navy font-medium">
          Time left: <span className={timeLeft < 300 ? 'text-red-600' : 'text-primary'}>{mins}:{secs.toString().padStart(2, '0')}</span>
        </div>
        <div className="text-sm text-gray-500">
          Question {currentIndex + 1} of {questions.length}
        </div>
      </div>
      <div className="flex items-center gap-3 flex-wrap">
        <span className="text-xs text-gray-500">Question palette:</span>
        <div className="flex gap-1.5 flex-wrap">
          {questions.map((_, i) => (
            <button
              key={i}
              type="button"
              title={`Question ${i + 1}${markedForReview.has(questions[i]?.id ?? 0) ? ' (marked for review)' : ''}`}
              onClick={() => setCurrentIndex(i)}
              className={`w-9 h-9 rounded-lg text-sm font-medium transition ${getQuestionButtonClass(i)}`}
            >
              {i + 1}
            </button>
          ))}
        </div>
        <span className="text-xs text-gray-400">Orange = marked for review</span>
      </div>

      <div className={`grid gap-6 ${isCoding ? 'lg:grid-cols-2' : ''}`}>
        <div className="space-y-4">
          {q && (
            <div className="rounded-2xl border border-gray-200 bg-white shadow-sm p-6">
              <div className="flex items-center gap-2 mb-2">
                <span className="text-xs font-medium px-2 py-0.5 rounded bg-gray-200 text-gray-700">
                  {q.question_type === 'mcq' ? 'MCQ' : q.question_type === 'coding' ? 'Coding' : 'Descriptive'}
                </span>
                <p className="text-gray-500 text-sm">({q.marks} mark{q.marks > 1 ? 's' : ''})</p>
              </div>
              <div className="mb-4 select-none" draggable={false} onDragStart={(e) => e.preventDefault()}>
                {q.image_url && getImageUrl(q.image_url) && (
                  <img
                    src={getImageUrl(q.image_url)!}
                    alt="Question"
                    className="max-w-full rounded-xl border border-gray-200 mb-3 object-contain max-h-80 bg-gray-50 pointer-events-none"
                    draggable={false}
                  />
                )}
                {q.question_text?.trim() ? (
                  <p className="text-lg font-medium text-navy whitespace-pre-wrap">{q.question_text}</p>
                ) : !q.image_url ? (
                  <p className="text-gray-500 italic">(No question text)</p>
                ) : null}
              </div>

              {q.question_type === 'mcq' && (
                <div className="space-y-3">
                  {q.is_multi_correct && (
                    <p className="text-sm font-medium text-gray-700">Select the option(s).</p>
                  )}
                  {(q.options?.length ?? 0) === 0 ? (
                    <p className="text-sm text-gray-500 italic">No options were provided for this question.</p>
                  ) : (
                    q.options?.map((opt) => (
                      <label
                        key={opt.label}
                        className={`flex items-center gap-3 p-3 rounded-lg border cursor-pointer transition ${
                          getSelectedOptions(q.id).includes(opt.label) ? 'border-primary bg-primary/5' : 'border-gray-200 hover:border-gray-300'
                        }`}
                      >
                        <input
                          type={q.is_multi_correct ? 'checkbox' : 'radio'}
                          name={`q-${q.id}`}
                          value={opt.label}
                          checked={getSelectedOptions(q.id).includes(opt.label)}
                          onChange={() => {
                            if (q.is_multi_correct) {
                              const current = getSelectedOptions(q.id);
                              const next = current.includes(opt.label)
                                ? current.filter((item) => item !== opt.label)
                                : [...current, opt.label];
                              saveAnswer(q.id, next, 'options');
                            } else {
                              saveAnswer(q.id, opt.label, 'option');
                            }
                          }}
                          className="text-primary focus:ring-primary"
                        />
                        <span>{opt.label}. {opt.text}</span>
                      </label>
                    ))
                  )}
                </div>
              )}

              {q.question_type === 'descriptive' && (
                <textarea
                  value={typeof answers[q.id] === 'string' ? answers[q.id] : ''}
                  onChange={(e) => saveAnswer(q.id, e.target.value, 'text')}
                  onBlur={(e) => saveAnswer(q.id, e.target.value, 'text')}
                  className="input-field min-h-[160px] w-full font-mono text-sm"
                  placeholder="Type your answer here..."
                />
              )}

              {q.question_type === 'coding' && (
                <>
                  {(q.sample_input != null || q.sample_output != null) && (
                    <div className="mb-4 p-3 bg-gray-50 rounded-lg text-sm">
                      <p className="font-medium text-gray-700 mb-1">Sample</p>
                      {q.sample_input != null && (
                        <div className="mt-1"><span className="text-gray-500">Input:</span><pre className="inline whitespace-pre-wrap font-mono text-gray-800">{q.sample_input}</pre></div>
                      )}
                      {q.sample_output != null && (
                        <div className="mt-1"><span className="text-gray-500">Output:</span><pre className="inline whitespace-pre-wrap font-mono text-gray-800">{q.sample_output}</pre></div>
                      )}
                    </div>
                  )}
                  <p className="text-sm text-gray-500 mb-2">Write your code in the IDE on the right (or below). Use &quot;Run&quot; to test, then save your answer.</p>
                </>
              )}
              {q && (
                <div className="mt-4 pt-3 border-t border-gray-100">
                  <button
                    type="button"
                    onClick={toggleMarkForReview}
                    className={`text-sm font-medium ${markedForReview.has(q.id) ? 'text-amber-600' : 'text-gray-500 hover:text-amber-600'}`}
                  >
                    {markedForReview.has(q.id) ? '✓ Marked for review' : 'Mark for review'}
                  </button>
                </div>
              )}
            </div>
          )}

          <div className="flex justify-between items-center flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
              disabled={currentIndex === 0}
              className="btn-secondary disabled:opacity-50"
            >
              Previous
            </button>
            {currentIndex < questions.length - 1 ? (
              <button type="button" onClick={() => setCurrentIndex((i) => i + 1)} className="btn-primary">
                Next
              </button>
            ) : (
              <button type="button" onClick={handleSubmitClick} disabled={submitting} className="btn-primary">
                {submitting ? 'Submitting...' : 'Submit Quiz'}
              </button>
            )}
          </div>
        </div>

        {isCoding && q && (
          <div className="rounded-2xl border border-gray-200 bg-white shadow-sm p-4 flex flex-col h-min">
            <h3 className="font-semibold text-navy mb-2">Coding IDE</h3>
            <div className="flex gap-2 mb-2">
              <select
                id="lang-select"
                className="input-field text-sm w-32"
                defaultValue={languages[0]}
              >
                {languages.map((l) => (
                  <option key={l} value={l}>{l}</option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => {
                  const code = (document.getElementById('code-editor') as HTMLTextAreaElement)?.value ?? '';
                  const lang = (document.getElementById('lang-select') as HTMLSelectElement)?.value ?? 'python';
                  const stdin = (document.getElementById('stdin-input') as HTMLTextAreaElement)?.value ?? '';
                  handleRunCode(code, lang, stdin);
                }}
                disabled={running}
                className="btn-primary text-sm"
              >
                {running ? 'Running...' : 'Run'}
              </button>
            </div>
            <textarea
              id="code-editor"
              value={typeof answers[q.id] === 'string' ? answers[q.id] : ''}
              onChange={(e) => setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))}
              onBlur={(e) => saveAnswer(q.id, e.target.value, 'text')}
              className="input-field min-h-[220px] w-full font-mono text-sm resize-y"
              placeholder="# Write your code here"
              spellCheck={false}
            />
            <label className="block text-xs text-gray-500 mt-2 mb-0.5">Stdin (optional, for Run)</label>
            <textarea
              id="stdin-input"
              className="input-field min-h-[60px] w-full font-mono text-sm resize-none"
              placeholder="Input for run test"
            />
            {runOutput && (
              <div className="mt-2 p-2 bg-gray-900 text-gray-100 rounded font-mono text-xs overflow-auto max-h-32">
                {runOutput.stderr && <pre className="text-red-300 whitespace-pre-wrap">{runOutput.stderr}</pre>}
                <pre className="whitespace-pre-wrap">{runOutput.stdout || '(no output)'}</pre>
                <span className="text-gray-400">Exit code: {runOutput.code}</span>
              </div>
            )}
          </div>
        )}
      </div>

      {timeLeft <= 0 && !submitting && (
        <p className="text-red-600 text-center">Time is up. Please submit your quiz.</p>
      )}
    </div>
  );
}
