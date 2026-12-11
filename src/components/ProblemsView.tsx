import { useEffect, useState } from 'react';
import { CheckCircle2, Search } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import type { PublicProblem } from '../types.ts';

const DIFFICULTIES = ['All', 'Beginner', 'Easy', 'Medium', 'Hard', 'Expert'];
const TOPICS = [
  'All',
  'Arrays',
  'Strings',
  'Searching',
  'Sorting',
  'Recursion',
  'Linked Lists',
  'Stacks and Queues',
  'Trees',
  'Graphs',
  'Dynamic Programming',
  'Mathematics',
  'Algorithms',
];

export function ProblemsView() {
  const { apiFetch, navigate, token } = useApp();
  const [problems, setProblems] = useState<PublicProblem[]>([]);
  const [solvedIds, setSolvedIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [difficulty, setDifficulty] = useState('All');
  const [topic, setTopic] = useState('All');
  const [sort, setSort] = useState('code');

  useEffect(() => {
    setLoading(true);
    const params = new URLSearchParams({ search, difficulty, topic, sort });
    apiFetch<{ problems: PublicProblem[]; solvedIds: string[] }>(`/api/problems?${params.toString()}`)
      .then((res) => {
        setProblems(res.problems);
        setSolvedIds(res.solvedIds);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [apiFetch, search, difficulty, topic, sort, token]);

  const solvedSet = new Set(solvedIds);

  return (
    <div className="max-w-[1400px] mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-display font-bold text-slate-900 dark:text-white">
            Coding Challenges
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Practice verified algorithmic problems across five difficulty tiers.
          </p>
        </div>
        <div className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
          {problems.length} challenges · {solvedIds.length} solved
        </div>
      </div>

      {/* Filters */}
      <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] space-y-4">
        <div className="grid sm:grid-cols-12 gap-3">
          <div className="sm:col-span-5 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by title, code, or topic..."
              className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1020] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#8B5CF6]"
            />
          </div>
          <div className="sm:col-span-4">
            <select
              aria-label="Filter by topic"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1020] text-slate-900 dark:text-white"
            >
              {TOPICS.map((t) => (
                <option key={t} value={t}>
                  {t === 'All' ? 'All Topics' : t}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-3">
            <select
              aria-label="Sort problems"
              value={sort}
              onChange={(e) => setSort(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1020] text-slate-900 dark:text-white"
            >
              <option value="code">Sort: Problem ID</option>
              <option value="difficulty">Sort: Difficulty</option>
              <option value="points_desc">Sort: Highest Points</option>
              <option value="points_asc">Sort: Lowest Points</option>
              <option value="acceptance">Sort: Acceptance Rate</option>
            </select>
          </div>
        </div>

        {/* Segmented difficulty controls */}
        <div className="flex flex-wrap items-center gap-1.5">
          {DIFFICULTIES.map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => setDifficulty(d)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                difficulty === d
                  ? 'bg-[#8B5CF6] text-white'
                  : 'bg-slate-100 dark:bg-[#172033] text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {d}
            </button>
          ))}
        </div>
      </div>

      {/* High-density problems table */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#172033] overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
            Loading coding challenges...
          </div>
        ) : problems.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <p className="text-sm font-medium text-slate-900 dark:text-white">
              No matching challenges found.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setDifficulty('All');
                setTopic('All');
              }}
              className="text-xs font-semibold text-[#06B6D4] hover:underline cursor-pointer"
            >
              Reset filters
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-4 text-left font-medium w-12">Status</th>
                  <th className="py-3 px-4 text-left font-medium">ID</th>
                  <th className="py-3 px-4 text-left font-medium">Title</th>
                  <th className="py-3 px-4 text-left font-medium">Topic</th>
                  <th className="py-3 px-4 text-left font-medium">Difficulty</th>
                  <th className="py-3 px-4 text-right font-medium">Acceptance</th>
                  <th className="py-3 px-4 text-right font-medium">Points</th>
                  <th className="py-3 px-4 text-right font-medium">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {problems.map((p) => {
                  const solved = solvedSet.has(p.id);
                  const acceptance =
                    p.totalSubmissions > 0
                      ? `${Math.round((p.acceptedSubmissions / p.totalSubmissions) * 100)}%`
                      : '—';
                  return (
                    <tr
                      key={p.id}
                      onClick={() => navigate('solver', { problemId: p.id })}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors cursor-pointer"
                    >
                      <td className="py-3 px-4">
                        {solved ? (
                          <CheckCircle2 className="w-4 h-4 text-[#22C55E]" aria-label="Solved" />
                        ) : (
                          <span className="text-slate-400 text-xs">—</span>
                        )}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {p.code}
                      </td>
                      <td className="py-3 px-4 font-medium text-slate-900 dark:text-white">
                        {p.title}
                      </td>
                      <td className="py-3 px-4 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {p.topic}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`text-xs font-semibold ${
                            p.difficulty === 'Beginner' || p.difficulty === 'Easy'
                              ? 'text-[#22C55E]'
                              : p.difficulty === 'Medium'
                                ? 'text-[#F59E0B]'
                                : 'text-[#EF4444]'
                          }`}
                        >
                          {p.difficulty}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                        {acceptance}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-[#06B6D4]">
                        {p.points}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            navigate('solver', { problemId: p.id });
                          }}
                          className="px-3 py-1 rounded-md bg-slate-900 dark:bg-[#0B1020] text-white text-xs font-medium hover:bg-[#8B5CF6] transition-colors whitespace-nowrap cursor-pointer"
                        >
                          Solve
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
