import { useState } from 'react';
import { Award, Save } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import type { ProgrammingLanguage, PublicUser, SkillLevel } from '../types.ts';

const ALL_LANGUAGES: Array<{ id: ProgrammingLanguage; label: string }> = [
  { id: 'c', label: 'C' },
  { id: 'cpp', label: 'C++' },
  { id: 'java', label: 'Java' },
  { id: 'python', label: 'Python' },
  { id: 'javascript', label: 'JavaScript' },
];

export function ProfileView() {
  const { user, updateUser, apiFetch } = useApp();
  const [fullName, setFullName] = useState(user?.fullName || '');
  const [username, setUsername] = useState(user?.username || '');
  const [organization, setOrganization] = useState(user?.organization || '');
  const [skillLevel, setSkillLevel] = useState<SkillLevel>(user?.skillLevel || 'Beginner');
  const [languages, setLanguages] = useState<ProgrammingLanguage[]>(user?.languages || ['python']);
  const [bio, setBio] = useState(user?.bio || '');
  const [githubUrl, setGithubUrl] = useState(user?.githubUrl || '');
  const [avatarUrl, setAvatarUrl] = useState(user?.avatarUrl || '');
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  if (!user) return null;

  const toggleLanguage = (lang: ProgrammingLanguage) => {
    setLanguages((prev) => {
      if (prev.includes(lang)) {
        return prev.length > 1 ? prev.filter((l) => l !== lang) : prev;
      }
      return [...prev, lang];
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatus(null);
    setSaving(true);
    try {
      const res = await apiFetch<{ user: PublicUser }>('/api/auth/profile', {
        method: 'PUT',
        body: JSON.stringify({
          fullName,
          username,
          organization,
          skillLevel,
          languages,
          bio,
          githubUrl,
          avatarUrl,
        }),
      });
      updateUser(res.user);
      setStatus({ type: 'ok', text: 'Profile updated successfully.' });
    } catch (err) {
      setStatus({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to update profile.',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-[1100px] mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] flex flex-col sm:flex-row sm:items-center gap-5">
        <div className="w-16 h-16 rounded-xl overflow-hidden border border-slate-700 bg-gradient-to-br from-[#8B5CF6] to-[#06B6D4] flex items-center justify-center shrink-0">
          {avatarUrl ? (
            <img
              src={avatarUrl}
              alt={user.username}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          ) : (
            <span className="text-xl font-bold text-white">
              {user.username.slice(0, 2).toUpperCase()}
            </span>
          )}
        </div>
        <div className="space-y-1">
          <h1 className="text-2xl font-display font-bold text-slate-900 dark:text-white">
            {user.fullName}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            @{user.username} · {user.role} · {user.level} · Joined{' '}
            {new Date(user.createdAt).toLocaleDateString()}
          </p>
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-6">
        <form
          onSubmit={handleSave}
          className="lg:col-span-8 p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#172033] space-y-4"
        >
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            Edit Developer Profile
          </h2>

          {status && (
            <div
              className={`p-3 rounded-lg border text-xs ${
                status.type === 'ok'
                  ? 'border-[#22C55E]/40 bg-[#22C55E]/10 text-[#22C55E]'
                  : 'border-[#EF4444]/40 bg-[#EF4444]/10 text-[#EF4444]'
              }`}
            >
              {status.text}
            </div>
          )}

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Full Name
              </label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1020] text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Username
              </label>
              <input
                type="text"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1020] text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                College / Organization
              </label>
              <input
                type="text"
                value={organization}
                onChange={(e) => setOrganization(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1020] text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Skill Level
              </label>
              <select
                value={skillLevel}
                onChange={(e) => setSkillLevel(e.target.value as SkillLevel)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1020] text-slate-900 dark:text-white"
              >
                <option value="Beginner">Beginner</option>
                <option value="Intermediate">Intermediate</option>
                <option value="Advanced">Advanced</option>
                <option value="Expert">Expert</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
              Programming Languages
            </label>
            <div className="flex flex-wrap gap-2">
              {ALL_LANGUAGES.map((l) => (
                <button
                  key={l.id}
                  type="button"
                  onClick={() => toggleLanguage(l.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                    languages.includes(l.id)
                      ? 'bg-[#8B5CF6] text-white'
                      : 'bg-slate-100 dark:bg-[#0B1020] text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {l.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              GitHub Profile URL
            </label>
            <input
              type="url"
              value={githubUrl}
              onChange={(e) => setGithubUrl(e.target.value)}
              placeholder="https://github.com/username"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1020] text-slate-900 dark:text-white"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
                Avatar URL
              </label>
              <button
                type="button"
                onClick={() => setAvatarUrl('/src/assets/images/avatar_coder_1_1796974926938.jpg')}
                className="text-xs text-[#06B6D4] hover:underline cursor-pointer"
              >
                Use Studio Portrait
              </button>
            </div>
            <input
              type="text"
              value={avatarUrl}
              onChange={(e) => setAvatarUrl(e.target.value)}
              placeholder="https://..."
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1020] text-slate-900 dark:text-white"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Bio
            </label>
            <textarea
              rows={3}
              maxLength={400}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Tell other developers about your algorithmic focus..."
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1020] text-slate-900 dark:text-white"
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2.5 rounded-lg bg-[#8B5CF6] hover:bg-[#7C3AED] text-white text-xs font-semibold flex items-center gap-2 cursor-pointer"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Saving...' : 'Save Profile'}
          </button>
        </form>

        <div className="lg:col-span-4 space-y-4">
          <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#172033] space-y-3">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Account Summary
            </h2>
            <div className="space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">Email</span>
                <span className="text-slate-900 dark:text-white">{user.email}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Total Points</span>
                <span className="font-mono tabular-nums text-[#06B6D4] font-semibold">
                  {user.points}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Experience</span>
                <span className="font-mono tabular-nums text-slate-900 dark:text-white">
                  {user.xp} XP
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Coding Streak</span>
                <span className="font-mono tabular-nums text-slate-900 dark:text-white">
                  {user.streakDays} days
                </span>
              </div>
            </div>
          </div>

          <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#172033] space-y-3">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              <Award className="w-4 h-4 text-[#8B5CF6]" />
              Earned Badges
            </h2>
            {user.badges.length === 0 ? (
              <p className="text-xs text-slate-500">No badges earned yet.</p>
            ) : (
              <div className="space-y-2">
                {user.badges.map((b) => (
                  <div
                    key={b.id}
                    className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1020]"
                  >
                    <p className="text-xs font-semibold text-[#22C55E]">{b.name}</p>
                    <p className="text-xs text-slate-500 mt-0.5">{b.description}</p>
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
