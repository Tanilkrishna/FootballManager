'use client';

import React, { useState } from 'react';
import { StandingEntry } from '@fbm/engine';
import { Trophy, ChevronDown, ChevronUp } from 'lucide-react';

interface StandingsWidgetProps {
  standings: Array<StandingEntry & { isUserClub: boolean }>;
  competitionName: string;
}

export function StandingsWidget({ standings, competitionName }: StandingsWidgetProps) {
  const [expanded, setExpanded] = useState(false);

  if (!standings || standings.length === 0) {
    return (
      <div className="rounded-xl bg-card border border-border p-6 shadow-md mb-6">
        <div className="flex items-center gap-2 mb-3 text-slate-300">
          <Trophy className="w-4 h-4 text-emerald-400" />
          <h2 className="text-xs font-bold uppercase tracking-wider">
            League Standings — {competitionName}
          </h2>
        </div>
        <p className="text-xs text-slate-400 italic">
          Standings data is not currently available for this competition.
        </p>
      </div>
    );
  }

  const topSix = standings.slice(0, 6);
  const userIdx = standings.findIndex((s) => s.isUserClub);
  const userOutsideTopSix = userIdx >= 6;
  const displayedRows = expanded
    ? standings.map((entry, idx) => ({ entry, actualIdx: idx, isGapBefore: false }))
    : [
        ...topSix.map((entry, idx) => ({ entry, actualIdx: idx, isGapBefore: false })),
        ...(userOutsideTopSix
          ? [{ entry: standings[userIdx], actualIdx: userIdx, isGapBefore: userIdx > 6 }]
          : []),
      ];

  return (
    <div className="rounded-xl bg-card border border-border p-5 sm:p-6 shadow-md mb-6">
      <div className="flex items-center justify-between border-b border-border/60 pb-3 mb-3 gap-2">
        <div className="flex items-center gap-2">
          <Trophy className="w-4 h-4 text-emerald-400" />
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-300">
            {competitionName} Standings
          </h2>
        </div>
        {standings.length > 6 ? (
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="text-[11px] font-mono text-emerald-400 hover:text-emerald-300 flex items-center gap-1"
          >
            {expanded ? (
              <>
                <span>Compact (Top 6)</span>
                <ChevronUp className="w-3.5 h-3.5" />
              </>
            ) : (
              <>
                <span>Show Full Table ({standings.length})</span>
                <ChevronDown className="w-3.5 h-3.5" />
              </>
            )}
          </button>
        ) : (
          <span className="text-[11px] font-mono text-slate-400">League Table</span>
        )}
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-border/40 text-[11px] font-mono text-slate-400 uppercase tracking-wider">
              <th className="py-2.5 px-2 w-8 text-center">#</th>
              <th className="py-2.5 px-3">Club</th>
              <th className="py-2.5 px-2 text-center w-8">P</th>
              <th className="py-2.5 px-2 text-center w-8">W</th>
              <th className="py-2.5 px-2 text-center w-8">D</th>
              <th className="py-2.5 px-2 text-center w-8">L</th>
              <th className="py-2.5 px-2 text-center w-10 hidden sm:table-cell">GF</th>
              <th className="py-2.5 px-2 text-center w-10 hidden sm:table-cell">GA</th>
              <th className="py-2.5 px-2 text-center w-10">GD</th>
              <th className="py-2.5 px-3 text-right font-bold w-12 text-slate-200">Pts</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/20">
            {displayedRows.map(({ entry, actualIdx, isGapBefore }) => {
              const isChampionsLeague = actualIdx < 4;
              const isRelegation = actualIdx >= standings.length - 3;
              const isUser = entry.isUserClub;

              return (
                <React.Fragment key={entry.clubId}>
                  {isGapBefore && (
                    <tr>
                      <td colSpan={10} className="py-1 text-center text-[10px] font-mono text-slate-500">
                        • • •
                      </td>
                    </tr>
                  )}
                  <tr
                    className={`transition-colors font-medium ${
                      isUser
                        ? 'bg-emerald-500/15 text-white font-bold border-l-4 border-l-emerald-400 shadow-inner'
                        : 'hover:bg-card-hover/40 text-slate-300'
                    }`}
                  >
                    <td className="py-2.5 px-2 text-center font-mono">
                      <span
                        className={`inline-flex items-center justify-center w-5 h-5 rounded text-[11px] font-bold ${
                          isChampionsLeague
                            ? 'text-cyan-400 bg-cyan-500/10'
                            : isRelegation
                            ? 'text-red-400 bg-red-500/10'
                            : 'text-slate-400'
                        }`}
                      >
                        {entry.position || actualIdx + 1}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 truncate max-w-[140px] sm:max-w-none">
                      <span className="flex items-center gap-2">
                        <span className="truncate">{entry.clubName}</span>
                        {isUser && (
                          <span className="px-1.5 py-0.2 rounded text-[9px] font-mono bg-emerald-500 text-slate-950 font-black">
                            YOU
                          </span>
                        )}
                      </span>
                    </td>
                    <td className="py-2.5 px-2 text-center font-mono">{entry.played}</td>
                    <td className="py-2.5 px-2 text-center font-mono text-slate-400">{entry.won}</td>
                    <td className="py-2.5 px-2 text-center font-mono text-slate-400">{entry.drawn}</td>
                    <td className="py-2.5 px-2 text-center font-mono text-slate-400">{entry.lost}</td>
                    <td className="py-2.5 px-2 text-center font-mono text-slate-400 hidden sm:table-cell">
                      {entry.goalsFor}
                    </td>
                    <td className="py-2.5 px-2 text-center font-mono text-slate-400 hidden sm:table-cell">
                      {entry.goalsAgainst}
                    </td>
                    <td
                      className={`py-2.5 px-2 text-center font-mono font-semibold ${
                        entry.goalDifference > 0
                          ? 'text-emerald-400'
                          : entry.goalDifference < 0
                          ? 'text-red-400'
                          : 'text-slate-400'
                      }`}
                    >
                      {entry.goalDifference > 0 ? `+${entry.goalDifference}` : entry.goalDifference}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-black text-sm text-slate-100">
                      {entry.points}
                    </td>
                  </tr>
                </React.Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
