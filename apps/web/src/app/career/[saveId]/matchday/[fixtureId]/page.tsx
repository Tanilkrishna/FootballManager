'use client';

import React, { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Navbar } from '@/components/layout/Navbar';
import { AlertBanner } from '@/components/shared/AlertBanner';
import { MatchHeader } from '@/components/matchday/MatchHeader';
import { OpponentIntelligenceCard } from '@/components/matchday/OpponentIntelligenceCard';
import { SquadAvailabilityAudit } from '@/components/matchday/SquadAvailabilityAudit';
import { PreMatchValidationPanel } from '@/components/matchday/PreMatchValidationPanel';
import { MatchdayTacticsAndLineup } from '@/components/matchday/MatchdayTacticsAndLineup';
import type {
  MatchPreparation,
  OpponentBriefing,
  PreMatchValidationResult,
  PreparationStatus,
} from '@fbm/engine';
import type {
  NextMatchdayResponse,
  SquadAvailabilityResponse,
} from '@/server/services/matchday.service';
import {
  Calendar,
  Eye,
  Users,
  Sliders,
  ShieldCheck,
  Loader2,
  AlertCircle,
} from 'lucide-react';

export default function MatchdayPreparationPage() {
  const params = useParams();
  const router = useRouter();
  const saveId = params.saveId as string;
  const fixtureId = params.fixtureId as string;

  const [activeTab, setActiveTab] = useState<'OVERVIEW' | 'OPPONENT' | 'SQUAD' | 'TACTICS' | 'VALIDATION'>('OVERVIEW');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [fixtureData, setFixtureData] = useState<NextMatchdayResponse | null>(null);
  const [availability, setAvailability] = useState<SquadAvailabilityResponse | null>(null);
  const [opponentReport, setOpponentReport] = useState<OpponentBriefing | null>(null);
  const [preparation, setPreparation] = useState<MatchPreparation | null>(null);

  const [isSaving, setIsSaving] = useState(false);
  const [isValidating, setIsValidating] = useState(false);
  const [isMarkingReady, setIsMarkingReady] = useState(false);
  const [banner, setBanner] = useState<{ variant: 'success' | 'error'; message: string } | null>(null);

  const loadData = async () => {
    try {
      setLoading(true);
      setError(null);

      const [nextRes, availRes, oppRes, prepRes] = await Promise.all([
        fetch(`/api/careers/${saveId}/matchday/next`),
        fetch(`/api/careers/${saveId}/matchday/${fixtureId}/availability`),
        fetch(`/api/careers/${saveId}/matchday/${fixtureId}/opponent-report`),
        fetch(`/api/careers/${saveId}/matchday/${fixtureId}/preparation`),
      ]);

      if (!nextRes.ok || !availRes.ok || !oppRes.ok || !prepRes.ok) {
        throw new Error('Failed to load matchday preparation data.');
      }

      const nextJson = await nextRes.json();
      const availJson = await availRes.json();
      const oppJson = await oppRes.json();
      const prepJson = await prepRes.json();

      setFixtureData(nextJson);
      setAvailability(availJson);
      setOpponentReport(oppJson);
      setPreparation(prepJson);
      setLoading(false);
    } catch (err: any) {
      setError(err.message || 'An error occurred loading match preparation.');
      setLoading(false);
    }
  };

  useEffect(() => {
    if (saveId && fixtureId) {
      loadData();
    }
  }, [saveId, fixtureId]);

  const handleSavePreparation = async (updatedFields: any) => {
    if (!preparation) return;
    setIsSaving(true);
    try {
      const res = await fetch(`/api/careers/${saveId}/matchday/${fixtureId}/preparation`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...updatedFields,
          expectedVersion: preparation.version,
        }),
      });

      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson.error || 'Failed to save preparation.');
      }

      const updated = await res.json();
      setPreparation(updated);
      setBanner({ variant: 'success', message: 'Matchday preparation saved.' });
    } catch (err: any) {
      setBanner({ variant: 'error', message: `Save error: ${err.message}` });
    } finally {
      setIsSaving(false);
    }
  };

  const handleValidate = async () => {
    setIsValidating(true);
    try {
      const res = await fetch(`/api/careers/${saveId}/matchday/${fixtureId}/validate`, {
        method: 'POST',
      });
      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson.error || 'Failed to validate preparation.');
      }
      const validationReport: PreMatchValidationResult = await res.json();
      if (preparation) {
        setPreparation({
          ...preparation,
          validationResults: validationReport,
          preparationStatus: validationReport.valid ? preparation.preparationStatus : 'INVALID',
        });
      }
    } catch (err: any) {
      setBanner({ variant: 'error', message: `Validation error: ${err.message}` });
    } finally {
      setIsValidating(false);
    }
  };

  const handleMarkReady = async () => {
    if (!preparation) return;
    setIsMarkingReady(true);
    try {
      const res = await fetch(`/api/careers/${saveId}/matchday/${fixtureId}/ready`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ expectedVersion: preparation.version }),
      });

      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson.error || 'Failed to mark preparation as ready.');
      }

      const updated: MatchPreparation = await res.json();
      setPreparation(updated);
      setBanner({
        variant: 'success',
        message: 'Match preparation marked as Ready. You can now proceed to kickoff.',
      });
    } catch (err: any) {
      setBanner({ variant: 'error', message: `Cannot mark ready: ${err.message}` });
    } finally {
      setIsMarkingReady(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex flex-col">
        <Navbar saveId={saveId} />
        <div className="flex-1 flex flex-col items-center justify-center p-6 text-slate-400">
          <Loader2 className="w-10 h-10 animate-spin text-emerald-400 mb-3" />
          <h2 className="text-base font-bold text-slate-200">Preparing Matchday Briefing...</h2>
          <p className="text-xs text-slate-500 mt-1">Aggregating scouting, medical clearance & tactical state</p>
        </div>
      </div>
    );
  }

  if (error || !fixtureData?.fixture || !preparation) {
    return (
      <div className="min-h-screen bg-background flex flex-col">
        <Navbar saveId={saveId} />
        <div className="flex-1 flex flex-col items-center justify-center p-6 text-center max-w-md mx-auto">
          <AlertCircle className="w-12 h-12 text-red-400 mb-3" />
          <h2 className="text-lg font-bold text-white mb-1">Matchday Preparation Error</h2>
          <p className="text-xs text-slate-400 mb-4">{error || 'Fixture not found or already completed.'}</p>
          <button
            onClick={() => router.push(`/career/${saveId}/dashboard`)}
            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-semibold"
          >
            Return to Dashboard
          </button>
        </div>
      </div>
    );
  }

  const fixture = fixtureData.fixture;
  const managedClub = fixtureData.managedClub!;
  const opponent = fixtureData.opponent;

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <Navbar saveId={saveId} />

      <main className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 lg:p-8 space-y-6">
        {/* Match Header */}
        <MatchHeader
          saveId={saveId}
          fixture={fixture}
          managedClub={managedClub}
          opponent={opponent}
          preparationStatus={preparation.preparationStatus}
        />

        {/* Navigation Tabs */}
        {banner && (
          <AlertBanner
            variant={banner.variant}
            message={banner.message}
            onDismiss={() => setBanner(null)}
          />
        )}
        <div className="flex items-center gap-2 border-b border-border/80 pb-3 overflow-x-auto">
          {[
            { id: 'OVERVIEW', label: '1. Overview', icon: Calendar },
            { id: 'OPPONENT', label: '2. Opponent', icon: Eye },
            { id: 'SQUAD', label: '3. Squad', icon: Users },
            { id: 'TACTICS', label: '4. Tactics & Selection', icon: Sliders },
            {
              id: 'VALIDATION',
              label: '5. Validation',
              icon: ShieldCheck,
              badge: !preparation.validationResults
                ? 'CHECK'
                : preparation.validationResults.valid
                ? 'READY'
                : 'ERRORS',
            },
          ].map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as any)}
                className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold uppercase tracking-wider transition-all whitespace-nowrap ${
                  isActive
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'bg-card text-slate-400 hover:text-white border border-border/60 hover:bg-card-hover'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{tab.label}</span>
                {tab.badge && (
                  <span
                    className={`text-[9px] px-1.5 py-0.2 rounded font-mono ${
                      tab.badge === 'READY'
                        ? 'bg-emerald-950 text-emerald-300 border border-emerald-500/40'
                        : 'bg-red-950 text-red-300 border border-red-500/40'
                    }`}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Tab 1: Match Overview */}
        {activeTab === 'OVERVIEW' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Standings Comparison Card */}
              <div className="rounded-xl bg-card border border-border p-6 shadow-md">
                <h3 className="text-sm font-bold uppercase tracking-wider text-slate-300 mb-4">
                  Competition Standings Context
                </h3>
                <div className="space-y-4">
                  <div className="p-3 rounded-lg bg-card-hover border border-border/60 flex items-center justify-between">
                    <div>
                      <span className="text-xs text-slate-400 font-mono">Your Club</span>
                      <p className="text-sm font-bold text-white">{managedClub.name}</p>
                    </div>
                    <div className="text-right">
                      <span className="text-xs text-emerald-400 font-mono font-bold">
                        {managedClub.standing ? `Position #${managedClub.standing.position}` : 'N/A'}
                      </span>
                      <p className="text-xs text-slate-400 font-mono">
                        {managedClub.standing ? `${managedClub.standing.points} pts (GD ${managedClub.standing.goalDifference >= 0 ? '+' : ''}${managedClub.standing.goalDifference})` : ''}
                      </p>
                    </div>
                  </div>

                  {opponent && (
                    <div className="p-3 rounded-lg bg-card-hover border border-border/60 flex items-center justify-between">
                      <div>
                        <span className="text-xs text-slate-400 font-mono">Opponent</span>
                        <p className="text-sm font-bold text-white">{opponent.name}</p>
                      </div>
                      <div className="text-right">
                        <span className="text-xs text-slate-300 font-mono font-bold">
                          {opponent.standing ? `Position #${opponent.standing.position}` : 'N/A'}
                        </span>
                        <p className="text-xs text-slate-400 font-mono">
                          {opponent.standing ? `${opponent.standing.points} pts (GD ${opponent.standing.goalDifference >= 0 ? '+' : ''}${opponent.standing.goalDifference})` : ''}
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Match Details & Context Card */}
              <div className="rounded-xl bg-card border border-border p-6 shadow-md">
                <h3 className="text-sm font-bold uppercase tracking-wider text-slate-300 mb-4">
                  Fixture Intelligence
                </h3>
                <div className="space-y-3 text-xs">
                  <div className="flex justify-between py-1.5 border-b border-border/60">
                    <span className="text-slate-400">Competition</span>
                    <span className="font-semibold text-white">{fixture.competitionName}</span>
                  </div>
                  <div className="flex justify-between py-1.5 border-b border-border/60">
                    <span className="text-slate-400">Matchday Round</span>
                    <span className="font-mono text-white">Round {fixture.round}</span>
                  </div>
                  <div className="flex justify-between py-1.5 border-b border-border/60">
                    <span className="text-slate-400">Designation</span>
                    <span className="font-semibold text-emerald-400">
                      {fixture.isHome ? 'Home Match' : 'Away Match'}
                    </span>
                  </div>
                  <div className="flex justify-between py-1.5 border-b border-border/60">
                    <span className="text-slate-400">Stadium / Venue</span>
                    <span className="font-semibold text-white">{fixture.venue || 'Neutral Ground'}</span>
                  </div>
                  <div className="flex justify-between py-1.5">
                    <span className="text-slate-400">Match Stakes</span>
                    <span className="font-mono text-amber-400 font-bold">{fixture.importance}</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Quick summary of opponent & squad availability */}
            <OpponentIntelligenceCard briefing={opponentReport} />
          </div>
        )}

        {/* Tab 2: Opponent Intelligence */}
        {activeTab === 'OPPONENT' && (
          <OpponentIntelligenceCard briefing={opponentReport} />
        )}

        {/* Tab 3: Squad Availability */}
        {activeTab === 'SQUAD' && availability && (
          <SquadAvailabilityAudit
            summary={availability.summary}
            players={availability.players}
          />
        )}

        {/* Tab 4: Tactics & Lineup Selection */}
        {activeTab === 'TACTICS' && availability && (
          <MatchdayTacticsAndLineup
            preparation={preparation}
            squadPlayers={availability.players}
            maxBenchSubstitutes={fixtureData?.maxBenchSubstitutes}
            maxInMatchSubstitutions={fixtureData?.maxInMatchSubstitutions}
            isSaving={isSaving}
            onSave={handleSavePreparation}
          />
        )}

        {/* Tab 5: Validation & Confirmation */}
        {activeTab === 'VALIDATION' && (
          <PreMatchValidationPanel
            validation={preparation.validationResults}
            preparationStatus={preparation.preparationStatus}
            isValidating={isValidating}
            isMarkingReady={isMarkingReady}
            onValidate={handleValidate}
            onMarkReady={handleMarkReady}
            saveId={saveId}
            fixtureId={fixtureId}
          />
        )}
      </main>
    </div>
  );
}
