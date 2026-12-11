import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { NotificationItem, PublicUser } from '../types.ts';

export type AppView =
  | 'home'
  | 'problems'
  | 'solver'
  | 'contests'
  | 'contest-arena'
  | 'leaderboard'
  | 'ai-mentor'
  | 'dashboard'
  | 'roadmap'
  | 'teams'
  | 'profile'
  | 'admin';

export interface SystemHealth {
  ok: boolean;
  serverTimeMs: number;
  judgeConfigured: boolean;
  judgeMessage: string | null;
  geminiConfigured: boolean;
  adminClaimed: boolean;
  requiresBootstrapPasscode: boolean;
}

interface AppContextValue {
  view: AppView;
  navigate: (nextView: AppView, params?: { problemId?: string; contestId?: string }) => void;
  selectedProblemId: string | null;
  selectedContestId: string | null;
  user: PublicUser | null;
  token: string | null;
  setSession: (token: string, user: PublicUser) => void;
  updateUser: (user: PublicUser) => void;
  logout: () => void;
  theme: 'dark' | 'light';
  toggleTheme: () => void;
  authModalOpen: boolean;
  setAuthModalOpen: (open: boolean) => void;
  health: SystemHealth | null;
  refreshHealth: () => Promise<void>;
  serverNowMs: number;
  notifications: NotificationItem[];
  refreshNotifications: () => Promise<void>;
  markNotificationRead: (id: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  apiFetch: <T = unknown>(url: string, init?: RequestInit) => Promise<T>;
  lastWsEvent: { event: string; payload: unknown; ts: number } | null;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [view, setView] = useState<AppView>('home');
  const [selectedProblemId, setSelectedProblemId] = useState<string | null>('prob-sum-pair');
  const [selectedContestId, setSelectedContestId] = useState<string | null>(null);

  // Auth token kept strictly in React memory (never persisted in localStorage/sessionStorage)
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<PublicUser | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);

  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    try {
      const saved = localStorage.getItem('codearena_theme');
      return saved === 'light' ? 'light' : 'dark';
    } catch {
      return 'dark';
    }
  });

  const [health, setHealth] = useState<SystemHealth | null>(null);
  const [serverOffsetMs, setServerOffsetMs] = useState(0);
  const [serverNowMs, setServerNowMs] = useState(Date.now());
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [lastWsEvent, setLastWsEvent] = useState<{ event: string; payload: unknown; ts: number } | null>(null);
  const wsRef = useRef<WebSocket | null>(null);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem('codearena_theme', theme);
    } catch {
      // ignore storage errors
    }
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  const apiFetch = useCallback(
    async <T = unknown>(url: string, init: RequestInit = {}): Promise<T> => {
      const headers = new Headers(init.headers || {});
      if (!headers.has('Content-Type') && init.body) {
        headers.set('Content-Type', 'application/json');
      }
      if (token) {
        headers.set('Authorization', `Bearer ${token}`);
      }
      const res = await fetch(url, { ...init, headers });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const err = new Error(
          (data as { error?: string; setupMessage?: string }).error ||
            (data as { setupMessage?: string }).setupMessage ||
            `Request failed (${res.status})`
        ) as Error & { status?: number; data?: unknown };
        err.status = res.status;
        err.data = data;
        throw err;
      }
      return data as T;
    },
    [token]
  );

  const refreshHealth = useCallback(async () => {
    try {
      const data = await apiFetch<SystemHealth>('/api/health');
      setHealth(data);
      setServerOffsetMs(data.serverTimeMs - Date.now());
    } catch {
      // ignore initial transient errors
    }
  }, [apiFetch]);

  const refreshNotifications = useCallback(async () => {
    if (!token) {
      setNotifications([]);
      return;
    }
    try {
      const data = await apiFetch<{ notifications: NotificationItem[] }>('/api/notifications');
      setNotifications(data.notifications);
    } catch {
      // ignore
    }
  }, [apiFetch, token]);

  useEffect(() => {
    refreshHealth();
  }, [refreshHealth]);

  useEffect(() => {
    refreshNotifications();
  }, [refreshNotifications]);

  // Server-authoritative 1-second tick derived from server offset
  useEffect(() => {
    const timer = setInterval(() => {
      setServerNowMs(Date.now() + serverOffsetMs);
    }, 1000);
    return () => clearInterval(timer);
  }, [serverOffsetMs]);

  // Real-time WebSocket connection
  useEffect(() => {
    let active = true;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

    const connect = () => {
      if (!active) return;
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${proto}//${window.location.host}/ws`);
      wsRef.current = ws;

      ws.onmessage = (msg) => {
        try {
          const parsed = JSON.parse(msg.data) as {
            event: string;
            payload: unknown;
            serverTimeMs?: number;
          };
          if (typeof parsed.serverTimeMs === 'number') {
            setServerOffsetMs(parsed.serverTimeMs - Date.now());
          }
          if (parsed.event === 'notification:new') {
            const notif = parsed.payload as NotificationItem;
            setNotifications((prev) => {
              if (prev.some((n) => n.id === notif.id)) return prev;
              return [notif, ...prev].slice(0, 40);
            });
          }
          setLastWsEvent({ event: parsed.event, payload: parsed.payload, ts: Date.now() });
        } catch {
          // ignore malformed frames
        }
      };

      ws.onclose = () => {
        if (active) {
          reconnectTimer = setTimeout(connect, 3000);
        }
      };
    };

    connect();
    return () => {
      active = false;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      wsRef.current?.close();
    };
  }, []);

  const setSession = useCallback((nextToken: string, nextUser: PublicUser) => {
    setToken(nextToken);
    setUser(nextUser);
    setAuthModalOpen(false);
  }, []);

  const updateUser = useCallback((nextUser: PublicUser) => {
    setUser(nextUser);
  }, []);

  const logout = useCallback(() => {
    setToken(null);
    setUser(null);
    setNotifications([]);
    setView((curr) =>
      ['dashboard', 'roadmap', 'profile', 'admin'].includes(curr) ? 'home' : curr
    );
  }, []);

  const navigate = useCallback(
    (nextView: AppView, params?: { problemId?: string; contestId?: string }) => {
      if (params?.problemId) setSelectedProblemId(params.problemId);
      if (params?.contestId !== undefined) setSelectedContestId(params.contestId || null);
      else if (nextView === 'problems' || nextView === 'home') {
        setSelectedContestId(null);
      }

      if (['dashboard', 'roadmap', 'profile', 'admin'].includes(nextView) && !user) {
        setAuthModalOpen(true);
        return;
      }
      setView(nextView);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [user]
  );

  const markNotificationRead = useCallback(
    async (id: string) => {
      setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
      try {
        await apiFetch(`/api/notifications/${id}/read`, { method: 'PATCH' });
      } catch {
        // ignore
      }
    },
    [apiFetch]
  );

  const markAllNotificationsRead = useCallback(async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    try {
      await apiFetch('/api/notifications/read-all', { method: 'POST' });
    } catch {
      // ignore
    }
  }, [apiFetch]);

  return (
    <AppContext.Provider
      value={{
        view,
        navigate,
        selectedProblemId,
        selectedContestId,
        user,
        token,
        setSession,
        updateUser,
        logout,
        theme,
        toggleTheme,
        authModalOpen,
        setAuthModalOpen,
        health,
        refreshHealth,
        serverNowMs,
        notifications: user ? notifications.filter((n) => n.userId === user.id) : [],
        refreshNotifications,
        markNotificationRead,
        markAllNotificationsRead,
        apiFetch,
        lastWsEvent,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
