import { useEffect, useState } from 'react';
import { ArrowLeft, Shield } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import type { Contest, LeaderboardEntry, PublicProblem } from '../types.ts';

function formatClock(ms: number): string {
  if (ms <= 0) return '00:00:00';
  const totalSec = Math.floor(ms / 1000);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function ContestArenaView() {
  const { selectedContestId, apiFetch, navigate, serverNowMs, user, setAuthModalOpen, lastWsEvent } = useApp();
  const [contest, setContest] = useState<Contest | null>(null);
  const [problems, setProblems] = useState<PublicProblem[]>([]);
  const [standings, setStandings] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [regError, setRegError] = useState('');

  const loadContest = () => {
    if (!selectedContestId) return;
    apiFetch<{ contest: Contest; problems: PublicProblem[]; standings: LeaderboardEntry[] }>(
      `/api/contests/${selectedContestId}`
    )
      .then((res) => {
        setContest(res.contest);
        setProblems(res.problems);
        setStandings(res.standings);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    setLoading(true);
    loadContest();
  }, [selectedContestId]);

  useEffect(() => {
    if (lastWsEvent?.event === 'leaderboard:update' || lastWsEvent?.event === 'contest:update') {
      loadContest();
    }
  }, [lastWsEvent?.ts]);

  if (loading || !contest) {
    return (
      <div className="max-w-[1400px] mx-auto px-4 sm:px-6 py-12 text-center text-sm text-slate-500">
        {loading ? 'Loading contest arena...' : 'Contest not found.'}
      </div>
    );
  }

  const remainingMs =
    contest.status === 'Live'
      ? Date.parse(contest.endTime) - serverNowMs
      : contest.status === 'Upcoming' || contest.status === 'Registration Open'
        ? Date.parse(contest.startTime) - serverNowMs
        : 0;

  const isRegistered = user ? contest.registeredUserIds.includes(user.id) : false;

  const handleRegister = async () => {
    if (!user) {
      setAuthModalOpen(true);
      return;
    }
    setRegError('');
    try {
      await apiFetch(`/api/contests/${contest.id}/register`, { method: 'POST', body: '{}' });
      loadContest();
    } catch (err) {
      setRegError(err instanceof Error ? err.message : 'Registration failed.');
    }
  };

  return (
    <div className="max-w-[1400px] mx-auto px-4 sm:px-6 py-8 space-y-6">
      <button
        type="button"
        onClick={() => navigate('contests')}
        className="text-xs font-medium text-slate-500 hover:text-slate-900 dark:hover:text-white flex items-center gap-1.5 cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" />
        Back to Competitions
      </button>

      {/* Contest Header Banner */}
      <div className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-2 max-w-2xl">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span
              className={`font-semibold ${
                contest.status === 'Live'
                  ? 'text-[#22C55E]'
                  : contest.status === 'Registration Open'
                    ? 'text-[#06B6D4]'
                    : 'text-slate-400'
              }`}
            >
              {contest.status}
            </span>
            <span aria-hidden="true">·</span>
            <span>{contest.type}</span>
            <span aria-hidden="true">·</span>
            <span>Organizer: {contest.organizerName}</span>
            {contest.resultsPublished && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-[#22C55E] font-semibold">Official Results Published</span>
              </>
            )}
          </div>
          <h1 className="text-2xl sm:text-3xl font-display font-bold text-slate-900 dark:text-white">
            {contest.title}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300">{contest.description}</p>
        </div>

        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 shrink-0">
          <div className="px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#172033]">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {contest.status === 'Live'
                ? 'Server Timer Remaining'
                : contest.status === 'Completed'
                  ? 'Competition Window Closed'
                  : 'Starts In'}
            </p>
            <p className="text-xl font-mono font-bold tabular-nums text-[#06B6D4]">
              {contest.status === 'Completed' ? '00:00:00' : formatClock(remainingMs)}
            </p>
          </div>

          {!contest.isTeamContest && contest.status !== 'Completed' && !isRegistered && (
            <button
              type="button"
              onClick={handleRegister}
              className="px-5 py-3 rounded-lg bg-[#8B5CF6] hover:bg-[#7C3AED] text-white text-sm font-semibold cursor-pointer"
            >
              Register Now
            </button>
          )}
        </div>
      </div>

      {regError && (
        <div className="p-3 rounded-lg border border-[#EF4444]/40 bg-[#EF4444]/10 text-xs text-[#EF4444]">
          {regError}
        </div>
      )}

      <div className="grid lg:grid-cols-12 gap-6">
        {/* Problems & Rules */}
        <div className="lg:col-span-7 space-y-6">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#172033] overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Competition Problems
              </h2>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {problems.length} problems
              </span>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {problems.map((p, idx) => (
                <div
                  key={p.id}
                  className="px-5 py-4 flex items-center justify-between gap-4 hover:bg-slate-50 dark:hover:bg-slate-800/30"
                >
                  <div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                      Problem {String.fromCharCode(65 + idx)} · {p.difficulty} · {p.topic}
                    </div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-white mt-0.5">
                      {p.title}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      navigate('solver', { problemId: p.id, contestId: contest.id })
                    }
                    className="px-3.5 py-1.5 rounded-lg bg-[#8B5CF6] hover:bg-[#7C3AED] text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
                  >
                    Open in IDE
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Shield className="w-4 h-4 text-[#F59E0B]" />
                Rules & Scoring Configuration
              </h2>
              <span className="text-xs font-mono text-[#06B6D4]">
                AI Policy: {contest.aiPolicy}
              </span>
            </div>
            <ul className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
              {contest.rules.map((r) => (
                <li key={r}>· {r}</li>
              ))}
              <li>
                · Points: Easy {contest.scoring.easyPoints} / Medium {contest.scoring.mediumPoints} / Hard{' '}
                {contest.scoring.hardPoints} · Wrong submission penalty:{' '}
                {contest.scoring.wrongSubmissionPenaltyMinutes}m · Partial scoring:{' '}
                {contest.scoring.partialScoring ? 'Enabled' : 'Disabled'}
              </li>
            </ul>
          </div>
        </div>

        {/* Live Contest Standings */}
        <div className="lg:col-span-5">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#172033] overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Contest Standings
              </h2>
              <span className="text-xs text-[#22C55E]">Live Sync</span>
            </div>
            {standings.length === 0 ? (
              <p className="p-8 text-center text-xs text-slate-500">
                No scored submissions recorded yet.
              </p>
            ) : (
              <table className="w-full text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500">
                    <th className="py-3 px-4 text-left font-medium">Rank</th>
                    <th className="py-3 px-4 text-left font-medium">Participant</th>
                    <th className="py-3 px-4 text-right font-medium">Solved</th>
                    <th className="py-3 px-4 text-right font-medium">Score</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {standings.map((row) => (
                    <tr
                      key={row.userId}
                      className={
                        user && row.userId === user.id
                          ? 'bg-[#8B5CF6]/10'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/30'
                      }
                    >
                      <td className="py-3 px-4 font-mono tabular-nums font-semibold">#{row.rank}</td>
                      <td className="py-3 px-4 font-medium text-slate-900 dark:text-white">
                        {row.username}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">
                        {row.problemsSolved}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-[#06B6D4]">
                        {row.totalScore}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
