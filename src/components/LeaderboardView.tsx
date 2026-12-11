import { useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import type { Contest, LeaderboardEntry } from '../types.ts';

export function LeaderboardView() {
  const { apiFetch, user, lastWsEvent } = useApp();
  const [scope, setScope] = useState<'global' | 'weekly' | 'monthly' | 'contest'>('global');
  const [contestId, setContestId] = useState('');
  const [contests, setContests] = useState<Contest[]>([]);
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [search, setSearch] = useState('');
  const [organization, setOrganization] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<{ contests: Contest[] }>('/api/contests')
      .then((res) => {
        setContests(res.contests);
        if (res.contests[0]) setContestId(res.contests[0].id);
      })
      .catch(() => {});
  }, [apiFetch]);

  const loadLeaderboard = () => {
    setLoading(true);
    const params = new URLSearchParams({
      scope,
      search,
      organization,
      ...(scope === 'contest' && contestId ? { contestId } : {}),
    });
    apiFetch<{ entries: LeaderboardEntry[] }>(`/api/leaderboard?${params.toString()}`)
      .then((res) => setEntries(res.entries))
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadLeaderboard();
  }, [scope, contestId, search, organization, lastWsEvent?.event === 'leaderboard:update' ? lastWsEvent.ts : 0]);

  return (
    <div className="max-w-[1400px] mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-display font-bold text-slate-900 dark:text-white">
            Leaderboard
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Backend-verified standings updated in real time upon accepted submissions.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: 'global', label: 'Global' },
              { id: 'weekly', label: 'Weekly' },
              { id: 'monthly', label: 'Monthly' },
              { id: 'contest', label: 'By Contest' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setScope(t.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg cursor-pointer whitespace-nowrap ${
                scope === t.id
                  ? 'bg-[#8B5CF6] text-white'
                  : 'bg-slate-100 dark:bg-[#172033] text-slate-600 dark:text-slate-300'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Filters */}
      <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] grid sm:grid-cols-3 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search username or name..."
            className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1020] text-slate-900 dark:text-white"
          />
        </div>
        <input
          type="text"
          value={organization}
          onChange={(e) => setOrganization(e.target.value)}
          placeholder="Filter by college or organization..."
          className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1020] text-slate-900 dark:text-white"
        />
        {scope === 'contest' && (
          <select
            aria-label="Filter by contest"
            value={contestId}
            onChange={(e) => setContestId(e.target.value)}
            className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1020] text-slate-900 dark:text-white"
          >
            {contests.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title}
              </option>
            ))}
          </select>
        )}
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#172033] overflow-hidden">
        {loading ? (
          <div className="p-10 text-center text-sm text-slate-500">Loading standings...</div>
        ) : entries.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            No participants match the current filters.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-4 text-left font-medium">Rank</th>
                  <th className="py-3 px-4 text-left font-medium">Profile</th>
                  <th className="py-3 px-4 text-left font-medium">Organization</th>
                  <th className="py-3 px-4 text-right font-medium">Solved</th>
                  <th className="py-3 px-4 text-right font-medium">Points</th>
                  <th className="py-3 px-4 text-right font-medium">Accuracy</th>
                  <th className="py-3 px-4 text-right font-medium">Total Score</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {entries.map((e) => {
                  const isSelf = user && e.userId === user.id;
                  return (
                    <tr
                      key={e.userId}
                      className={
                        isSelf
                          ? 'bg-[#8B5CF6]/15 font-semibold'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/30'
                      }
                    >
                      <td className="py-3 px-4 font-mono tabular-nums font-bold text-slate-900 dark:text-white">
                        #{e.rank}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          <span className="w-7 h-7 rounded-md bg-gradient-to-br from-[#8B5CF6] to-[#06B6D4] text-white text-xs font-bold flex items-center justify-center shrink-0">
                            {e.username.slice(0, 2).toUpperCase()}
                          </span>
                          <div>
                            <p className="text-slate-900 dark:text-white">
                              {e.username} {isSelf && '(You)'}
                            </p>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              {e.level}
                              {e.isDemo ? ' · Demo Contender' : ''}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-slate-600 dark:text-slate-300">
                        {e.organization || 'Independent'}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-200">
                        {e.problemsSolved}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-200">
                        {e.points}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                        {e.accuracy}%
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-bold text-[#06B6D4]">
                        {e.totalScore}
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
