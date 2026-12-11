import 'dotenv/config';
import crypto from 'node:crypto';
import http from 'node:http';
import path from 'node:path';
import express from 'express';
import rateLimit from 'express-rate-limit';
import { WebSocketServer, WebSocket } from 'ws';
import { z } from 'zod';
import {
  type AuthenticatedRequest,
  hashPassword,
  optionalAuth,
  requireAuth,
  requireRole,
  signSessionToken,
  verifyPassword,
} from './server/auth.ts';
import { generatePersonalizedRoadmap, runAiMentor } from './server/ai.ts';
import { executeInSandbox, getJudgeConfig } from './server/judge.ts';
import {
  awardBadgesForUser,
  buildLeaderboard,
  buildUserDashboard,
  computeContestStatus,
  computeLevel,
  computeStreakDays,
  createNotification,
  getDb,
  saveState,
  toPublicProblem,
  toPublicUser,
  withContestStatus,
} from './server/store.ts';
import type {
  AdminProblem,
  Contest,
  ProgrammingLanguage,
  SubmissionRecord,
  Team,
  UserRole,
} from './src/types.ts';

const PORT = Number(process.env.PORT || 3000);
const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '256kb' }));

const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });

function broadcastWs(event: string, payload: unknown): void {
  const frame = JSON.stringify({ event, payload, serverTimeMs: Date.now() });
  for (const client of wss.clients) {
    if (client.readyState === WebSocket.OPEN) {
      client.send(frame);
    }
  }
}

wss.on('connection', (ws) => {
  ws.send(
    JSON.stringify({
      event: 'server:tick',
      payload: { serverTimeMs: Date.now() },
      serverTimeMs: Date.now(),
    })
  );
});

const tickInterval = setInterval(() => {
  broadcastWs('server:tick', { serverTimeMs: Date.now() });
}, 5000);
tickInterval.unref();

// Rate limiters
const authLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 25,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many authentication attempts. Please wait a minute.' },
});

const executionLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 25,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Execution rate limit reached. Please wait briefly before running again.' },
});

const aiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'AI Mentor rate limit reached. Please wait a moment.' },
});

// Validation schemas
const registerSchema = z.object({
  fullName: z.string().trim().min(2).max(80),
  username: z
    .string()
    .trim()
    .min(3)
    .max(30)
    .regex(/^[a-zA-Z0-9_]+$/, 'Username may only contain letters, numbers, and underscores.'),
  email: z.string().trim().email().max(120),
  password: z.string().min(8).max(128),
  organization: z.string().trim().max(100).optional(),
  skillLevel: z.enum(['Beginner', 'Intermediate', 'Advanced', 'Expert']).optional(),
});

const loginSchema = z.object({
  email: z.string().trim().email().max(120),
  password: z.string().min(1).max(128),
});

const claimAdminSchema = z.object({
  fullName: z.string().trim().min(2).max(80),
  username: z
    .string()
    .trim()
    .min(3)
    .max(30)
    .regex(/^[a-zA-Z0-9_]+$/),
  email: z.string().trim().email().max(120),
  password: z.string().min(8).max(128),
  passcode: z.string().max(128).optional(),
});

const executeSchema = z.object({
  problemId: z.string().min(1).max(80),
  language: z.enum(['c', 'cpp', 'java', 'python', 'javascript']),
  code: z.string().min(1).max(65536),
  customInput: z.string().max(16384).optional(),
  contestId: z.string().max(80).optional(),
});

const profileUpdateSchema = z.object({
  fullName: z.string().trim().min(2).max(80),
  username: z
    .string()
    .trim()
    .min(3)
    .max(30)
    .regex(/^[a-zA-Z0-9_]+$/),
  organization: z.string().trim().max(100),
  languages: z.array(z.enum(['c', 'cpp', 'java', 'python', 'javascript'])).min(1).max(5),
  skillLevel: z.enum(['Beginner', 'Intermediate', 'Advanced', 'Expert']),
  bio: z.string().trim().max(400),
  githubUrl: z
    .string()
    .trim()
    .max(200)
    .refine((v) => !v || /^https:\/\/(www\.)?github\.com\/[a-zA-Z0-9_-]+/.test(v), {
      message: 'GitHub URL must start with https://github.com/',
    }),
  avatarUrl: z
    .string()
    .trim()
    .max(300)
    .refine(
      (v) =>
        !v ||
        v.startsWith('/src/assets/images/') ||
        /^https:\/\//.test(v),
      { message: 'Invalid avatar URL' }
    ),
});

function sanitizeUrl(url: string): string {
  const trimmed = url.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/src/assets/images/')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:') return trimmed;
  } catch {
    return '';
  }
  return '';
}

// Health & overview
app.get('/api/health', (_req, res) => {
  const db = getDb();
  const judge = getJudgeConfig();
  const geminiConfigured = Boolean(
    process.env.GEMINI_API_KEY?.trim() && process.env.GEMINI_API_KEY.trim() !== 'MY_GEMINI_API_KEY'
  );
  res.json({
    ok: true,
    serverTimeMs: Date.now(),
    judgeConfigured: judge.configured,
    judgeMessage: judge.error || null,
    geminiConfigured,
    adminClaimed: db.adminClaimed,
    requiresBootstrapPasscode: Boolean(process.env.ADMIN_BOOTSTRAP_PASSCODE?.trim()),
  });
});

app.get('/api/public/overview', (_req, res) => {
  const db = getDb();
  const nowMs = Date.now();
  const contests = db.contests.map((c) => withContestStatus(c, nowMs));
  const leaderboard = buildLeaderboard('global').slice(0, 6);
  const problems = db.problems.slice(0, 6).map(toPublicProblem);

  res.json({
    serverTimeMs: nowMs,
    stats: {
      totalProblems: db.problems.length,
      activeContests: contests.filter((c) => c.status === 'Live' || c.status === 'Registration Open').length,
      registeredDevelopers: db.users.length,
      totalSubmissions:
        db.submissions.length + db.problems.reduce((acc, p) => acc + p.totalSubmissions, 0),
    },
    contests,
    leaderboard,
    problems,
  });
});

// Authentication routes
app.post('/api/auth/register', authLimiter, (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid registration data.' });
    return;
  }

  const db = getDb();
  const emailLower = parsed.data.email.toLowerCase();
  if (db.users.some((u) => u.email.toLowerCase() === emailLower)) {
    res.status(409).json({ error: 'An account with this email already exists.' });
    return;
  }
  if (db.users.some((u) => u.username.toLowerCase() === parsed.data.username.toLowerCase())) {
    res.status(409).json({ error: 'This username is already taken.' });
    return;
  }

  const newUser = {
    id: `usr-${crypto.randomUUID()}`,
    fullName: parsed.data.fullName,
    username: parsed.data.username,
    email: emailLower,
    role: 'participant' as UserRole,
    avatarUrl: '',
    organization: parsed.data.organization || '',
    languages: ['python', 'cpp'] as ProgrammingLanguage[],
    skillLevel: parsed.data.skillLevel || 'Beginner',
    bio: '',
    githubUrl: '',
    createdAt: new Date().toISOString(),
    xp: 0,
    level: 'Rookie' as const,
    points: 0,
    streakDays: 0,
    activeDates: [],
    badges: [],
    isDemo: false,
    passwordHash: hashPassword(parsed.data.password),
  };

  db.users.push(newUser);
  createNotification(
    newUser.id,
    'achievement',
    'Welcome to CodeArena',
    'Your account is ready. Solve your first challenge to earn the First Accepted Submission badge.'
  );
  saveState();

  const token = signSessionToken(newUser.id, newUser.role);
  res.status(201).json({ token, user: toPublicUser(newUser) });
});

app.post('/api/auth/login', authLimiter, (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Valid email and password are required.' });
    return;
  }

  const db = getDb();
  const emailLower = parsed.data.email.toLowerCase();
  const user = db.users.find((u) => u.email.toLowerCase() === emailLower && !u.isDemo);
  if (!user || !user.passwordHash || !verifyPassword(parsed.data.password, user.passwordHash)) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }

  const token = signSessionToken(user.id, user.role);
  res.json({ token, user: toPublicUser(user) });
});

app.post('/api/auth/claim-admin', authLimiter, (req, res) => {
  const parsed = claimAdminSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid admin claim payload.' });
    return;
  }

  const db = getDb();
  const configuredPasscode = process.env.ADMIN_BOOTSTRAP_PASSCODE?.trim();

  if (configuredPasscode) {
    const provided = parsed.data.passcode?.trim() || '';
    const a = Buffer.from(provided);
    const b = Buffer.from(configuredPasscode);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      res.status(403).json({ error: 'Invalid administrator bootstrap passcode.' });
      return;
    }
  } else if (db.adminClaimed) {
    res.status(403).json({ error: 'Initial Administrator account has already been claimed.' });
    return;
  }

  const emailLower = parsed.data.email.toLowerCase();
  if (db.users.some((u) => u.email.toLowerCase() === emailLower)) {
    res.status(409).json({ error: 'Email is already registered.' });
    return;
  }
  if (db.users.some((u) => u.username.toLowerCase() === parsed.data.username.toLowerCase())) {
    res.status(409).json({ error: 'Username is already taken.' });
    return;
  }

  const adminUser = {
    id: `usr-${crypto.randomUUID()}`,
    fullName: parsed.data.fullName,
    username: parsed.data.username,
    email: emailLower,
    role: 'admin' as UserRole,
    avatarUrl: '',
    organization: 'CodeArena Administration',
    languages: ['cpp', 'python', 'javascript'] as ProgrammingLanguage[],
    skillLevel: 'Expert' as const,
    bio: 'Platform Administrator & Problem Curator.',
    githubUrl: '',
    createdAt: new Date().toISOString(),
    xp: 0,
    level: 'Rookie' as const,
    points: 0,
    streakDays: 0,
    activeDates: [],
    badges: [],
    isDemo: false,
    passwordHash: hashPassword(parsed.data.password),
  };

  db.users.push(adminUser);
  db.adminClaimed = true;
  saveState();

  const token = signSessionToken(adminUser.id, adminUser.role);
  res.status(201).json({ token, user: toPublicUser(adminUser) });
});

app.post('/api/auth/forgot-password', authLimiter, (req, res) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  if (!email) {
    res.status(400).json({ error: 'Email is required.' });
    return;
  }
  const db = getDb();
  const user = db.users.find((u) => u.email.toLowerCase() === email && !u.isDemo);
  if (!user) {
    // Avoid user enumeration while keeping local preview flow clear
    res.json({
      message: 'If an account matches that email, a reset token has been generated.',
      previewResetToken: null,
    });
    return;
  }

  const token = crypto.randomBytes(16).toString('hex');
  db.passwordResets = db.passwordResets.filter((r) => r.userId !== user.id && r.expiresAt > Date.now());
  db.passwordResets.push({
    token,
    userId: user.id,
    email: user.email,
    expiresAt: Date.now() + 15 * 60 * 1000,
  });
  saveState();

  res.json({
    message: 'Password reset token generated (valid for 15 minutes).',
    previewResetToken: process.env.NODE_ENV !== 'production' ? token : undefined,
  });
});

app.post('/api/auth/reset-password', authLimiter, (req, res) => {
  const token = typeof req.body?.token === 'string' ? req.body.token.trim() : '';
  const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
  if (!token || newPassword.length < 8) {
    res.status(400).json({ error: 'Valid reset token and password (min 8 chars) are required.' });
    return;
  }

  const db = getDb();
  const entry = db.passwordResets.find((r) => r.token === token && r.expiresAt > Date.now());
  if (!entry) {
    res.status(400).json({ error: 'Invalid or expired password reset token.' });
    return;
  }

  const user = db.users.find((u) => u.id === entry.userId);
  if (!user) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }

  user.passwordHash = hashPassword(newPassword);
  db.passwordResets = db.passwordResets.filter((r) => r.token !== token);
  saveState();

  res.json({ message: 'Password updated successfully. You may now sign in.' });
});

app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const user = db.users.find((u) => u.id === req.auth!.sub);
  if (!user) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }
  res.json({ user: toPublicUser(user) });
});

app.put('/api/auth/profile', requireAuth, (req: AuthenticatedRequest, res) => {
  const parsed = profileUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid profile fields.' });
    return;
  }

  const db = getDb();
  const user = db.users.find((u) => u.id === req.auth!.sub);
  if (!user) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }

  const usernameTaken = db.users.some(
    (u) => u.id !== user.id && u.username.toLowerCase() === parsed.data.username.toLowerCase()
  );
  if (usernameTaken) {
    res.status(409).json({ error: 'Username is already in use.' });
    return;
  }

  user.fullName = parsed.data.fullName;
  user.username = parsed.data.username;
  user.organization = parsed.data.organization;
  user.languages = parsed.data.languages;
  user.skillLevel = parsed.data.skillLevel;
  user.bio = parsed.data.bio;
  user.githubUrl = sanitizeUrl(parsed.data.githubUrl);
  user.avatarUrl = sanitizeUrl(parsed.data.avatarUrl);
  saveState();

  res.json({ user: toPublicUser(user) });
});

// Dashboard & Notifications
app.get('/api/dashboard', requireAuth, (req: AuthenticatedRequest, res) => {
  const dashboard = buildUserDashboard(req.auth!.sub);
  if (!dashboard) {
    res.status(404).json({ error: 'User dashboard not found.' });
    return;
  }
  res.json(dashboard);
});

app.get('/api/notifications', requireAuth, (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const list = db.notifications
    .filter((n) => n.userId === req.auth!.sub)
    .slice(0, 40);
  res.json({ notifications: list });
});

app.patch('/api/notifications/:id/read', requireAuth, (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const notif = db.notifications.find(
    (n) => n.id === req.params.id && n.userId === req.auth!.sub
  );
  if (!notif) {
    res.status(404).json({ error: 'Notification not found.' });
    return;
  }
  notif.read = true;
  saveState();
  res.json({ ok: true });
});

app.post('/api/notifications/read-all', requireAuth, (req: AuthenticatedRequest, res) => {
  const db = getDb();
  for (const n of db.notifications) {
    if (n.userId === req.auth!.sub) {
      n.read = true;
    }
  }
  saveState();
  res.json({ ok: true });
});

// Coding Problems
app.get('/api/problems', optionalAuth, (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
  const difficulty = typeof req.query.difficulty === 'string' ? req.query.difficulty : 'All';
  const topic = typeof req.query.topic === 'string' ? req.query.topic : 'All';
  const sort = typeof req.query.sort === 'string' ? req.query.sort : 'code';

  let list = db.problems.map(toPublicProblem);

  if (search) {
    list = list.filter(
      (p) =>
        p.title.toLowerCase().includes(search) ||
        p.code.toLowerCase().includes(search) ||
        p.topic.toLowerCase().includes(search)
    );
  }
  if (difficulty && difficulty !== 'All') {
    list = list.filter((p) => p.difficulty === difficulty);
  }
  if (topic && topic !== 'All') {
    list = list.filter((p) => p.topic === topic);
  }

  const diffOrder: Record<string, number> = {
    Beginner: 1,
    Easy: 2,
    Medium: 3,
    Hard: 4,
    Expert: 5,
  };

  if (sort === 'points_desc') {
    list.sort((a, b) => b.points - a.points);
  } else if (sort === 'points_asc') {
    list.sort((a, b) => a.points - b.points);
  } else if (sort === 'difficulty') {
    list.sort((a, b) => diffOrder[a.difficulty] - diffOrder[b.difficulty]);
  } else if (sort === 'acceptance') {
    list.sort((a, b) => {
      const rateA = a.totalSubmissions ? a.acceptedSubmissions / a.totalSubmissions : 0;
      const rateB = b.totalSubmissions ? b.acceptedSubmissions / b.totalSubmissions : 0;
      return rateB - rateA;
    });
  } else {
    list.sort((a, b) => a.code.localeCompare(b.code));
  }

  let solvedIds: string[] = [];
  if (req.auth) {
    solvedIds = Array.from(
      new Set(
        db.submissions
          .filter((s) => s.userId === req.auth!.sub && s.verdict === 'Accepted')
          .map((s) => s.problemId)
      )
    );
  }

  res.json({ problems: list, solvedIds });
});

app.get('/api/problems/:id', optionalAuth, (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const problem = db.problems.find((p) => p.id === req.params.id);
  if (!problem) {
    res.status(404).json({ error: 'Problem not found.' });
    return;
  }

  const mySubmissions = req.auth
    ? db.submissions
        .filter((s) => s.userId === req.auth!.sub && s.problemId === problem.id)
        .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
        .slice(0, 20)
    : [];

  res.json({ problem: toPublicProblem(problem), submissions: mySubmissions });
});

// Reports
app.post('/api/reports', requireAuth, (req: AuthenticatedRequest, res) => {
  const targetType = req.body?.targetType;
  const targetId = typeof req.body?.targetId === 'string' ? req.body.targetId.trim() : '';
  const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';
  if (!['problem', 'contest', 'user'].includes(targetType) || !targetId || reason.length < 5) {
    res.status(400).json({ error: 'Valid target and detailed reason (min 5 chars) are required.' });
    return;
  }
  const db = getDb();
  const user = db.users.find((u) => u.id === req.auth!.sub);
  if (!user) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }
  db.reports.unshift({
    id: `rep-${crypto.randomUUID()}`,
    userId: user.id,
    username: user.username,
    targetType,
    targetId,
    reason: reason.slice(0, 500),
    status: 'open',
    createdAt: new Date().toISOString(),
  });
  saveState();
  res.status(201).json({ ok: true });
});

// Sandboxed Code Execution (Run Code - visible sample tests or custom stdin)
app.post('/api/execute', executionLimiter, optionalAuth, async (req: AuthenticatedRequest, res) => {
  const parsed = executeSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid execution request.' });
    return;
  }

  const db = getDb();
  const problem = db.problems.find((p) => p.id === parsed.data.problemId);
  if (!problem) {
    res.status(404).json({ error: 'Problem not found.' });
    return;
  }
  if (!problem.supportedLanguages.includes(parsed.data.language)) {
    res.status(400).json({ error: `Language ${parsed.data.language} is not supported for this problem.` });
    return;
  }

  const cases =
    typeof parsed.data.customInput === 'string'
      ? [{ input: parsed.data.customInput, isHidden: false }]
      : problem.sampleTests.map((st) => ({
          input: st.input,
          expectedOutput: st.expectedOutput,
          isHidden: false,
        }));

  try {
    const result = await executeInSandbox({
      language: parsed.data.language,
      code: parsed.data.code,
      cases,
      timeLimitSec: problem.timeLimitSec,
      memoryLimitMb: problem.memoryLimitMb,
    });

    if (!result.configured) {
      res.status(503).json(result);
      return;
    }
    res.json(result);
  } catch (err) {
    res.status(502).json({
      configured: true,
      verdict: 'Internal Judge Error',
      setupMessage: err instanceof Error ? err.message : 'Failed to communicate with sandbox.',
      results: [],
      passedTests: 0,
      totalTests: cases.length,
      maxRuntimeMs: 0,
      maxMemoryKb: 0,
    });
  }
});

// Official Submission (Runs sample + hidden tests, enforces contest window, updates stats & leaderboard)
app.post('/api/submissions', executionLimiter, requireAuth, async (req: AuthenticatedRequest, res) => {
  const parsed = executeSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid submission.' });
    return;
  }

  const db = getDb();
  const user = db.users.find((u) => u.id === req.auth!.sub);
  const problem = db.problems.find((p) => p.id === parsed.data.problemId);
  if (!user || !problem) {
    res.status(404).json({ error: 'User or problem not found.' });
    return;
  }

  if (!problem.supportedLanguages.includes(parsed.data.language)) {
    res.status(400).json({ error: 'Language not allowed for this problem.' });
    return;
  }

  let contest: Contest | undefined;
  let activeTeam: Team | undefined;
  if (parsed.data.contestId) {
    contest = db.contests.find((c) => c.id === parsed.data.contestId);
    if (!contest) {
      res.status(404).json({ error: 'Contest not found.' });
      return;
    }
    if (!contest.problemIds.includes(problem.id)) {
      res.status(400).json({ error: 'Problem is not part of this contest.' });
      return;
    }
    const status = computeContestStatus(contest);
    if (status !== 'Live') {
      res.status(403).json({
        error: `Submissions rejected: contest status is currently "${status}" (outside active competition window).`,
      });
      return;
    }
    if (contest.isTeamContest) {
      activeTeam = db.teams.find(
        (t) => contest!.registeredTeamIds.includes(t.id) && t.memberIds.includes(user.id)
      );
      if (!activeTeam) {
        res.status(403).json({ error: 'Your team is not registered for this team contest.' });
        return;
      }
    } else if (!contest.registeredUserIds.includes(user.id)) {
      res.status(403).json({ error: 'Please register for this contest before submitting solutions.' });
      return;
    }
  }

  const allCases = [
    ...problem.sampleTests.map((st) => ({
      input: st.input,
      expectedOutput: st.expectedOutput,
      isHidden: false,
    })),
    ...problem.hiddenTests.map((ht) => ({
      input: ht.input,
      expectedOutput: ht.expectedOutput,
      isHidden: true,
    })),
  ];

  let sandboxRes;
  try {
    sandboxRes = await executeInSandbox({
      language: parsed.data.language,
      code: parsed.data.code,
      cases: allCases,
      timeLimitSec: problem.timeLimitSec,
      memoryLimitMb: problem.memoryLimitMb,
    });
  } catch (err) {
    res.status(502).json({
      configured: true,
      verdict: 'Internal Judge Error',
      setupMessage: err instanceof Error ? err.message : 'Execution service unavailable.',
    });
    return;
  }

  if (!sandboxRes.configured) {
    res.status(503).json(sandboxRes);
    return;
  }

  // Compute points based on contest scoring or problem base points
  let pointsForProblem = problem.points;
  if (contest) {
    if (problem.difficulty === 'Beginner' || problem.difficulty === 'Easy') {
      pointsForProblem = contest.scoring.easyPoints;
    } else if (problem.difficulty === 'Medium') {
      pointsForProblem = contest.scoring.mediumPoints;
    } else {
      pointsForProblem = contest.scoring.hardPoints;
    }
  }

  const alreadySolved = db.submissions.some(
    (s) => s.userId === user.id && s.problemId === problem.id && s.verdict === 'Accepted'
  );

  let pointsAwarded = 0;
  if (sandboxRes.verdict === 'Accepted') {
    pointsAwarded = pointsForProblem;
  } else if (contest?.scoring.partialScoring && sandboxRes.totalTests > 0 && sandboxRes.passedTests > 0) {
    pointsAwarded = Math.round((sandboxRes.passedTests / sandboxRes.totalTests) * pointsForProblem);
  }

  const submission: SubmissionRecord = {
    id: `sub-${crypto.randomUUID()}`,
    userId: user.id,
    username: user.username,
    problemId: problem.id,
    problemTitle: problem.title,
    contestId: contest?.id,
    teamId: activeTeam?.id,
    language: parsed.data.language,
    code: parsed.data.code,
    verdict: sandboxRes.verdict,
    passedTests: sandboxRes.passedTests,
    totalTests: sandboxRes.totalTests,
    runtimeMs: sandboxRes.maxRuntimeMs,
    memoryKb: sandboxRes.maxMemoryKb,
    pointsAwarded,
    createdAt: new Date().toISOString(),
  };

  db.submissions.unshift(submission);
  problem.totalSubmissions += 1;

  const todayStr = new Date().toISOString().slice(0, 10);
  if (!user.activeDates.includes(todayStr)) {
    user.activeDates.push(todayStr);
  }
  user.streakDays = computeStreakDays(user.activeDates);

  let newlyEarnedBadges: ReturnType<typeof awardBadgesForUser> = [];

  if (sandboxRes.verdict === 'Accepted') {
    problem.acceptedSubmissions += 1;
    if (!alreadySolved) {
      user.points += pointsForProblem;
      user.xp += Math.round(pointsForProblem * 1.5);
      user.level = computeLevel(user.xp).level;

      if (activeTeam) {
        activeTeam.totalPoints += pointsForProblem;
        activeTeam.problemsSolved += 1;
      }
    }

    const solvedSet = new Set(
      db.submissions
        .filter((s) => s.userId === user.id && s.verdict === 'Accepted')
        .map((s) => s.problemId)
    );
    const totalAccepted = db.submissions.filter(
      (s) => s.userId === user.id && s.verdict === 'Accepted'
    ).length;

    newlyEarnedBadges = awardBadgesForUser(user, solvedSet, totalAccepted);
  }

  const subNotif = createNotification(
    user.id,
    'submission',
    `${problem.code}: ${sandboxRes.verdict}`,
    `Passed ${sandboxRes.passedTests}/${sandboxRes.totalTests} test cases in ${sandboxRes.maxRuntimeMs}ms.`
  );

  for (const badge of newlyEarnedBadges) {
    const badgeNotif = createNotification(
      user.id,
      'achievement',
      `Badge Unlocked: ${badge.name}`,
      badge.description
    );
    broadcastWs('notification:new', badgeNotif);
  }

  saveState();

  broadcastWs('notification:new', subNotif);
  broadcastWs('leaderboard:update', {
    contestId: contest?.id || null,
    leaderboard: buildLeaderboard('global').slice(0, 20),
  });

  res.status(201).json({
    configured: true,
    submission,
    results: sandboxRes.results,
    newlyEarnedBadges,
  });
});

app.get('/api/submissions', requireAuth, (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const list = db.submissions
    .filter((s) => s.userId === req.auth!.sub)
    .slice(0, 50);
  res.json({ submissions: list });
});

// Contests
app.get('/api/contests', (_req, res) => {
  const db = getDb();
  const nowMs = Date.now();
  const contests = db.contests.map((c) => withContestStatus(c, nowMs));
  res.json({ contests, serverTimeMs: nowMs });
});

app.get('/api/contests/:id', (req, res) => {
  const db = getDb();
  const contest = db.contests.find((c) => c.id === req.params.id);
  if (!contest) {
    res.status(404).json({ error: 'Contest not found.' });
    return;
  }
  const nowMs = Date.now();
  const problems = contest.problemIds
    .map((pid) => db.problems.find((p) => p.id === pid))
    .filter((p): p is AdminProblem => Boolean(p))
    .map(toPublicProblem);

  const standings = buildLeaderboard('contest', contest.id);
  res.json({
    contest: withContestStatus(contest, nowMs),
    problems,
    standings,
    serverTimeMs: nowMs,
  });
});

app.post('/api/contests/:id/register', requireAuth, (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const contest = db.contests.find((c) => c.id === req.params.id);
  if (!contest) {
    res.status(404).json({ error: 'Contest not found.' });
    return;
  }

  const nowMs = Date.now();
  if (nowMs >= Date.parse(contest.endTime)) {
    res.status(400).json({ error: 'This contest has already ended.' });
    return;
  }
  if (nowMs > Date.parse(contest.registrationDeadline)) {
    res.status(400).json({ error: 'Registration deadline has passed.' });
    return;
  }

  const userId = req.auth!.sub;

  if (contest.isTeamContest) {
    const teamId = typeof req.body?.teamId === 'string' ? req.body.teamId : '';
    const team = db.teams.find((t) => t.id === teamId && t.memberIds.includes(userId));
    if (!team) {
      res.status(400).json({ error: 'Select a valid team you belong to for this team contest.' });
      return;
    }
    if (team.memberIds.length > contest.maxTeamSize) {
      res.status(400).json({
        error: `Team size (${team.memberIds.length}) exceeds contest limit of ${contest.maxTeamSize}.`,
      });
      return;
    }
    if (contest.registeredTeamIds.includes(team.id)) {
      res.status(409).json({ error: 'Your team is already registered for this contest.' });
      return;
    }
    // Prevent duplicate user across multiple teams in same contest
    const alreadyInContest = contest.registeredTeamIds.some((tid) => {
      const existingTeam = db.teams.find((t) => t.id === tid);
      return existingTeam?.memberIds.some((mid) => team.memberIds.includes(mid));
    });
    if (alreadyInContest) {
      res.status(409).json({ error: 'One or more team members are already registered under another team.' });
      return;
    }

    contest.registeredTeamIds.push(team.id);
    team.contestId = contest.id;
  } else {
    if (contest.registeredUserIds.includes(userId)) {
      res.status(409).json({ error: 'You are already registered for this contest.' });
      return;
    }
    if (contest.registeredUserIds.length >= contest.maxParticipants) {
      res.status(400).json({ error: 'Contest participant capacity reached.' });
      return;
    }
    contest.registeredUserIds.push(userId);
  }

  const notif = createNotification(
    userId,
    'contest',
    `Registered: ${contest.title}`,
    `You are confirmed for ${contest.title}. Review the contest rules and AI policy before starting.`
  );
  saveState();
  broadcastWs('notification:new', notif);
  broadcastWs('contest:update', withContestStatus(contest));

  res.json({ contest: withContestStatus(contest) });
});

// Leaderboard
app.get('/api/leaderboard', (req, res) => {
  const scopeRaw = typeof req.query.scope === 'string' ? req.query.scope : 'global';
  const scope = (['global', 'weekly', 'monthly', 'contest'].includes(scopeRaw)
    ? scopeRaw
    : 'global') as 'global' | 'weekly' | 'monthly' | 'contest';
  const contestId = typeof req.query.contestId === 'string' ? req.query.contestId : undefined;
  const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
  const org = typeof req.query.organization === 'string' ? req.query.organization.trim().toLowerCase() : '';

  let entries = buildLeaderboard(scope, contestId);
  if (search) {
    entries = entries.filter(
      (e) =>
        e.username.toLowerCase().includes(search) ||
        e.fullName.toLowerCase().includes(search) ||
        e.organization.toLowerCase().includes(search)
    );
  }
  if (org) {
    entries = entries.filter((e) => e.organization.toLowerCase().includes(org));
  }

  res.json({ entries });
});

// Teams
app.get('/api/teams', optionalAuth, (_req, res) => {
  const db = getDb();
  const hydrated = db.teams.map((t) => ({
    ...t,
    members: t.memberIds
      .map((mid) => db.users.find((u) => u.id === mid))
      .filter((u): u is NonNullable<typeof u> => Boolean(u))
      .map((u) => ({
        id: u.id,
        username: u.username,
        fullName: u.fullName,
        points: u.points,
      })),
  }));
  res.json({ teams: hydrated });
});

app.post('/api/teams', requireAuth, (req: AuthenticatedRequest, res) => {
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  if (name.length < 2 || name.length > 40) {
    res.status(400).json({ error: 'Team name must be between 2 and 40 characters.' });
    return;
  }

  const db = getDb();
  if (db.teams.some((t) => t.name.toLowerCase() === name.toLowerCase())) {
    res.status(409).json({ error: 'A team with this name already exists.' });
    return;
  }

  const code = `${name.replace(/[^a-zA-Z0-9]/g, '').slice(0, 4).toUpperCase() || 'TEAM'}-${crypto
    .randomBytes(2)
    .toString('hex')
    .toUpperCase()}`;

  const team: Team = {
    id: `team-${crypto.randomUUID()}`,
    name,
    inviteCode: code,
    captainId: req.auth!.sub,
    memberIds: [req.auth!.sub],
    totalPoints: 0,
    problemsSolved: 0,
    createdAt: new Date().toISOString(),
  };

  db.teams.unshift(team);
  saveState();
  broadcastWs('team:update', team);

  res.status(201).json({ team });
});

app.post('/api/teams/join', requireAuth, (req: AuthenticatedRequest, res) => {
  const inviteCode =
    typeof req.body?.inviteCode === 'string' ? req.body.inviteCode.trim().toUpperCase() : '';
  if (!inviteCode) {
    res.status(400).json({ error: 'Invite code is required.' });
    return;
  }

  const db = getDb();
  const team = db.teams.find((t) => t.inviteCode.toUpperCase() === inviteCode);
  if (!team) {
    res.status(404).json({ error: 'No team found with that invite code.' });
    return;
  }
  if (team.memberIds.includes(req.auth!.sub)) {
    res.status(409).json({ error: 'You are already a member of this team.' });
    return;
  }

  // Check if team is locked in an active live contest
  const activeContests = db.contests.filter(
    (c) => c.registeredTeamIds.includes(team.id) && computeContestStatus(c) === 'Live'
  );
  if (activeContests.length > 0) {
    res.status(403).json({
      error: 'Team roster changes are locked while participating in a live competition.',
    });
    return;
  }

  // Enforce max team size for registered upcoming contests or default max 5
  const registeredContests = db.contests.filter((c) => c.registeredTeamIds.includes(team.id));
  const maxAllowed = registeredContests.reduce(
    (min, c) => Math.min(min, c.maxTeamSize),
    5
  );
  if (team.memberIds.length >= maxAllowed) {
    res.status(400).json({ error: `Team has reached its maximum size of ${maxAllowed} members.` });
    return;
  }

  team.memberIds.push(req.auth!.sub);
  const notif = createNotification(
    team.captainId,
    'team',
    `New Member Joined ${team.name}`,
    `A teammate joined your squad using invite code ${team.inviteCode}.`
  );
  saveState();
  broadcastWs('notification:new', notif);
  broadcastWs('team:update', team);

  res.json({ team });
});

app.post('/api/teams/:id/leave', requireAuth, (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const team = db.teams.find((t) => t.id === req.params.id);
  if (!team || !team.memberIds.includes(req.auth!.sub)) {
    res.status(404).json({ error: 'Team membership not found.' });
    return;
  }

  const liveContest = db.contests.some(
    (c) => c.registeredTeamIds.includes(team.id) && computeContestStatus(c) === 'Live'
  );
  if (liveContest) {
    res.status(403).json({ error: 'Cannot leave a team during a live competition.' });
    return;
  }

  team.memberIds = team.memberIds.filter((id) => id !== req.auth!.sub);
  if (team.memberIds.length === 0) {
    db.teams = db.teams.filter((t) => t.id !== team.id);
  } else if (team.captainId === req.auth!.sub) {
    team.captainId = team.memberIds[0];
  }
  saveState();
  res.json({ ok: true });
});

// AI Mentor & Personalized Learning Roadmap
app.post('/api/ai/mentor', aiLimiter, optionalAuth, async (req: AuthenticatedRequest, res) => {
  const mode = req.body?.mode || 'chat';
  const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
  const code = typeof req.body?.code === 'string' ? req.body.code : undefined;
  const language = req.body?.language as ProgrammingLanguage | undefined;
  const problemId = typeof req.body?.problemId === 'string' ? req.body.problemId : undefined;
  const contestId = typeof req.body?.contestId === 'string' ? req.body.contestId : undefined;
  const history = Array.isArray(req.body?.history) ? req.body.history : [];

  if (!message) {
    res.status(400).json({ error: 'Please enter a prompt or question for CodeArena AI Mentor.' });
    return;
  }

  const db = getDb();
  const problem = problemId ? db.problems.find((p) => p.id === problemId) : undefined;

  // Enforce contest AI policy if contestId is supplied OR if user is actively competing in a live contest with this problem
  let aiPolicy: 'disabled' | 'hints_only' | 'full' = 'full';
  if (contestId) {
    const contest = db.contests.find((c) => c.id === contestId);
    if (contest && computeContestStatus(contest) === 'Live') {
      aiPolicy = contest.aiPolicy;
    }
  } else if (req.auth && problem) {
    const liveUserContest = db.contests.find(
      (c) =>
        computeContestStatus(c) === 'Live' &&
        c.problemIds.includes(problem.id) &&
        (c.registeredUserIds.includes(req.auth!.sub) ||
          db.teams.some((t) => c.registeredTeamIds.includes(t.id) && t.memberIds.includes(req.auth!.sub)))
    );
    if (liveUserContest) {
      aiPolicy = liveUserContest.aiPolicy;
    }
  }

  try {
    const reply = await runAiMentor({
      mode,
      message,
      code,
      language,
      problem: problem ? toPublicProblem(problem) : undefined,
      aiPolicy,
      history,
    });
    res.json({ reply, aiPolicy });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'AI Mentor request failed.';
    const statusCode = msg.includes('disabled during this live contest') ? 403 : 500;
    res.status(statusCode).json({ error: msg, aiPolicy });
  }
});

app.get('/api/roadmap', requireAuth, (req: AuthenticatedRequest, res) => {
  const db = getDb();
  res.json({ roadmap: db.roadmaps[req.auth!.sub] || null });
});

app.post('/api/roadmap/generate', aiLimiter, requireAuth, async (req: AuthenticatedRequest, res) => {
  const goal = typeof req.body?.goal === 'string' ? req.body.goal.trim() : 'Master Algorithms & Contests';
  const weeklyGoalHours = Math.max(1, Math.min(40, Number(req.body?.weeklyGoalHours) || 6));
  const preferredLanguage = (['c', 'cpp', 'java', 'python', 'javascript'].includes(req.body?.preferredLanguage)
    ? req.body.preferredLanguage
    : 'python') as ProgrammingLanguage;

  const db = getDb();
  const user = db.users.find((u) => u.id === req.auth!.sub);
  if (!user) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }

  const dashboard = buildUserDashboard(user.id);
  const solvedTopics = (dashboard?.skillAnalysis ?? [])
    .filter((s) => s.solved > 0)
    .map((s) => s.topic);
  const weakTopics = (dashboard?.skillAnalysis ?? [])
    .filter((s) => s.mastery < 50)
    .map((s) => s.topic);

  try {
    const roadmap = await generatePersonalizedRoadmap({
      skillLevel: user.skillLevel,
      preferredLanguage,
      goal: goal.slice(0, 160),
      weeklyGoalHours,
      solvedTopics,
      weakTopics,
      availableProblems: db.problems.map(toPublicProblem),
    });
    db.roadmaps[user.id] = roadmap;
    saveState();
    res.json({ roadmap });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to generate personalized roadmap.',
    });
  }
});

app.patch('/api/roadmap/topics/:topicId', requireAuth, (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const roadmap = db.roadmaps[req.auth!.sub];
  if (!roadmap) {
    res.status(404).json({ error: 'No roadmap found.' });
    return;
  }
  const topic = roadmap.topics.find((t) => t.id === req.params.topicId);
  if (!topic) {
    res.status(404).json({ error: 'Roadmap topic not found.' });
    return;
  }
  topic.completed = Boolean(req.body?.completed);
  saveState();
  res.json({ roadmap });
});

// Admin & Organizer Routes (Backend RBAC Enforced)
app.get('/api/admin/overview', requireAuth, requireRole('organizer', 'admin'), (_req, res) => {
  const db = getDb();
  const realUsers = db.users.filter((u) => !u.isDemo);
  res.json({
    metrics: {
      totalUsers: realUsers.length,
      totalProblems: db.problems.length,
      totalContests: db.contests.length,
      totalSubmissions: db.submissions.length,
      acceptedSubmissions: db.submissions.filter((s) => s.verdict === 'Accepted').length,
      openReports: db.reports.filter((r) => r.status === 'open').length,
    },
    problems: db.problems,
    contests: db.contests.map((c) => withContestStatus(c)),
  });
});

app.get('/api/admin/users', requireAuth, requireRole('admin'), (_req, res) => {
  const db = getDb();
  res.json({
    users: db.users.filter((u) => !u.isDemo).map(toPublicUser),
  });
});

app.patch('/api/admin/users/:id/role', requireAuth, requireRole('admin'), (req: AuthenticatedRequest, res) => {
  const nextRole = req.body?.role;
  if (!['participant', 'organizer', 'admin'].includes(nextRole)) {
    res.status(400).json({ error: 'Invalid role.' });
    return;
  }
  const db = getDb();
  const target = db.users.find((u) => u.id === req.params.id && !u.isDemo);
  if (!target) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }
  if (target.id === req.auth!.sub && nextRole !== 'admin') {
    res.status(400).json({ error: 'You cannot demote your own administrator account.' });
    return;
  }
  target.role = nextRole;
  saveState();
  res.json({ user: toPublicUser(target) });
});

app.post('/api/admin/problems', requireAuth, requireRole('organizer', 'admin'), (req: AuthenticatedRequest, res) => {
  const body = req.body;
  if (!body?.title || !body?.statement || !Array.isArray(body?.sampleTests) || body.sampleTests.length === 0) {
    res.status(400).json({ error: 'Title, statement, and at least one sample test are required.' });
    return;
  }

  const db = getDb();
  const id = `prob-${crypto.randomBytes(4).toString('hex')}`;
  const defaultStarter = {
    c: '#include <stdio.h>\nint main() {\n    return 0;\n}\n',
    cpp: '#include <iostream>\nusing namespace std;\nint main() {\n    return 0;\n}\n',
    java: 'import java.util.*;\npublic class Main {\n    public static void main(String[] args) {}\n}\n',
    python: 'import sys\n# Write solution\n',
    javascript: "'use strict';\nconst fs = require('fs');\n",
  };

  const problem: AdminProblem = {
    id,
    code: String(body.code || `CA-${100 + db.problems.length + 1}`).slice(0, 20),
    title: String(body.title).trim().slice(0, 120),
    difficulty: body.difficulty || 'Medium',
    topic: body.topic || 'Algorithms',
    statement: String(body.statement).trim(),
    inputFormat: String(body.inputFormat || 'Standard input').trim(),
    outputFormat: String(body.outputFormat || 'Standard output').trim(),
    constraints: Array.isArray(body.constraints) ? body.constraints.map(String) : ['Standard limits'],
    sampleTests: body.sampleTests.map((st: { input?: string; expectedOutput?: string; explanation?: string }, i: number) => ({
      id: `st-${i + 1}`,
      input: String(st.input ?? ''),
      expectedOutput: String(st.expectedOutput ?? ''),
      explanation: st.explanation ? String(st.explanation) : undefined,
    })),
    hiddenTests: Array.isArray(body.hiddenTests)
      ? body.hiddenTests.map((ht: { input?: string; expectedOutput?: string }, i: number) => ({
          id: `ht-${i + 1}`,
          input: String(ht.input ?? ''),
          expectedOutput: String(ht.expectedOutput ?? ''),
        }))
      : [],
    supportedLanguages: ['c', 'cpp', 'java', 'python', 'javascript'],
    timeLimitSec: Math.min(10, Math.max(1, Number(body.timeLimitSec) || 2)),
    memoryLimitMb: Math.min(512, Math.max(64, Number(body.memoryLimitMb) || 256)),
    points: Math.min(1000, Math.max(50, Number(body.points) || 200)),
    starterCode: defaultStarter,
    totalSubmissions: 0,
    acceptedSubmissions: 0,
    createdBy: req.auth!.sub,
    createdAt: new Date().toISOString(),
  };

  db.problems.push(problem);
  saveState();
  res.status(201).json({ problem });
});

app.put('/api/admin/problems/:id', requireAuth, requireRole('organizer', 'admin'), (req, res) => {
  const db = getDb();
  const problem = db.problems.find((p) => p.id === req.params.id);
  if (!problem) {
    res.status(404).json({ error: 'Problem not found.' });
    return;
  }
  const body = req.body;
  if (typeof body.title === 'string' && body.title.trim()) problem.title = body.title.trim();
  if (typeof body.statement === 'string' && body.statement.trim()) problem.statement = body.statement.trim();
  if (typeof body.difficulty === 'string') problem.difficulty = body.difficulty;
  if (typeof body.topic === 'string') problem.topic = body.topic;
  if (typeof body.points === 'number') problem.points = Math.min(1000, Math.max(50, body.points));
  if (Array.isArray(body.hiddenTests)) {
    problem.hiddenTests = body.hiddenTests.map((ht: { input?: string; expectedOutput?: string }, i: number) => ({
      id: `ht-${i + 1}`,
      input: String(ht.input ?? ''),
      expectedOutput: String(ht.expectedOutput ?? ''),
    }));
  }
  saveState();
  res.json({ problem });
});

app.delete('/api/admin/problems/:id', requireAuth, requireRole('admin'), (req, res) => {
  const db = getDb();
  const exists = db.problems.some((p) => p.id === req.params.id);
  if (!exists) {
    res.status(404).json({ error: 'Problem not found.' });
    return;
  }
  db.problems = db.problems.filter((p) => p.id !== req.params.id);
  saveState();
  res.json({ ok: true });
});

app.post('/api/admin/contests', requireAuth, requireRole('organizer', 'admin'), (req: AuthenticatedRequest, res) => {
  const body = req.body;
  if (!body?.title || !body?.startTime || !body?.endTime || !Array.isArray(body?.problemIds)) {
    res.status(400).json({ error: 'Title, startTime, endTime, and problemIds are required.' });
    return;
  }
  const db = getDb();
  const organizer = db.users.find((u) => u.id === req.auth!.sub);

  const contest: Contest = {
    id: `contest-${crypto.randomBytes(4).toString('hex')}`,
    title: String(body.title).trim().slice(0, 120),
    description: String(body.description || '').trim().slice(0, 600),
    organizerId: req.auth!.sub,
    organizerName: organizer?.fullName || 'Contest Organizer',
    type: body.type || 'Individual',
    startTime: new Date(body.startTime).toISOString(),
    endTime: new Date(body.endTime).toISOString(),
    registrationDeadline: new Date(body.registrationDeadline || body.endTime).toISOString(),
    maxParticipants: Math.max(10, Math.min(10000, Number(body.maxParticipants) || 500)),
    problemIds: body.problemIds.filter((pid: string) => db.problems.some((p) => p.id === pid)),
    rules: Array.isArray(body.rules) ? body.rules.map(String) : ['Standard CodeArena contest rules apply.'],
    aiPolicy: ['disabled', 'hints_only', 'full'].includes(body.aiPolicy) ? body.aiPolicy : 'hints_only',
    scoring: {
      easyPoints: Number(body.scoring?.easyPoints) || 100,
      mediumPoints: Number(body.scoring?.mediumPoints) || 200,
      hardPoints: Number(body.scoring?.hardPoints) || 300,
      wrongSubmissionPenaltyMinutes: Number(body.scoring?.wrongSubmissionPenaltyMinutes) || 10,
      partialScoring: Boolean(body.scoring?.partialScoring),
    },
    isTeamContest: Boolean(body.isTeamContest),
    maxTeamSize: Boolean(body.isTeamContest) ? Math.max(2, Math.min(6, Number(body.maxTeamSize) || 3)) : 1,
    registeredUserIds: [],
    registeredTeamIds: [],
    resultsPublished: false,
  };

  db.contests.unshift(contest);
  saveState();
  broadcastWs('contest:update', withContestStatus(contest));
  res.status(201).json({ contest: withContestStatus(contest) });
});

app.post('/api/admin/contests/:id/publish', requireAuth, requireRole('organizer', 'admin'), (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const contest = db.contests.find((c) => c.id === req.params.id);
  if (!contest) {
    res.status(404).json({ error: 'Contest not found.' });
    return;
  }
  if (req.auth!.role === 'organizer' && contest.organizerId !== req.auth!.sub) {
    res.status(403).json({ error: 'Organizers can only publish results for contests they created.' });
    return;
  }
  contest.resultsPublished = true;
  for (const uid of contest.registeredUserIds) {
    if (!uid.startsWith('demo-')) {
      const notif = createNotification(
        uid,
        'contest',
        `Results Published: ${contest.title}`,
        'Final contest standings have been verified and published.'
      );
      broadcastWs('notification:new', notif);
    }
  }
  saveState();
  broadcastWs('contest:update', withContestStatus(contest));
  res.json({ contest: withContestStatus(contest) });
});

app.get('/api/admin/submissions', requireAuth, requireRole('organizer', 'admin'), (_req, res) => {
  const db = getDb();
  res.json({ submissions: db.submissions.slice(0, 100) });
});

app.get('/api/admin/reports', requireAuth, requireRole('admin'), (_req, res) => {
  const db = getDb();
  res.json({ reports: db.reports });
});

app.patch('/api/admin/reports/:id', requireAuth, requireRole('admin'), (req, res) => {
  const db = getDb();
  const report = db.reports.find((r) => r.id === req.params.id);
  if (!report) {
    res.status(404).json({ error: 'Report not found.' });
    return;
  }
  report.status = req.body?.status === 'resolved' ? 'resolved' : 'open';
  saveState();
  res.json({ report });
});

// Vite / Static serving
async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`CodeArena server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
