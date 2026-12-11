import { useEffect, useState } from 'react';
import { Check, Copy, LogOut, Plus, UserPlus } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import type { Team } from '../types.ts';

export function TeamsView() {
  const { apiFetch, user, setAuthModalOpen, lastWsEvent } = useApp();
  const [teams, setTeams] = useState<Team[]>([]);
  const [teamName, setTeamName] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const loadTeams = () => {
    apiFetch<{ teams: Team[] }>('/api/teams')
      .then((res) => setTeams(res.teams))
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadTeams();
  }, [lastWsEvent?.event === 'team:update' ? lastWsEvent.ts : 0]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      setAuthModalOpen(true);
      return;
    }
    setError('');
    try {
      await apiFetch('/api/teams', {
        method: 'POST',
        body: JSON.stringify({ name: teamName }),
      });
      setTeamName('');
      loadTeams();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create team.');
    }
  };

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      setAuthModalOpen(true);
      return;
    }
    setError('');
    try {
      await apiFetch('/api/teams/join', {
        method: 'POST',
        body: JSON.stringify({ inviteCode }),
      });
      setInviteCode('');
      loadTeams();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not join team.');
    }
  };

  const handleLeave = async (teamId: string) => {
    setError('');
    try {
      await apiFetch(`/api/teams/${teamId}/leave`, { method: 'POST', body: '{}' });
      loadTeams();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not leave team.');
    }
  };

  const copyCode = async (id: string, code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1500);
    } catch {
      // ignore
    }
  };

  const sortedTeams = [...teams].sort((a, b) => b.totalPoints - a.totalPoints);

  return (
    <div className="max-w-[1400px] mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-display font-bold text-slate-900 dark:text-white">
          Team Competitions & Squads
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Create a competitive programming squad, share invite codes, and compete in team contests.
        </p>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl border border-[#EF4444]/40 bg-[#EF4444]/10 text-xs text-[#EF4444]">
          {error}
        </div>
      )}

      {/* Create or Join Team */}
      <div className="grid md:grid-cols-2 gap-5">
        <form
          onSubmit={handleCreate}
          className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] space-y-3"
        >
          <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Plus className="w-4 h-4 text-[#8B5CF6]" />
            Create a New Squad
          </h2>
          <div className="flex gap-2">
            <input
              type="text"
              required
              minLength={2}
              maxLength={40}
              value={teamName}
              onChange={(e) => setTeamName(e.target.value)}
              placeholder="Squad name (e.g., ByteKnights)"
              className="flex-1 px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1020] text-slate-900 dark:text-white"
            />
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-[#8B5CF6] hover:bg-[#7C3AED] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              Create Team
            </button>
          </div>
        </form>

        <form
          onSubmit={handleJoin}
          className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] space-y-3"
        >
          <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <UserPlus className="w-4 h-4 text-[#06B6D4]" />
            Join with Invitation Code
          </h2>
          <div className="flex gap-2">
            <input
              type="text"
              required
              value={inviteCode}
              onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
              placeholder="Enter invite code (e.g., VANG-2026)"
              className="flex-1 px-3 py-2 text-sm font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1020] text-slate-900 dark:text-white"
            />
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-[#06B6D4] hover:bg-[#0891B2] text-slate-950 text-xs font-bold cursor-pointer whitespace-nowrap"
            >
              Join Squad
            </button>
          </div>
        </form>
      </div>

      {/* Team Leaderboard & Directory */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#172033] overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            Team Standings & Rosters
          </h2>
          <span className="text-xs text-slate-500 tabular-nums">{sortedTeams.length} squads</span>
        </div>

        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Loading teams...</div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800/70">
            {sortedTeams.map((team, idx) => {
              const isMember = user ? team.memberIds.includes(user.id) : false;
              return (
                <div
                  key={team.id}
                  className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-3">
                      <span className="font-mono font-bold text-sm text-[#06B6D4] tabular-nums">
                        #{idx + 1}
                      </span>
                      <h3 className="text-base font-bold text-slate-900 dark:text-white">
                        {team.name}
                      </h3>
                      {isMember && (
                        <button
                          type="button"
                          onClick={() => copyCode(team.id, team.inviteCode)}
                          className="text-xs font-mono text-slate-500 hover:text-white flex items-center gap-1 cursor-pointer"
                        >
                          Code: {team.inviteCode}
                          {copiedId === team.id ? (
                            <Check className="w-3.5 h-3.5 text-[#22C55E]" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Members:{' '}
                      {(team.members ?? [])
                        .map((m) => m.username)
                        .join(', ') || `${team.memberIds.length} member(s)`}
                    </p>
                  </div>

                  <div className="flex items-center gap-6">
                    <div className="text-right">
                      <p className="text-xs text-slate-500">Solved</p>
                      <p className="text-sm font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                        {team.problemsSolved}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-xs text-slate-500">Team Score</p>
                      <p className="text-sm font-mono font-bold tabular-nums text-[#06B6D4]">
                        {team.totalPoints}
                      </p>
                    </div>
                    {isMember && (
                      <button
                        type="button"
                        onClick={() => handleLeave(team.id)}
                        className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs text-[#EF4444] hover:bg-[#EF4444]/10 cursor-pointer"
                        title="Leave Team"
                      >
                        <LogOut className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
