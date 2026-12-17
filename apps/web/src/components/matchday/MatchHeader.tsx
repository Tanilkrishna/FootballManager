'use client';

import React from 'react';
import Link from 'next/link';
import { ClubBadge } from '../shared/ClubBadge';
import { FormBadge } from '../shared/FormBadge';
import { formatDateTime } from '@/lib/formatting';
import {
  Calendar,
  MapPin,
  Trophy,
  ShieldCheck,
  ShieldAlert,
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
} from 'lucide-react';
import type { PreparationStatus } from '@fbm/engine';

interface MatchHeaderProps {
  saveId: string;
  fixture: {
    id: string;
    competitionName: string;
    round: number;
    matchday?: number;
    scheduledDate: string;
    isHome: boolean;
    venue: string | null;
    status: string;
    importance: string;
  };
  managedClub: {
    name: string;
    shortName: string;
    primaryColor: string;
    secondaryColor: string;
    recentForm?: Array<{ result: 'W' | 'D' | 'L'; score: string; opponentShortName: string }>;
  };
  opponent?: {
    name: string;
    shortName: string;
    primaryColor: string;
    secondaryColor: string;
    recentForm?: Array<{ result: 'W' | 'D' | 'L'; score: string; opponentShortName: string }>;
  };
  preparationStatus: PreparationStatus;
}

export function MatchHeader({
  saveId,
  fixture,
  managedClub,
  opponent,
  preparationStatus,
}: MatchHeaderProps) {
  const getStatusBadge = () => {
    switch (preparationStatus) {
      case 'READY':
        return (
          <span className="flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
            <CheckCircle2 className="w-3.5 h-3.5" />
            PREPARATION READY
          </span>
        );
      case 'INVALID':
        return (
          <span className="flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-red-500/20 text-red-400 border border-red-500/30">
            <ShieldAlert className="w-3.5 h-3.5" />
            VALIDATION ERRORS
          </span>
        );
      case 'INCOMPLETE':
        return (
          <span className="flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-amber-500/20 text-amber-400 border border-amber-500/30">
            <AlertTriangle className="w-3.5 h-3.5" />
            INCOMPLETE LINEUP
          </span>
        );
      case 'DRAFT':
      default:
        return (
          <span className="flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-blue-500/20 text-blue-400 border border-blue-500/30">
            <ShieldCheck className="w-3.5 h-3.5" />
            PREPARATION DRAFT
          </span>
        );
    }
  };

  return (
    <div className="rounded-xl bg-card border border-border p-6 shadow-md mb-6">
      {/* Top Bar with back link & competition pill */}
      <div className="flex items-center justify-between pb-4 mb-4 border-b border-border/60">
        <div className="flex items-center gap-3">
          <Link
            href={`/career/${saveId}/dashboard`}
            className="flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-white transition-colors py-1 px-2.5 rounded bg-card-hover border border-border/80"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Dashboard
          </Link>
          <div className="flex items-center gap-2 text-slate-300">
            <Trophy className="w-4 h-4 text-emerald-400" />
            <span className="text-sm font-bold tracking-wide uppercase">
              {fixture.competitionName}
            </span>
            {fixture.matchday && (
              <span className="text-xs text-slate-400 font-mono">
                • Matchday {fixture.matchday}
              </span>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2">
          {getStatusBadge()}
        </div>
      </div>

      {/* Fixture Matchup Banner (Home always Left, Away always Right) */}
      {(() => {
        const homeSide = fixture.isHome
          ? { club: managedClub, isManaged: true }
          : { club: opponent, isManaged: false };
        const awaySide = fixture.isHome
          ? { club: opponent, isManaged: false }
          : { club: managedClub, isManaged: true };

        return (
          <div className="grid grid-cols-1 md:grid-cols-3 items-center gap-6 py-2">
            {/* Home Club */}
            <div className="flex flex-col items-center text-center">
              {homeSide.club ? (
                <>
                  <ClubBadge
                    name={homeSide.club.name}
                    shortName={homeSide.club.shortName}
                    primaryColor={homeSide.club.primaryColor}
                    secondaryColor={homeSide.club.secondaryColor}
                    size="lg"
                    className="mb-2"
                  />
                  <h2 className="text-lg font-bold text-white leading-tight">
                    {homeSide.club.name}
                  </h2>
                  <span
                    className={`text-xs font-mono uppercase font-semibold mt-0.5 ${
                      homeSide.isManaged ? 'text-emerald-400' : 'text-slate-400'
                    }`}
                  >
                    {homeSide.isManaged ? 'Home (Your Club)' : 'Home'}
                  </span>
                  {homeSide.club.recentForm && homeSide.club.recentForm.length > 0 && (
                    <div className="flex items-center gap-1 mt-2">
                      {homeSide.club.recentForm.map((item, idx) => (
                        <FormBadge
                          key={idx}
                          result={item.result}
                          score={item.score}
                          opponent={item.opponentShortName}
                        />
                      ))}
                    </div>
                  )}
                </>
              ) : (
                <div className="text-sm text-slate-400 italic">Home Club TBD</div>
              )}
            </div>

            {/* Center Kickoff Details */}
            <div className="flex flex-col items-center text-center px-4">
              <div className="text-2xl font-black tracking-wider text-slate-300 mb-1 font-mono">
                VS
              </div>
              <div className="flex items-center gap-1.5 text-xs text-slate-300 font-mono mt-1">
                <Calendar className="w-3.5 h-3.5 text-emerald-400" />
                <span>{formatDateTime(fixture.scheduledDate)}</span>
              </div>
              {fixture.venue && (
                <div className="flex items-center gap-1.5 text-xs text-slate-400 mt-1">
                  <MapPin className="w-3 h-3 text-slate-500" />
                  <span>{fixture.venue}</span>
                </div>
              )}
              <span className="mt-2 text-[10px] uppercase font-mono tracking-wider px-2 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700">
                Fixture Status: {fixture.status}
              </span>
            </div>

            {/* Away Club */}
            <div className="flex flex-col items-center text-center">
              {awaySide.club ? (
                <>
                  <ClubBadge
                    name={awaySide.club.name}
                    shortName={awaySide.club.shortName}
                    primaryColor={awaySide.club.primaryColor}
                    secondaryColor={awaySide.club.secondaryColor}
                    size="lg"
                    className="mb-2"
                  />
                  <h2 className="text-lg font-bold text-white leading-tight">
                    {awaySide.club.name}
                  </h2>
                  <span
                    className={`text-xs font-mono uppercase font-semibold mt-0.5 ${
                      awaySide.isManaged ? 'text-emerald-400' : 'text-slate-400'
                    }`}
                  >
                    {awaySide.isManaged ? 'Away (Your Club)' : 'Away'}
                  </span>
                  {awaySide.club.recentForm && awaySide.club.recentForm.length > 0 && (
                    <div className="flex items-center gap-1 mt-2">
                      {awaySide.club.recentForm.map((item, idx) => (
                        <FormBadge
                          key={idx}
                          result={item.result}
                          score={item.score}
                          opponent={item.opponentShortName}
                        />
                      ))}
                    </div>
                  )}
                </>
              ) : (
                <div className="text-sm text-slate-400 italic">Away Club TBD</div>
              )}
            </div>
          </div>
        );
      })()}
    </div>
  );
}
