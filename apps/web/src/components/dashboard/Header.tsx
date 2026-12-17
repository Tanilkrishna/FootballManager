'use client';

import React from 'react';
import { ClubBadge } from '../shared/ClubBadge';
import type { CareerProgressionState } from '@/server/services/career.service';
import { Play, FastForward, Loader2, Trophy, Shield, ClipboardCheck, Swords } from 'lucide-react';

interface HeaderProps {
  club: {
    id: string;
    name: string;
    shortName: string;
    competitionName: string;
    country: string;
    reputation: number;
    primaryColor: string;
    secondaryColor: string;
    stadiumName: string | null;
  };
  manager: {
    name: string;
    nationality: string;
    tacticalPhilosophy: string;
  };
  leaguePosition?: number;
  totalTeams?: number;
  isAdvancing: boolean;
  progression?: CareerProgressionState;
  onAdvanceDay: () => void;
  onAdvanceToMatch?: () => void;
  onNavigateMatchday?: (fixtureId: string, live?: boolean) => void;
  onOpenInbox?: () => void;
}

export function DashboardHeader({
  club,
  manager,
  leaguePosition,
  totalTeams,
  isAdvancing,
  progression,
  onAdvanceDay,
  onAdvanceToMatch,
  onNavigateMatchday,
  onOpenInbox,
}: HeaderProps) {
  const canAdvance = progression ? progression.canAdvance : true;
  const permitted = progression?.permittedActions ?? ['ADVANCE_DAY'];
  const showAdvanceToMatch = Boolean(onAdvanceToMatch && canAdvance && permitted.includes('ADVANCE_TO_MATCH'));
  const isMatchdayDue =
    progression?.status === 'MATCH_PREPARATION_REQUIRED' || progression?.status === 'MATCHDAY_READY';
  const isMatchActive = progression?.status === 'MATCH_IN_PROGRESS';
  const isPostMatchPending = progression?.status === 'POST_MATCH_PENDING';
  const isDecisionRequired = progression?.status === 'DECISION_REQUIRED';
  return (
    <div className="relative overflow-hidden rounded-2xl bg-card border border-border p-5 sm:p-6 shadow-xl mb-6">
      {/* Decorative background glow */}
      <div
        className="absolute -right-20 -top-20 w-80 h-80 rounded-full blur-3xl opacity-15 pointer-events-none"
        style={{ backgroundColor: club.primaryColor || '#10b981' }}
      />

      <div className="relative flex flex-col md:flex-row md:items-center justify-between gap-5">
        {/* Left: Club Identity & Status */}
        <div className="flex items-center gap-4">
          <ClubBadge
            name={club.name}
            shortName={club.shortName}
            primaryColor={club.primaryColor}
            secondaryColor={club.secondaryColor}
            size="lg"
          />

          <div>
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
                {club.name}
              </h1>
              <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-white/10 text-slate-300 border border-white/10">
                {club.competitionName}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-400">
              {leaguePosition !== undefined && totalTeams !== undefined && (
                <span className="flex items-center gap-1 font-mono text-emerald-400 font-semibold bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20">
                  <Trophy className="w-3.5 h-3.5" />
                  Position: {leaguePosition} of {totalTeams}
                </span>
              )}

              <span className="flex items-center gap-1">
                <Shield className="w-3.5 h-3.5 text-cyan-400" />
                Reputation: {club.reputation}/100
              </span>

              {club.stadiumName && (
                <span className="hidden sm:inline-block">
                  🏟️ {club.stadiumName}
                </span>
              )}

              <span className="px-2 py-0.5 rounded bg-slate-800/80 text-slate-300 font-mono text-[11px] border border-slate-700">
                {manager.tacticalPhilosophy}
              </span>
            </div>
          </div>
        </div>

        {/* Right: Authoritative Progression Controls */}
        <div className="flex flex-col items-stretch md:items-end gap-2 self-stretch md:self-auto justify-end">
          <div className="flex flex-wrap items-center gap-2.5 justify-end">
            {isMatchdayDue && progression?.fixtureId && onNavigateMatchday ? (
              <>
                <button
                  onClick={() => onNavigateMatchday(progression.fixtureId!, false)}
                  disabled={isAdvancing}
                  className="px-5 py-3 rounded-xl font-bold text-sm tracking-wide transition-all shadow-lg flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-500 active:scale-[0.98] text-white shadow-emerald-900/30"
                >
                  <ClipboardCheck className="w-4 h-4" />
                  <span>{progression.status === 'MATCHDAY_READY' ? 'Review Preparation' : 'Prepare Match'}</span>
                </button>
                {progression.status === 'MATCHDAY_READY' && (
                  <button
                    onClick={() => onNavigateMatchday(progression.fixtureId!, true)}
                    disabled={isAdvancing}
                    className="px-5 py-3 rounded-xl font-bold text-sm tracking-wide transition-all shadow-lg flex items-center justify-center gap-2 bg-cyan-600 hover:bg-cyan-500 active:scale-[0.98] text-white shadow-cyan-900/30"
                  >
                    <Swords className="w-4 h-4" />
                    <span>Play Match</span>
                  </button>
                )}
              </>
            ) : isMatchActive && progression?.fixtureId && onNavigateMatchday ? (
              <button
                onClick={() => onNavigateMatchday(progression.fixtureId!, true)}
                className="px-5 py-3 rounded-xl font-bold text-sm tracking-wide transition-all shadow-lg flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-500 text-white"
              >
                <Play className="w-4 h-4 fill-white" />
                <span>Resume Match</span>
              </button>
            ) : isPostMatchPending && progression?.fixtureId && onNavigateMatchday ? (
              <button
                onClick={() => onNavigateMatchday(progression.fixtureId!, true)}
                className="px-5 py-3 rounded-xl font-bold text-sm tracking-wide transition-all shadow-lg flex items-center justify-center gap-2 bg-amber-600 hover:bg-amber-500 text-white"
              >
                <ClipboardCheck className="w-4 h-4" />
                <span>Complete Post-Match</span>
              </button>
            ) : isDecisionRequired && onOpenInbox ? (
              <button
                onClick={onOpenInbox}
                className="px-5 py-3 rounded-xl font-bold text-sm tracking-wide transition-all shadow-lg flex items-center justify-center gap-2 bg-amber-600 hover:bg-amber-500 text-white"
              >
                <ClipboardCheck className="w-4 h-4" />
                <span>Resolve Mandatory Decision</span>
              </button>
            ) : (
              <>
                {showAdvanceToMatch && (
                  <button
                    onClick={onAdvanceToMatch}
                    disabled={isAdvancing || !canAdvance}
                    className={`px-4 py-3 rounded-xl font-bold text-sm tracking-wide transition-all border flex items-center justify-center gap-2 ${
                      isAdvancing || !canAdvance
                        ? 'bg-slate-900 text-slate-500 border-slate-800 cursor-not-allowed'
                        : 'bg-slate-800 hover:bg-slate-700 text-slate-100 border-slate-700 active:scale-[0.98]'
                    }`}
                  >
                    <FastForward className="w-4 h-4 text-emerald-400" />
                    <span>Advance to Match</span>
                  </button>
                )}
                <button
                  onClick={onAdvanceDay}
                  disabled={isAdvancing || !canAdvance}
                  className={`px-6 py-3 rounded-xl font-bold text-sm tracking-wide transition-all shadow-lg flex items-center justify-center gap-2.5 ${
                    isAdvancing || !canAdvance
                      ? 'bg-emerald-950 text-emerald-300/60 border border-emerald-800/60 cursor-not-allowed opacity-80'
                      : 'bg-emerald-600 hover:bg-emerald-500 active:scale-[0.98] text-white shadow-emerald-900/30 hover:shadow-emerald-900/50'
                  }`}
                >
                  {isAdvancing ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin text-emerald-400" />
                      <span>Advancing...</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-4 h-4 fill-white" />
                      <span>Advance Day</span>
                    </>
                  )}
                </button>
              </>
            )}
          </div>
          {progression?.blockingReason && (
            <p className="text-[11px] text-amber-300/90 text-right max-w-md">
              {progression.blockingReason}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
