'use client';

import React, { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Navbar } from '@/components/layout/Navbar';
import { notifyCareerUpdated } from '@/components/layout/CareerContext';
import { DashboardHeader } from '@/components/dashboard/Header';
import { NextMatchCard } from '@/components/dashboard/NextMatchCard';
import { StandingsWidget } from '@/components/dashboard/StandingsWidget';
import { SquadConditionWidget } from '@/components/dashboard/SquadConditionWidget';
import { FinancesWidget } from '@/components/dashboard/FinancesWidget';
import { ActivityFeed } from '@/components/dashboard/ActivityFeed';
import { DashboardData } from '@/server/services/dashboard.service';
import { Loader2, AlertCircle } from 'lucide-react';

export default function CareerDashboardPage() {
  const params = useParams();
  const router = useRouter();
  const saveId = params.saveId as string;

  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [isAdvancing, setIsAdvancing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [advanceFeedback, setAdvanceFeedback] = useState<string | null>(null);
  const [advanceWarning, setAdvanceWarning] = useState<string | null>(null);

  const fetchDashboardData = async () => {
    try {
      const res = await fetch(`/api/careers/${saveId}/dashboard`);
      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson.error || 'Failed to load dashboard data.');
      }
      const data = await res.json();
      setDashboard(data);
      setLoading(false);
    } catch (err: any) {
      setError(err.message || 'An error occurred while fetching dashboard state.');
      setLoading(false);
    }
  };

  useEffect(() => {
    if (saveId) {
      fetchDashboardData();
    }
  }, [saveId]);

  const handleAdvanceCalendar = async (mode: 'DAY' | 'NEXT_MATCH' = 'DAY') => {
    if (
      isAdvancing ||
      !dashboard ||
      !dashboard.progression?.canAdvance ||
      dashboard.pendingPostMatchFixtureId ||
      dashboard.activeMatchSessionFixtureId
    ) {
      return;
    }
    setIsAdvancing(true);
    setAdvanceFeedback(null);
    setAdvanceWarning(null);

    try {
      const res = await fetch(`/api/careers/${saveId}/advance-day`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          expectedVersion: dashboard.version,
          mode,
        }),
      });

      const result = await res.json().catch(() => ({}));

      if (res.status === 409) {
        setAdvanceWarning(
          result.error || 'Career state changed in another request. Dashboard refreshed to the latest version.'
        );
        await fetchDashboardData();
        notifyCareerUpdated();
        return;
      }

      if (!res.ok) {
        throw new Error(result.error || 'Failed to advance calendar.');
      }

      if (result.stoppedForHumanMatchday) {
        setAdvanceFeedback(
          result.daysAdvanced > 0
            ? `Advanced ${result.daysAdvanced} day(s) to matchday. Prepare your squad before kickoff.`
            : 'Matchday reached. Prepare your squad and start the match when ready.'
        );
      } else {
        const matchesToday = result.advanceResult?.fixturesToday?.length || 0;
        if (matchesToday > 0) {
          setAdvanceFeedback(`Day advanced. ${matchesToday} AI fixture(s) simulated across competitions.`);
        } else {
          setAdvanceFeedback('Day advanced. Recovery and daily calendar events processed.');
        }
      }

      await fetchDashboardData();
      notifyCareerUpdated();
    } catch (err: any) {
      setAdvanceWarning(err.message || 'Failed to advance calendar.');
    } finally {
      setIsAdvancing(false);
    }
  };

  const handleAdvanceDay = () => handleAdvanceCalendar('DAY');
  const handleAdvanceToMatch = () => handleAdvanceCalendar('NEXT_MATCH');

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex flex-col">
        <Navbar />
        <div className="flex-1 flex flex-col items-center justify-center p-6 text-slate-400">
          <Loader2 className="w-10 h-10 animate-spin text-emerald-400 mb-3" />
          <h2 className="text-base font-bold text-slate-200">Loading Career World...</h2>
          <p className="text-xs text-slate-500 mt-1">Preparing your club workspace...</p>
        </div>
      </div>
    );
  }

  if (error || !dashboard) {
    return (
      <div className="min-h-screen bg-background flex flex-col">
        <Navbar />
        <div className="flex-1 flex flex-col items-center justify-center p-6 text-center max-w-md mx-auto">
          <AlertCircle className="w-12 h-12 text-red-400 mb-3" />
          <h2 className="text-lg font-bold text-white mb-1">Career Load Error</h2>
          <p className="text-xs text-red-300 mb-6">{error || 'Unable to find or load this career save.'}</p>
          <button
            onClick={() => router.push('/')}
            className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs"
          >
            Return to Career Saves
          </button>
        </div>
      </div>
    );
  }

  // Find user's league position
  const userStanding = dashboard.standings.find((s) => s.isUserClub);

  return (
    <div className="min-h-screen bg-background text-slate-100 flex flex-col">
      <Navbar
        manager={dashboard.manager}
        club={dashboard.club}
        calendar={dashboard.calendar}
        saveId={saveId}
        unreadInboxCount={dashboard.careerSummary?.unreadInboxCount}
        pendingDecisionCount={dashboard.progression?.mandatoryDecisionCount ?? dashboard.careerSummary?.mandatoryDecisionCount}
      />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {/* Active Match Session Resume Banner */}
        {dashboard.activeMatchSessionFixtureId && (
          <div className="mb-4 p-4 rounded-xl bg-emerald-950/40 border border-emerald-500/40 text-emerald-200 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="font-bold text-emerald-300">Live Match In Progress</p>
              <p className="text-emerald-200/80 mt-0.5">
                An interactive match session is currently active. Resume and finish the match before advancing the calendar.
              </p>
            </div>
            <button
              onClick={() => router.push(`/career/${saveId}/matchday/${dashboard.activeMatchSessionFixtureId}/live`)}
              className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shrink-0 transition-colors"
            >
              Resume Live Match
            </button>
          </div>
        )}

        {/* Pending Post-Match Lifecycle Gate Banner */}
        {dashboard.pendingPostMatchFixtureId && (
          <div className="mb-4 p-4 rounded-xl bg-amber-950/40 border border-amber-500/40 text-amber-200 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="font-bold text-amber-300">Post-Match Report Pending</p>
              <p className="text-amber-200/80 mt-0.5">
                A recent match needs its post-match updates finalized before advancing the calendar.
              </p>
            </div>
            <button
              onClick={() => router.push(`/career/${saveId}/matchday/${dashboard.pendingPostMatchFixtureId}/live`)}
              className="px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-bold text-xs shrink-0 transition-colors"
            >
              Finalize Post-Match
            </button>
          </div>
        )}

        {/* Advance feedback toast/banner if triggered */}
        {advanceFeedback && (
          <div className="mb-4 p-3 rounded-xl bg-emerald-950/40 border border-emerald-500/40 text-emerald-300 text-xs flex items-center justify-between animate-in fade-in">
            <span>✓ {advanceFeedback}</span>
            <button
              type="button"
              aria-label="Dismiss feedback"
              onClick={() => setAdvanceFeedback(null)}
              className="text-slate-400 hover:text-white text-xs px-2"
            >
              ✕
            </button>
          </div>
        )}

        {advanceWarning && (
          <div className="mb-4 p-3 rounded-xl bg-amber-950/40 border border-amber-500/40 text-amber-200 text-xs flex items-center justify-between animate-in fade-in">
            <span>⚠ {advanceWarning}</span>
            <button
              type="button"
              aria-label="Dismiss warning"
              onClick={() => setAdvanceWarning(null)}
              className="text-slate-400 hover:text-white text-xs px-2"
            >
              ✕
            </button>
          </div>
        )}

        {!dashboard.club ? (
          <div className="space-y-6">
            <div className="rounded-xl bg-card border border-border p-6 shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <span className="inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-amber-500/15 text-amber-300 border border-amber-500/30 mb-2">
                  {dashboard.careerSummary?.employmentStatus === 'RETIRED' ? 'Retired — Career Legacy' : 'Free Agent — Unemployed'}
                </span>
                <h1 className="text-2xl font-bold text-white">{dashboard.manager.name}</h1>
                <p className="text-xs text-slate-400 mt-1">
                  {dashboard.calendar.currentSeason} • {new Date(dashboard.calendar.currentDate).toDateString()} • Reputation {dashboard.careerSummary?.reputation ?? 50}/100
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {dashboard.careerSummary?.employmentStatus !== 'RETIRED' && (
                  <button
                    onClick={handleAdvanceDay}
                    disabled={isAdvancing}
                    className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-bold transition-colors"
                  >
                    {isAdvancing ? 'Advancing...' : 'Advance Day'}
                  </button>
                )}
                <button
                  onClick={() => router.push(`/career/${saveId}/jobs`)}
                  className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-border text-white text-xs font-bold transition-colors"
                >
                  Open Job Centre ({dashboard.careerSummary?.openVacanciesCount ?? 0})
                </button>
                <button
                  onClick={() => router.push(`/career/${saveId}/inbox`)}
                  className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-border text-white text-xs font-bold transition-colors"
                >
                  Inbox ({dashboard.careerSummary?.unreadInboxCount ?? 0})
                </button>
                <button
                  onClick={() => router.push(`/career/${saveId}/profile`)}
                  className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-border text-white text-xs font-bold transition-colors"
                >
                  Career Profile
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="rounded-xl bg-card border border-border p-5">
                <p className="text-xs text-slate-400 uppercase font-bold">Manager Reputation</p>
                <p className="text-2xl font-bold text-emerald-400 mt-1">{dashboard.careerSummary?.reputation ?? 50} / 100</p>
              </div>
              <div className="rounded-xl bg-card border border-border p-5">
                <p className="text-xs text-slate-400 uppercase font-bold">Open Vacancies</p>
                <p className="text-2xl font-bold text-white mt-1">{dashboard.careerSummary?.openVacanciesCount ?? 0}</p>
              </div>
              <div className="rounded-xl bg-card border border-border p-5">
                <p className="text-xs text-slate-400 uppercase font-bold">Pending Job Offers</p>
                <p className="text-2xl font-bold text-amber-400 mt-1">{dashboard.careerSummary?.pendingOffersCount ?? 0}</p>
              </div>
            </div>
          </div>
        ) : (
        <>
        {/* Dashboard Header with Authoritative Progression Controls */}
        <DashboardHeader
          club={dashboard.club}
          manager={dashboard.manager}
          leaguePosition={userStanding?.position}
          totalTeams={dashboard.standings.length}
          isAdvancing={isAdvancing}
          progression={dashboard.progression}
          onAdvanceDay={handleAdvanceDay}
          onAdvanceToMatch={handleAdvanceToMatch}
          onNavigateMatchday={(fixtureId, live) =>
            router.push(
              live
                ? `/career/${saveId}/matchday/${fixtureId}/live`
                : `/career/${saveId}/matchday/${fixtureId}`
            )
          }
          onOpenInbox={() => router.push(`/career/${saveId}/inbox`)}
        />

        {/* Main Grid Layout: 2 Columns on Desktop */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Main Column (Next Match, Standings, Activity Feed) - 7 cols */}
          <div className="lg:col-span-7 space-y-6">
            <NextMatchCard
              nextFixture={dashboard.nextFixture}
              userClub={dashboard.club}
              saveId={saveId}
            />

            <StandingsWidget
              standings={dashboard.standings}
              competitionName={dashboard.club.competitionName}
            />

            <ActivityFeed activities={dashboard.recentActivity} />
          </div>

          {/* Side Column (Squad Readiness, Finances, Board & Manager Card) - 5 cols */}
          <div className="lg:col-span-5 space-y-6">
            <SquadConditionWidget squadCondition={dashboard.squadCondition} />

            <FinancesWidget finances={dashboard.finances} />

            {/* Board & Career Management Summary */}
            <div className="rounded-xl bg-card border border-border p-5 shadow-md space-y-3">
              <div className="flex items-center justify-between border-b border-border/60 pb-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                  Board & Career Office
                </h3>
                <span className="text-[10px] font-mono text-emerald-400 font-bold bg-emerald-500/10 px-2 py-0.5 rounded">
                  {dashboard.careerSummary?.jobSecurity ?? 'SECURE'} ({dashboard.careerSummary?.boardConfidence ?? 60}/100)
                </span>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">
                <strong className="text-white">{dashboard.manager.name}</strong> ({dashboard.manager.nationality}) • Rep {dashboard.careerSummary?.reputation ?? 50}/100 • Contract until {dashboard.careerSummary?.contractEndDate ?? 'N/A'}.
              </p>
              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  onClick={() => router.push(`/career/${saveId}/board`)}
                  className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-border text-xs font-semibold text-white transition-colors"
                >
                  Board Room
                </button>
                <button
                  onClick={() => router.push(`/career/${saveId}/inbox`)}
                  className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-border text-xs font-semibold text-white transition-colors"
                >
                  Inbox ({dashboard.careerSummary?.unreadInboxCount ?? 0})
                </button>
                <button
                  onClick={() => router.push(`/career/${saveId}/jobs`)}
                  className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-border text-xs font-semibold text-white transition-colors"
                >
                  Job Centre
                </button>
                <button
                  onClick={() => router.push(`/career/${saveId}/profile`)}
                  className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-border text-xs font-semibold text-white transition-colors"
                >
                  Manager Profile
                </button>
              </div>
            </div>
          </div>
        </div>
        </>
        )}
      </main>
    </div>
  );
}
