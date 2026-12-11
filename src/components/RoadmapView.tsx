import { useEffect, useState } from 'react';
import { CheckCircle2, Circle, Sparkles } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import type { LearningRoadmap, ProgrammingLanguage } from '../types.ts';

export function RoadmapView() {
  const { apiFetch, user, navigate } = useApp();
  const [roadmap, setRoadmap] = useState<LearningRoadmap | null>(null);
  const [goal, setGoal] = useState('Excel in university coding contests and algorithmic problem solving');
  const [preferredLanguage, setPreferredLanguage] = useState<ProgrammingLanguage>(
    user?.languages[0] || 'python'
  );
  const [weeklyGoalHours, setWeeklyGoalHours] = useState(6);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    apiFetch<{ roadmap: LearningRoadmap | null }>('/api/roadmap')
      .then((res) => setRoadmap(res.roadmap))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [apiFetch]);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setGenerating(true);
    try {
      const res = await apiFetch<{ roadmap: LearningRoadmap }>('/api/roadmap/generate', {
        method: 'POST',
        body: JSON.stringify({ goal, preferredLanguage, weeklyGoalHours }),
      });
      setRoadmap(res.roadmap);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate learning roadmap.');
    } finally {
      setGenerating(false);
    }
  };

  const toggleTopic = async (topicId: string, completed: boolean) => {
    try {
      const res = await apiFetch<{ roadmap: LearningRoadmap }>(`/api/roadmap/topics/${topicId}`, {
        method: 'PATCH',
        body: JSON.stringify({ completed }),
      });
      setRoadmap(res.roadmap);
    } catch {
      // ignore
    }
  };

  const completedCount = roadmap ? roadmap.topics.filter((t) => t.completed).length : 0;
  const totalCount = roadmap ? roadmap.topics.length : 0;
  const progressPct = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  return (
    <div className="max-w-[1400px] mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-display font-bold text-slate-900 dark:text-white">
          AI Personalized Learning Roadmap
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Tailored study modules, daily challenges, and recommended problems calibrated to your skill history.
        </p>
      </div>

      {/* Generator Form */}
      <form
        onSubmit={handleGenerate}
        className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] grid md:grid-cols-12 gap-4 items-end"
      >
        <div className="md:col-span-5">
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
            Learning Objective
          </label>
          <input
            type="text"
            required
            value={goal}
            onChange={(e) => setGoal(e.target.value)}
            className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1020] text-slate-900 dark:text-white"
          />
        </div>
        <div className="md:col-span-3">
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
            Preferred Language
          </label>
          <select
            value={preferredLanguage}
            onChange={(e) => setPreferredLanguage(e.target.value as ProgrammingLanguage)}
            className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1020] text-slate-900 dark:text-white"
          >
            <option value="python">Python 3</option>
            <option value="cpp">C++</option>
            <option value="java">Java</option>
            <option value="javascript">JavaScript</option>
            <option value="c">C</option>
          </select>
        </div>
        <div className="md:col-span-2">
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
            Hours / Week
          </label>
          <input
            type="number"
            min={1}
            max={40}
            value={weeklyGoalHours}
            onChange={(e) => setWeeklyGoalHours(Number(e.target.value))}
            className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1020] text-slate-900 dark:text-white"
          />
        </div>
        <div className="md:col-span-2">
          <button
            type="submit"
            disabled={generating}
            className="w-full py-2.5 px-4 rounded-lg bg-[#8B5CF6] hover:bg-[#7C3AED] text-white text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            <Sparkles className="w-3.5 h-3.5" />
            {generating ? 'Generating...' : roadmap ? 'Regenerate' : 'Generate Roadmap'}
          </button>
        </div>
      </form>

      {error && (
        <div className="p-3.5 rounded-xl border border-[#EF4444]/40 bg-[#EF4444]/10 text-xs text-[#EF4444]">
          {error}
        </div>
      )}

      {loading ? (
        <div className="py-10 text-center text-sm text-slate-500">Loading roadmap...</div>
      ) : !roadmap ? (
        <div className="p-10 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#172033] text-center space-y-2">
          <p className="text-sm font-semibold text-slate-900 dark:text-white">
            No learning roadmap generated yet
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Configure your objective and weekly hours above to generate your personalized study plan with Gemini AI.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Progress Summary + Daily Challenge */}
          <div className="grid md:grid-cols-12 gap-5">
            <div className="md:col-span-8 p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#172033] space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Roadmap Progress
                </h2>
                <span className="font-mono tabular-nums text-xs font-semibold text-[#06B6D4]">
                  {completedCount} / {totalCount} modules ({progressPct}%)
                </span>
              </div>
              <div className="h-2.5 rounded-full bg-slate-200 dark:bg-[#0B1020] overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-[#8B5CF6] to-[#06B6D4] transition-all"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
              <p className="text-sm text-slate-600 dark:text-slate-300">{roadmap.summary}</p>
            </div>

            <div className="md:col-span-4 p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#172033] flex flex-col justify-between gap-4">
              <div>
                <p className="text-xs font-semibold text-[#06B6D4]">Daily Focus Challenge</p>
                <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
                  Recommended practice problem to maintain momentum today.
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate('solver', { problemId: roadmap.dailyChallengeProblemId })}
                className="px-4 py-2 rounded-lg bg-[#06B6D4] hover:bg-[#0891B2] text-slate-950 text-xs font-bold self-start cursor-pointer"
              >
                Solve Daily Challenge
              </button>
            </div>
          </div>

          {/* Modules */}
          <div className="grid md:grid-cols-2 gap-4">
            {roadmap.topics.map((topic, idx) => (
              <div
                key={topic.id}
                className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#172033] space-y-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      0{idx + 1}. {topic.category} · {topic.difficulty} · ~{topic.estimatedHours}h
                    </p>
                    <h3 className="text-base font-bold text-slate-900 dark:text-white mt-0.5">
                      {topic.title}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleTopic(topic.id, !topic.completed)}
                    className="p-1 text-slate-400 hover:text-[#22C55E] cursor-pointer"
                    aria-label={topic.completed ? 'Mark incomplete' : 'Mark complete'}
                  >
                    {topic.completed ? (
                      <CheckCircle2 className="w-5 h-5 text-[#22C55E]" />
                    ) : (
                      <Circle className="w-5 h-5" />
                    )}
                  </button>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {topic.description}
                </p>
                {topic.recommendedProblemIds.length > 0 && (
                  <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                    {topic.recommendedProblemIds.map((pid) => (
                      <button
                        key={pid}
                        type="button"
                        onClick={() => navigate('solver', { problemId: pid })}
                        className="px-2.5 py-1 rounded bg-slate-100 dark:bg-[#0B1020] hover:bg-[#8B5CF6] hover:text-white text-xs font-mono text-slate-700 dark:text-slate-300 transition-colors cursor-pointer"
                      >
                        Practice: {pid.replace('prob-', '')}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
