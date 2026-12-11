import { GoogleGenAI, Type } from '@google/genai';
import type {
  AiPolicy,
  LearningRoadmap,
  ProblemTopic,
  ProgrammingLanguage,
  PublicProblem,
  SkillLevel,
} from '../src/types.ts';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'GEMINI_API_KEY is not configured. Please add your Gemini API key in Settings > Secrets.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export async function runAiMentor(params: {
  mode:
    | 'explain'
    | 'debug'
    | 'hint'
    | 'algorithm'
    | 'complexity'
    | 'improve'
    | 'chat';
  message: string;
  code?: string;
  language?: ProgrammingLanguage;
  problem?: PublicProblem;
  aiPolicy: AiPolicy;
  history?: Array<{ role: 'user' | 'model'; text: string }>;
}): Promise<string> {
  if (params.aiPolicy === 'disabled') {
    throw new Error(
      'CodeArena AI Mentor is disabled during this live contest per the organizer’s competition integrity rules.'
    );
  }

  const ai = getGeminiClient();

  const integrityClause =
    params.aiPolicy === 'hints_only'
      ? 'STRICT CONTEST INTEGRITY MODE (HINTS ONLY): The user is participating in an active contest. You MUST NOT provide complete working code solutions, full algorithms ready to paste, or direct answers. Only provide conceptual guidance, edge-case reminders, and small progressive hints.'
      : 'Provide clear, educational explanations, progressive hints, debugging guidance, complexity analysis, and actionable code improvements.';

  const systemInstruction = [
    'You are CodeArena AI Mentor, an elite competitive programming coach and computer science tutor.',
    integrityClause,
    'CRITICAL VERIFICATION RULE: Never claim that unexecuted user code is guaranteed correct or passes hidden tests. Always note that correctness must be verified by running against test cases.',
    'Keep explanations concise, structured, and easy to scan with clear headings and time/space Big-O notation when relevant.',
  ].join('\n\n');

  const contextParts: string[] = [];
  if (params.problem) {
    contextParts.push(
      `Problem [${params.problem.code}]: ${params.problem.title} (${params.problem.difficulty}, Topic: ${params.problem.topic})\nStatement:\n${params.problem.statement}\nConstraints: ${params.problem.constraints.join('; ')}`
    );
  }
  if (params.code && params.code.trim()) {
    contextParts.push(
      `User Code (${params.language ?? 'unknown'}):\n\`\`\`${params.language ?? ''}\n${params.code.slice(0, 12000)}\n\`\`\``
    );
  }

  const modeDirective: Record<typeof params.mode, string> = {
    explain: 'Explain the provided code step by step in clear plain English.',
    debug: 'Identify potential bugs, edge cases, off-by-one errors, or runtime issues in the code and explain their root cause.',
    hint: 'Give a small, progressive hint to help the user move forward without spoiling the full solution.',
    algorithm: 'Explain the underlying algorithm and data structures in beginner-friendly terms with a small walkthrough.',
    complexity: 'Analyze the exact time complexity and space complexity of the approach against the problem constraints.',
    improve: 'Suggest clean readability, idiomatic language, and asymptotic efficiency improvements.',
    chat: 'Answer the developer’s question directly and helpfully.',
  };

  const fullPrompt = [
    `Mode: ${modeDirective[params.mode]}`,
    ...contextParts,
    `User Request: ${params.message}`,
  ].join('\n\n');

  const contents = [
    ...(params.history ?? []).slice(-8).map((m) => ({
      role: m.role,
      parts: [{ text: m.text }],
    })),
    {
      role: 'user' as const,
      parts: [{ text: fullPrompt }],
    },
  ];

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents,
    config: {
      systemInstruction,
    },
  });

  const text = response.text?.trim();
  if (!text) {
    throw new Error('Empty response received from Gemini AI.');
  }
  return text;
}

export async function generatePersonalizedRoadmap(params: {
  skillLevel: SkillLevel;
  preferredLanguage: ProgrammingLanguage;
  goal: string;
  weeklyGoalHours: number;
  solvedTopics: string[];
  weakTopics: string[];
  availableProblems: PublicProblem[];
}): Promise<LearningRoadmap> {
  const ai = getGeminiClient();

  const catalogSummary = params.availableProblems
    .map((p) => `${p.id} | ${p.title} | ${p.difficulty} | ${p.topic}`)
    .join('\n');

  const prompt = [
    `Create a personalized competitive programming learning roadmap.`,
    `Developer profile: Skill Level=${params.skillLevel}, Preferred Language=${params.preferredLanguage}, Weekly Hours=${params.weeklyGoalHours}, Career Goal=${params.goal}.`,
    `Already solved topics: ${params.solvedTopics.join(', ') || 'None yet'}.`,
    `Weak/unattempted topics: ${params.weakTopics.join(', ') || 'All foundational topics'}.`,
    `Available problems on CodeArena (use ONLY these exact IDs for recommendedProblemIds and dailyChallengeProblemId):\n${catalogSummary}`,
    `Do not promise or guarantee specific job placements or contest rankings.`,
  ].join('\n\n');

  const validTopics: ProblemTopic[] = [
    'Basic Programming',
    'Arrays',
    'Strings',
    'Searching',
    'Sorting',
    'Recursion',
    'Linked Lists',
    'Stacks and Queues',
    'Trees',
    'Graphs',
    'Dynamic Programming',
    'Mathematics',
  ];

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: prompt,
    config: {
      systemInstruction:
        'You are a curriculum designer for CodeArena. Return realistic, progressive competitive programming study modules referencing only existing problem IDs from the provided catalog.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          summary: { type: Type.STRING },
          dailyChallengeProblemId: { type: Type.STRING },
          topics: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                id: { type: Type.STRING },
                title: { type: Type.STRING },
                category: { type: Type.STRING },
                difficulty: { type: Type.STRING },
                description: { type: Type.STRING },
                recommendedProblemIds: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
                estimatedHours: { type: Type.INTEGER },
              },
            },
          },
        },
      },
    },
  });

  const rawText = (response.text ?? '{}').trim();
  const parsed = JSON.parse(rawText) as {
    summary?: string;
    dailyChallengeProblemId?: string;
    topics?: Array<{
      id?: string;
      title?: string;
      category?: string;
      difficulty?: string;
      description?: string;
      recommendedProblemIds?: string[];
      estimatedHours?: number;
    }>;
  };

  const validProblemIds = new Set(params.availableProblems.map((p) => p.id));
  const fallbackProblemId = params.availableProblems[0]?.id ?? 'prob-sum-pair';

  const topics = (parsed.topics ?? []).slice(0, 6).map((t, idx) => ({
    id: t.id || `mod-${idx + 1}`,
    title: t.title || `Module ${idx + 1}`,
    category: (validTopics.includes(t.category as ProblemTopic)
      ? t.category
      : 'Algorithms') as ProblemTopic,
    difficulty: (['Beginner', 'Easy', 'Medium', 'Hard', 'Expert'].includes(t.difficulty ?? '')
      ? t.difficulty
      : 'Easy') as LearningRoadmap['topics'][number]['difficulty'],
    description: t.description || 'Targeted practice and complexity mastery.',
    recommendedProblemIds: (t.recommendedProblemIds ?? []).filter((id) => validProblemIds.has(id)),
    estimatedHours: Math.max(1, Math.min(20, t.estimatedHours ?? 3)),
    completed: false,
  }));

  return {
    goal: params.goal,
    skillLevel: params.skillLevel,
    preferredLanguage: params.preferredLanguage,
    weeklyGoalHours: params.weeklyGoalHours,
    summary: parsed.summary || 'Structured roadmap tailored to your current solved history and target goals.',
    dailyChallengeProblemId: validProblemIds.has(parsed.dailyChallengeProblemId ?? '')
      ? (parsed.dailyChallengeProblemId as string)
      : fallbackProblemId,
    topics,
    generatedAt: new Date().toISOString(),
  };
}
