export type UserRole = 'participant' | 'organizer' | 'admin';

export type SkillLevel = 'Beginner' | 'Intermediate' | 'Advanced' | 'Expert';

export type ProgrammingLanguage = 'c' | 'cpp' | 'java' | 'python' | 'javascript';

export type DifficultyTier = 'Beginner' | 'Easy' | 'Medium' | 'Hard' | 'Expert';

export type ProblemTopic =
  | 'Basic Programming'
  | 'Variables and Data Types'
  | 'Conditional Statements'
  | 'Loops'
  | 'Functions'
  | 'Arrays'
  | 'Strings'
  | 'Pointers'
  | 'Recursion'
  | 'Sorting'
  | 'Searching'
  | 'Linked Lists'
  | 'Stacks and Queues'
  | 'Trees'
  | 'Graphs'
  | 'Dynamic Programming'
  | 'Mathematics'
  | 'Algorithms';

export type Verdict =
  | 'Accepted'
  | 'Wrong Answer'
  | 'Compilation Error'
  | 'Runtime Error'
  | 'Time Limit Exceeded'
  | 'Memory Limit Exceeded'
  | 'Internal Judge Error'
  | 'Judge Not Configured';

export type ContestType =
  | 'Individual'
  | 'Team'
  | 'Beginner Challenge'
  | 'Weekly Competition'
  | 'College Competition'
  | 'Themed Contest';

export type ContestStatus = 'Upcoming' | 'Registration Open' | 'Live' | 'Completed';

export type AiPolicy = 'disabled' | 'hints_only' | 'full';

export type UserLevel =
  | 'Rookie'
  | 'Explorer'
  | 'Coder'
  | 'Problem Solver'
  | 'Expert'
  | 'Master';

export interface Badge {
  id: string;
  name: string;
  description: string;
  earnedAt: string;
}

export interface PublicUser {
  id: string;
  fullName: string;
  username: string;
  email: string;
  role: UserRole;
  avatarUrl: string;
  organization: string;
  languages: ProgrammingLanguage[];
  skillLevel: SkillLevel;
  bio: string;
  githubUrl: string;
  createdAt: string;
  xp: number;
  level: UserLevel;
  points: number;
  streakDays: number;
  activeDates: string[];
  badges: Badge[];
  isDemo?: boolean;
}

export interface SampleTestCase {
  id: string;
  input: string;
  expectedOutput: string;
  explanation?: string;
}

export interface HiddenTestCase {
  id: string;
  input: string;
  expectedOutput: string;
}

export interface PublicProblem {
  id: string;
  code: string;
  title: string;
  difficulty: DifficultyTier;
  topic: ProblemTopic;
  statement: string;
  inputFormat: string;
  outputFormat: string;
  constraints: string[];
  sampleTests: SampleTestCase[];
  supportedLanguages: ProgrammingLanguage[];
  timeLimitSec: number;
  memoryLimitMb: number;
  points: number;
  starterCode: Record<ProgrammingLanguage, string>;
  totalSubmissions: number;
  acceptedSubmissions: number;
}

export interface AdminProblem extends PublicProblem {
  hiddenTests: HiddenTestCase[];
  createdBy: string;
  createdAt: string;
}

export interface TestCaseResult {
  testNumber: number;
  passed: boolean;
  isHidden: boolean;
  status: string;
  runtimeMs?: number;
  memoryKb?: number;
  actualOutput?: string;
  expectedOutput?: string;
  input?: string;
  stderr?: string;
  compileOutput?: string;
}

export interface SubmissionRecord {
  id: string;
  userId: string;
  username: string;
  problemId: string;
  problemTitle: string;
  contestId?: string;
  teamId?: string;
  language: ProgrammingLanguage;
  code: string;
  verdict: Verdict;
  passedTests: number;
  totalTests: number;
  runtimeMs: number;
  memoryKb: number;
  pointsAwarded: number;
  createdAt: string;
}

export interface ContestScoringConfig {
  easyPoints: number;
  mediumPoints: number;
  hardPoints: number;
  wrongSubmissionPenaltyMinutes: number;
  partialScoring: boolean;
}

export interface Contest {
  id: string;
  title: string;
  description: string;
  organizerId: string;
  organizerName: string;
  type: ContestType;
  startTime: string;
  endTime: string;
  registrationDeadline: string;
  maxParticipants: number;
  problemIds: string[];
  rules: string[];
  aiPolicy: AiPolicy;
  scoring: ContestScoringConfig;
  isTeamContest: boolean;
  maxTeamSize: number;
  registeredUserIds: string[];
  registeredTeamIds: string[];
  resultsPublished: boolean;
  status?: ContestStatus;
}

export interface Team {
  id: string;
  name: string;
  inviteCode: string;
  captainId: string;
  memberIds: string[];
  members?: Array<{ id: string; username: string; fullName: string; points: number }>;
  contestId?: string;
  totalPoints: number;
  problemsSolved: number;
  createdAt: string;
}

export interface NotificationItem {
  id: string;
  userId: string;
  type: 'contest' | 'submission' | 'achievement' | 'leaderboard' | 'team';
  title: string;
  message: string;
  read: boolean;
  createdAt: string;
}

export interface LeaderboardEntry {
  rank: number;
  userId: string;
  username: string;
  fullName: string;
  avatarUrl: string;
  organization: string;
  problemsSolved: number;
  points: number;
  accuracy: number;
  totalScore: number;
  level: UserLevel;
  rankDelta: number;
  isDemo?: boolean;
}

export interface RoadmapTopic {
  id: string;
  title: string;
  category: ProblemTopic;
  difficulty: DifficultyTier;
  description: string;
  recommendedProblemIds: string[];
  estimatedHours: number;
  completed: boolean;
}

export interface LearningRoadmap {
  goal: string;
  skillLevel: SkillLevel;
  preferredLanguage: ProgrammingLanguage;
  weeklyGoalHours: number;
  summary: string;
  dailyChallengeProblemId: string;
  topics: RoadmapTopic[];
  generatedAt: string;
}

export interface DashboardData {
  stats: {
    problemsSolved: number;
    totalSubmissions: number;
    acceptedSubmissions: number;
    streakDays: number;
    contestsParticipated: number;
    globalRank: number | null;
    totalPoints: number;
    xp: number;
    level: UserLevel;
    nextLevelXp: number;
  };
  continueSolving: PublicProblem[];
  recommendedProblems: PublicProblem[];
  upcomingContests: Contest[];
  recentActivity: SubmissionRecord[];
  skillAnalysis: Array<{
    topic: string;
    solved: number;
    attempted: number;
    mastery: number;
  }>;
  solvedProblemIds: string[];
}
