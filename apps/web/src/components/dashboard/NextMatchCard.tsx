import React from 'react';
import Link from 'next/link';
import { ClubBadge } from '../shared/ClubBadge';
import { FormBadge } from '../shared/FormBadge';
import { formatDateTime } from '@/lib/formatting';
import { Calendar, MapPin, Trophy, ShieldAlert, CheckCircle2, Sliders, ArrowRight } from 'lucide-react';

interface NextMatchCardProps {
  nextFixture: {
    id: string;
    opponent: {
      id: string;
      name: string;
      shortName: string;
      reputation: number;
    };
    competitionName: string;
    scheduledDate: string;
    isHome: boolean;
    venue: string | null;
    userClubForm: Array<{ result: 'W' | 'D' | 'L'; score: string; opponentShortName: string }>;
    opponentForm: Array<{ result: 'W' | 'D' | 'L'; score: string; opponentShortName: string }>;
  } | null;
  userClub: {
    name: string;
    shortName: string;
    primaryColor: string;
    secondaryColor: string;
  };
  saveId?: string;
}

export function NextMatchCard({ nextFixture, userClub, saveId }: NextMatchCardProps) {
  if (!nextFixture) {
    return (
      <div className="rounded-xl bg-card border border-border p-6 shadow-md mb-6">
        <div className="flex items-center gap-2 text-slate-400 mb-3">
          <Calendar className="w-4 h-4 text-emerald-400" />
          <h2 className="text-sm font-bold uppercase tracking-wider text-slate-300">
            Next Fixture
          </h2>
        </div>
        <div className="p-8 text-center rounded-lg bg-card-hover/40 border border-dashed border-border flex flex-col items-center justify-center">
          <CheckCircle2 className="w-10 h-10 text-emerald-500 mb-2 opacity-60" />
          <p className="text-base font-semibold text-slate-200">No Upcoming Fixtures Scheduled</p>
          <p className="text-xs text-slate-400 max-w-sm mt-1">
            All scheduled matches for this season have concluded or future competition rounds have not yet been drawn.
          </p>
        </div>
      </div>
    );
  }

  const { opponent, competitionName, scheduledDate, isHome, venue, userClubForm, opponentForm } =
    nextFixture;

  const homeSide = isHome
    ? { club: userClub, form: userClubForm, isManaged: true }
    : {
        club: { ...opponent, primaryColor: '#1e293b', secondaryColor: '#f8fafc' },
        form: opponentForm,
        isManaged: false,
      };
  const awaySide = isHome
    ? {
        club: { ...opponent, primaryColor: '#1e293b', secondaryColor: '#f8fafc' },
        form: opponentForm,
        isManaged: false,
      }
    : { club: userClub, form: userClubForm, isManaged: true };

  return (
    <div className="rounded-xl bg-card border border-border p-5 sm:p-6 shadow-md mb-6">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-border/60 pb-3 mb-4">
        <div className="flex items-center gap-2">
          <Calendar className="w-4 h-4 text-emerald-400" />
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-300">
            Next Match
          </h2>
        </div>
        <span className="text-xs font-medium text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20">
          {competitionName}
        </span>
      </div>

      {/* Matchup Banner (Home always Left, Away always Right) */}
      <div className="grid grid-cols-3 items-center py-3">
        {/* Home Club */}
        <div className="flex flex-col items-center text-center">
          <ClubBadge
            name={homeSide.club.name}
            shortName={homeSide.club.shortName}
            primaryColor={homeSide.club.primaryColor}
            secondaryColor={homeSide.club.secondaryColor}
            size="lg"
            className="mb-2"
          />
          <span className="text-sm font-bold text-white leading-tight">
            {homeSide.club.name}
          </span>
          <span
            className={`text-[11px] font-mono font-semibold uppercase mt-0.5 ${
              homeSide.isManaged ? 'text-emerald-400' : 'text-slate-400'
            }`}
          >
            {homeSide.isManaged ? 'Home (Your Club)' : 'Home'}
          </span>

          {/* Form */}
          {homeSide.form && homeSide.form.length > 0 && (
            <div className="flex items-center gap-1 mt-2.5">
              {homeSide.form.map((item, idx) => (
                <FormBadge
                  key={idx}
                  result={item.result}
                  score={item.score}
                  opponent={item.opponentShortName}
                />
              ))}
            </div>
          )}
        </div>

        {/* VS / Schedule details */}
        <div className="flex flex-col items-center justify-center text-center px-2">
          <div className="w-9 h-9 rounded-full bg-border flex items-center justify-center font-black text-xs text-slate-300 mb-1.5 border border-white/5">
            VS
          </div>
          <p className="text-xs font-mono font-medium text-slate-200">
            {formatDateTime(scheduledDate)}
          </p>
          {venue && (
            <p className="text-[11px] text-slate-400 flex items-center gap-1 mt-1 truncate max-w-full">
              <MapPin className="w-3 h-3 text-slate-500 shrink-0" />
              <span className="truncate">{venue}</span>
            </p>
          )}
        </div>

        {/* Away Club */}
        <div className="flex flex-col items-center text-center">
          <ClubBadge
            name={awaySide.club.name}
            shortName={awaySide.club.shortName}
            primaryColor={awaySide.club.primaryColor}
            secondaryColor={awaySide.club.secondaryColor}
            size="lg"
            className="mb-2"
          />
          <span className="text-sm font-bold text-white leading-tight">
            {awaySide.club.name}
          </span>
          <span
            className={`text-[11px] font-mono font-semibold uppercase mt-0.5 ${
              awaySide.isManaged ? 'text-emerald-400' : 'text-slate-400'
            }`}
          >
            {awaySide.isManaged ? 'Away (Your Club)' : 'Away'}
          </span>

          {/* Form */}
          {awaySide.form && awaySide.form.length > 0 && (
            <div className="flex items-center gap-1 mt-2.5">
              {awaySide.form.map((item, idx) => (
                <FormBadge
                  key={idx}
                  result={item.result}
                  score={item.score}
                  opponent={item.opponentShortName}
                />
              ))}
            </div>
          )}
        </div>
      </div>

      {saveId && (
        <div className="mt-4 pt-3 border-t border-border/60 flex items-center justify-between">
          <span className="text-[11px] font-mono text-slate-400">
            Kickoff preparation & tactical briefing
          </span>
          <Link
            href={`/career/${saveId}/matchday/${nextFixture.id}`}
            className="flex items-center gap-2 px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-bold transition-all shadow-sm"
          >
            <Sliders className="w-3.5 h-3.5" />
            <span>Prepare Matchday</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      )}
    </div>
  );
}
