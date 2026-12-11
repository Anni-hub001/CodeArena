import { useEffect, useState } from 'react';
import { Award, Flame, Trophy } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useApp } from '../context/AppContext.tsx';
import type { DashboardData } from '../types.ts';

export function DashboardView() {
  const { apiFetch, user, navigate } = useApp();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;
    setLoading(true);
    apiFetch<DashboardData>('/api/dashboard')
      .then(setData)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [apiFetch, user]);

  if (!user) return null;

  if (loading || !data) {
    return (
      <div className="max-w-[1400px] mx-auto px-4 sm:px-6 py-12 text-center text-sm text-slate-500">
        Loading your CodeArena dashboard...
      </div>
    );
  }

  const xpProgressPct = Math.min(
    100,
    Math.round((data.stats.xp / Math.max(1, data.stats.nextLevelXp)) * 100)
  );

  // Build 28-day activity calendar from real user activeDates
  const activeSet = new Set(user.activeDates);
  const last28Days = Array.from({ length: 28 }, (_, i) => {
    const d = new Date(Date.now() - (27 - i) * 86400000);
    const iso = d.toISOString().slice(0, 10);
    return { iso, active: activeSet.has(iso) };
  });

  return (
    <div className="max-w-[1400px] mx-auto px-4 sm:px-6 py-8 space-y-8">
      {/* Welcome & Level Progress */}
      <div className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-1">
          <p className="text-xs font-medium text-[#06B6D4]">
            {user.level} · {user.skillLevel}
          </p>
          <h1 className="text-2xl sm:text-3xl font-display font-bold text-slate-900 dark:text-white">
            Welcome back, {user.username}!
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            All metrics below are calculated directly from your verified submissions and contest participation.
          </p>
        </div>

        <div className="w-full lg:w-80 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-900 dark:text-white">
              Level: {data.stats.level}
            </span>
            <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
              {data.stats.xp} / {data.stats.nextLevelXp} XP
            </span>
          </div>
          <div className="h-2.5 rounded-full bg-slate-200 dark:bg-[#0B1020] overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-[#8B5CF6] to-[#06B6D4] transition-all"
              style={{ width: `${xpProgressPct}%` }}
            />
          </div>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
        {[
          { label: 'Solved', value: data.stats.problemsSolved },
          { label: 'Submissions', value: data.stats.totalSubmissions },
          { label: 'Accepted', value: data.stats.acceptedSubmissions },
          { label: 'Streak (Days)', value: data.stats.streakDays },
          { label: 'Contests', value: data.stats.contestsParticipated },
          { label: 'Global Rank', value: data.stats.globalRank ? `#${data.stats.globalRank}` : '—' },
          { label: 'Total Points', value: data.stats.totalPoints },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#172033]"
          >
            <p className="text-xs text-slate-500 dark:text-slate-400">{kpi.label}</p>
            <p className="text-xl font-display font-bold tabular-nums text-slate-900 dark:text-white mt-1">
              {kpi.value}
            </p>
          </div>
        ))}
      </div>

      <div className="grid lg:grid-cols-12 gap-6">
        {/* Skill Analysis Chart & Streak Calendar */}
        <div className="lg:col-span-7 space-y-6">
          <div className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#172033] space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Skill Analysis by Topic
              </h2>
              <button
                type="button"
                onClick={() => navigate('roadmap')}
                className="text-xs font-semibold text-[#06B6D4] hover:underline cursor-pointer"
              >
                Open AI Learning Roadmap
              </button>
            </div>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.skillAnalysis}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.15)" />
                  <XAxis dataKey="topic" tick={{ fontSize: 11, fill: '#94A3B8' }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#94A3B8' }} unit="%" />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#111827',
                      borderColor: '#334155',
                      borderRadius: '8px',
                      fontSize: '12px',
                      color: '#F8FAFC',
                    }}
                  />
                  <Bar dataKey="mastery" name="Mastery %" fill="#8B5CF6" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Continue Solving & Recommended */}
          <div className="grid sm:grid-cols-2 gap-4">
            <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#172033] space-y-3">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Continue Solving
              </h2>
              {data.continueSolving.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  No in-progress attempts. Pick a challenge to start solving.
                </p>
              ) : (
                <div className="space-y-2">
                  {data.continueSolving.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => navigate('solver', { problemId: p.id })}
                      className="w-full text-left p-3 rounded-lg border border-slate-200 dark:border-slate-800 hover:border-[#8B5CF6] transition-colors cursor-pointer"
                    >
                      <p className="text-xs font-mono text-slate-400">
                        {p.code} · {p.difficulty}
                      </p>
                      <p className="text-sm font-medium text-slate-900 dark:text-white mt-0.5">
                        {p.title}
                      </p>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#172033] space-y-3">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Recommended for You
              </h2>
              <div className="space-y-2">
                {data.recommendedProblems.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => navigate('solver', { problemId: p.id })}
                    className="w-full text-left p-3 rounded-lg border border-slate-200 dark:border-slate-800 hover:border-[#06B6D4] transition-colors cursor-pointer"
                  >
                    <p className="text-xs font-mono text-slate-400">
                      {p.code} · {p.topic} · {p.points} pts
                    </p>
                    <p className="text-sm font-medium text-slate-900 dark:text-white mt-0.5">
                      {p.title}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Streak Calendar, Achievements, Recent Activity, Upcoming Contests */}
        <div className="lg:col-span-5 space-y-6">
          <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#172033] space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Flame className="w-4 h-4 text-[#F59E0B]" />
                28-Day Streak Calendar
              </h2>
              <span className="text-xs font-mono tabular-nums text-[#F59E0B]">
                {data.stats.streakDays} day streak
              </span>
            </div>
            <div className="grid grid-cols-7 gap-2">
              {last28Days.map((day) => (
                <div
                  key={day.iso}
                  title={day.iso}
                  className={`h-6 rounded ${
                    day.active
                      ? 'bg-[#22C55E]'
                      : 'bg-slate-100 dark:bg-[#0B1020] border border-slate-200 dark:border-slate-800'
                  }`}
                />
              ))}
            </div>
          </div>

          <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#172033] space-y-3">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              <Award className="w-4 h-4 text-[#8B5CF6]" />
              Verified Achievements ({user.badges.length})
            </h2>
            {user.badges.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Pass your first problem to unlock your initial verified badge.
              </p>
            ) : (
              <div className="space-y-2">
                {user.badges.map((b) => (
                  <div
                    key={b.id}
                    className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1020]"
                  >
                    <p className="text-xs font-semibold text-[#22C55E]">{b.name}</p>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                      {b.description}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#172033] space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Trophy className="w-4 h-4 text-[#06B6D4]" />
                Upcoming Contests
              </h2>
              <button
                type="button"
                onClick={() => navigate('contests')}
                className="text-xs text-[#06B6D4] hover:underline cursor-pointer"
              >
                View all
              </button>
            </div>
            <div className="space-y-2">
              {data.upcomingContests.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => navigate('contest-arena', { contestId: c.id })}
                  className="w-full text-left p-3 rounded-lg border border-slate-200 dark:border-slate-800 hover:border-[#8B5CF6] cursor-pointer"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[#06B6D4]">{c.status}</span>
                    <span className="text-slate-400">{c.type}</span>
                  </div>
                  <p className="text-sm font-medium text-slate-900 dark:text-white mt-0.5">
                    {c.title}
                  </p>
                </button>
              ))}
            </div>
          </div>

          <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#172033] space-y-3">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Recent Activity
            </h2>
            {data.recentActivity.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No submissions recorded yet.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {data.recentActivity.map((sub) => (
                  <div key={sub.id} className="py-2.5 flex items-center justify-between gap-2">
                    <div>
                      <p className="font-medium text-slate-900 dark:text-white">
                        {sub.problemTitle}
                      </p>
                      <p className="text-slate-500 font-mono">
                        {sub.language} · {sub.passedTests}/{sub.totalTests} tests
                      </p>
                    </div>
                    <span
                      className={`font-semibold ${
                        sub.verdict === 'Accepted' ? 'text-[#22C55E]' : 'text-[#EF4444]'
                      }`}
                    >
                      {sub.verdict}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
