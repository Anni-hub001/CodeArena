import net from 'node:net';
import type { ProgrammingLanguage, TestCaseResult, Verdict } from '../src/types.ts';

const JUDGE0_LANGUAGE_IDS: Record<ProgrammingLanguage, number> = {
  c: 50, // C (GCC 9.2.0)
  cpp: 54, // C++ (GCC 9.2.0)
  java: 62, // Java (OpenJDK 13.0.1)
  python: 71, // Python (3.8.1)
  javascript: 63, // JavaScript (Node.js 12.14.0)
};

export interface SandboxExecutionCase {
  input: string;
  expectedOutput?: string;
  isHidden: boolean;
}

export interface SandboxExecutionResponse {
  configured: boolean;
  verdict: Verdict;
  results: TestCaseResult[];
  passedTests: number;
  totalTests: number;
  maxRuntimeMs: number;
  maxMemoryKb: number;
  setupMessage?: string;
}

function isBlockedHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (lower === 'localhost' || lower === '127.0.0.1' || lower === '::1' || lower === '0.0.0.0') {
    return true;
  }
  if (lower === '169.254.169.254' || lower.endsWith('.internal')) {
    return true;
  }
  if (net.isIPv4(lower)) {
    const parts = lower.split('.').map(Number);
    if (parts[0] === 10) return true;
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
    if (parts[0] === 192 && parts[1] === 168) return true;
    if (parts[0] === 169 && parts[1] === 254) return true;
  }
  return false;
}

export function getJudgeConfig(): {
  configured: boolean;
  baseUrl?: string;
  headers: Record<string, string>;
  error?: string;
} {
  const rawUrl = process.env.JUDGE0_API_URL?.trim();
  if (!rawUrl) {
    return {
      configured: false,
      headers: {},
      error:
        'Sandboxed code execution provider (Judge0) is not configured. Set JUDGE0_API_URL (and optionally JUDGE0_API_KEY and JUDGE0_API_HOST for RapidAPI) in your environment Secrets panel to run and judge code.',
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return {
      configured: false,
      headers: {},
      error: 'JUDGE0_API_URL is not a valid URL.',
    };
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { configured: false, headers: {}, error: 'JUDGE0_API_URL must use http or https.' };
  }
  if (isBlockedHost(parsed.hostname)) {
    return {
      configured: false,
      headers: {},
      error: 'JUDGE0_API_URL cannot point to loopback or private network addresses.',
    };
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  const apiKey = process.env.JUDGE0_API_KEY?.trim();
  const apiHost = process.env.JUDGE0_API_HOST?.trim();
  if (apiKey) {
    headers['X-RapidAPI-Key'] = apiKey;
    headers['X-Auth-Token'] = apiKey;
  }
  if (apiHost) {
    headers['X-RapidAPI-Host'] = apiHost;
  }

  return {
    configured: true,
    baseUrl: parsed.toString().replace(/\/+$/, ''),
    headers,
  };
}

function normalizeOutput(val: string | null | undefined): string {
  if (!val) return '';
  return val
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => line.trimEnd())
    .join('\n')
    .trim();
}

function decodeBase64(b64: string | null | undefined): string {
  if (!b64) return '';
  try {
    return Buffer.from(b64, 'base64').toString('utf8');
  } catch {
    return '';
  }
}

interface Judge0SubmissionResult {
  stdout?: string | null;
  stderr?: string | null;
  compile_output?: string | null;
  time?: string | null;
  memory?: number | null;
  status?: { id: number; description: string };
}

function mapJudgeStatusToVerdict(statusId: number | undefined, matched: boolean): Verdict {
  if (statusId === 6) return 'Compilation Error';
  if (statusId === 5) return 'Time Limit Exceeded';
  if (statusId && statusId >= 7 && statusId <= 12) return 'Runtime Error';
  if (statusId === 13 || statusId === 14) return 'Internal Judge Error';
  if (statusId === 3) return matched ? 'Accepted' : 'Wrong Answer';
  if (statusId === 4) return 'Wrong Answer';
  return 'Internal Judge Error';
}

export async function executeInSandbox(params: {
  language: ProgrammingLanguage;
  code: string;
  cases: SandboxExecutionCase[];
  timeLimitSec: number;
  memoryLimitMb: number;
}): Promise<SandboxExecutionResponse> {
  const cfg = getJudgeConfig();
  if (!cfg.configured || !cfg.baseUrl) {
    return {
      configured: false,
      verdict: 'Judge Not Configured',
      results: [],
      passedTests: 0,
      totalTests: params.cases.length,
      maxRuntimeMs: 0,
      maxMemoryKb: 0,
      setupMessage: cfg.error,
    };
  }

  const languageId = JUDGE0_LANGUAGE_IDS[params.language];
  const cpuTimeLimit = Math.min(Math.max(params.timeLimitSec, 1), 10);
  const memoryLimitKb = Math.min(Math.max(params.memoryLimitMb * 1024, 32768), 512000);

  const results: TestCaseResult[] = [];
  let overallVerdict: Verdict = 'Accepted';
  let passedTests = 0;
  let maxRuntimeMs = 0;
  let maxMemoryKb = 0;

  for (let i = 0; i < params.cases.length; i++) {
    const testCase = params.cases[i];
    const body = {
      source_code: Buffer.from(params.code, 'utf8').toString('base64'),
      language_id: languageId,
      stdin: Buffer.from(testCase.input, 'utf8').toString('base64'),
      cpu_time_limit: cpuTimeLimit,
      memory_limit: memoryLimitKb,
    };

    const response = await fetch(
      `${cfg.baseUrl}/submissions?base64_encoded=true&wait=true`,
      {
        method: 'POST',
        headers: cfg.headers,
        body: JSON.stringify(body),
      }
    );

    if (!response.ok) {
      const errText = await response.text().catch(() => '');
      return {
        configured: true,
        verdict: 'Internal Judge Error',
        results,
        passedTests,
        totalTests: params.cases.length,
        maxRuntimeMs,
        maxMemoryKb,
        setupMessage: `Judge service returned HTTP ${response.status}: ${errText.slice(0, 200)}`,
      };
    }

    const data = (await response.json()) as Judge0SubmissionResult;
    const stdout = decodeBase64(data.stdout);
    const stderr = decodeBase64(data.stderr);
    const compileOutput = decodeBase64(data.compile_output);

    const runtimeMs = data.time ? Math.round(parseFloat(data.time) * 1000) : 0;
    const memoryKb = typeof data.memory === 'number' ? data.memory : 0;
    maxRuntimeMs = Math.max(maxRuntimeMs, runtimeMs);
    maxMemoryKb = Math.max(maxMemoryKb, memoryKb);

    const hasExpected = typeof testCase.expectedOutput === 'string';
    const matched = hasExpected
      ? normalizeOutput(stdout) === normalizeOutput(testCase.expectedOutput)
      : data.status?.id === 3;

    const caseVerdict = mapJudgeStatusToVerdict(data.status?.id, matched);
    const passed = caseVerdict === 'Accepted';
    if (passed) {
      passedTests++;
    } else if (overallVerdict === 'Accepted') {
      overallVerdict = caseVerdict;
    }

    // Never expose hidden test inputs or expected outputs to participants
    results.push({
      testNumber: i + 1,
      passed,
      isHidden: testCase.isHidden,
      status: caseVerdict,
      runtimeMs,
      memoryKb,
      actualOutput: testCase.isHidden ? undefined : stdout,
      expectedOutput: testCase.isHidden ? undefined : testCase.expectedOutput,
      input: testCase.isHidden ? undefined : testCase.input,
      stderr: stderr || undefined,
      compileOutput: compileOutput || undefined,
    });

    // Stop early on compilation error to save sandbox quota
    if (caseVerdict === 'Compilation Error') {
      break;
    }
  }

  return {
    configured: true,
    verdict: overallVerdict,
    results,
    passedTests,
    totalTests: params.cases.length,
    maxRuntimeMs,
    maxMemoryKb,
  };
}
