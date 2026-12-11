import { useCallback, useEffect, useState } from 'react';
import Editor from '@monaco-editor/react';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Copy,
  Flag,
  Maximize2,
  Minimize2,
  Play,
  RotateCcw,
  Send,
  Sparkles,
} from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import type {
  Badge,
  Contest,
  ProgrammingLanguage,
  PublicProblem,
  SubmissionRecord,
  TestCaseResult,
  Verdict,
} from '../types.ts';

const MONACO_LANG_MAP: Record<ProgrammingLanguage, string> = {
  c: 'c',
  cpp: 'cpp',
  java: 'java',
  python: 'python',
  javascript: 'javascript',
};

const LANG_LABELS: Record<ProgrammingLanguage, string> = {
  c: 'C (GCC)',
  cpp: 'C++ (GCC)',
  java: 'Java (OpenJDK)',
  python: 'Python 3',
  javascript: 'JavaScript (Node.js)',
};

export function ProblemSolverView() {
  const {
    selectedProblemId,
    selectedContestId,
    navigate,
    apiFetch,
    user,
    setAuthModalOpen,
    theme,
    health,
    serverNowMs,
  } = useApp();

  const [problem, setProblem] = useState<PublicProblem | null>(null);
  const [contest, setContest] = useState<Contest | null>(null);
  const [submissions, setSubmissions] = useState<SubmissionRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const [language, setLanguage] = useState<ProgrammingLanguage>('python');
  const [code, setCode] = useState('');
  const [fontSize, setFontSize] = useState(14);
  const [editorTheme, setEditorTheme] = useState<'vs-dark' | 'light'>(
    theme === 'dark' ? 'vs-dark' : 'light'
  );
  const [fullscreen, setFullscreen] = useState(false);
  const [copied, setCopied] = useState(false);

  const [leftTab, setLeftTab] = useState<'statement' | 'submissions' | 'hint'>('statement');
  const [consoleTab, setConsoleTab] = useState<'results' | 'custom'>('results');
  const [customInput, setCustomInput] = useState('');

  const [running, setRunning] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  const [testResults, setTestResults] = useState<TestCaseResult[]>([]);
  const [execSummary, setExecSummary] = useState<{
    passedTests: number;
    totalTests: number;
    maxRuntimeMs: number;
    maxMemoryKb: number;
    setupMessage?: string;
    pointsAwarded?: number;
    newBadges?: Badge[];
  } | null>(null);

  // Quick AI Hint state
  const [hintLoading, setHintLoading] = useState(false);
  const [hintText, setHintText] = useState('');
  const [hintError, setHintError] = useState('');

  // Report modal state
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState('');
  const [reportStatus, setReportStatus] = useState('');

  useEffect(() => {
    setEditorTheme(theme === 'dark' ? 'vs-dark' : 'light');
  }, [theme]);

  useEffect(() => {
    if (!selectedProblemId) return;
    setLoading(true);
    setVerdict(null);
    setTestResults([]);
    setExecSummary(null);
    setHintText('');
    setHintError('');

    apiFetch<{ problem: PublicProblem; submissions: SubmissionRecord[] }>(
      `/api/problems/${selectedProblemId}`
    )
      .then((res) => {
        setProblem(res.problem);
        setSubmissions(res.submissions);
        const defaultLang: ProgrammingLanguage = user?.languages[0] && res.problem.supportedLanguages.includes(user.languages[0])
          ? user.languages[0]
          : 'python';
        setLanguage(defaultLang);
        setCode(res.problem.starterCode[defaultLang] || '');
        if (res.problem.sampleTests[0]) {
          setCustomInput(res.problem.sampleTests[0].input);
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [selectedProblemId, apiFetch, user?.languages]);

  useEffect(() => {
    if (!selectedContestId) {
      setContest(null);
      return;
    }
    apiFetch<{ contest: Contest }>(`/api/contests/${selectedContestId}`)
      .then((res) => setContest(res.contest))
      .catch(() => setContest(null));
  }, [selectedContestId, apiFetch]);

  const handleLanguageChange = (nextLang: ProgrammingLanguage) => {
    setLanguage(nextLang);
    if (problem) {
      setCode(problem.starterCode[nextLang] || '');
    }
  };

  const handleResetCode = () => {
    if (problem) {
      setCode(problem.starterCode[language] || '');
    }
  };

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleRunCode = useCallback(async () => {
    if (!problem || running || submitting) return;
    setRunning(true);
    setVerdict(null);
    setExecSummary(null);
    setTestResults([]);

    try {
      const res = await fetch('/api/execute', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          problemId: problem.id,
          language,
          code,
          customInput: consoleTab === 'custom' ? customInput : undefined,
          contestId: contest?.id,
        }),
      });
      const data = await res.json();
      setVerdict(data.verdict || 'Internal Judge Error');
      setTestResults(data.results || []);
      setExecSummary({
        passedTests: data.passedTests ?? 0,
        totalTests: data.totalTests ?? 0,
        maxRuntimeMs: data.maxRuntimeMs ?? 0,
        maxMemoryKb: data.maxMemoryKb ?? 0,
        setupMessage: data.setupMessage || data.error,
      });
      setConsoleTab('results');
    } catch (err) {
      setVerdict('Internal Judge Error');
      setExecSummary({
        passedTests: 0,
        totalTests: 0,
        maxRuntimeMs: 0,
        maxMemoryKb: 0,
        setupMessage: err instanceof Error ? err.message : 'Execution request failed.',
      });
    } finally {
      setRunning(false);
    }
  }, [problem, running, submitting, language, code, consoleTab, customInput, contest?.id]);

  const handleSubmitCode = useCallback(async () => {
    if (!problem || running || submitting) return;
    if (!user) {
      setAuthModalOpen(true);
      return;
    }

    setSubmitting(true);
    setVerdict(null);
    setExecSummary(null);
    setTestResults([]);

    try {
      const data = await apiFetch<{
        configured: boolean;
        submission?: SubmissionRecord;
        results?: TestCaseResult[];
        newlyEarnedBadges?: Badge[];
        verdict?: Verdict;
        setupMessage?: string;
      }>('/api/submissions', {
        method: 'POST',
        body: JSON.stringify({
          problemId: problem.id,
          language,
          code,
          contestId: contest?.id,
        }),
      });

      if (data.submission) {
        setVerdict(data.submission.verdict);
        setTestResults(data.results || []);
        setExecSummary({
          passedTests: data.submission.passedTests,
          totalTests: data.submission.totalTests,
          maxRuntimeMs: data.submission.runtimeMs,
          maxMemoryKb: data.submission.memoryKb,
          pointsAwarded: data.submission.pointsAwarded,
          newBadges: data.newlyEarnedBadges,
        });
        setSubmissions((prev) => [data.submission!, ...prev]);
      }
      setConsoleTab('results');
    } catch (err) {
      const typedErr = err as Error & { data?: { verdict?: Verdict; setupMessage?: string } };
      setVerdict(typedErr.data?.verdict || 'Internal Judge Error');
      setExecSummary({
        passedTests: 0,
        totalTests: 0,
        maxRuntimeMs: 0,
        maxMemoryKb: 0,
        setupMessage: typedErr.data?.setupMessage || typedErr.message,
      });
      setConsoleTab('results');
    } finally {
      setSubmitting(false);
    }
  }, [problem, running, submitting, user, setAuthModalOpen, apiFetch, language, code, contest?.id]);

  // Keyboard shortcuts: Ctrl/Cmd+Enter Run, Ctrl/Cmd+Shift+Enter Submit
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
        e.preventDefault();
        if (e.shiftKey) {
          handleSubmitCode();
        } else {
          handleRunCode();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleRunCode, handleSubmitCode]);

  const requestQuickHint = async () => {
    if (!problem) return;
    setHintLoading(true);
    setHintError('');
    try {
      const res = await apiFetch<{ reply: string }>('/api/ai/mentor', {
        method: 'POST',
        body: JSON.stringify({
          mode: 'hint',
          message: 'Give me a small progressive hint for my current code and this problem.',
          code,
          language,
          problemId: problem.id,
          contestId: contest?.id,
        }),
      });
      setHintText(res.reply);
    } catch (err) {
      setHintError(err instanceof Error ? err.message : 'Could not fetch hint.');
    } finally {
      setHintLoading(false);
    }
  };

  const submitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!problem) return;
    try {
      await apiFetch('/api/reports', {
        method: 'POST',
        body: JSON.stringify({
          targetType: 'problem',
          targetId: problem.id,
          reason: reportReason,
        }),
      });
      setReportStatus('Report submitted to administrators.');
      setReportReason('');
      setTimeout(() => {
        setReportOpen(false);
        setReportStatus('');
      }, 1200);
    } catch (err) {
      setReportStatus(err instanceof Error ? err.message : 'Failed to submit report.');
    }
  };

  if (loading || !problem) {
    return (
      <div className="max-w-[1400px] mx-auto px-4 sm:px-6 py-12 text-center text-sm text-slate-500 dark:text-slate-400">
        {loading ? 'Loading problem workspace...' : 'Problem not found.'}
      </div>
    );
  }

  const contestRemainingSec = contest
    ? Math.max(0, Math.floor((Date.parse(contest.endTime) - serverNowMs) / 1000))
    : 0;
  const formatClock = (sec: number) => {
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  return (
    <div
      className={
        fullscreen
          ? 'fixed inset-0 z-50 bg-[#F8FAFC] dark:bg-[#0B1020] flex flex-col'
          : 'max-w-[1440px] mx-auto px-4 sm:px-6 py-4 flex flex-col gap-4 min-h-[calc(100vh-4rem)]'
      }
    >
      {/* IDE Sub-header */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() =>
              contest
                ? navigate('contest-arena', { contestId: contest.id })
                : navigate('problems')
            }
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#172033] cursor-pointer"
            aria-label="Back to problem list"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span className="font-mono">{problem.code}</span>
              <span aria-hidden="true">·</span>
              <span>{problem.topic}</span>
              <span aria-hidden="true">·</span>
              <span
                className={
                  problem.difficulty === 'Beginner' || problem.difficulty === 'Easy'
                    ? 'text-[#22C55E] font-semibold'
                    : problem.difficulty === 'Medium'
                      ? 'text-[#F59E0B] font-semibold'
                      : 'text-[#EF4444] font-semibold'
                }
              >
                {problem.difficulty}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums text-[#06B6D4]">{problem.points} pts</span>
            </div>
            <h1 className="text-base font-bold text-slate-900 dark:text-white">
              {problem.title}
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {contest && (
            <div className="px-3 py-1 rounded-lg bg-[#8B5CF6]/10 border border-[#8B5CF6]/30 text-xs">
              <span className="text-slate-400 mr-2">{contest.title}:</span>
              <span className="font-mono tabular-nums font-semibold text-[#06B6D4]">
                {formatClock(contestRemainingSec)}
              </span>
            </div>
          )}
          {user && (
            <button
              type="button"
              onClick={() => setReportOpen(true)}
              className="px-2.5 py-1.5 rounded-lg text-xs text-slate-500 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-slate-800 flex items-center gap-1.5 cursor-pointer"
            >
              <Flag className="w-3.5 h-3.5" />
              Report
            </button>
          )}
        </div>
      </div>

      {/* Main Split Workspace */}
      <div className="grid lg:grid-cols-12 gap-4 flex-1 min-h-0">
        {/* LEFT PANEL: Statement, Submissions, Quick AI Hint */}
        <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] flex flex-col overflow-hidden max-h-[780px]">
          <div className="px-4 py-2 border-b border-slate-200 dark:border-slate-800 flex items-center gap-1">
            {(['statement', 'submissions', 'hint'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setLeftTab(t)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer capitalize whitespace-nowrap ${
                  leftTab === t
                    ? 'bg-slate-100 dark:bg-[#172033] text-slate-900 dark:text-white'
                    : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                {t === 'hint' ? 'AI Hint' : t}
              </button>
            ))}
          </div>

          <div className="p-5 overflow-y-auto flex-1 space-y-5 text-sm">
            {leftTab === 'statement' && (
              <>
                <div className="whitespace-pre-line text-slate-700 dark:text-slate-200 leading-relaxed">
                  {problem.statement}
                </div>

                <div className="space-y-1.5">
                  <h2 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    Input Format
                  </h2>
                  <p className="text-slate-700 dark:text-slate-300 whitespace-pre-line">
                    {problem.inputFormat}
                  </p>
                </div>

                <div className="space-y-1.5">
                  <h2 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    Output Format
                  </h2>
                  <p className="text-slate-700 dark:text-slate-300 whitespace-pre-line">
                    {problem.outputFormat}
                  </p>
                </div>

                <div className="space-y-1.5">
                  <h2 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    Constraints & Limits
                  </h2>
                  <ul className="space-y-1 font-mono text-xs text-slate-600 dark:text-slate-300">
                    {problem.constraints.map((c) => (
                      <li key={c}>· {c}</li>
                    ))}
                    <li>
                      · Time Limit: {problem.timeLimitSec}s · Memory Limit: {problem.memoryLimitMb} MB
                    </li>
                  </ul>
                </div>

                <div className="space-y-3">
                  <h2 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    Sample Examples
                  </h2>
                  {problem.sampleTests.map((st, idx) => (
                    <div
                      key={st.id}
                      className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1020] p-3.5 space-y-2"
                    >
                      <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                        Example {idx + 1}
                      </p>
                      <div className="grid sm:grid-cols-2 gap-3">
                        <div>
                          <p className="text-[11px] text-slate-400 mb-1">Input</p>
                          <pre className="text-xs font-mono text-slate-800 dark:text-slate-200 whitespace-pre-wrap">
                            {st.input}
                          </pre>
                        </div>
                        <div>
                          <p className="text-[11px] text-slate-400 mb-1">Output</p>
                          <pre className="text-xs font-mono text-[#22C55E] whitespace-pre-wrap">
                            {st.expectedOutput}
                          </pre>
                        </div>
                      </div>
                      {st.explanation && (
                        <p className="text-xs text-slate-600 dark:text-slate-400 pt-1 border-t border-slate-200 dark:border-slate-800">
                          {st.explanation}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </>
            )}

            {leftTab === 'submissions' && (
              <div className="space-y-3">
                {!user ? (
                  <div className="p-6 text-center space-y-3">
                    <p className="text-slate-500 dark:text-slate-400">
                      Sign in to view your official submission history for this problem.
                    </p>
                    <button
                      type="button"
                      onClick={() => setAuthModalOpen(true)}
                      className="px-4 py-2 rounded-lg bg-[#8B5CF6] text-white text-xs font-semibold cursor-pointer"
                    >
                      Sign In
                    </button>
                  </div>
                ) : submissions.length === 0 ? (
                  <p className="text-slate-500 dark:text-slate-400 py-6 text-center">
                    No official submissions yet for {problem.code}.
                  </p>
                ) : (
                  submissions.map((sub) => (
                    <div
                      key={sub.id}
                      className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1020] flex items-center justify-between gap-3"
                    >
                      <div>
                        <p
                          className={`text-xs font-semibold ${
                            sub.verdict === 'Accepted'
                              ? 'text-[#22C55E]'
                              : sub.verdict === 'Wrong Answer'
                                ? 'text-[#EF4444]'
                                : 'text-[#F59E0B]'
                          }`}
                        >
                          {sub.verdict}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums mt-0.5">
                          {sub.language} · {sub.passedTests}/{sub.totalTests} passed · {sub.runtimeMs}ms
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setLanguage(sub.language);
                          setCode(sub.code);
                        }}
                        className="text-xs font-medium text-[#06B6D4] hover:underline cursor-pointer"
                      >
                        Load Code
                      </button>
                    </div>
                  ))
                )}
              </div>
            )}

            {leftTab === 'hint' && (
              <div className="space-y-4">
                <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1020] space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <Sparkles className="w-4 h-4 text-[#8B5CF6]" />
                      CodeArena AI Mentor Hint
                    </span>
                    {contest && (
                      <span className="text-[11px] font-mono text-[#F59E0B]">
                        Policy: {contest.aiPolicy}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    Request a progressive hint based on your current draft without revealing the full solution.
                  </p>
                  <button
                    type="button"
                    onClick={requestQuickHint}
                    disabled={hintLoading}
                    className="px-4 py-2 rounded-lg bg-[#8B5CF6] hover:bg-[#7C3AED] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
                  >
                    {hintLoading ? 'Thinking...' : 'Get Progressive Hint'}
                  </button>
                </div>

                {hintError && (
                  <div className="p-3 rounded-lg border border-[#EF4444]/40 bg-[#EF4444]/10 text-xs text-[#EF4444]">
                    {hintError}
                  </div>
                )}

                {hintText && (
                  <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#172033] text-xs text-slate-800 dark:text-slate-200 whitespace-pre-wrap leading-relaxed">
                    {hintText}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* RIGHT PANEL: Monaco Editor + Bottom Console */}
        <div className="lg:col-span-7 flex flex-col gap-4 min-h-0">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] flex flex-col overflow-hidden flex-1 min-h-[420px]">
            {/* Editor Toolbar */}
            <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <select
                  aria-label="Programming Language"
                  value={language}
                  onChange={(e) => handleLanguageChange(e.target.value as ProgrammingLanguage)}
                  className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1020] text-slate-900 dark:text-white"
                >
                  {problem.supportedLanguages.map((lang) => (
                    <option key={lang} value={lang}>
                      {LANG_LABELS[lang]}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Editor Theme"
                  value={editorTheme}
                  onChange={(e) => setEditorTheme(e.target.value as 'vs-dark' | 'light')}
                  className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1020] text-slate-700 dark:text-slate-300"
                >
                  <option value="vs-dark">Dark Editor</option>
                  <option value="light">Light Editor</option>
                </select>

                <select
                  aria-label="Font Size"
                  value={fontSize}
                  onChange={(e) => setFontSize(Number(e.target.value))}
                  className="px-2 py-1.5 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1020] text-slate-700 dark:text-slate-300"
                >
                  {[12, 13, 14, 16, 18].map((sz) => (
                    <option key={sz} value={sz}>
                      {sz}px
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleCopyCode}
                  title="Copy Code"
                  className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#172033] cursor-pointer"
                >
                  {copied ? <Check className="w-4 h-4 text-[#22C55E]" /> : <Copy className="w-4 h-4" />}
                </button>
                <button
                  type="button"
                  onClick={handleResetCode}
                  title="Reset to Template"
                  className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#172033] cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setFullscreen((f) => !f)}
                  title={fullscreen ? 'Exit Fullscreen' : 'Fullscreen Editor'}
                  className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#172033] cursor-pointer"
                >
                  {fullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {/* Monaco Editor Surface */}
            <div className="flex-1 min-h-[320px]">
              <Editor
                height="100%"
                language={MONACO_LANG_MAP[language]}
                theme={editorTheme}
                value={code}
                onChange={(val) => setCode(val ?? '')}
                options={{
                  fontSize,
                  fontFamily: "'JetBrains Mono', monospace",
                  minimap: { enabled: false },
                  scrollBeyondLastLine: false,
                  automaticLayout: true,
                  tabSize: 4,
                  lineNumbers: 'on',
                  padding: { top: 12 },
                }}
              />
            </div>

            {/* Action Bar */}
            <div className="px-4 py-2.5 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-slate-50 dark:bg-[#0B1020]">
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Shortcuts: Ctrl/Cmd+Enter Run · Ctrl/Cmd+Shift+Enter Submit
              </span>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleRunCode}
                  disabled={running || submitting}
                  className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#172033] hover:border-[#06B6D4] text-slate-900 dark:text-white text-xs font-semibold flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5 text-[#06B6D4]" />
                  {running ? 'Running...' : 'Run Code'}
                </button>
                <button
                  type="button"
                  onClick={handleSubmitCode}
                  disabled={running || submitting}
                  className="px-4 py-2 rounded-lg bg-[#22C55E] hover:bg-[#16A34A] text-slate-950 text-xs font-bold flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  {submitting ? 'Judging...' : 'Submit Code'}
                </button>
              </div>
            </div>
          </div>

          {/* BOTTOM PANEL: Console Output & Custom Stdin */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] overflow-hidden">
            <div className="px-4 py-2 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setConsoleTab('results')}
                  className={`px-3 py-1 text-xs font-medium rounded-md cursor-pointer ${
                    consoleTab === 'results'
                      ? 'bg-slate-100 dark:bg-[#172033] text-slate-900 dark:text-white'
                      : 'text-slate-500'
                  }`}
                >
                  Console & Results
                </button>
                <button
                  type="button"
                  onClick={() => setConsoleTab('custom')}
                  className={`px-3 py-1 text-xs font-medium rounded-md cursor-pointer ${
                    consoleTab === 'custom'
                      ? 'bg-slate-100 dark:bg-[#172033] text-slate-900 dark:text-white'
                      : 'text-slate-500'
                  }`}
                >
                  Custom Input (stdin)
                </button>
              </div>
              {health && !health.judgeConfigured && (
                <span className="text-[11px] text-[#F59E0B] font-medium">
                  Sandbox Provider Setup Required
                </span>
              )}
            </div>

            <div className="p-4 max-h-60 overflow-y-auto text-xs">
              {consoleTab === 'custom' ? (
                <div className="space-y-2">
                  <label className="block text-slate-500 dark:text-slate-400">
                    Provide custom standard input for Run Code:
                  </label>
                  <textarea
                    rows={4}
                    value={customInput}
                    onChange={(e) => setCustomInput(e.target.value)}
                    className="w-full p-2.5 font-mono text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1020] text-slate-900 dark:text-white"
                  />
                </div>
              ) : !verdict ? (
                <div className="text-slate-500 dark:text-slate-400 py-3">
                  {health && !health.judgeConfigured ? (
                    <div className="p-3 rounded-lg border border-[#F59E0B]/40 bg-[#F59E0B]/10 text-slate-800 dark:text-slate-200 space-y-1.5">
                      <p className="font-semibold text-[#F59E0B] flex items-center gap-1.5">
                        <AlertTriangle className="w-4 h-4" />
                        External Code Execution Sandbox Not Configured
                      </p>
                      <p>
                        To execute C, C++, Java, Python, and JavaScript safely, configure{' '}
                        <code className="font-mono">JUDGE0_API_URL</code> (plus optional{' '}
                        <code className="font-mono">JUDGE0_API_KEY</code> and{' '}
                        <code className="font-mono">JUDGE0_API_HOST</code>) in your environment Secrets panel.
                      </p>
                    </div>
                  ) : (
                    'Click Run Code to test against visible sample cases, or Submit Code to evaluate against all hidden test suites.'
                  )}
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span
                      className={`text-sm font-bold ${
                        verdict === 'Accepted'
                          ? 'text-[#22C55E]'
                          : verdict === 'Judge Not Configured'
                            ? 'text-[#F59E0B]'
                            : 'text-[#EF4444]'
                      }`}
                    >
                      Verdict: {verdict}
                    </span>
                    {execSummary && verdict !== 'Judge Not Configured' && (
                      <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        {execSummary.passedTests}/{execSummary.totalTests} passed ·{' '}
                        {execSummary.maxRuntimeMs}ms · {execSummary.maxMemoryKb} KB
                        {typeof execSummary.pointsAwarded === 'number' &&
                          execSummary.pointsAwarded > 0 &&
                          ` · +${execSummary.pointsAwarded} pts`}
                      </span>
                    )}
                  </div>

                  {execSummary?.setupMessage && (
                    <div className="p-3 rounded-lg border border-[#F59E0B]/40 bg-[#F59E0B]/10 text-slate-800 dark:text-slate-200">
                      {execSummary.setupMessage}
                    </div>
                  )}

                  {execSummary?.newBadges && execSummary.newBadges.length > 0 && (
                    <div className="p-3 rounded-lg border border-[#22C55E]/40 bg-[#22C55E]/10 text-[#22C55E] font-medium">
                      Achievement Unlocked: {execSummary.newBadges.map((b) => b.name).join(', ')}
                    </div>
                  )}

                  <div className="space-y-2">
                    {testResults.map((tc) => (
                      <div
                        key={tc.testNumber}
                        className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1020] space-y-1.5"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-slate-900 dark:text-white">
                            {tc.isHidden ? `Hidden Test #${tc.testNumber}` : `Sample Test #${tc.testNumber}`}
                          </span>
                          <span
                            className={`font-semibold ${
                              tc.passed ? 'text-[#22C55E]' : 'text-[#EF4444]'
                            }`}
                          >
                            {tc.status}
                          </span>
                        </div>
                        {tc.compileOutput && (
                          <pre className="p-2 rounded bg-[#EF4444]/10 text-[#EF4444] font-mono whitespace-pre-wrap">
                            {tc.compileOutput}
                          </pre>
                        )}
                        {tc.stderr && (
                          <pre className="p-2 rounded bg-[#EF4444]/10 text-[#EF4444] font-mono whitespace-pre-wrap">
                            {tc.stderr}
                          </pre>
                        )}
                        {!tc.isHidden && tc.actualOutput !== undefined && (
                          <div className="grid sm:grid-cols-2 gap-2 pt-1">
                            <div>
                              <span className="text-[11px] text-slate-400">Your Output:</span>
                              <pre className="font-mono text-slate-800 dark:text-slate-200 whitespace-pre-wrap">
                                {tc.actualOutput || '(empty)'}
                              </pre>
                            </div>
                            {tc.expectedOutput !== undefined && (
                              <div>
                                <span className="text-[11px] text-slate-400">Expected:</span>
                                <pre className="font-mono text-[#22C55E] whitespace-pre-wrap">
                                  {tc.expectedOutput}
                                </pre>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Report Modal */}
      {reportOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <form
            onSubmit={submitReport}
            className="w-full max-w-md rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-5 space-y-4"
          >
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Report Issue with {problem.code}
            </h3>
            <textarea
              required
              minLength={5}
              rows={3}
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              placeholder="Describe unclear constraints, edge cases, or test issues..."
              className="w-full p-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1020] text-slate-900 dark:text-white"
            />
            {reportStatus && <p className="text-xs text-[#06B6D4]">{reportStatus}</p>}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReportOpen(false)}
                className="px-3.5 py-2 text-xs font-medium text-slate-500 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-[#8B5CF6] text-white text-xs font-semibold cursor-pointer"
              >
                Submit Report
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
