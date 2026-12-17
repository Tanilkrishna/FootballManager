'use client';

import React from 'react';
import type { Formation, Position } from '@fbm/engine';
import { RatingBadge } from '../shared/RatingBadge';
import { TACTICAL_ROLES_BY_POSITION } from '@/lib/constants';
import type { StartingPlayerSlotDto } from '@/server/services/tactics.service';

interface PitchCoordinates {
  [slotId: string]: { x: number; y: number };
}

const FORMATION_COORDINATES: Record<Formation, PitchCoordinates> = {
  '4-3-3': {
    gk: { x: 50, y: 88 },
    lb: { x: 15, y: 70 },
    cb1: { x: 38, y: 72 },
    cb2: { x: 62, y: 72 },
    rb: { x: 85, y: 70 },
    dm: { x: 50, y: 55 },
    cm1: { x: 32, y: 42 },
    cm2: { x: 68, y: 42 },
    lw: { x: 18, y: 22 },
    st: { x: 50, y: 15 },
    rw: { x: 82, y: 22 },
  },
  '4-2-3-1': {
    gk: { x: 50, y: 88 },
    lb: { x: 15, y: 70 },
    cb1: { x: 38, y: 72 },
    cb2: { x: 62, y: 72 },
    rb: { x: 85, y: 70 },
    dm1: { x: 35, y: 56 },
    dm2: { x: 65, y: 56 },
    lam: { x: 20, y: 34 },
    cam: { x: 50, y: 32 },
    ram: { x: 80, y: 34 },
    st: { x: 50, y: 15 },
  },
  '4-4-2': {
    gk: { x: 50, y: 88 },
    lb: { x: 15, y: 70 },
    cb1: { x: 38, y: 72 },
    cb2: { x: 62, y: 72 },
    rb: { x: 85, y: 70 },
    lm: { x: 16, y: 44 },
    cm1: { x: 38, y: 46 },
    cm2: { x: 62, y: 46 },
    rm: { x: 84, y: 44 },
    st1: { x: 35, y: 16 },
    st2: { x: 65, y: 16 },
  },
  '3-5-2': {
    gk: { x: 50, y: 88 },
    cb1: { x: 26, y: 72 },
    cb2: { x: 50, y: 74 },
    cb3: { x: 74, y: 72 },
    lwb: { x: 12, y: 50 },
    dm: { x: 50, y: 56 },
    cm1: { x: 32, y: 40 },
    cm2: { x: 68, y: 40 },
    rwb: { x: 88, y: 50 },
    st1: { x: 36, y: 16 },
    st2: { x: 64, y: 16 },
  },
  '3-4-3': {
    gk: { x: 50, y: 88 },
    cb1: { x: 26, y: 72 },
    cb2: { x: 50, y: 74 },
    cb3: { x: 74, y: 72 },
    lm: { x: 15, y: 46 },
    cm1: { x: 38, y: 48 },
    cm2: { x: 62, y: 48 },
    rm: { x: 85, y: 46 },
    lw: { x: 20, y: 20 },
    st: { x: 50, y: 15 },
    rw: { x: 80, y: 20 },
  },
  '5-3-2': {
    gk: { x: 50, y: 88 },
    lwb: { x: 12, y: 66 },
    cb1: { x: 31, y: 72 },
    cb2: { x: 50, y: 74 },
    cb3: { x: 69, y: 72 },
    rwb: { x: 88, y: 66 },
    dm: { x: 50, y: 54 },
    cm1: { x: 32, y: 40 },
    cm2: { x: 68, y: 40 },
    st1: { x: 36, y: 16 },
    st2: { x: 64, y: 16 },
  },
};

interface PitchBoardProps {
  formation: Formation;
  starters: StartingPlayerSlotDto[];
  captainId: string;
  selectedPlayerId: string | null;
  onSelectSlot: (player: StartingPlayerSlotDto) => void;
  onRoleChange: (playerId: string, role: string) => void;
}

export function PitchBoard({
  formation,
  starters,
  captainId,
  selectedPlayerId,
  onSelectSlot,
  onRoleChange,
}: PitchBoardProps) {
  const coordinates = FORMATION_COORDINATES[formation] || FORMATION_COORDINATES['4-3-3'];

  return (
    <div className="relative w-full aspect-[3/4] max-w-[560px] mx-auto rounded-2xl bg-gradient-to-b from-[#113824] via-[#0d2e1c] to-[#092215] border-2 border-[#1e5837] overflow-hidden shadow-2xl select-none">
      {/* Authentic Pitch Field Markings */}
      {/* Outer Pitch Border */}
      <div className="absolute inset-3 border-2 border-white/20 pointer-events-none rounded" />

      {/* Center Line */}
      <div className="absolute left-3 right-3 top-1/2 -translate-y-1/2 h-[2px] bg-white/20 pointer-events-none" />

      {/* Center Circle */}
      <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-28 h-28 rounded-full border-2 border-white/20 pointer-events-none" />
      <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-2 h-2 rounded-full bg-white/30 pointer-events-none" />

      {/* Top Penalty Box (Opposition) */}
      <div className="absolute top-3 left-1/2 -translate-x-1/2 w-48 h-20 border-2 border-t-0 border-white/20 pointer-events-none" />
      <div className="absolute top-3 left-1/2 -translate-x-1/2 w-24 h-8 border-2 border-t-0 border-white/20 pointer-events-none" />

      {/* Bottom Penalty Box (Own Team) */}
      <div className="absolute bottom-3 left-1/2 -translate-x-1/2 w-48 h-20 border-2 border-b-0 border-white/20 pointer-events-none" />
      <div className="absolute bottom-3 left-1/2 -translate-x-1/2 w-24 h-8 border-2 border-b-0 border-white/20 pointer-events-none" />
      <div className="absolute bottom-16 left-1/2 -translate-x-1/2 w-2 h-2 rounded-full bg-white/30 pointer-events-none" />

      {/* Grass Mowed Stripes subtle pattern */}
      <div className="absolute inset-0 bg-[linear-gradient(rgba(255,255,255,0.02)_50%,transparent_50%)] bg-[length:100%_8%] pointer-events-none" />

      {/* Render 11 Starting Player Slots */}
      {starters.map((player) => {
        const coords = coordinates[player.slotId] || { x: 50, y: 50 };
        const isSelected = selectedPlayerId === player.id;
        const isCaptain = captainId === player.id;
        const availableRoles = TACTICAL_ROLES_BY_POSITION[player.assignedPosition] || ['Standard'];

        return (
          <div
            key={player.slotId}
            style={{
              left: `${coords.x}%`,
              top: `${coords.y}%`,
            }}
            className="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center group cursor-pointer z-10 transition-transform hover:scale-105"
            onClick={() => onSelectSlot(player)}
          >
            {/* Player Token Circle */}
            <div
              className={`relative w-11 h-11 sm:w-12 sm:h-12 rounded-full flex flex-col items-center justify-center font-bold text-white shadow-lg transition-all ${
                isSelected
                  ? 'bg-amber-500 ring-4 ring-amber-300 ring-offset-2 ring-offset-black scale-110'
                  : 'bg-slate-900/90 border-2 border-emerald-400/80 hover:border-emerald-300'
              }`}
            >
              {/* Position Tag */}
              <span className="text-[10px] font-mono leading-none tracking-tight text-slate-200">
                {player.assignedPosition}
              </span>

              {/* OVR Rating */}
              <span className="text-xs font-extrabold text-emerald-400 leading-none mt-0.5">
                {player.overallRating}
              </span>

              {/* Captain Badge */}
              {isCaptain && (
                <span className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-amber-400 text-slate-950 text-[10px] font-extrabold flex items-center justify-center shadow">
                  C
                </span>
              )}
            </div>

            {/* Player Name Banner */}
            <div className="mt-1 px-1.5 py-0.5 rounded bg-black/85 backdrop-blur-sm border border-white/10 text-center max-w-[90px] sm:max-w-[105px]">
              <div className="text-[11px] font-bold text-white truncate leading-tight">
                {player.name.split(' ').pop()}
              </div>

              {/* Tactical Role Dropdown */}
              <div
                className="mt-0.5"
                onClick={(e) => e.stopPropagation()}
              >
                <select
                  value={player.role || availableRoles[0]}
                  onChange={(e) => onRoleChange(player.id, e.target.value)}
                  className="bg-transparent text-[9px] text-emerald-400 font-mono tracking-tight text-center focus:outline-none cursor-pointer hover:underline max-w-[85px] truncate"
                >
                  {availableRoles.map((role) => (
                    <option key={role} value={role} className="bg-slate-900 text-white">
                      {role}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
