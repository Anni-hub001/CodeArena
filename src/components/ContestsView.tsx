import { useEffect, useState } from 'react';
import { Calendar, Clock, Shield, Users } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import type { Contest, Team } from '../types.ts';

function formatCountdown(ms: number): string {
  if (ms <= 0) return '00:00:00';
  const totalSec = Math.floor(ms / 1000);
  const days = Math.floor(totalSec / 86400);
  const hrs = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return days > 0 ? `${days}d ${pad(hrs)}:${pad(mins)}:${pad(secs)}` : `${pad(hrs)}:${pad(mins)}:${pad(secs)}`;
}

export function ContestsView() {
  const { apiFetch, navigate, user, setAuthModalOpen, serverNowMs, lastWsEvent } = useApp();
  const [contests, setContests] = useState<Contest[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [filter, setFilter] = useState<string>('All');
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [teamPickerContest, setTeamPickerContest] = useState<Contest | null>(null);
  const [selectedTeamId, setSelectedTeamId] = useState('');

  const loadData = async () => {
    try {
      const [cRes, tRes] = await Promise.all([
        apiFetch<{ contests: Contest[] }>('/api/contests'),
        apiFetch<{ teams: Team[] }>('/api/teams'),
      ]);
      setContests(cRes.contests);
      setTeams(tRes.teams);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [lastWsEvent?.event === 'contest:update' ? lastWsEvent.ts : 0]);

  const registerContest = async (contest: Contest, teamId?: string) => {
    if (!user) {
      setAuthModalOpen(true);
      return;
    }
    setMessage(null);
    if (contest.isTeamContest && !teamId) {
      const myTeams = teams.filter((t) => t.memberIds.includes(user.id));
      if (myTeams.length === 0) {
        setMessage({
          type: 'err',
          text: 'This is a team competition. Create or join a team first on the Teams page.',
        });
        return;
      }
      setSelectedTeamId(myTeams[0].id);
      setTeamPickerContest(contest);
      return;
    }

    try {
      await apiFetch(`/api/contests/${contest.id}/register`, {
        method: 'POST',
        body: JSON.stringify(teamId ? { teamId } : {}),
      });
      setTeamPickerContest(null);
      setMessage({ type: 'ok', text: `Successfully registered for ${contest.title}.` });
      await loadData();
    } catch (err) {
      setMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'Registration failed.',
      });
    }
  };

  const filtered = contests.filter((c) => filter === 'All' || c.status === filter);

  return (
    <div className="max-w-[1400px] mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-display font-bold text-slate-900 dark:text-white">
            Coding Competitions
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Individual and team competitions governed by server-authoritative timers and scoring rules.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {['All', 'Live', 'Registration Open', 'Upcoming', 'Completed'].map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setFilter(tab)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                filter === tab
                  ? 'bg-[#8B5CF6] text-white'
                  : 'bg-slate-100 dark:bg-[#172033] text-slate-600 dark:text-slate-300'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      {message && (
        <div
          className={`p-3.5 rounded-xl border text-xs font-medium ${
            message.type === 'ok'
              ? 'border-[#22C55E]/40 bg-[#22C55E]/10 text-[#22C55E]'
              : 'border-[#EF4444]/40 bg-[#EF4444]/10 text-[#EF4444]'
          }`}
        >
          {message.text}
        </div>
      )}

      {loading ? (
        <div className="py-12 text-center text-sm text-slate-500">Loading competitions...</div>
      ) : filtered.length === 0 ? (
        <div className="p-10 rounded-xl border border-slate-200 dark:border-slate-800 text-center text-sm text-slate-500">
          No competitions match this status filter.
        </div>
      ) : (
        <div className="grid md:grid-cols-2 gap-5">
          {filtered.map((contest) => {
            const startMs = Date.parse(contest.startTime);
            const endMs = Date.parse(contest.endTime);
            const isRegistered = user
              ? contest.isTeamContest
                ? teams.some(
                    (t) =>
                      contest.registeredTeamIds.includes(t.id) && t.memberIds.includes(user.id)
                  )
                : contest.registeredUserIds.includes(user.id)
              : false;

            const timerLabel =
              contest.status === 'Live'
                ? 'Ends in'
                : contest.status === 'Completed'
                  ? 'Ended'
                  : 'Starts in';
            const timerValue =
              contest.status === 'Live'
                ? formatCountdown(endMs - serverNowMs)
                : contest.status === 'Completed'
                  ? new Date(endMs).toLocaleDateString()
                  : formatCountdown(startMs - serverNowMs);

            return (
              <div
                key={contest.id}
                className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#172033] flex flex-col justify-between gap-5"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="text-slate-500 dark:text-slate-400">
                      <strong
                        className={
                          contest.status === 'Live'
                            ? 'text-[#22C55E]'
                            : contest.status === 'Registration Open'
                              ? 'text-[#06B6D4]'
                              : 'text-slate-400'
                        }
                      >
                        {contest.status}
                      </strong>{' '}
                      · {contest.type}
                    </span>
                    <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {contest.problemIds.length} problems
                    </span>
                  </div>

                  <div>
                    <h2 className="text-lg font-display font-bold text-slate-900 dark:text-white">
                      {contest.title}
                    </h2>
                    <p className="text-sm text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
                      {contest.description}
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-3 pt-2 text-xs text-slate-600 dark:text-slate-300">
                    <div className="flex items-center gap-2">
                      <Calendar className="w-4 h-4 text-slate-400 shrink-0" />
                      <span className="truncate">
                        {new Date(contest.startTime).toLocaleString([], {
                          month: 'short',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Clock className="w-4 h-4 text-[#06B6D4] shrink-0" />
                      <span className="font-mono tabular-nums">
                        {timerLabel}: {timerValue}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Users className="w-4 h-4 text-[#8B5CF6] shrink-0" />
                      <span className="tabular-nums">
                        {contest.isTeamContest
                          ? `${contest.registeredTeamIds.length} teams (max ${contest.maxTeamSize})`
                          : `${contest.registeredUserIds.length}/${contest.maxParticipants} coders`}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Shield className="w-4 h-4 text-[#F59E0B] shrink-0" />
                      <span>AI: {contest.aiPolicy.replace('_', ' ')}</span>
                    </div>
                  </div>
                </div>

                <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
                  <span className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    By {contest.organizerName}
                  </span>
                  <div className="flex items-center gap-2 shrink-0">
                    {contest.status !== 'Completed' && !isRegistered && (
                      <button
                        type="button"
                        onClick={() => registerContest(contest)}
                        className="px-4 py-2 rounded-lg bg-[#8B5CF6] hover:bg-[#7C3AED] text-white text-xs font-semibold cursor-pointer"
                      >
                        Register
                      </button>
                    )}
                    {isRegistered && (
                      <span className="text-xs font-semibold text-[#22C55E] px-2">
                        Registered
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => navigate('contest-arena', { contestId: contest.id })}
                      className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 hover:border-[#06B6D4] text-slate-900 dark:text-white text-xs font-semibold cursor-pointer"
                    >
                      {contest.status === 'Live' ? 'Enter Arena' : 'Details'}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Team Picker Modal for Team Contests */}
      {teamPickerContest && user && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-6 space-y-4">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Select Team for {teamPickerContest.title}
            </h3>
            <select
              value={selectedTeamId}
              onChange={(e) => setSelectedTeamId(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1020] text-slate-900 dark:text-white"
            >
              {teams
                .filter((t) => t.memberIds.includes(user.id))
                .map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.memberIds.length} members)
                  </option>
                ))}
            </select>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setTeamPickerContest(null)}
                className="px-3.5 py-2 text-xs text-slate-500 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => registerContest(teamPickerContest, selectedTeamId)}
                className="px-4 py-2 rounded-lg bg-[#8B5CF6] text-white text-xs font-semibold cursor-pointer"
              >
                Confirm Team Registration
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
