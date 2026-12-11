import { useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import type {
  AdminProblem,
  AiPolicy,
  Contest,
  ContestType,
  DifficultyTier,
  ProblemTopic,
  PublicUser,
  SubmissionRecord,
  UserRole,
} from '../types.ts';

interface AdminOverview {
  metrics: {
    totalUsers: number;
    totalProblems: number;
    totalContests: number;
    totalSubmissions: number;
    acceptedSubmissions: number;
    openReports: number;
  };
  problems: AdminProblem[];
  contests: Contest[];
}

interface ReportItem {
  id: string;
  username: string;
  targetType: string;
  targetId: string;
  reason: string;
  status: 'open' | 'resolved';
  createdAt: string;
}

export function AdminView() {
  const { apiFetch, user } = useApp();
  const [tab, setTab] = useState<'overview' | 'problems' | 'contests' | 'users' | 'submissions' | 'reports'>('overview');
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [usersList, setUsersList] = useState<PublicUser[]>([]);
  const [submissions, setSubmissions] = useState<SubmissionRecord[]>([]);
  const [reports, setReports] = useState<ReportItem[]>([]);
  const [statusMsg, setStatusMsg] = useState('');

  // Create problem form
  const [pCode, setPCode] = useState('CA-501');
  const [pTitle, setPTitle] = useState('');
  const [pDifficulty, setPDifficulty] = useState<DifficultyTier>('Medium');
  const [pTopic, setPTopic] = useState<ProblemTopic>('Arrays');
  const [pPoints, setPPoints] = useState(200);
  const [pStatement, setPStatement] = useState('');
  const [pSampleIn, setPSampleIn] = useState('3\n1 2 3');
  const [pSampleOut, setPSampleOut] = useState('6');
  const [pHiddenIn, setPHiddenIn] = useState('4\n10 20 30 40');
  const [pHiddenOut, setPHiddenOut] = useState('100');

  // Create contest form
  const [cTitle, setCTitle] = useState('');
  const [cDesc, setCDesc] = useState('');
  const [cType, setCType] = useState<ContestType>('Weekly Competition');
  const [cDurationMin, setCDurationMin] = useState(90);
  const [cAiPolicy, setCAiPolicy] = useState<AiPolicy>('hints_only');
  const [cTeamContest, setCTeamContest] = useState(false);
  const [cMaxTeamSize, setCMaxTeamSize] = useState(3);
  const [cProblemIds, setCProblemIds] = useState<string[]>([]);

  const isAdmin = user?.role === 'admin';

  const loadAll = async () => {
    try {
      const ov = await apiFetch<AdminOverview>('/api/admin/overview');
      setOverview(ov);
      if (cProblemIds.length === 0 && ov.problems[0]) {
        setCProblemIds([ov.problems[0].id]);
      }
      const subs = await apiFetch<{ submissions: SubmissionRecord[] }>('/api/admin/submissions');
      setSubmissions(subs.submissions);

      if (isAdmin) {
        const [uRes, rRes] = await Promise.all([
          apiFetch<{ users: PublicUser[] }>('/api/admin/users'),
          apiFetch<{ reports: ReportItem[] }>('/api/admin/reports'),
        ]);
        setUsersList(uRes.users);
        setReports(rRes.reports);
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadAll();
  }, [user?.role]);

  if (!user || (user.role !== 'admin' && user.role !== 'organizer')) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center text-sm text-[#EF4444]">
        Access denied. Administrator or Contest Organizer permissions are required.
      </div>
    );
  }

  const createProblem = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg('');
    try {
      await apiFetch('/api/admin/problems', {
        method: 'POST',
        body: JSON.stringify({
          code: pCode,
          title: pTitle,
          difficulty: pDifficulty,
          topic: pTopic,
          points: pPoints,
          statement: pStatement,
          sampleTests: [{ input: pSampleIn, expectedOutput: pSampleOut }],
          hiddenTests: [{ input: pHiddenIn, expectedOutput: pHiddenOut }],
        }),
      });
      setPTitle('');
      setPStatement('');
      setStatusMsg('Problem created with server-protected hidden test cases.');
      loadAll();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Failed to create problem.');
    }
  };

  const deleteProblem = async (id: string) => {
    try {
      await apiFetch(`/api/admin/problems/${id}`, { method: 'DELETE' });
      loadAll();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  const createContest = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg('');
    const now = Date.now();
    const startTime = new Date(now + 5 * 60 * 1000).toISOString();
    const endTime = new Date(now + (5 + cDurationMin) * 60 * 1000).toISOString();
    try {
      await apiFetch('/api/admin/contests', {
        method: 'POST',
        body: JSON.stringify({
          title: cTitle,
          description: cDesc,
          type: cType,
          startTime,
          endTime,
          registrationDeadline: endTime,
          aiPolicy: cAiPolicy,
          isTeamContest: cTeamContest,
          maxTeamSize: cMaxTeamSize,
          problemIds: cProblemIds,
        }),
      });
      setCTitle('');
      setCDesc('');
      setStatusMsg('Competition created and scheduled.');
      loadAll();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Failed to create contest.');
    }
  };

  const publishResults = async (contestId: string) => {
    try {
      await apiFetch(`/api/admin/contests/${contestId}/publish`, { method: 'POST', body: '{}' });
      setStatusMsg('Official contest results published.');
      loadAll();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Could not publish results.');
    }
  };

  const changeUserRole = async (userId: string, role: UserRole) => {
    try {
      await apiFetch(`/api/admin/users/${userId}/role`, {
        method: 'PATCH',
        body: JSON.stringify({ role }),
      });
      loadAll();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Role update failed.');
    }
  };

  const resolveReport = async (id: string) => {
    try {
      await apiFetch(`/api/admin/reports/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'resolved' }),
      });
      loadAll();
    } catch {
      // ignore
    }
  };

  return (
    <div className="max-w-[1400px] mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-display font-bold text-slate-900 dark:text-white">
            {isAdmin ? 'Administrator Console' : 'Contest Organizer Studio'}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Role-verified backend management for coding challenges, hidden tests, competitions, and users.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {[
            { id: 'overview', label: 'Analytics' },
            { id: 'problems', label: 'Problems' },
            { id: 'contests', label: 'Contests' },
            { id: 'submissions', label: 'Submissions' },
            ...(isAdmin
              ? [
                  { id: 'users', label: 'Users & Roles' },
                  { id: 'reports', label: 'Reports' },
                ]
              : []),
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id as typeof tab)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg cursor-pointer whitespace-nowrap ${
                tab === item.id
                  ? 'bg-[#8B5CF6] text-white'
                  : 'bg-slate-100 dark:bg-[#172033] text-slate-600 dark:text-slate-300'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {statusMsg && (
        <div className="p-3.5 rounded-xl border border-[#06B6D4]/40 bg-[#06B6D4]/10 text-xs text-[#06B6D4]">
          {statusMsg}
        </div>
      )}

      {tab === 'overview' && overview && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
          {[
            { label: 'Registered Users', val: overview.metrics.totalUsers },
            { label: 'Problems', val: overview.metrics.totalProblems },
            { label: 'Contests', val: overview.metrics.totalContests },
            { label: 'Submissions', val: overview.metrics.totalSubmissions },
            { label: 'Accepted', val: overview.metrics.acceptedSubmissions },
            { label: 'Open Reports', val: overview.metrics.openReports },
          ].map((m) => (
            <div
              key={m.label}
              className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#172033]"
            >
              <p className="text-xs text-slate-500">{m.label}</p>
              <p className="text-2xl font-display font-bold tabular-nums text-slate-900 dark:text-white mt-1">
                {m.val}
              </p>
            </div>
          ))}
        </div>
      )}

      {tab === 'problems' && (
        <div className="grid lg:grid-cols-12 gap-6">
          <form
            onSubmit={createProblem}
            className="lg:col-span-5 p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] space-y-3"
          >
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Create Coding Problem
            </h2>
            <div className="grid grid-cols-2 gap-3">
              <input
                type="text"
                required
                value={pCode}
                onChange={(e) => setPCode(e.target.value)}
                placeholder="Code (e.g. CA-501)"
                className="px-3 py-2 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1020]"
              />
              <input
                type="number"
                required
                value={pPoints}
                onChange={(e) => setPPoints(Number(e.target.value))}
                placeholder="Points"
                className="px-3 py-2 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1020]"
              />
            </div>
            <input
              type="text"
              required
              value={pTitle}
              onChange={(e) => setPTitle(e.target.value)}
              placeholder="Problem Title"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1020]"
            />
            <div className="grid grid-cols-2 gap-3">
              <select
                value={pDifficulty}
                onChange={(e) => setPDifficulty(e.target.value as DifficultyTier)}
                className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1020]"
              >
                <option value="Beginner">Beginner</option>
                <option value="Easy">Easy</option>
                <option value="Medium">Medium</option>
                <option value="Hard">Hard</option>
                <option value="Expert">Expert</option>
              </select>
              <select
                value={pTopic}
                onChange={(e) => setPTopic(e.target.value as ProblemTopic)}
                className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1020]"
              >
                <option value="Arrays">Arrays</option>
                <option value="Strings">Strings</option>
                <option value="Dynamic Programming">Dynamic Programming</option>
                <option value="Graphs">Graphs</option>
                <option value="Trees">Trees</option>
                <option value="Mathematics">Mathematics</option>
                <option value="Algorithms">Algorithms</option>
              </select>
            </div>
            <textarea
              required
              rows={3}
              value={pStatement}
              onChange={(e) => setPStatement(e.target.value)}
              placeholder="Problem statement..."
              className="w-full p-2.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1020]"
            />
            <div className="grid grid-cols-2 gap-2">
              <textarea
                rows={2}
                value={pSampleIn}
                onChange={(e) => setPSampleIn(e.target.value)}
                placeholder="Sample Input"
                className="p-2 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1020]"
              />
              <textarea
                rows={2}
                value={pSampleOut}
                onChange={(e) => setPSampleOut(e.target.value)}
                placeholder="Sample Output"
                className="p-2 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1020]"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <textarea
                rows={2}
                value={pHiddenIn}
                onChange={(e) => setPHiddenIn(e.target.value)}
                placeholder="Hidden Input (Server Only)"
                className="p-2 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1020]"
              />
              <textarea
                rows={2}
                value={pHiddenOut}
                onChange={(e) => setPHiddenOut(e.target.value)}
                placeholder="Hidden Output (Server Only)"
                className="p-2 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1020]"
              />
            </div>
            <button
              type="submit"
              className="w-full py-2.5 rounded-lg bg-[#8B5CF6] text-white text-xs font-semibold cursor-pointer"
            >
              Publish Problem
            </button>
          </form>

          <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#172033] overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 text-sm font-bold">
              Problem Catalog & Hidden Test Counts
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800/70 max-h-[540px] overflow-y-auto">
              {(overview?.problems ?? []).map((p) => (
                <div key={p.id} className="px-5 py-3 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">
                      {p.code} · {p.title}
                    </p>
                    <p className="text-xs text-slate-500 font-mono">
                      {p.difficulty} · {p.points} pts · {p.hiddenTests.length} hidden test(s)
                    </p>
                  </div>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => deleteProblem(p.id)}
                      className="p-1.5 text-[#EF4444] hover:bg-[#EF4444]/10 rounded cursor-pointer"
                      aria-label={`Delete ${p.title}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'contests' && (
        <div className="grid lg:grid-cols-12 gap-6">
          <form
            onSubmit={createContest}
            className="lg:col-span-5 p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] space-y-3"
          >
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Create Competition
            </h2>
            <input
              type="text"
              required
              value={cTitle}
              onChange={(e) => setCTitle(e.target.value)}
              placeholder="Competition Name"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1020]"
            />
            <textarea
              rows={2}
              value={cDesc}
              onChange={(e) => setCDesc(e.target.value)}
              placeholder="Description..."
              className="w-full p-2.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1020]"
            />
            <div className="grid grid-cols-2 gap-3">
              <select
                value={cType}
                onChange={(e) => setCType(e.target.value as ContestType)}
                className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1020]"
              >
                <option value="Weekly Competition">Weekly Competition</option>
                <option value="Individual">Individual</option>
                <option value="Team">Team</option>
                <option value="Beginner Challenge">Beginner Challenge</option>
                <option value="College Competition">College Competition</option>
              </select>
              <select
                value={cAiPolicy}
                onChange={(e) => setCAiPolicy(e.target.value as AiPolicy)}
                className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1020]"
              >
                <option value="disabled">AI Disabled</option>
                <option value="hints_only">AI Hints Only</option>
                <option value="full">AI Full Guidance</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3 items-center">
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">Duration (mins)</label>
                <input
                  type="number"
                  min={15}
                  max={1440}
                  value={cDurationMin}
                  onChange={(e) => setCDurationMin(Number(e.target.value))}
                  className="w-full px-3 py-1.5 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1020]"
                />
              </div>
              <label className="flex items-center gap-2 text-xs pt-4 cursor-pointer">
                <input
                  type="checkbox"
                  checked={cTeamContest}
                  onChange={(e) => setCTeamContest(e.target.checked)}
                />
                Team Contest (max {cMaxTeamSize})
              </label>
            </div>
            {cTeamContest && (
              <input
                type="number"
                min={2}
                max={6}
                value={cMaxTeamSize}
                onChange={(e) => setCMaxTeamSize(Number(e.target.value))}
                placeholder="Max Team Size"
                className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1020]"
              />
            )}
            <div>
              <label className="block text-xs text-slate-500 mb-1">Select Problems</label>
              <div className="max-h-32 overflow-y-auto space-y-1 border border-slate-200 dark:border-slate-800 rounded-lg p-2">
                {(overview?.problems ?? []).map((p) => (
                  <label key={p.id} className="flex items-center gap-2 text-xs cursor-pointer">
                    <input
                      type="checkbox"
                      checked={cProblemIds.includes(p.id)}
                      onChange={(e) =>
                        setCProblemIds((prev) =>
                          e.target.checked ? [...prev, p.id] : prev.filter((id) => id !== p.id)
                        )
                      }
                    />
                    <span>
                      {p.code} · {p.title}
                    </span>
                  </label>
                ))}
              </div>
            </div>
            <button
              type="submit"
              className="w-full py-2.5 rounded-lg bg-[#8B5CF6] text-white text-xs font-semibold cursor-pointer"
            >
              Launch Competition
            </button>
          </form>

          <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#172033] overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 text-sm font-bold">
              Managed Competitions
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {(overview?.contests ?? []).map((c) => (
                <div key={c.id} className="px-5 py-4 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">
                      {c.title}
                    </p>
                    <p className="text-xs text-slate-500">
                      {c.status} · AI: {c.aiPolicy} · {c.problemIds.length} problems
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={c.resultsPublished}
                    onClick={() => publishResults(c.id)}
                    className="px-3 py-1.5 rounded-lg bg-[#06B6D4] disabled:opacity-40 text-slate-950 text-xs font-bold cursor-pointer whitespace-nowrap"
                  >
                    {c.resultsPublished ? 'Published' : 'Publish Results'}
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'submissions' && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#172033] overflow-hidden">
          {submissions.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">No submissions recorded yet.</div>
          ) : (
            <table className="w-full text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500">
                  <th className="py-3 px-4 text-left">User</th>
                  <th className="py-3 px-4 text-left">Problem</th>
                  <th className="py-3 px-4 text-left">Language</th>
                  <th className="py-3 px-4 text-left">Verdict</th>
                  <th className="py-3 px-4 text-right">Tests</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {submissions.map((s) => (
                  <tr key={s.id}>
                    <td className="py-3 px-4 font-medium">{s.username}</td>
                    <td className="py-3 px-4">{s.problemTitle}</td>
                    <td className="py-3 px-4 font-mono">{s.language}</td>
                    <td
                      className={`py-3 px-4 font-semibold ${
                        s.verdict === 'Accepted' ? 'text-[#22C55E]' : 'text-[#EF4444]'
                      }`}
                    >
                      {s.verdict}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">
                      {s.passedTests}/{s.totalTests}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {tab === 'users' && isAdmin && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#172033] overflow-hidden">
          <table className="w-full text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500">
                <th className="py-3 px-4 text-left">User</th>
                <th className="py-3 px-4 text-left">Email</th>
                <th className="py-3 px-4 text-right">Points</th>
                <th className="py-3 px-4 text-right">Role</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {usersList.map((u) => (
                <tr key={u.id}>
                  <td className="py-3 px-4 font-medium">
                    {u.fullName} (@{u.username})
                  </td>
                  <td className="py-3 px-4 text-slate-500">{u.email}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">{u.points}</td>
                  <td className="py-3 px-4 text-right">
                    <select
                      aria-label={`Role for ${u.username}`}
                      value={u.role}
                      disabled={u.id === user.id}
                      onChange={(e) => changeUserRole(u.id, e.target.value as UserRole)}
                      className="px-2 py-1 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1020]"
                    >
                      <option value="participant">Participant</option>
                      <option value="organizer">Organizer</option>
                      <option value="admin">Administrator</option>
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'reports' && isAdmin && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#172033] overflow-hidden">
          {reports.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">No reports filed.</div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {reports.map((r) => (
                <div key={r.id} className="p-4 flex items-center justify-between gap-4">
                  <div>
                    <p className="text-xs font-mono text-slate-400">
                      {r.targetType}:{r.targetId} · by @{r.username}
                    </p>
                    <p className="text-sm text-slate-900 dark:text-white mt-0.5">{r.reason}</p>
                  </div>
                  <button
                    type="button"
                    disabled={r.status === 'resolved'}
                    onClick={() => resolveReport(r.id)}
                    className="px-3 py-1.5 rounded-lg bg-[#22C55E] disabled:opacity-40 text-slate-950 text-xs font-bold cursor-pointer"
                  >
                    {r.status === 'resolved' ? 'Resolved' : 'Mark Resolved'}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
