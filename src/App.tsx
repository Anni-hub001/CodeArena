/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { AppProvider, useApp } from './context/AppContext.tsx';
import { Navbar } from './components/Navbar.tsx';
import { AuthModal } from './components/AuthModal.tsx';
import { LandingView } from './components/LandingView.tsx';
import { ProblemsView } from './components/ProblemsView.tsx';
import { ProblemSolverView } from './components/ProblemSolverView.tsx';
import { ContestsView } from './components/ContestsView.tsx';
import { ContestArenaView } from './components/ContestArenaView.tsx';
import { LeaderboardView } from './components/LeaderboardView.tsx';
import { AiMentorView } from './components/AiMentorView.tsx';
import { DashboardView } from './components/DashboardView.tsx';
import { RoadmapView } from './components/RoadmapView.tsx';
import { TeamsView } from './components/TeamsView.tsx';
import { ProfileView } from './components/ProfileView.tsx';
import { AdminView } from './components/AdminView.tsx';

class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { error: Error | null }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  render() {
    if (this.state.error) {
      return (
        <div className="min-h-screen flex items-center justify-center p-6 bg-[#0B1020] text-white">
          <div className="max-w-md w-full p-6 rounded-xl border border-[#EF4444]/40 bg-[#111827] space-y-3">
            <h2 className="text-lg font-bold text-[#EF4444]">Application Error</h2>
            <p className="text-xs text-slate-300">{this.state.error.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 rounded-lg bg-[#8B5CF6] text-xs font-semibold cursor-pointer"
            >
              Reload Application
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function ActiveWorkspace() {
  const { view } = useApp();

  switch (view) {
    case 'home':
      return <LandingView />;
    case 'problems':
      return <ProblemsView />;
    case 'solver':
      return <ProblemSolverView />;
    case 'contests':
      return <ContestsView />;
    case 'contest-arena':
      return <ContestArenaView />;
    case 'leaderboard':
      return <LeaderboardView />;
    case 'ai-mentor':
      return <AiMentorView />;
    case 'dashboard':
      return <DashboardView />;
    case 'roadmap':
      return <RoadmapView />;
    case 'teams':
      return <TeamsView />;
    case 'profile':
      return <ProfileView />;
    case 'admin':
      return <AdminView />;
    default:
      return <LandingView />;
  }
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#0B1020] text-[#0F172A] dark:text-[#F8FAFC] transition-colors">
          <Navbar />
          <main>
            <ActiveWorkspace />
          </main>
          <AuthModal />
        </div>
      </AppProvider>
    </ErrorBoundary>
  );
}
