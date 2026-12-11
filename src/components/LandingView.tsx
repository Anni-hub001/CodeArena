import { useEffect, useState } from 'react';
import { ArrowRight, ChevronDown, Code2, Cpu, Shield, Trophy } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import type { Contest, LeaderboardEntry, PublicProblem } from '../types.ts';

interface OverviewResponse {
  serverTimeMs: number;
  stats: {
    totalProblems: number;
    activeContests: number;
    registeredDevelopers: number;
    totalSubmissions: number;
  };
  contests: Contest[];
  leaderboard: LeaderboardEntry[];
  problems: PublicProblem[];
}

function formatDuration(msRemaining: number): string {
  if (msRemaining <= 0) return '00:00:00';
  const totalSec = Math.floor(msRemaining / 1000);
  const days = Math.floor(totalSec / 86400);
  const hrs = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return days > 0 ? `${days}d ${pad(hrs)}:${pad(mins)}:${pad(secs)}` : `${pad(hrs)}:${pad(mins)}:${pad(secs)}`;
}

const FAQS = [
  {
    q: 'How is user-submitted code executed safely?',
    a: 'All submissions are routed through our backend to an external sandboxed execution engine (Judge0) with strict CPU time limits, memory caps, and zero direct filesystem or server access.',
  },
  {
    q: 'How does CodeArena AI Mentor preserve contest integrity?',
    a: 'Contest organizers set an explicit AI policy per competition (Disabled, Hints Only, or Full Guidance). Our backend enforces that policy automatically whenever you solve a problem inside an active live contest.',
  },
  {
    q: 'Which programming languages are supported in the online IDE?',
    a: 'CodeArena supports C, C++, Java, Python, and JavaScript inside a Monaco Editor workspace complete with language starter templates, custom stdin testing, and instant verdict breakdowns.',
  },
  {
    q: 'Can colleges and clubs host private or team-based competitions?',
    a: 'Yes. Contest Organizers can create individual or squad competitions, configure team size limits, set custom point values and penalties, and publish verified standings.',
  },
];

export function LandingView() {
  const { navigate, apiFetch, serverNowMs } = useApp();
  const [overview, setOverview] = useState<OverviewResponse | null>(null);
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [previewLang, setPreviewLang] = useState<'python' | 'cpp'>('python');

  useEffect(() => {
    apiFetch<OverviewResponse>('/api/public/overview')
      .then(setOverview)
      .catch(() => {});
  }, [apiFetch]);

  const liveContest =
    overview?.contests.find((c) => c.status === 'Live') || overview?.contests[0];

  const remainingMs = liveContest
    ? Math.max(0, Date.parse(liveContest.endTime) - serverNowMs)
    : 0;

  return (
    <div className="min-h-screen">
      {/* 1. Hero Section */}
      <section className="max-w-[1400px] mx-auto px-4 sm:px-6 pt-12 pb-16 lg:pt-20 lg:pb-24">
        <div className="grid lg:grid-cols-12 gap-10 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-between space-y-8">
            <div className="space-y-6">
              <p className="text-sm font-medium text-[#06B6D4] tracking-wide">
                Compete. Code. Conquer.
              </p>
              <h1
                className="font-display font-bold tracking-tight text-slate-950 dark:text-white leading-[1.08]"
                style={{ fontSize: 'clamp(2.25rem, 4vw, 3.75rem)', textWrap: 'balance' }}
              >
                Level Up Your Coding. Dominate the Arena.
              </h1>
              <p className="text-base sm:text-lg text-slate-600 dark:text-slate-300 max-w-xl leading-relaxed">
                Challenge your programming skills, compete with developers worldwide, and become a better problem solver with AI.
              </p>
              <div className="flex flex-wrap items-center gap-4 pt-2">
                <button
                  type="button"
                  onClick={() => navigate('problems')}
                  className="px-6 py-3 rounded-lg bg-[#8B5CF6] hover:bg-[#7C3AED] text-white text-sm font-semibold transition-colors flex items-center gap-2 whitespace-nowrap cursor-pointer"
                >
                  Start Coding
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => navigate('contests')}
                  className="px-6 py-3 rounded-lg border border-slate-300 dark:border-slate-700 hover:border-[#06B6D4] text-slate-900 dark:text-slate-100 text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer"
                >
                  Explore Competitions
                </button>
              </div>
            </div>

            {/* Active Contest Preview */}
            {liveContest && (
              <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-semibold text-[#22C55E]">{liveContest.status}</span>
                    <span aria-hidden="true">·</span>
                    <span>{liveContest.type}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{liveContest.problemIds.length} problems</span>
                  </div>
                  <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                    {liveContest.title}
                  </h2>
                </div>
                <div className="flex items-center gap-4 shrink-0">
                  <div className="text-right">
                    <p className="text-xs text-slate-500 dark:text-slate-400">Time Remaining</p>
                    <p className="text-base font-mono font-semibold tabular-nums text-[#06B6D4]">
                      {formatDuration(remainingMs)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate('contest-arena', { contestId: liveContest.id })}
                    className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-[#172033] hover:bg-slate-800 dark:hover:bg-slate-800 text-white text-xs font-semibold border border-slate-700 whitespace-nowrap cursor-pointer"
                  >
                    Enter Arena
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Right column: Generated Arena Artwork + Code Preview */}
          <div className="lg:col-span-6 flex flex-col gap-4">
            <div className="relative rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-[#0B1020] aspect-video">
              <img
                src="/src/assets/images/hero_arena_visual_1796974924705.jpg"
                alt="CodeArena competitive programming engine and algorithmic structures"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#0B1020]/85 via-[#0B1020]/20 to-transparent" />
              <div className="absolute bottom-4 left-4 right-4 flex items-end justify-between gap-4">
                <div className="text-xs text-slate-300">
                  Sandboxed Multi-Language Judge · Real-Time Standings · AI Mentor
                </div>
              </div>
            </div>

            {/* Interactive Code Editor Preview */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] overflow-hidden">
              <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  CA-101 · Two Sum Indices
                </span>
                <div className="flex items-center gap-1 p-0.5 rounded-md bg-slate-100 dark:bg-[#0B1020]">
                  <button
                    type="button"
                    onClick={() => setPreviewLang('python')}
                    className={`px-2.5 py-1 text-xs rounded font-medium cursor-pointer ${
                      previewLang === 'python'
                        ? 'bg-white dark:bg-[#172033] text-slate-900 dark:text-white'
                        : 'text-slate-500'
                    }`}
                  >
                    Python
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewLang('cpp')}
                    className={`px-2.5 py-1 text-xs rounded font-medium cursor-pointer ${
                      previewLang === 'cpp'
                        ? 'bg-white dark:bg-[#172033] text-slate-900 dark:text-white'
                        : 'text-slate-500'
                    }`}
                  >
                    C++
                  </button>
                </div>
              </div>
              <pre className="p-4 text-xs font-mono text-slate-800 dark:text-slate-200 overflow-x-auto leading-relaxed">
{previewLang === 'python'
  ? `seen = {}
for i, x in enumerate(nums):
    if target - x in seen:
        print(seen[target - x], i)
        break
    seen[x] = i`
  : `unordered_map<long long, int> seen;
for (int i = 0; i < n; ++i) {
    if (seen.count(target - nums[i])) {
        cout << seen[target - nums[i]] << " " << i << "\\n";
        break;
    }
    seen[nums[i]] = i;
}`}
              </pre>
            </div>
          </div>
        </div>

        {/* Full-width KPI Strip below hero split */}
        <div className="mt-12 grid grid-cols-2 lg:grid-cols-4 gap-4 border-t border-slate-200 dark:border-slate-800 pt-8">
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">Verified Challenges</p>
            <p className="text-2xl font-display font-bold tabular-nums text-slate-900 dark:text-white mt-1">
              {overview?.stats.totalProblems ?? 12}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">Live & Open Contests</p>
            <p className="text-2xl font-display font-bold tabular-nums text-slate-900 dark:text-white mt-1">
              {overview?.stats.activeContests ?? 3}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">Supported Languages</p>
            <p className="text-2xl font-display font-bold tabular-nums text-slate-900 dark:text-white mt-1">
              5 Runtimes
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">Total Submissions</p>
            <p className="text-2xl font-display font-bold tabular-nums text-slate-900 dark:text-white mt-1">
              {overview?.stats.totalSubmissions ?? 880}
            </p>
          </div>
        </div>
      </section>

      {/* 2. How CodeArena Works */}
      <section className="border-t border-slate-200 dark:border-slate-800/80 bg-slate-50 dark:bg-[#111827]/50 py-16">
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6">
          <div className="max-w-2xl mb-10">
            <h2 className="text-2xl sm:text-3xl font-display font-bold text-slate-900 dark:text-white">
              How CodeArena Works
            </h2>
            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400 mt-2">
              Move cleanly from practice to ranked competitions with instant feedback.
            </p>
          </div>
          <div className="grid md:grid-cols-3 gap-6">
            <div className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#172033]">
              <p className="text-xs font-semibold text-[#8B5CF6]">01. Select a Challenge</p>
              <h3 className="text-lg font-semibold text-slate-900 dark:text-white mt-2">
                Filter by Topic & Difficulty
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-300 mt-2 leading-relaxed">
                Practice foundational arrays, dynamic programming, and graph theory across five difficulty tiers with clear constraints.
              </p>
            </div>
            <div className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#172033]">
              <p className="text-xs font-semibold text-[#06B6D4]">02. Write & Judge in Sandbox</p>
              <h3 className="text-lg font-semibold text-slate-900 dark:text-white mt-2">
                Monaco IDE + Sandboxed Execution
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-300 mt-2 leading-relaxed">
                Test custom inputs against sample cases, then submit against hidden evaluation suites with runtime and memory telemetry.
              </p>
            </div>
            <div className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#172033]">
              <p className="text-xs font-semibold text-[#22C55E]">03. Learn & Climb Standings</p>
              <h3 className="text-lg font-semibold text-slate-900 dark:text-white mt-2">
                AI Mentor & Live Leaderboards
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-300 mt-2 leading-relaxed">
                Get progressive hints or Big-O complexity reviews from CodeArena AI Mentor and compete in individual or team contests.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 3. Explore Coding Challenges */}
      <section className="max-w-[1400px] mx-auto px-4 sm:px-6 py-16">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div>
            <h2 className="text-2xl sm:text-3xl font-display font-bold text-slate-900 dark:text-white">
              Explore Coding Challenges
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
              Original algorithmic problems ready to solve in C, C++, Java, Python, or JavaScript.
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate('problems')}
            className="text-sm font-semibold text-[#8B5CF6] hover:underline flex items-center gap-1 cursor-pointer whitespace-nowrap"
          >
            View all challenges <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {(overview?.problems ?? []).map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => navigate('solver', { problemId: p.id })}
              className="text-left p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#172033] hover:border-[#8B5CF6]/70 transition-colors cursor-pointer"
            >
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-2">
                <span className="font-mono">{p.code} · {p.topic}</span>
                <span className="font-mono tabular-nums font-semibold text-[#06B6D4]">
                  {p.points} pts
                </span>
              </div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                {p.title}
              </h3>
              <div className="mt-3 flex items-center justify-between text-xs">
                <span
                  className={
                    p.difficulty === 'Beginner' || p.difficulty === 'Easy'
                      ? 'text-[#22C55E] font-medium'
                      : p.difficulty === 'Medium'
                        ? 'text-[#F59E0B] font-medium'
                        : 'text-[#EF4444] font-medium'
                  }
                >
                  {p.difficulty}
                </span>
                <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                  {p.totalSubmissions > 0
                    ? `${Math.round((p.acceptedSubmissions / p.totalSubmissions) * 100)}% acceptance`
                    : 'New'}
                </span>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* 4. Upcoming Competitions & Global Leaderboard Preview */}
      <section className="border-t border-slate-200 dark:border-slate-800/80 bg-slate-50 dark:bg-[#111827]/50 py-16">
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 grid lg:grid-cols-12 gap-8">
          <div className="lg:col-span-7 space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="text-2xl font-display font-bold text-slate-900 dark:text-white">
                Upcoming & Live Competitions
              </h2>
              <button
                type="button"
                onClick={() => navigate('contests')}
                className="text-sm font-semibold text-[#06B6D4] hover:underline cursor-pointer"
              >
                All contests
              </button>
            </div>

            <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#172033]">
              <div className="aspect-[16/7] relative bg-[#0B1020]">
                <img
                  src="/src/assets/images/contest_championship_banner_1796974924169.jpg"
                  alt="CodeArena Championship Trophy"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#0B1020]/90 via-[#0B1020]/25 to-transparent" />
                <div className="absolute bottom-4 left-5 right-5 flex items-end justify-between">
                  <div>
                    <p className="text-xs text-[#06B6D4] font-medium">Server-Authoritative Contests</p>
                    <p className="text-lg font-display font-bold text-white">
                      Compete Solo or in Squads
                    </p>
                  </div>
                </div>
              </div>

              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {(overview?.contests ?? []).slice(0, 3).map((c) => (
                  <div key={c.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                        <span
                          className={
                            c.status === 'Live'
                              ? 'text-[#22C55E] font-semibold'
                              : c.status === 'Registration Open'
                                ? 'text-[#06B6D4] font-semibold'
                                : 'text-slate-400'
                          }
                        >
                          {c.status}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{c.type}</span>
                        <span aria-hidden="true">·</span>
                        <span>{c.problemIds.length} problems</span>
                      </div>
                      <p className="text-sm font-semibold text-slate-900 dark:text-white mt-0.5">
                        {c.title}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => navigate('contest-arena', { contestId: c.id })}
                      className="px-3.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-900 dark:text-white hover:border-[#8B5CF6] whitespace-nowrap cursor-pointer"
                    >
                      View Contest
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 space-y-5">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-2xl font-display font-bold text-slate-900 dark:text-white">
                  Global Leaderboard
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Live rankings · includes demo benchmark contenders
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate('leaderboard')}
                className="text-sm font-semibold text-[#8B5CF6] hover:underline cursor-pointer"
              >
                Full table
              </button>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#172033] overflow-hidden">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                    <th className="py-3 px-4 text-left font-medium">Rank</th>
                    <th className="py-3 px-4 text-left font-medium">Developer</th>
                    <th className="py-3 px-4 text-right font-medium">Solved</th>
                    <th className="py-3 px-4 text-right font-medium">Score</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {(overview?.leaderboard ?? []).map((entry) => (
                    <tr key={entry.userId} className="hover:bg-slate-50 dark:hover:bg-slate-800/30">
                      <td className="py-3 px-4 font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                        #{entry.rank}
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-medium text-slate-900 dark:text-white">
                          {entry.username}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {entry.organization || entry.level}
                          {entry.isDemo ? ' · Sample' : ''}
                        </p>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        {entry.problemsSolved}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-[#06B6D4]">
                        {entry.totalScore}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </section>

      {/* 5. AI-Powered Features & Why Choose CodeArena */}
      <section className="max-w-[1400px] mx-auto px-4 sm:px-6 py-16">
        <div className="grid lg:grid-cols-12 gap-6 items-stretch">
          <div className="lg:col-span-5 p-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#172033] flex flex-col justify-between gap-6">
            <div className="flex items-center gap-4">
              <img
                src="/src/assets/images/avatar_mentor_portrait_1796974923595.jpg"
                alt="CodeArena AI Mentor Emblem"
                referrerPolicy="no-referrer"
                className="w-14 h-14 rounded-xl object-cover border border-slate-700"
              />
              <div>
                <h2 className="text-xl font-display font-bold text-slate-900 dark:text-white">
                  CodeArena AI Mentor
                </h2>
                <p className="text-xs text-[#06B6D4]">Powered by Gemini on the server</p>
              </div>
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Request line-by-line code explanations, progressive hints that avoid spoiling solutions, root-cause debugging help, Big-O complexity checks, and personalized learning roadmaps built from your real submission history.
            </p>
            <button
              type="button"
              onClick={() => navigate('ai-mentor')}
              className="self-start px-5 py-2.5 rounded-lg bg-[#8B5CF6] hover:bg-[#7C3AED] text-white text-sm font-semibold cursor-pointer"
            >
              Open AI Mentor
            </button>
          </div>

          <div className="lg:col-span-7 grid sm:grid-cols-2 gap-4">
            <div className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#172033]">
              <Code2 className="w-5 h-5 text-[#8B5CF6] mb-3" />
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                Pro-Grade Monaco IDE
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-400 mt-1.5">
                Multi-language syntax highlighting, auto-templates, keyboard shortcuts, and full-screen focus mode.
              </p>
            </div>
            <div className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#172033]">
              <Shield className="w-5 h-5 text-[#06B6D4] mb-3" />
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                Fair Contest Integrity
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-400 mt-1.5">
                Hidden test cases stay strictly on the server, paired with server-authoritative contest clocks and AI policy locks.
              </p>
            </div>
            <div className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#172033]">
              <Trophy className="w-5 h-5 text-[#22C55E] mb-3" />
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                Real-Time Team & Solo Scoring
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-400 mt-1.5">
                Live WebSocket leaderboard refreshes, squad invite codes, verified XP badges, and streak tracking.
              </p>
            </div>
            <div className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#172033]">
              <Cpu className="w-5 h-5 text-[#F59E0B] mb-3" />
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                Adaptive Learning Roadmaps
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-400 mt-1.5">
                AI-curated weekly modules targeting your weak algorithmic topics and preferred programming language.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 6. FAQ */}
      <section className="border-t border-slate-200 dark:border-slate-800/80 py-16">
        <div className="max-w-3xl mx-auto px-4 sm:px-6">
          <h2 className="text-2xl font-display font-bold text-slate-900 dark:text-white mb-6">
            Frequently Asked Questions
          </h2>
          <div className="divide-y divide-slate-200 dark:divide-slate-800 border-y border-slate-200 dark:border-slate-800">
            {FAQS.map((item, idx) => (
              <div key={item.q}>
                <button
                  type="button"
                  onClick={() => setOpenFaq(openFaq === idx ? null : idx)}
                  className="w-full py-4 flex items-center justify-between text-left gap-4 cursor-pointer"
                >
                  <span className="text-sm font-semibold text-slate-900 dark:text-white">
                    {item.q}
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${
                      openFaq === idx ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {openFaq === idx && (
                  <p className="pb-4 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                    {item.a}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 7. Quiet Footer */}
      <footer className="border-t border-slate-200 dark:border-slate-800 py-8">
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
          <p>CodeArena · Compete. Code. Conquer.</p>
          <div className="flex items-center gap-6">
            <button type="button" onClick={() => navigate('problems')} className="hover:text-slate-900 dark:hover:text-white cursor-pointer">
              Problems
            </button>
            <button type="button" onClick={() => navigate('contests')} className="hover:text-slate-900 dark:hover:text-white cursor-pointer">
              Contests
            </button>
            <button type="button" onClick={() => navigate('leaderboard')} className="hover:text-slate-900 dark:hover:text-white cursor-pointer">
              Leaderboard
            </button>
            <button type="button" onClick={() => navigate('ai-mentor')} className="hover:text-slate-900 dark:hover:text-white cursor-pointer">
              AI Mentor
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
