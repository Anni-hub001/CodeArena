import { useState } from 'react';
import { Bell, ChevronDown, LogOut, Menu, Moon, Shield, Sun, User, Users, Compass, LayoutDashboard, X } from 'lucide-react';
import { useApp, type AppView } from '../context/AppContext.tsx';

export function Navbar() {
  const {
    view,
    navigate,
    user,
    logout,
    theme,
    toggleTheme,
    setAuthModalOpen,
    notifications,
    markNotificationRead,
    markAllNotificationsRead,
  } = useApp();

  const [menuOpen, setMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const unreadCount = notifications.filter((n) => !n.read).length;

  const navItems: Array<{ label: string; target: AppView }> = [
    { label: 'Home', target: 'home' },
    { label: 'Problems', target: 'problems' },
    { label: 'Contests', target: 'contests' },
    { label: 'Leaderboard', target: 'leaderboard' },
    { label: 'AI Mentor', target: 'ai-mentor' },
  ];

  const isNavActive = (target: AppView) => {
    if (target === 'problems' && view === 'solver') return true;
    if (target === 'contests' && view === 'contest-arena') return true;
    return view === target;
  };

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 dark:border-slate-800/80 bg-white/95 dark:bg-[#0B1020]/95 backdrop-blur-md">
      {/* Strict 3-zone Top Bar Contract separated by gap-8 */}
      <div className="max-w-[1400px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single-element brand wordmark */}
        <button
          type="button"
          onClick={() => navigate('home')}
          className="flex items-center gap-2.5 text-lg font-bold tracking-tight text-slate-900 dark:text-slate-50 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6] rounded-md px-1"
        >
          <svg
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
            className="shrink-0"
          >
            <path
              d="M12 2L20.66 7V17L12 22L3.34 17V7L12 2Z"
              stroke="url(#ca-grad)"
              strokeWidth="2"
            />
            <path d="M9 9.5L6.5 12L9 14.5M15 9.5L17.5 12L15 14.5M13 8.5L11 15.5" stroke="#06B6D4" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
            <defs>
              <linearGradient id="ca-grad" x1="3" y1="2" x2="21" y2="22" gradientUnits="userSpaceOnUse">
                <stop stopColor="#8B5CF6" />
                <stop offset="1" stopColor="#06B6D4" />
              </linearGradient>
            </defs>
          </svg>
          <span>CodeArena</span>
        </button>

        {/* Zone 2: 5 concise single-line nav links */}
        <nav aria-label="Primary" className="hidden md:flex items-center gap-6">
          {navItems.map((item) => {
            const active = isNavActive(item.target);
            return (
              <button
                key={item.target}
                type="button"
                onClick={() => navigate(item.target)}
                className={`relative py-1.5 text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6] rounded ${
                  active
                    ? 'text-slate-950 dark:text-white'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {item.label}
                {active && (
                  <span className="absolute inset-x-0 -bottom-[1px] h-0.5 bg-gradient-to-r from-[#8B5CF6] to-[#06B6D4]" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: 1 primary action (Sign In or Account Workspace Menu) */}
        <div className="flex items-center gap-3 shrink-0">
          <div className="hidden md:block relative">
            {!user ? (
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="px-4 py-2 text-sm font-semibold text-white bg-[#8B5CF6] hover:bg-[#7C3AED] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#06B6D4]"
              >
                Sign In
              </button>
            ) : (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen((o) => !o);
                    setNotifOpen(false);
                  }}
                  className="flex items-center gap-2.5 px-3.5 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-[#172033] text-slate-900 dark:text-slate-100 hover:border-[#8B5CF6]/60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span className="w-6 h-6 rounded-md bg-gradient-to-br from-[#8B5CF6] to-[#06B6D4] text-white text-xs font-bold flex items-center justify-center shrink-0">
                    {user.username.slice(0, 2).toUpperCase()}
                  </span>
                  <span className="max-w-[120px] truncate">{user.username}</span>
                  {unreadCount > 0 && (
                    <span className="text-xs font-mono tabular-nums text-[#06B6D4] font-semibold">
                      ({unreadCount})
                    </span>
                  )}
                  <ChevronDown className="w-4 h-4 text-slate-400" />
                </button>

                {menuOpen && (
                  <div className="absolute right-0 mt-2 w-72 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] shadow-xl py-2 z-50">
                    <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                        {user.fullName}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {user.role} · {user.level} · {user.points} pts
                      </p>
                    </div>

                    <div className="py-1">
                      <button
                        type="button"
                        onClick={() => {
                          navigate('dashboard');
                          setMenuOpen(false);
                        }}
                        className="w-full px-4 py-2 text-left text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#172033] flex items-center gap-2.5 cursor-pointer"
                      >
                        <LayoutDashboard className="w-4 h-4 text-[#8B5CF6]" />
                        Dashboard
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          navigate('roadmap');
                          setMenuOpen(false);
                        }}
                        className="w-full px-4 py-2 text-left text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#172033] flex items-center gap-2.5 cursor-pointer"
                      >
                        <Compass className="w-4 h-4 text-[#06B6D4]" />
                        Learning Roadmap
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          navigate('teams');
                          setMenuOpen(false);
                        }}
                        className="w-full px-4 py-2 text-left text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#172033] flex items-center gap-2.5 cursor-pointer"
                      >
                        <Users className="w-4 h-4 text-[#8B5CF6]" />
                        Teams
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          navigate('profile');
                          setMenuOpen(false);
                        }}
                        className="w-full px-4 py-2 text-left text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#172033] flex items-center gap-2.5 cursor-pointer"
                      >
                        <User className="w-4 h-4 text-slate-400" />
                        Profile & Achievements
                      </button>
                      {(user.role === 'admin' || user.role === 'organizer') && (
                        <button
                          type="button"
                          onClick={() => {
                            navigate('admin');
                            setMenuOpen(false);
                          }}
                          className="w-full px-4 py-2 text-left text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#172033] flex items-center gap-2.5 cursor-pointer"
                        >
                          <Shield className="w-4 h-4 text-[#F59E0B]" />
                          {user.role === 'admin' ? 'Admin Console' : 'Organizer Studio'}
                        </button>
                      )}
                    </div>

                    <div className="border-t border-slate-200 dark:border-slate-800 py-1">
                      <button
                        type="button"
                        onClick={() => {
                          setNotifOpen((n) => !n);
                          setMenuOpen(false);
                        }}
                        className="w-full px-4 py-2 text-left text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#172033] flex items-center justify-between cursor-pointer"
                      >
                        <span className="flex items-center gap-2.5">
                          <Bell className="w-4 h-4 text-slate-400" />
                          Notifications
                        </span>
                        {unreadCount > 0 && (
                          <span className="text-xs font-mono tabular-nums text-[#06B6D4] font-semibold">
                            {unreadCount} new
                          </span>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={toggleTheme}
                        className="w-full px-4 py-2 text-left text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#172033] flex items-center gap-2.5 cursor-pointer"
                      >
                        {theme === 'dark' ? (
                          <Sun className="w-4 h-4 text-[#F59E0B]" />
                        ) : (
                          <Moon className="w-4 h-4 text-[#8B5CF6]" />
                        )}
                        {theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          logout();
                          setMenuOpen(false);
                        }}
                        className="w-full px-4 py-2 text-left text-sm text-[#EF4444] hover:bg-slate-100 dark:hover:bg-[#172033] flex items-center gap-2.5 cursor-pointer"
                      >
                        <LogOut className="w-4 h-4" />
                        Sign Out
                      </button>
                    </div>
                  </div>
                )}

                {notifOpen && (
                  <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] shadow-xl z-50">
                    <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                      <span className="text-sm font-semibold text-slate-900 dark:text-white">
                        Notifications
                      </span>
                      <div className="flex items-center gap-3">
                        {unreadCount > 0 && (
                          <button
                            type="button"
                            onClick={markAllNotificationsRead}
                            className="text-xs text-[#06B6D4] hover:underline cursor-pointer"
                          >
                            Mark all read
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setNotifOpen(false)}
                          className="text-slate-400 hover:text-slate-200 cursor-pointer"
                          aria-label="Close notifications"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                    <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/70">
                      {notifications.length === 0 ? (
                        <p className="px-4 py-8 text-center text-sm text-slate-500 dark:text-slate-400">
                          No notifications yet.
                        </p>
                      ) : (
                        notifications.map((n) => (
                          <button
                            key={n.id}
                            type="button"
                            onClick={() => markNotificationRead(n.id)}
                            className={`w-full text-left px-4 py-3 transition-colors cursor-pointer ${
                              n.read
                                ? 'opacity-70 hover:bg-slate-50 dark:hover:bg-[#172033]/50'
                                : 'bg-[#8B5CF6]/5 hover:bg-[#8B5CF6]/10'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-semibold text-slate-900 dark:text-white">
                                {n.title}
                              </span>
                              {!n.read && (
                                <span className="text-[11px] font-medium text-[#06B6D4]">
                                  New
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                              {n.message}
                            </p>
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => setMobileNavOpen((v) => !v)}
            className="md:hidden p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#172033] cursor-pointer"
            aria-label="Toggle navigation menu"
          >
            {mobileNavOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="md:hidden border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1020] px-4 py-4 space-y-2">
          {navItems.map((item) => (
            <button
              key={item.target}
              type="button"
              onClick={() => {
                navigate(item.target);
                setMobileNavOpen(false);
              }}
              className="block w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#172033]"
            >
              {item.label}
            </button>
          ))}
          {user ? (
            <>
              <button
                type="button"
                onClick={() => {
                  navigate('dashboard');
                  setMobileNavOpen(false);
                }}
                className="block w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#172033]"
              >
                Dashboard
              </button>
              <button
                type="button"
                onClick={() => {
                  navigate('roadmap');
                  setMobileNavOpen(false);
                }}
                className="block w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#172033]"
              >
                Learning Roadmap
              </button>
              <button
                type="button"
                onClick={() => {
                  navigate('teams');
                  setMobileNavOpen(false);
                }}
                className="block w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#172033]"
              >
                Teams
              </button>
              <button
                type="button"
                onClick={() => {
                  navigate('profile');
                  setMobileNavOpen(false);
                }}
                className="block w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#172033]"
              >
                Profile
              </button>
              {(user.role === 'admin' || user.role === 'organizer') && (
                <button
                  type="button"
                  onClick={() => {
                    navigate('admin');
                    setMobileNavOpen(false);
                  }}
                  className="block w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-[#F59E0B] hover:bg-slate-100 dark:hover:bg-[#172033]"
                >
                  {user.role === 'admin' ? 'Admin Console' : 'Organizer Studio'}
                </button>
              )}
              <div className="pt-2 flex items-center justify-between border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={toggleTheme}
                  className="px-3 py-2 text-sm text-slate-600 dark:text-slate-300"
                >
                  {theme === 'dark' ? 'Light Mode' : 'Dark Mode'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    logout();
                    setMobileNavOpen(false);
                  }}
                  className="px-3 py-2 text-sm text-[#EF4444]"
                >
                  Sign Out
                </button>
              </div>
            </>
          ) : (
            <button
              type="button"
              onClick={() => {
                setAuthModalOpen(true);
                setMobileNavOpen(false);
              }}
              className="w-full py-2.5 rounded-lg bg-[#8B5CF6] text-white text-sm font-semibold"
            >
              Sign In / Create Account
            </button>
          )}
        </div>
      )}
    </header>
  );
}
