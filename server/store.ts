import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type {
  AdminProblem,
  Badge,
  Contest,
  ContestStatus,
  DashboardData,
  LeaderboardEntry,
  LearningRoadmap,
  NotificationItem,
  ProblemTopic,
  PublicProblem,
  PublicUser,
  SubmissionRecord,
  Team,
  UserLevel,
} from '../src/types.ts';
import { createSeedContests, DEMO_TEAMS, DEMO_USERS, SEED_PROBLEMS } from './seedData.ts';

export interface StoredUser extends PublicUser {
  passwordHash: string;
}

export interface PasswordResetEntry {
  token: string;
  userId: string;
  email: string;
  expiresAt: number;
}

export interface PlatformReport {
  id: string;
  userId: string;
  username: string;
  targetType: 'problem' | 'contest' | 'user';
  targetId: string;
  reason: string;
  status: 'open' | 'resolved';
  createdAt: string;
}

export interface DatabaseState {
  users: StoredUser[];
  problems: AdminProblem[];
  contests: Contest[];
  submissions: SubmissionRecord[];
  teams: Team[];
  notifications: NotificationItem[];
  roadmaps: Record<string, LearningRoadmap>;
  passwordResets: PasswordResetEntry[];
  reports: PlatformReport[];
  adminClaimed: boolean;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'codearena-db.json');

function createInitialState(): DatabaseState {
  const nowMs = Date.now();
  const demoStoredUsers: StoredUser[] = DEMO_USERS.map((u) => ({
    id: u.id,
    fullName: u.fullName,
    username: u.username,
    email: u.email,
    role: u.role,
    avatarUrl: u.avatarUrl,
    organization: u.organization,
    languages: u.languages,
    skillLevel: u.skillLevel,
    bio: u.bio,
    githubUrl: u.githubUrl,
    createdAt: u.createdAt,
    xp: u.xp,
    level: u.level,
    points: u.points,
    streakDays: u.streakDays,
    activeDates: u.activeDates,
    badges: u.badges,
    isDemo: true,
    passwordHash: '', // Demo showcase accounts cannot be logged into
  }));

  return {
    users: demoStoredUsers,
    problems: SEED_PROBLEMS,
    contests: createSeedContests(nowMs),
    submissions: [],
    teams: DEMO_TEAMS,
    notifications: [],
    roadmaps: {},
    passwordResets: [],
    reports: [],
    adminClaimed: false,
  };
}

let state: DatabaseState = loadState();

function loadState(): DatabaseState {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (fs.existsSync(DB_FILE)) {
      const raw = fs.readFileSync(DB_FILE, 'utf8');
      const parsed = JSON.parse(raw) as Partial<DatabaseState>;
      const initial = createInitialState();
      return {
        users: Array.isArray(parsed.users) ? parsed.users : initial.users,
        problems: Array.isArray(parsed.problems) && parsed.problems.length > 0 ? parsed.problems : initial.problems,
        contests: Array.isArray(parsed.contests) && parsed.contests.length > 0 ? parsed.contests : initial.contests,
        submissions: Array.isArray(parsed.submissions) ? parsed.submissions : [],
        teams: Array.isArray(parsed.teams) ? parsed.teams : initial.teams,
        notifications: Array.isArray(parsed.notifications) ? parsed.notifications : [],
        roadmaps: parsed.roadmaps && typeof parsed.roadmaps === 'object' ? parsed.roadmaps : {},
        passwordResets: Array.isArray(parsed.passwordResets) ? parsed.passwordResets : [],
        reports: Array.isArray(parsed.reports) ? parsed.reports : [],
        adminClaimed: Boolean(parsed.adminClaimed),
      };
    }
  } catch (err) {
    console.error('Failed to read database file, initializing fresh store:', err);
  }
  const fresh = createInitialState();
  saveState(fresh);
  return fresh;
}

export function saveState(nextState: DatabaseState = state): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tempFile = `${DB_FILE}.${crypto.randomUUID()}.tmp`;
  fs.writeFileSync(tempFile, JSON.stringify(nextState, null, 2), 'utf8');
  fs.renameSync(tempFile, DB_FILE);
}

export function getDb(): DatabaseState {
  return state;
}

export function toPublicUser(user: StoredUser): PublicUser {
  const { passwordHash: _removed, ...rest } = user;
  return rest;
}

export function toPublicProblem(problem: AdminProblem): PublicProblem {
  const { hiddenTests: _hidden, createdBy: _cb, createdAt: _ca, ...rest } = problem;
  return rest;
}

export function computeContestStatus(contest: Contest, nowMs: number = Date.now()): ContestStatus {
  const start = Date.parse(contest.startTime);
  const end = Date.parse(contest.endTime);
  const regDeadline = Date.parse(contest.registrationDeadline);

  if (nowMs >= end) return 'Completed';
  if (nowMs >= start && nowMs < end) return 'Live';
  if (nowMs < regDeadline) return 'Registration Open';
  return 'Upcoming';
}

export function withContestStatus(contest: Contest, nowMs: number = Date.now()): Contest {
  return {
    ...contest,
    status: computeContestStatus(contest, nowMs),
  };
}

export function computeLevel(xp: number): { level: UserLevel; nextLevelXp: number } {
  if (xp >= 4500) return { level: 'Master', nextLevelXp: 6000 };
  if (xp >= 2800) return { level: 'Expert', nextLevelXp: 4500 };
  if (xp >= 1600) return { level: 'Problem Solver', nextLevelXp: 2800 };
  if (xp >= 800) return { level: 'Coder', nextLevelXp: 1600 };
  if (xp >= 250) return { level: 'Explorer', nextLevelXp: 800 };
  return { level: 'Rookie', nextLevelXp: 250 };
}

export function computeStreakDays(activeDates: string[]): number {
  if (!activeDates.length) return 0;
  const uniqueSorted = Array.from(new Set(activeDates)).sort().reverse();
  const today = new Date().toISOString().slice(0, 10);
  const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
  if (uniqueSorted[0] !== today && uniqueSorted[0] !== yesterday) return 0;

  let streak = 1;
  for (let i = 1; i < uniqueSorted.length; i++) {
    const prev = Date.parse(`${uniqueSorted[i - 1]}T00:00:00Z`);
    const curr = Date.parse(`${uniqueSorted[i]}T00:00:00Z`);
    if (prev - curr === 86400000) {
      streak++;
    } else {
      break;
    }
  }
  return streak;
}

export function awardBadgesForUser(user: StoredUser, solvedProblemIds: Set<string>, acceptedCount: number): Badge[] {
  const existingIds = new Set(user.badges.map((b) => b.id));
  const newlyEarned: Badge[] = [];
  const now = new Date().toISOString();

  const tryAward = (id: string, name: string, description: string, condition: boolean) => {
    if (condition && !existingIds.has(id)) {
      const badge: Badge = { id, name, description, earnedAt: now };
      user.badges.push(badge);
      existingIds.add(id);
      newlyEarned.push(badge);
    }
  };

  tryAward('b-first', 'First Accepted Submission', 'Passed all test cases on your first problem.', acceptedCount >= 1);
  tryAward('b-10', '10 Problems Solved', 'Solved 10 unique coding challenges.', solvedProblemIds.size >= 10);
  tryAward('b-50', '50 Problems Solved', 'Solved 50 unique coding challenges.', solvedProblemIds.size >= 50);
  tryAward('b-100', '100 Problems Solved', 'Solved 100 unique coding challenges.', solvedProblemIds.size >= 100);
  tryAward('b-streak-7', '7-Day Coding Streak', 'Maintained verified coding activity for 7 consecutive days.', user.streakDays >= 7);

  // Debugging Expert: solved a problem after at least 2 prior failed attempts on that same problem
  const userSubs = state.submissions.filter((s) => s.userId === user.id);
  const failedBeforeSolve = Array.from(solvedProblemIds).some((pid) => {
    const pSubs = userSubs.filter((s) => s.problemId === pid);
    const firstAcIdx = pSubs.findIndex((s) => s.verdict === 'Accepted');
    return firstAcIdx >= 2;
  });
  tryAward('b-debug', 'Debugging Expert', 'Resolved a challenge after debugging multiple failed attempts.', failedBeforeSolve);

  return newlyEarned;
}

export function createNotification(
  userId: string,
  type: NotificationItem['type'],
  title: string,
  message: string
): NotificationItem {
  const item: NotificationItem = {
    id: `notif-${crypto.randomUUID()}`,
    userId,
    type,
    title,
    message,
    read: false,
    createdAt: new Date().toISOString(),
  };
  state.notifications.unshift(item);
  if (state.notifications.length > 500) {
    state.notifications = state.notifications.slice(0, 500);
  }
  return item;
}

export function buildLeaderboard(scope: 'global' | 'weekly' | 'monthly' | 'contest', contestId?: string): LeaderboardEntry[] {
  const nowMs = Date.now();
  const cutoffMs =
    scope === 'weekly'
      ? nowMs - 7 * 24 * 60 * 60 * 1000
      : scope === 'monthly'
        ? nowMs - 30 * 24 * 60 * 60 * 1000
        : 0;

  const entries: LeaderboardEntry[] = [];

  for (const user of state.users) {
    if (user.isDemo) {
      if (scope === 'contest' && contestId) {
        const contest = state.contests.find((c) => c.id === contestId);
        if (!contest || !contest.registeredUserIds.includes(user.id)) continue;
      }
      const demoMeta = DEMO_USERS.find((d) => d.id === user.id);
      const solved = demoMeta?.solvedCount ?? 0;
      const totalSubs = demoMeta?.totalSubs ?? 0;
      const acceptedSubs = demoMeta?.acceptedSubs ?? 0;
      const scale = scope === 'weekly' ? 0.4 : scope === 'monthly' ? 0.75 : 1;
      const pts = Math.round(user.points * scale);
      entries.push({
        rank: 0,
        userId: user.id,
        username: user.username,
        fullName: user.fullName,
        avatarUrl: user.avatarUrl,
        organization: user.organization,
        problemsSolved: Math.max(1, Math.round(solved * scale)),
        points: pts,
        accuracy: totalSubs > 0 ? Math.round((acceptedSubs / totalSubs) * 100) : 0,
        totalScore: pts,
        level: user.level,
        rankDelta: 0,
        isDemo: true,
      });
      continue;
    }

    const userSubs = state.submissions.filter((s) => {
      if (s.userId !== user.id) return false;
      if (scope === 'contest' && contestId && s.contestId !== contestId) return false;
      if (cutoffMs > 0 && Date.parse(s.createdAt) < cutoffMs) return false;
      return true;
    });

    if (scope === 'contest' && contestId) {
      const contest = state.contests.find((c) => c.id === contestId);
      if (!contest) continue;
      const isParticipant =
        contest.registeredUserIds.includes(user.id) ||
        state.teams.some((t) => contest.registeredTeamIds.includes(t.id) && t.memberIds.includes(user.id));
      if (!isParticipant && userSubs.length === 0) continue;
    }

    const solvedSet = new Set<string>();
    let totalScore = 0;
    let accepted = 0;
    const contestObj = contestId ? state.contests.find((c) => c.id === contestId) : undefined;
    const penaltyPerWrong = contestObj ? contestObj.scoring.wrongSubmissionPenaltyMinutes : 0;
    const wrongCounts = new Map<string, number>();

    // Chronological order for accurate scoring
    const chronological = [...userSubs].sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
    for (const sub of chronological) {
      if (sub.verdict === 'Accepted') {
        accepted++;
        if (!solvedSet.has(sub.problemId)) {
          solvedSet.add(sub.problemId);
          const wrongPrior = wrongCounts.get(sub.problemId) ?? 0;
          const penalty = Math.min(sub.pointsAwarded * 0.5, wrongPrior * penaltyPerWrong);
          totalScore += Math.max(10, Math.round(sub.pointsAwarded - penalty));
        }
      } else {
        wrongCounts.set(sub.problemId, (wrongCounts.get(sub.problemId) ?? 0) + 1);
      }
    }

    const accuracy = userSubs.length > 0 ? Math.round((accepted / userSubs.length) * 100) : 0;
    entries.push({
      rank: 0,
      userId: user.id,
      username: user.username,
      fullName: user.fullName,
      avatarUrl: user.avatarUrl,
      organization: user.organization,
      problemsSolved: solvedSet.size,
      points: scope === 'global' ? user.points : totalScore,
      accuracy,
      totalScore: scope === 'global' ? user.points : totalScore,
      level: user.level,
      rankDelta: 0,
      isDemo: false,
    });
  }

  entries.sort((a, b) => {
    if (b.totalScore !== a.totalScore) return b.totalScore - a.totalScore;
    if (b.problemsSolved !== a.problemsSolved) return b.problemsSolved - a.problemsSolved;
    return b.accuracy - a.accuracy;
  });

  return entries.map((entry, idx) => ({
    ...entry,
    rank: idx + 1,
  }));
}

export function buildUserDashboard(userId: string): DashboardData | null {
  const user = state.users.find((u) => u.id === userId);
  if (!user) return null;

  const userSubs = state.submissions
    .filter((s) => s.userId === userId)
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));

  const solvedSet = new Set<string>();
  const attemptedNotSolvedSet = new Set<string>();
  let acceptedCount = 0;

  for (const sub of userSubs) {
    if (sub.verdict === 'Accepted') {
      acceptedCount++;
      solvedSet.add(sub.problemId);
    } else {
      attemptedNotSolvedSet.add(sub.problemId);
    }
  }
  for (const pid of solvedSet) {
    attemptedNotSolvedSet.delete(pid);
  }

  const continueSolving = Array.from(attemptedNotSolvedSet)
    .map((pid) => state.problems.find((p) => p.id === pid))
    .filter((p): p is AdminProblem => Boolean(p))
    .slice(0, 4)
    .map(toPublicProblem);

  // Recommend unsolved problems matching user skill level or weak topics
  const levelToDifficulty: Record<string, string[]> = {
    Beginner: ['Beginner', 'Easy'],
    Intermediate: ['Easy', 'Medium'],
    Advanced: ['Medium', 'Hard'],
    Expert: ['Hard', 'Expert'],
  };
  const preferredDiffs = levelToDifficulty[user.skillLevel] ?? ['Beginner', 'Easy'];

  const recommendedProblems = state.problems
    .filter((p) => !solvedSet.has(p.id))
    .sort((a, b) => {
      const aMatch = preferredDiffs.includes(a.difficulty) ? 0 : 1;
      const bMatch = preferredDiffs.includes(b.difficulty) ? 0 : 1;
      return aMatch - bMatch;
    })
    .slice(0, 4)
    .map(toPublicProblem);

  const skillTopics: ProblemTopic[] = [
    'Arrays',
    'Strings',
    'Searching',
    'Sorting',
    'Recursion',
    'Dynamic Programming',
    'Graphs',
    'Trees',
  ];

  const skillAnalysis = skillTopics.map((topic) => {
    const topicProblems = state.problems.filter((p) => p.topic === topic);
    const solvedInTopic = topicProblems.filter((p) => solvedSet.has(p.id)).length;
    const attemptedInTopic = topicProblems.filter(
      (p) => solvedSet.has(p.id) || attemptedNotSolvedSet.has(p.id)
    ).length;
    const mastery =
      topicProblems.length > 0 ? Math.round((solvedInTopic / topicProblems.length) * 100) : 0;
    return {
      topic: topic === 'Dynamic Programming' ? 'DP' : topic,
      solved: solvedInTopic,
      attempted: attemptedInTopic,
      mastery,
    };
  });

  const contestsParticipated = state.contests.filter(
    (c) =>
      c.registeredUserIds.includes(userId) ||
      state.teams.some((t) => c.registeredTeamIds.includes(t.id) && t.memberIds.includes(userId))
  ).length;

  const globalBoard = buildLeaderboard('global');
  const rankEntry = globalBoard.find((e) => e.userId === userId);
  const { level, nextLevelXp } = computeLevel(user.xp);

  const upcomingContests = state.contests
    .map((c) => withContestStatus(c))
    .filter((c) => c.status !== 'Completed')
    .slice(0, 4);

  return {
    stats: {
      problemsSolved: solvedSet.size,
      totalSubmissions: userSubs.length,
      acceptedSubmissions: acceptedCount,
      streakDays: computeStreakDays(user.activeDates),
      contestsParticipated,
      globalRank: rankEntry ? rankEntry.rank : null,
      totalPoints: user.points,
      xp: user.xp,
      level,
      nextLevelXp,
    },
    continueSolving,
    recommendedProblems,
    upcomingContests,
    recentActivity: userSubs.slice(0, 8),
    skillAnalysis,
    solvedProblemIds: Array.from(solvedSet),
  };
}
