'use client';

import React, { useState } from 'react';
import type {
  Formation,
  Position,
  SetPieceTakers,
  TacticalSetup,
  MatchdayStarterSlot,
  MatchPreparation,
} from '@fbm/engine';
import { RatingBadge } from '../shared/RatingBadge';
import { TACTICAL_ROLES_BY_POSITION, SUPPORTED_FORMATIONS } from '@/lib/constants';
import { TACTICAL_PRESETS } from '@/lib/tactical-presets';
import type { PlayerAvailabilityDto } from '@/server/services/matchday.service';
import {
  Shield,
  Award,
  Users,
  Settings,
  AlertTriangle,
  ArrowRightLeft,
  ChevronDown,
  Save,
} from 'lucide-react';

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

interface MatchdayTacticsAndLineupProps {
  preparation: MatchPreparation;
  squadPlayers: PlayerAvailabilityDto[];
  maxBenchSubstitutes?: number;
  maxInMatchSubstitutions?: number;
  isSaving: boolean;
  onSave: (updatedPrep: {
    formationId: Formation;
    starters: Array<{ slotId: string; playerId: string; assignedPosition: Position; role?: string }>;
    substitutePlayerIds: string[];
    captainId: string;
    viceCaptainId: string;
    setPieces?: SetPieceTakers;
    teamInstructions: TacticalSetup;
    playerInstructions?: Record<string, any>;
    oppositionInstructions?: Record<string, any>;
  }) => Promise<void>;
}

export function MatchdayTacticsAndLineup({
  preparation,
  squadPlayers,
  maxBenchSubstitutes = 7,
  maxInMatchSubstitutions = 5,
  isSaving,
  onSave,
}: MatchdayTacticsAndLineupProps) {
  const [formation, setFormation] = useState<Formation>(preparation.formationId || '4-3-3');
  const [starters, setStarters] = useState<MatchdayStarterSlot[]>(preparation.startingXI || []);
  const [benchIds, setBenchIds] = useState<string[]>(preparation.substitutePlayerIds || []);
  const [captainId, setCaptainId] = useState<string>(preparation.captainId || '');
  const [viceCaptainId, setViceCaptainId] = useState<string>(preparation.viceCaptainId || '');
  const [setPieces, setSetPieces] = useState<SetPieceTakers>(preparation.setPieces || {});
  const [tactics, setTactics] = useState<TacticalSetup>(
    preparation.teamInstructions || {
      formation: '4-3-3',
      mentality: 'BALANCED',
      tempo: 'NORMAL',
      pressingIntensity: 'BALANCED',
    }
  );
  const [selectedSlotId, setSelectedSlotId] = useState<string | null>(null);

  const coords = FORMATION_COORDINATES[formation] || FORMATION_COORDINATES['4-3-3'];
  const starterIdsSet = new Set(starters.map((s) => s.playerId));
  const benchIdsSet = new Set(benchIds);

  const availableReserves = squadPlayers.filter(
    (p) => !starterIdsSet.has(p.id) && !benchIdsSet.has(p.id) && p.isEligibleForSelection
  );

  const handleSwapStarter = (slotId: string, newPlayerId: string) => {
    const player = squadPlayers.find((p) => p.id === newPlayerId);
    if (!player) return;

    setStarters((prev) =>
      prev.map((s) => {
        if (s.slotId === slotId) {
          return {
            ...s,
            playerId: player.id,
            playerName: player.name,
            condition: player.condition,
            overallRating: player.overallRating,
          };
        }
        return s;
      })
    );

    // If new player was on the bench, remove them from bench
    if (benchIdsSet.has(newPlayerId)) {
      setBenchIds((prev) => prev.filter((id) => id !== newPlayerId));
    }

    setSelectedSlotId(null);
  };

  const handleToggleBench = (playerId: string) => {
    if (benchIdsSet.has(playerId)) {
      setBenchIds((prev) => prev.filter((id) => id !== playerId));
    } else {
      if (benchIds.length >= maxBenchSubstitutes) return; // Competition bench limit
      setBenchIds((prev) => [...prev, playerId]);
    }
  };

  const handleRoleChange = (slotId: string, role: string) => {
    setStarters((prev) =>
      prev.map((s) => (s.slotId === slotId ? { ...s, role } : s))
    );
  };

  const handleSave = () => {
    onSave({
      formationId: formation,
      starters: starters.map((s) => ({
        slotId: s.slotId,
        playerId: s.playerId,
        assignedPosition: s.assignedPosition,
        role: s.role,
      })),
      substitutePlayerIds: benchIds,
      captainId,
      viceCaptainId,
      setPieces,
      teamInstructions: {
        ...tactics,
        formation,
      },
    });
  };

  return (
    <div className="space-y-6">
      {/* Top Controls Bar */}
      <div className="rounded-xl bg-card border border-border p-4 shadow-md flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4 flex-wrap">
          {/* Formation Selector */}
          <div>
            <label className="block text-[10px] font-mono uppercase text-slate-400 mb-1">
              Formation
            </label>
            <select
              value={formation}
              onChange={(e) => {
                const newForm = e.target.value as Formation;
                const nextSlotIds = Object.keys(FORMATION_COORDINATES[newForm] || {});
                setFormation(newForm);
                if (nextSlotIds.length > 0 && starters.length > 0) {
                  setStarters((prev) => {
                    const gkSlot = nextSlotIds.find((s) => s.toLowerCase() === 'gk') ?? nextSlotIds[0];
                    const outfieldSlots = nextSlotIds.filter((s) => s !== gkSlot);
                    const gkPlayer = prev.find((s) => s.assignedPosition === 'GK' || s.slotId.toLowerCase() === 'gk');
                    const outfieldPlayers = prev.filter((s) => s !== gkPlayer);
                    const remapped: MatchdayStarterSlot[] = [];
                    if (gkPlayer) {
                      remapped.push({ ...gkPlayer, slotId: gkSlot });
                    }
                    outfieldPlayers.forEach((p, idx) => {
                      const targetSlot = outfieldSlots[idx];
                      remapped.push(targetSlot ? { ...p, slotId: targetSlot } : p);
                    });
                    return remapped;
                  });
                }
              }}
              className="bg-card-hover border border-border rounded-lg px-3 py-1.5 text-xs font-bold text-white focus:outline-none focus:border-emerald-500"
            >
              {SUPPORTED_FORMATIONS.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </select>
          </div>

          {/* Captain Selector */}
          <div>
            <label className="block text-[10px] font-mono uppercase text-slate-400 mb-1">
              Captain (C)
            </label>
            <select
              value={captainId}
              onChange={(e) => setCaptainId(e.target.value)}
              className="bg-card-hover border border-border rounded-lg px-3 py-1.5 text-xs font-bold text-white focus:outline-none focus:border-emerald-500"
            >
              {starters.map((s) => (
                <option key={s.playerId} value={s.playerId}>
                  {s.playerName} ({s.assignedPosition})
                </option>
              ))}
            </select>
          </div>

          {/* Vice Captain Selector */}
          <div>
            <label className="block text-[10px] font-mono uppercase text-slate-400 mb-1">
              Vice-Captain (VC)
            </label>
            <select
              value={viceCaptainId}
              onChange={(e) => setViceCaptainId(e.target.value)}
              className="bg-card-hover border border-border rounded-lg px-3 py-1.5 text-xs font-bold text-white focus:outline-none focus:border-emerald-500"
            >
              {starters
                .filter((s) => s.playerId !== captainId)
                .map((s) => (
                  <option key={s.playerId} value={s.playerId}>
                    {s.playerName} ({s.assignedPosition})
                  </option>
                ))}
            </select>
          </div>
        </div>

        <button
          onClick={handleSave}
          disabled={isSaving}
          className="flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-lg transition-colors shadow-sm disabled:opacity-50"
        >
          <Save className="w-4 h-4" />
          {isSaving ? 'Saving Changes...' : 'Save Match Preparation'}
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Pitch Area (7 Cols) */}
        <div className="lg:col-span-7">
          <div className="rounded-xl bg-card border border-border p-4 shadow-md flex flex-col">
            <div className="flex items-center justify-between pb-3 mb-3 border-b border-border/60">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-300">
                Starting XI Pitch • {formation}
              </span>
              <span className="text-[11px] font-mono text-emerald-400">
                11 / 11 Selected
              </span>
            </div>

            {/* Tactical 2D Football Pitch */}
            <div className="relative w-full aspect-[3/4] max-h-[580px] bg-gradient-to-b from-[#142e1d] to-[#0c1f14] rounded-lg border-2 border-emerald-900/60 overflow-hidden shadow-inner p-2 select-none">
              {/* Pitch Markings */}
              <div className="absolute inset-2 border border-white/15 rounded pointer-events-none" />
              <div className="absolute top-2 left-1/2 -translate-x-1/2 w-48 h-24 border-b border-x border-white/15 rounded-b pointer-events-none" />
              <div className="absolute top-2 left-1/2 -translate-x-1/2 w-20 h-10 border-b border-x border-white/15 rounded-b pointer-events-none" />
              <div className="absolute top-1/2 left-2 right-2 -translate-y-1/2 border-b border-white/15 pointer-events-none" />
              <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-28 h-28 border border-white/15 rounded-full pointer-events-none" />
              <div className="absolute bottom-2 left-1/2 -translate-x-1/2 w-48 h-24 border-t border-x border-white/15 rounded-t pointer-events-none" />
              <div className="absolute bottom-2 left-1/2 -translate-x-1/2 w-20 h-10 border-t border-x border-white/15 rounded-t pointer-events-none" />

              {/* Starter Player Nodes on Pitch */}
              {starters.map((slot) => {
                const pos = coords[slot.slotId] || { x: 50, y: 50 };
                const isCaptain = slot.playerId === captainId;
                const isVC = slot.playerId === viceCaptainId;
                const isSelected = selectedSlotId === slot.slotId;

                return (
                  <div
                    key={slot.slotId}
                    onClick={() => setSelectedSlotId(isSelected ? null : slot.slotId)}
                    style={{ left: `${pos.x}%`, top: `${pos.y}%` }}
                    className={`absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center cursor-pointer transition-transform group ${
                      isSelected ? 'scale-110 z-30' : 'hover:scale-105 z-20'
                    }`}
                  >
                    <div
                      className={`relative w-9 h-9 sm:w-10 sm:h-10 rounded-full flex items-center justify-center font-bold text-xs shadow-md border-2 ${
                        isSelected
                          ? 'border-emerald-400 bg-emerald-700 text-white shadow-emerald-500/40 ring-2 ring-emerald-400'
                          : slot.assignedPosition === 'GK'
                          ? 'border-amber-400 bg-amber-600 text-white'
                          : 'border-slate-300 bg-slate-800 text-white group-hover:border-emerald-400'
                      }`}
                    >
                      <span className="font-mono text-[11px]">{slot.assignedPosition}</span>
                      {isCaptain && (
                        <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-amber-500 text-black text-[9px] font-black flex items-center justify-center shadow">
                          C
                        </span>
                      )}
                      {isVC && (
                        <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-slate-300 text-black text-[8px] font-black flex items-center justify-center shadow">
                          VC
                        </span>
                      )}
                    </div>

                    <div className="mt-1 px-1.5 py-0.5 rounded bg-black/80 backdrop-blur-sm border border-white/10 text-center max-w-[85px]">
                      <div className="text-[10px] font-bold text-white truncate leading-none">
                        {slot.playerName}
                      </div>
                      <div className="text-[9px] font-mono text-emerald-400 mt-0.5">
                        {slot.role}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Role Assignment Popup for Selected Slot */}
            {selectedSlotId && (
              <div className="mt-3 p-3 rounded-lg bg-card-hover border border-emerald-500/40 flex items-center justify-between flex-wrap gap-2">
                <div>
                  <span className="text-[10px] font-mono uppercase text-slate-400">
                    Selected Slot: {starters.find((s) => s.slotId === selectedSlotId)?.assignedPosition} ({starters.find((s) => s.slotId === selectedSlotId)?.playerName})
                  </span>
                  <div className="flex items-center gap-2 mt-1">
                    <span className="text-xs text-white">Tactical Role:</span>
                    <select
                      value={starters.find((s) => s.slotId === selectedSlotId)?.role}
                      onChange={(e) => handleRoleChange(selectedSlotId, e.target.value)}
                      className="bg-card border border-border rounded px-2 py-1 text-xs text-emerald-400 font-bold focus:outline-none"
                    >
                      {(
                        TACTICAL_ROLES_BY_POSITION[
                          starters.find((s) => s.slotId === selectedSlotId)?.assignedPosition || 'CM'
                        ] || ['Standard']
                      ).map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="text-xs text-slate-400 italic">
                  Click a reserve below to swap into this slot
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Bench & Tactical Panel (5 Cols) */}
        <div className="lg:col-span-5 space-y-6">
          {/* Substitutes Bench */}
          <div className="rounded-xl bg-card border border-border p-4 shadow-md">
            <div className="flex items-center justify-between pb-3 mb-3 border-b border-border/60">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-300">
                Substitutes Bench
              </span>
              <span className="text-xs font-mono text-slate-400">
                {benchIds.length} / {maxBenchSubstitutes} Players ({maxInMatchSubstitutions} max subs)
              </span>
            </div>

            <div className="space-y-1.5 max-h-56 overflow-y-auto">
              {benchIds.map((id) => {
                const player = squadPlayers.find((p) => p.id === id);
                return (
                  <div
                    key={id}
                    className="p-2 rounded bg-card-hover border border-border/60 flex items-center justify-between text-xs"
                  >
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-emerald-400 w-7">
                        {player?.primaryPosition}
                      </span>
                      <span className="font-semibold text-white">{player?.name}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-mono text-slate-400">
                        {player?.condition}% fit
                      </span>
                      <button
                        onClick={() => handleToggleBench(id)}
                        className="text-[10px] text-red-400 hover:text-red-300 font-mono"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                );
              })}
              {benchIds.length === 0 && (
                <p className="text-xs text-slate-500 italic text-center py-2">
                  No substitutes selected. Add up to {maxBenchSubstitutes} players from reserves.
                </p>
              )}
            </div>
          </div>

          {/* Tactical Instructions Panel */}
          <div className="rounded-xl bg-card border border-border p-4 shadow-md">
            <div className="flex items-center justify-between pb-3 mb-3 border-b border-border/60">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-300">
                Team Tactical Briefing
              </span>
            </div>

            <div className="mb-3">
              <span className="text-[10px] font-mono uppercase text-slate-400 block mb-1.5">Presets</span>
              <div className="flex flex-wrap gap-1">
                {TACTICAL_PRESETS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setTactics((prev) => ({ ...prev, ...p.setup }))}
                    className="px-2 py-1 rounded bg-slate-900 hover:bg-emerald-950/60 border border-border text-[10px] font-semibold text-slate-200"
                  >
                    {p.name}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-[10px] font-mono uppercase text-slate-400 mb-1">
                  Team Mentality
                </label>
                <select
                  value={tactics.mentality}
                  onChange={(e) =>
                    setTactics((prev) => ({ ...prev, mentality: e.target.value as any }))
                  }
                  className="w-full bg-card-hover border border-border rounded px-2.5 py-1.5 text-xs text-white font-semibold"
                >
                  <option value="VERY_DEFENSIVE">Very Defensive</option>
                  <option value="DEFENSIVE">Defensive</option>
                  <option value="BALANCED">Balanced</option>
                  <option value="ATTACKING">Attacking</option>
                  <option value="VERY_ATTACKING">Very Attacking</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-mono uppercase text-slate-400 mb-1">
                    Match Tempo
                  </label>
                  <select
                    value={tactics.tempo}
                    onChange={(e) =>
                      setTactics((prev) => ({ ...prev, tempo: e.target.value as any }))
                    }
                    className="w-full bg-card-hover border border-border rounded px-2.5 py-1.5 text-xs text-white font-semibold"
                  >
                    <option value="SLOW">Slow / Patient</option>
                    <option value="NORMAL">Normal</option>
                    <option value="FAST">Fast / High Tempo</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] font-mono uppercase text-slate-400 mb-1">
                    Pressing Intensity
                  </label>
                  <select
                    value={tactics.pressingIntensity}
                    onChange={(e) =>
                      setTactics((prev) => ({ ...prev, pressingIntensity: e.target.value as any }))
                    }
                    className="w-full bg-card-hover border border-border rounded px-2.5 py-1.5 text-xs text-white font-semibold"
                  >
                    <option value="LOW">Low / Regroup</option>
                    <option value="BALANCED">Balanced</option>
                    <option value="HIGH">High / Counter-Press</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-mono uppercase text-slate-400 mb-1">
                    Defensive Line
                  </label>
                  <select
                    value={tactics.defensiveLine || 'BALANCED'}
                    onChange={(e) =>
                      setTactics((prev) => ({ ...prev, defensiveLine: e.target.value as any }))
                    }
                    className="w-full bg-card-hover border border-border rounded px-2.5 py-1.5 text-xs text-white font-semibold"
                  >
                    <option value="DEEP">Deep Line</option>
                    <option value="BALANCED">Balanced Line</option>
                    <option value="HIGH">High Line</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] font-mono uppercase text-slate-400 mb-1">
                    Team Width
                  </label>
                  <select
                    value={tactics.width || 'BALANCED'}
                    onChange={(e) =>
                      setTactics((prev) => ({ ...prev, width: e.target.value as any }))
                    }
                    className="w-full bg-card-hover border border-border rounded px-2.5 py-1.5 text-xs text-white font-semibold"
                  >
                    <option value="NARROW">Narrow</option>
                    <option value="BALANCED">Balanced</option>
                    <option value="WIDE">Wide</option>
                  </select>
                </div>
              </div>

              <div className="pt-3 border-t border-border/50 space-y-2">
                <span className="text-[10px] font-mono uppercase text-slate-400 block">Set-Piece Takers</span>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <div>
                    <label className="text-[10px] text-slate-400 block mb-1">Penalties</label>
                    <select
                      value={setPieces.penaltyTakerId || ''}
                      onChange={(e) => setSetPieces((p) => ({ ...p, penaltyTakerId: e.target.value || undefined }))}
                      className="w-full bg-card-hover border border-border rounded px-2 py-1 text-[11px] text-white"
                    >
                      <option value="">Auto</option>
                      {starters.map((s) => (
                        <option key={s.playerId} value={s.playerId}>{s.playerName}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-[10px] text-slate-400 block mb-1">Free Kicks</label>
                    <select
                      value={setPieces.freeKickTakerId || ''}
                      onChange={(e) => setSetPieces((p) => ({ ...p, freeKickTakerId: e.target.value || undefined }))}
                      className="w-full bg-card-hover border border-border rounded px-2 py-1 text-[11px] text-white"
                    >
                      <option value="">Auto</option>
                      {starters.map((s) => (
                        <option key={s.playerId} value={s.playerId}>{s.playerName}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-[10px] text-slate-400 block mb-1">Corners</label>
                    <select
                      value={setPieces.cornerTakerId || ''}
                      onChange={(e) => setSetPieces((p) => ({ ...p, cornerTakerId: e.target.value || undefined }))}
                      className="w-full bg-card-hover border border-border rounded px-2 py-1 text-[11px] text-white"
                    >
                      <option value="">Auto</option>
                      {starters.map((s) => (
                        <option key={s.playerId} value={s.playerId}>{s.playerName}</option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Available Reserves List */}
          <div className="rounded-xl bg-card border border-border p-4 shadow-md">
            <div className="flex items-center justify-between pb-3 mb-3 border-b border-border/60">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-300">
                Eligible Reserves ({availableReserves.length})
              </span>
            </div>
            <div className="space-y-1 max-h-48 overflow-y-auto">
              {availableReserves.map((p) => (
                <div
                  key={p.id}
                  className="p-2 rounded hover:bg-card-hover border border-transparent hover:border-border/60 flex items-center justify-between text-xs"
                >
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-emerald-400 w-7">
                      {p.primaryPosition}
                    </span>
                    <span className="text-white">{p.name}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    {selectedSlotId && (
                      <button
                        onClick={() => handleSwapStarter(selectedSlotId, p.id)}
                        className="text-[10px] bg-emerald-600/30 text-emerald-400 hover:bg-emerald-600/50 px-2 py-0.5 rounded border border-emerald-500/30"
                      >
                        Put in XI
                      </button>
                    )}
                    <button
                      onClick={() => handleToggleBench(p.id)}
                      disabled={benchIds.length >= maxBenchSubstitutes}
                      className="text-[10px] bg-card-hover text-slate-300 hover:text-white px-2 py-0.5 rounded border border-border disabled:opacity-40"
                    >
                      + Bench
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
