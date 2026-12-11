import { useEffect, useState } from 'react';
import { Check, Copy, Send, Trash2 } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import type { ProgrammingLanguage, PublicProblem } from '../types.ts';

type MentorMode =
  | 'explain'
  | 'debug'
  | 'hint'
  | 'algorithm'
  | 'complexity'
  | 'improve'
  | 'chat';

interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
}

const SUGGESTED_PROMPTS: Array<{ label: string; mode: MentorMode; prompt: string }> = [
  { label: 'Explain this code', mode: 'explain', prompt: 'Explain my attached code line by line.' },
  { label: 'Why is my code failing?', mode: 'debug', prompt: 'Help me debug edge cases or logic errors in my code.' },
  { label: 'Give me a small hint', mode: 'hint', prompt: 'Give me a small progressive hint without spoiling the full solution.' },
  { label: 'Explain optimal approach', mode: 'algorithm', prompt: 'Explain the optimal algorithm and intuition in beginner-friendly terms.' },
  { label: 'Analyze time complexity', mode: 'complexity', prompt: 'Analyze the time and space complexity of my code against constraints.' },
  { label: 'Help me understand recursion', mode: 'chat', prompt: 'Explain recursion and base cases with a simple tree/backtracking example.' },
];

export function AiMentorView() {
  const { apiFetch, selectedProblemId } = useApp();
  const [problems, setProblems] = useState<PublicProblem[]>([]);
  const [problemId, setProblemId] = useState<string>(selectedProblemId || '');
  const [mode, setMode] = useState<MentorMode>('chat');
  const [language, setLanguage] = useState<ProgrammingLanguage>('python');
  const [code, setCode] = useState('');
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<{ problems: PublicProblem[] }>('/api/problems')
      .then((res) => setProblems(res.problems))
      .catch(() => {});
  }, [apiFetch]);

  const sendMessage = async (textOverride?: string, modeOverride?: MentorMode) => {
    const promptText = (textOverride ?? input).trim();
    const activeMode = modeOverride ?? mode;
    if (!promptText || loading) return;

    setError('');
    const userMsg: ChatMessage = { id: `u-${Date.now()}`, role: 'user', text: promptText };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    if (!textOverride) setInput('');
    setLoading(true);

    try {
      const res = await apiFetch<{ reply: string }>('/api/ai/mentor', {
        method: 'POST',
        body: JSON.stringify({
          mode: activeMode,
          message: promptText,
          code: code.trim() ? code : undefined,
          language,
          problemId: problemId || undefined,
          history: messages.map((m) => ({ role: m.role, text: m.text })),
        }),
      });
      setMessages((prev) => [
        ...prev,
        { id: `m-${Date.now()}`, role: 'model', text: res.reply },
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AI Mentor request failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1500);
    } catch {
      // ignore
    }
  };

  return (
    <div className="max-w-[1400px] mx-auto px-4 sm:px-6 py-8">
      <div className="mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <img
            src="/src/assets/images/avatar_mentor_portrait_1796974923595.jpg"
            alt="CodeArena AI Mentor"
            referrerPolicy="no-referrer"
            className="w-11 h-11 rounded-xl object-cover border border-slate-700"
          />
          <div>
            <h1 className="text-2xl font-display font-bold text-slate-900 dark:text-white">
              CodeArena AI Mentor
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Code explanations, progressive hints, debugging, complexity reviews, and algorithm coaching.
            </p>
          </div>
        </div>
        {messages.length > 0 && (
          <button
            type="button"
            onClick={() => {
              setMessages([]);
              setError('');
            }}
            className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-[#EF4444] flex items-center gap-1.5 self-start cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Clear Conversation
          </button>
        )}
      </div>

      <div className="grid lg:grid-cols-12 gap-6">
        {/* Context & Code Attachment Sidebar */}
        <aside className="lg:col-span-4 space-y-4">
          <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                Assistance Mode
              </label>
              <select
                value={mode}
                onChange={(e) => setMode(e.target.value as MentorMode)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1020] text-slate-900 dark:text-white"
              >
                <option value="chat">General Coding Coach</option>
                <option value="explain">Code Explanation</option>
                <option value="debug">Debugging Assistance</option>
                <option value="hint">Progressive Hint</option>
                <option value="algorithm">Algorithm Intuition</option>
                <option value="complexity">Complexity Analysis</option>
                <option value="improve">Code Improvement</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                Link Challenge Context (Optional)
              </label>
              <select
                value={problemId}
                onChange={(e) => setProblemId(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1020] text-slate-900 dark:text-white"
              >
                <option value="">No specific problem</option>
                {problems.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.code} — {p.title}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  Attach Code Snippet
                </label>
                <select
                  aria-label="Snippet language"
                  value={language}
                  onChange={(e) => setLanguage(e.target.value as ProgrammingLanguage)}
                  className="text-xs px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1020] text-slate-700 dark:text-slate-300"
                >
                  <option value="python">Python</option>
                  <option value="cpp">C++</option>
                  <option value="c">C</option>
                  <option value="java">Java</option>
                  <option value="javascript">JavaScript</option>
                </select>
              </div>
              <textarea
                rows={9}
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="Paste your code here for line-by-line review, complexity analysis, or debugging..."
                className="w-full p-3 font-mono text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1020] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#8B5CF6]"
              />
            </div>
          </div>
        </aside>

        {/* Chat Area */}
        <div className="lg:col-span-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] flex flex-col min-h-[560px] max-h-[720px] overflow-hidden">
          <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap gap-2">
            {SUGGESTED_PROMPTS.map((sp) => (
              <button
                key={sp.label}
                type="button"
                onClick={() => {
                  setMode(sp.mode);
                  sendMessage(sp.prompt, sp.mode);
                }}
                disabled={loading}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#172033] hover:border-[#8B5CF6] text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
              >
                {sp.label}
              </button>
            ))}
          </div>

          <div className="flex-1 overflow-y-auto p-5 space-y-4">
            {messages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center max-w-md mx-auto space-y-2 py-12">
                <p className="text-base font-semibold text-slate-900 dark:text-white">
                  Ask CodeArena AI Mentor anything
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  Select a suggested prompt above or paste your code on the left to inspect time complexity, identify edge-case bugs, or request progressive hints. Note: active live contests enforce organizer AI policies automatically.
                </p>
              </div>
            ) : (
              messages.map((m) => (
                <div
                  key={m.id}
                  className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[85%] rounded-xl px-4 py-3 text-sm leading-relaxed ${
                      m.role === 'user'
                        ? 'bg-[#8B5CF6] text-white'
                        : 'border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#172033] text-slate-800 dark:text-slate-100'
                    }`}
                  >
                    <div className="whitespace-pre-wrap">{m.text}</div>
                    {m.role === 'model' && (
                      <div className="mt-2 pt-2 border-t border-slate-200 dark:border-slate-700/70 flex justify-end">
                        <button
                          type="button"
                          onClick={() => handleCopy(m.id, m.text)}
                          className="text-[11px] text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white flex items-center gap-1 cursor-pointer"
                        >
                          {copiedId === m.id ? (
                            <>
                              <Check className="w-3 h-3 text-[#22C55E]" /> Copied
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" /> Copy
                            </>
                          )}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ))
            )}
            {loading && (
              <div className="text-xs text-[#06B6D4] font-medium">
                CodeArena AI Mentor is analyzing...
              </div>
            )}
            {error && (
              <div className="p-3 rounded-lg border border-[#EF4444]/40 bg-[#EF4444]/10 text-xs text-[#EF4444]">
                {error}
              </div>
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage();
            }}
            className="p-4 border-t border-slate-200 dark:border-slate-800 flex items-center gap-3"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about an algorithm, runtime error, or optimization..."
              className="flex-1 px-4 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1020] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#8B5CF6]"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              className="px-4 py-2.5 rounded-lg bg-[#8B5CF6] hover:bg-[#7C3AED] text-white text-sm font-semibold flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
            >
              <Send className="w-4 h-4" />
              Send
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
