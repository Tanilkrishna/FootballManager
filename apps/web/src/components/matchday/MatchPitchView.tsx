'use client';

import React from 'react';
import { Shield, AlertCircle } from 'lucide-react';

interface PitchPlayer {
  id: string;
  name: string;
  primaryPosition: string;
  activePosition?: string;
  condition: number;
  yellowCards: number;
  isSentOff: boolean;
  isOnField: boolean;
}

interface MatchPitchViewProps {
  homeClubName: string;
  awayClubName: string;
  homeFormation: string;
  awayFormation: string;
  homePlayers: PitchPlayer[];
  awayPlayers: PitchPlayer[];
  homePossessionPct: number;
  lastEvent?: {
    type: string;
    teamId: string;
    detail?: string;
    minute: number;
  } | null;
  homeClubId: string;
}

function getFormationCoords(formation: string, count: number, isHome: boolean): Array<{ x: number; y: number }> {
  // Honest formation-based layout on a 0..100 x 0..100 pitch (home left->right, away right->left)
  const gk = [{ x: isHome ? 7 : 93, y: 50 }];
  const lines: Record<string, number[]> = {
    '4-3-3': [4, 3, 3],
    '4-2-3-1': [4, 2, 3, 1],
    '3-5-2': [3, 5, 2],
    '4-4-2': [4, 4, 2],
    '5-3-2': [5, 3, 2],
    '3-4-3': [3, 4, 3],
  };
  const shape = lines[formation] || [4, 3, 3];
  const coords = [...gk];
  const totalLines = shape.length;
  shape.forEach((playersInLine, lineIdx) => {
    const xBase = isHome
      ? 20 + (lineIdx / Math.max(1, totalLines - 1)) * 25
      : 80 - (lineIdx / Math.max(1, totalLines - 1)) * 25;
    for (let i = 0; i < playersInLine; i++) {
      const y = ((i + 1) / (playersInLine + 1)) * 84 + 8;
      coords.push({ x: xBase, y });
    }
  });
  return coords.slice(0, count);
}

export function MatchPitchView({
  homeClubName,
  awayClubName,
  homeFormation,
  awayFormation,
  homePlayers,
  awayPlayers,
  homePossessionPct,
  lastEvent,
  homeClubId,
}: MatchPitchViewProps) {
  const activeHome = homePlayers.filter((p) => p.isOnField && !p.isSentOff);
  const activeAway = awayPlayers.filter((p) => p.isOnField && !p.isSentOff);

  const homeCoords = getFormationCoords(homeFormation, activeHome.length, true);
  const awayCoords = getFormationCoords(awayFormation, activeAway.length, false);

  // Event-driven ball zone indicator (honest representation, not fabricated player coordinates)
  let ballX = homePossessionPct >= 52 ? 56 : homePossessionPct <= 48 ? 44 : 50;
  if (lastEvent) {
    const isHomeEv = lastEvent.teamId === homeClubId;
    if (lastEvent.type === 'GOAL' || lastEvent.type === 'SAVE' || lastEvent.type === 'SHOT_OFF_TARGET') {
      ballX = isHomeEv ? 86 : 14;
    } else {
      ballX = isHomeEv ? 60 : 40;
    }
  }

  return (
    <div className="rounded-2xl bg-card border border-border/80 p-4 shadow-lg">
      <div className="flex items-center justify-between text-xs mb-3">
        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
          <span className="font-bold text-white">{homeClubName}</span>
          <span className="font-mono text-[11px] text-slate-400">({homeFormation})</span>
        </div>
        <span className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold flex items-center gap-1">
          <Shield className="w-3 h-3 text-emerald-400" />
          Tactical Pitch View
        </span>
        <div className="flex items-center gap-2">
          <span className="font-mono text-[11px] text-slate-400">({awayFormation})</span>
          <span className="font-bold text-white">{awayClubName}</span>
          <span className="w-2.5 h-2.5 rounded-full bg-sky-400" />
        </div>
      </div>

      {/* Pitch Canvas */}
      <div className="relative w-full h-64 sm:h-72 rounded-xl overflow-hidden border border-emerald-500/30 bg-gradient-to-r from-emerald-950/90 via-emerald-900/75 to-emerald-950/90">
        {/* Pitch Markings */}
        <div className="absolute inset-y-0 left-1/2 w-px bg-white/15" />
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-20 h-20 rounded-full border border-white/15" />
        <div className="absolute top-1/2 left-0 -translate-y-1/2 w-12 h-28 border-r border-y border-white/15" />
        <div className="absolute top-1/2 right-0 -translate-y-1/2 w-12 h-28 border-l border-y border-white/15" />

        {/* Ball Zone Indicator */}
        <div
          className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-4 h-4 rounded-full bg-amber-400 border-2 border-white shadow-[0_0_12px_rgba(251,191,36,0.9)] transition-all duration-500 z-20"
          style={{ left: `${ballX}%` }}
          title={lastEvent?.detail || 'Ball possession zone'}
        />

        {/* Home Players */}
        {activeHome.map((p, idx) => {
          const pos = homeCoords[idx] || { x: 25, y: 50 };
          const condColor =
            p.condition >= 75 ? 'border-emerald-400' : p.condition >= 60 ? 'border-amber-400' : 'border-red-400';
          return (
            <div
              key={p.id}
              className="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center z-10 transition-all duration-300"
              style={{ left: `${pos.x}%`, top: `${pos.y}%` }}
              title={`${p.name} (${p.activePosition || p.primaryPosition}) • ${Math.round(p.condition)}%`}
            >
              <div
                className={`w-6 h-6 rounded-full bg-emerald-700/90 border-2 ${condColor} flex items-center justify-center text-[9px] font-bold text-white shadow`}
              >
                {(p.activePosition || p.primaryPosition).slice(0, 2)}
              </div>
              <span className="mt-0.5 px-1 rounded bg-slate-950/80 text-[9px] text-slate-200 max-w-[60px] truncate">
                {p.name.split(' ').slice(-1)[0]}
              </span>
              {p.yellowCards > 0 && (
                <span className="absolute -top-1 -right-1 w-2 h-2.5 rounded-[1px] bg-amber-400 border border-slate-950" />
              )}
            </div>
          );
        })}

        {/* Away Players */}
        {activeAway.map((p, idx) => {
          const pos = awayCoords[idx] || { x: 75, y: 50 };
          const condColor =
            p.condition >= 75 ? 'border-sky-400' : p.condition >= 60 ? 'border-amber-400' : 'border-red-400';
          return (
            <div
              key={p.id}
              className="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center z-10 transition-all duration-300"
              style={{ left: `${pos.x}%`, top: `${pos.y}%` }}
              title={`${p.name} (${p.activePosition || p.primaryPosition}) • ${Math.round(p.condition)}%`}
            >
              <div
                className={`w-6 h-6 rounded-full bg-sky-700/90 border-2 ${condColor} flex items-center justify-center text-[9px] font-bold text-white shadow`}
              >
                {(p.activePosition || p.primaryPosition).slice(0, 2)}
              </div>
              <span className="mt-0.5 px-1 rounded bg-slate-950/80 text-[9px] text-slate-200 max-w-[60px] truncate">
                {p.name.split(' ').slice(-1)[0]}
              </span>
              {p.yellowCards > 0 && (
                <span className="absolute -top-1 -right-1 w-2 h-2.5 rounded-[1px] bg-amber-400 border border-slate-950" />
              )}
            </div>
          );
        })}
      </div>

      {/* Dismissals / Latest Action Footer */}
      <div className="mt-2.5 flex items-center justify-between text-[11px] text-slate-400">
        <span>
          Active: {activeHome.length}v{activeAway.length}
        </span>
        {lastEvent ? (
          <span className="truncate max-w-md text-slate-300 flex items-center gap-1">
            <AlertCircle className="w-3 h-3 text-amber-400 shrink-0" />
            {lastEvent.minute}&apos; {lastEvent.detail}
          </span>
        ) : (
          <span>Formation-driven tactical view</span>
        )}
      </div>
    </div>
  );
}
