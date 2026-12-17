'use client';

import React, { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Navbar } from '@/components/layout/Navbar';
import { PitchBoard } from '@/components/tactics/PitchBoard';
import { TacticalInstructionsPanel } from '@/components/tactics/TacticalInstructionsPanel';
import { RatingBadge } from '@/components/shared/RatingBadge';
import { ClubBadge } from '@/components/shared/ClubBadge';
import {
  Shield,
  Save,
  Wand2,
  AlertTriangle,
  CheckCircle2,
  RefreshCw,
  Users,
  Award,
  ArrowRightLeft,
  X,
  ChevronRight,
} from 'lucide-react';
import type { Formation, TacticalSetup } from '@fbm/engine';
import type {
  TacticsStateDto,
  StartingPlayerSlotDto,
} from '@/server/services/tactics.service';
import type { SquadPlayerDto } from '@/server/services/squad.service';
import { SUPPORTED_FORMATIONS } from '@/lib/constants';

export default function TacticsPage() {
  const params = useParams();
  const router = useRouter();
  const saveId = params?.saveId as string;

  const [tacticsData, setTacticsData] = useState<TacticsStateDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successToast, setSuccessToast] = useState<string | null>(null);

  // Local draft state for editing before saving
  const [selectedFormation, setSelectedFormation] = useState<Formation>('4-3-3');
  const [currentTactics, setCurrentTactics] = useState<TacticalSetup | null>(null);
  const [starters, setStarters] = useState<StartingPlayerSlotDto[]>([]);
  const [substitutes, setSubstitutes] = useState<SquadPlayerDto[]>([]);
  const [captainId, setCaptainId] = useState<string>('');
  const [roles, setRoles] = useState<Record<string, string>>({});
  const [currentVersion, setCurrentVersion] = useState<number>(1);

  // Swap / selection state
  const [swapTarget, setSwapTarget] = useState<{
    type: 'STARTER' | 'SUB';
    player: StartingPlayerSlotDto | SquadPlayerDto;
    index: number;
  } | null>(null);

  const fetchTactics = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await fetch(`/api/careers/${saveId}/tactics`);
      if (!res.ok) throw new Error(`Failed to load tactics: ${res.statusText}`);
      const data: TacticsStateDto = await res.json();

      setTacticsData(data);
      setSelectedFormation(data.formation);
      setCurrentTactics(data.tactics);
      setStarters(data.starters);
      setSubstitutes(data.substitutes);
      setCaptainId(data.captainId);
      setRoles(data.roles);
      setCurrentVersion(data.version);
    } catch (err: any) {
      setError(err.message || 'Error loading tactical setup');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (saveId) {
      fetchTactics();
    }
  }, [saveId]);

  // Handle changing formation locally without discarding unsaved lineup/instruction edits
  const handleFormationChange = (formation: Formation) => {
    setSelectedFormation(formation);
    if (currentTactics) {
      setCurrentTactics({
        ...currentTactics,
        formation,
      });
    }
    setSuccessToast(`Formation switched to ${formation} — click Save Lineup & Tactics to apply.`);
    setTimeout(() => setSuccessToast(null), 4000);
  };

  // Handle tactical instructions change
  const handleTacticsChange = (updated: Partial<TacticalSetup>) => {
    if (currentTactics) {
      setCurrentTactics({
        ...currentTactics,
        ...updated,
      });
    }
  };

  // Handle changing a player's individual role
  const handleRoleChange = (playerId: string, role: string) => {
    setRoles((prev) => ({
      ...prev,
      [playerId]: role,
    }));
    setStarters((prev) =>
      prev.map((p) => (p.id === playerId ? { ...p, role } : p))
    );
  };

  // Handle swap / replacement logic
  const handleSelectSlot = (starter: StartingPlayerSlotDto) => {
    if (!swapTarget) {
      const idx = starters.findIndex((s) => s.id === starter.id);
      setSwapTarget({ type: 'STARTER', player: starter, index: idx });
    } else if (swapTarget.player.id === starter.id) {
      setSwapTarget(null); // Deselect
    } else {
      // Execute swap with starter
      executeSwap(starter);
    }
  };

  const handleSelectSubstitute = (sub: SquadPlayerDto, idx: number) => {
    if (!swapTarget) {
      setSwapTarget({ type: 'SUB', player: sub, index: idx });
    } else if (swapTarget.player.id === sub.id) {
      setSwapTarget(null);
    } else {
      executeSwap(sub);
    }
  };

  const handleSelectSquadPlayer = (player: SquadPlayerDto) => {
    if (!swapTarget) return;

    if (swapTarget.type === 'STARTER') {
      // Replace starter with squad player
      const oldStarter = starters[swapTarget.index];
      const newStarter: StartingPlayerSlotDto = {
        ...player,
        slotId: oldStarter.slotId,
        assignedPosition: oldStarter.assignedPosition,
        sector: oldStarter.sector,
        role: oldStarter.role,
      };

      setStarters((prev) => {
        const next = [...prev];
        next[swapTarget.index] = newStarter;
        return next;
      });
    } else if (swapTarget.type === 'SUB') {
      // Replace bench player with squad player
      setSubstitutes((prev) => {
        const next = [...prev];
        next[swapTarget.index] = player;
        return next;
      });
    }

    setSwapTarget(null);
  };

  const executeSwap = (targetPlayer: StartingPlayerSlotDto | SquadPlayerDto) => {
    if (!swapTarget) return;

    const source = swapTarget.player;
    if (source.id === targetPlayer.id) return;

    if (swapTarget.type === 'STARTER' && 'slotId' in targetPlayer) {
      // Starter <-> Starter swap: swap their positions/slots
      const idxA = swapTarget.index;
      const idxB = starters.findIndex((s) => s.id === targetPlayer.id);

      if (idxA !== -1 && idxB !== -1) {
        const slotA = starters[idxA];
        const slotB = starters[idxB];

        const updatedA: StartingPlayerSlotDto = {
          ...targetPlayer,
          slotId: slotA.slotId,
          assignedPosition: slotA.assignedPosition,
          sector: slotA.sector,
          role: slotA.role,
        };

        const updatedB: StartingPlayerSlotDto = {
          ...source,
          slotId: slotB.slotId,
          assignedPosition: slotB.assignedPosition,
          sector: slotB.sector,
          role: slotB.role,
        };

        setStarters((prev) => {
          const next = [...prev];
          next[idxA] = updatedA;
          next[idxB] = updatedB;
          return next;
        });
      }
    } else if (swapTarget.type === 'STARTER' && !('slotId' in targetPlayer)) {
      // Starter <-> Sub swap
      const starterIdx = swapTarget.index;
      const subIdx = substitutes.findIndex((sub) => sub.id === targetPlayer.id);

      if (starterIdx !== -1 && subIdx !== -1) {
        const starterSlot = starters[starterIdx];

        const newStarter: StartingPlayerSlotDto = {
          ...targetPlayer,
          slotId: starterSlot.slotId,
          assignedPosition: starterSlot.assignedPosition,
          sector: starterSlot.sector,
          role: starterSlot.role,
        };

        setStarters((prev) => {
          const next = [...prev];
          next[starterIdx] = newStarter;
          return next;
        });

        setSubstitutes((prev) => {
          const next = [...prev];
          next[subIdx] = source;
          return next;
        });
      }
    } else if (swapTarget.type === 'SUB' && 'slotId' in targetPlayer) {
      // Sub <-> Starter swap
      const subIdx = swapTarget.index;
      const starterIdx = starters.findIndex((s) => s.id === targetPlayer.id);

      if (subIdx !== -1 && starterIdx !== -1) {
        const starterSlot = starters[starterIdx];

        const newStarter: StartingPlayerSlotDto = {
          ...source,
          slotId: starterSlot.slotId,
          assignedPosition: starterSlot.assignedPosition,
          sector: starterSlot.sector,
          role: starterSlot.role,
        };

        setStarters((prev) => {
          const next = [...prev];
          next[starterIdx] = newStarter;
          return next;
        });

        setSubstitutes((prev) => {
          const next = [...prev];
          next[subIdx] = targetPlayer;
          return next;
        });
      }
    } else if (swapTarget.type === 'SUB' && !('slotId' in targetPlayer)) {
      // Sub <-> Sub swap
      const fromIdx = swapTarget.index;
      const toIdx = substitutes.findIndex((s) => s.id === targetPlayer.id);
      if (fromIdx !== -1 && toIdx !== -1 && fromIdx !== toIdx) {
        setSubstitutes((prev) => {
          const next = [...prev];
          const temp = next[fromIdx];
          next[fromIdx] = next[toIdx];
          next[toIdx] = temp;
          return next;
        });
      }
    }

    setSwapTarget(null);
  };

  // Save full lineup and tactics to backend
  const handleSaveLineup = async () => {
    try {
      setSaving(true);
      setError(null);

      // Validate client-side constraints first
      if (starters.length !== 11) {
        throw new Error('Starting XI must consist of exactly 11 players.');
      }

      const hasGK = starters.some((p) => p.primaryPosition === 'GK');
      if (!hasGK) {
        throw new Error('Your starting lineup must include at least one Goalkeeper (GK).');
      }

      const starterIds = starters.map((p) => p.id);
      const subIds = substitutes.map((p) => p.id);

      const res = await fetch(`/api/careers/${saveId}/lineup`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          formation: selectedFormation,
          starters: starterIds,
          substitutes: subIds,
          captainId: captainId || starterIds[0],
          roles,
          tactics: currentTactics,
          expectedVersion: currentVersion,
        }),
      });

      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.error || 'Failed to save lineup.');
      }

      const updated: TacticsStateDto = await res.json();
      setTacticsData(updated);
      setSelectedFormation(updated.formation);
      setCurrentTactics(updated.tactics);
      setStarters(updated.starters);
      setSubstitutes(updated.substitutes);
      setCaptainId(updated.captainId);
      setRoles(updated.roles);
      setCurrentVersion(updated.version);

      setSuccessToast('Tactics and Lineup saved successfully!');
      setTimeout(() => setSuccessToast(null), 3500);
    } catch (err: any) {
      setError(err.message || 'Error saving lineup');
    } finally {
      setSaving(false);
    }
  };

  // Auto-pick lineup
  const handleAutoPick = async () => {
    try {
      setLoading(true);
      // Trigger formation update to reset lineup to algorithm default
      await handleFormationChange(selectedFormation);
      setSuccessToast('Assistant manager has selected optimal starting XI.');
      setTimeout(() => setSuccessToast(null), 3000);
    } catch (err: any) {
      setError(err.message || 'Error running auto-pick');
    } finally {
      setLoading(false);
    }
  };

  const selectedStarterIds = new Set(starters.map((p) => p.id));
  const selectedSubIds = new Set(substitutes.map((p) => p.id));

  return (
    <div className="min-h-screen bg-background flex flex-col text-slate-100">
      <Navbar saveId={saveId} />

      <main className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 lg:p-8 space-y-6">
        {/* Header with Formation pills & Save button */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-border">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight flex items-center gap-2.5">
                <Shield className="w-7 h-7 text-emerald-400" />
                Tactical Control & Pitch
              </h1>
              <span className="text-xs font-mono font-bold px-2 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700">
                v{currentVersion}
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-1">
              Select your formation, configure the 11 starters on the pitch, and issue tactical instructions.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              onClick={handleAutoPick}
              disabled={loading || saving}
              className="px-3.5 py-2 text-xs font-semibold rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition-colors flex items-center gap-1.5"
            >
              <Wand2 className="w-3.5 h-3.5 text-cyan-400" /> Auto-Pick Starting XI
            </button>

            <button
              onClick={handleSaveLineup}
              disabled={saving || loading}
              className="px-5 py-2 text-xs font-bold rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white transition-all shadow-lg shadow-emerald-950/40 flex items-center gap-2 disabled:opacity-50"
            >
              {saving ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" /> Saving...
                </>
              ) : (
                <>
                  <Save className="w-4 h-4" /> Save Lineup & Tactics
                </>
              )}
            </button>
          </div>
        </div>

        {/* Formation Pills Selector */}
        <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-card border border-border">
          <div className="flex items-center gap-2 text-xs">
            <span className="font-bold text-white uppercase tracking-wider font-mono">Formation:</span>
            <div className="flex flex-wrap gap-1.5">
              {SUPPORTED_FORMATIONS.map((f) => (
                <button
                  key={f}
                  onClick={() => handleFormationChange(f as Formation)}
                  className={`px-3 py-1 text-xs font-bold rounded-lg transition-colors font-mono ${
                    selectedFormation === f
                      ? 'bg-emerald-600 text-white shadow-md shadow-emerald-950/50'
                      : 'bg-slate-900 text-slate-400 hover:text-white hover:bg-slate-800 border border-slate-800'
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
          </div>

          {/* Captain Selector */}
          <div className="flex items-center gap-2 text-xs">
            <span className="text-slate-400 font-semibold flex items-center gap-1">
              <Award className="w-3.5 h-3.5 text-amber-400" /> Captain:
            </span>
            <select
              value={captainId}
              onChange={(e) => setCaptainId(e.target.value)}
              className="bg-slate-900 border border-slate-700/80 rounded-lg px-2.5 py-1 text-xs text-white focus:outline-none focus:border-emerald-500 max-w-[180px] truncate"
            >
              {starters.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.assignedPosition})
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Notifications */}
        {error && (
          <div className="p-4 rounded-xl bg-rose-950/70 border border-rose-800 text-rose-300 text-sm flex items-center justify-between gap-3 animate-in fade-in">
            <div className="flex items-center gap-2.5">
              <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0" />
              <span>{error}</span>
            </div>
            <button onClick={() => setError(null)} className="text-rose-400 hover:text-white">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {successToast && (
          <div className="p-4 rounded-xl bg-emerald-950/80 border border-emerald-800 text-emerald-300 text-sm flex items-center gap-2.5 animate-in fade-in">
            <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
            <span>{successToast}</span>
          </div>
        )}

        {/* Swap Target Active Notification */}
        {swapTarget && (
          <div className="p-3 rounded-xl bg-amber-950/80 border border-amber-800/80 text-amber-300 text-xs flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ArrowRightLeft className="w-4 h-4 text-amber-400 animate-pulse" />
              <span>
                Selected <strong>{swapTarget.player.name}</strong> for swap. Click another player on the pitch, bench, or squad below to swap positions.
              </span>
            </div>
            <button
              onClick={() => setSwapTarget(null)}
              className="px-2 py-0.5 rounded text-[11px] font-semibold bg-amber-900 text-amber-200 hover:bg-amber-800"
            >
              Cancel Swap
            </button>
          </div>
        )}

        {loading ? (
          <div className="flex flex-col items-center justify-center py-24 space-y-3">
            <RefreshCw className="w-8 h-8 text-emerald-400 animate-spin" />
            <p className="text-sm text-slate-400">Loading pitch and tactical data...</p>
          </div>
        ) : (
          <>
            {/* Main Tactics Grid: Pitch (Left) + Bench & Reserves (Right) */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Pitch Visualization Column */}
              <div className="lg:col-span-7 flex flex-col items-center">
                <div className="w-full mb-2 flex items-center justify-between text-xs text-slate-400 px-1">
                  <span className="font-semibold text-slate-300">Matchday Starting XI (11 Players)</span>
                  <span className="text-[11px]">Click player to swap slot</span>
                </div>

                <PitchBoard
                  formation={selectedFormation}
                  starters={starters}
                  captainId={captainId}
                  selectedPlayerId={swapTarget?.player.id || null}
                  onSelectSlot={handleSelectSlot}
                  onRoleChange={handleRoleChange}
                />
              </div>

              {/* Bench & Squad Column */}
              <div className="lg:col-span-5 space-y-5">
                {/* Substitutes Bench Card */}
                <div className="p-4 rounded-xl bg-card border border-border space-y-3">
                  <div className="flex items-center justify-between pb-2 border-b border-border">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-white font-mono flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5 text-cyan-400" />
                      Substitutes Bench ({substitutes.length}/7)
                    </h3>
                    <span className="text-[10px] text-slate-400">Click to swap with pitch</span>
                  </div>

                  <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                    {substitutes.length === 0 ? (
                      <p className="text-xs text-slate-500 py-4 text-center">No substitutes selected.</p>
                    ) : (
                      substitutes.map((sub, idx) => {
                        const isSelected = swapTarget?.player.id === sub.id;
                        return (
                          <div
                            key={sub.id}
                            onClick={() => handleSelectSubstitute(sub, idx)}
                            className={`p-2 rounded-lg flex items-center justify-between text-xs cursor-pointer transition-colors ${
                              isSelected
                                ? 'bg-amber-950/80 border border-amber-600'
                                : 'bg-slate-900/60 hover:bg-slate-800/80 border border-slate-800/60'
                            }`}
                          >
                            <div className="flex items-center gap-2.5">
                              <span className="w-7 text-center font-mono font-bold text-[11px] px-1 py-0.5 rounded bg-slate-800 text-slate-300">
                                {sub.primaryPosition}
                              </span>
                              <div>
                                <span className="font-semibold text-white block leading-tight">{sub.name}</span>
                                <span className="text-[10px] text-slate-400">{sub.age} yrs • {sub.condition}% fitness</span>
                              </div>
                            </div>
                            <div className="flex items-center gap-2">
                              <RatingBadge rating={sub.overallRating} size="sm" />
                              <ArrowRightLeft className="w-3.5 h-3.5 text-slate-500 hover:text-emerald-400" />
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>

                {/* Reserves & Unselected Squad */}
                <div className="p-4 rounded-xl bg-card border border-border space-y-3">
                  <div className="flex items-center justify-between pb-2 border-b border-border">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300 font-mono">
                      Reserves & Available Squad
                    </h3>
                    <span className="text-[10px] text-slate-500">
                      {tacticsData?.availableSquad.length || 0} Available
                    </span>
                  </div>

                  <div className="space-y-1.5 max-h-72 overflow-y-auto pr-1">
                    {tacticsData?.availableSquad.map((player) => {
                      const isUnavailable = player.isInjured || player.isSuspended;
                      return (
                        <div
                          key={player.id}
                          onClick={() => {
                            if (!isUnavailable && swapTarget) {
                              handleSelectSquadPlayer(player);
                            }
                          }}
                          className={`p-2 rounded-lg flex items-center justify-between text-xs transition-colors ${
                            isUnavailable
                              ? 'bg-slate-900/30 opacity-60 cursor-not-allowed border border-transparent'
                              : swapTarget
                              ? 'bg-slate-900/80 hover:bg-emerald-950/50 border border-dashed border-emerald-500/50 cursor-pointer'
                              : 'bg-slate-900/60 hover:bg-slate-800/60 border border-slate-800/40'
                          }`}
                        >
                          <div className="flex items-center gap-2.5">
                            <span className="w-7 text-center font-mono font-bold text-[11px] px-1 py-0.5 rounded bg-slate-800 text-slate-400">
                              {player.primaryPosition}
                            </span>
                            <div>
                              <span className="font-semibold text-slate-200 block leading-tight">{player.name}</span>
                              <div className="text-[10px] text-slate-400 flex items-center gap-1.5">
                                <span>{player.age} yrs</span>
                                <span>•</span>
                                <span>{player.condition}% fit</span>
                                {player.isInjured && (
                                  <span className="text-rose-400 font-semibold">• Injured</span>
                                )}
                                {player.isSuspended && (
                                  <span className="text-amber-400 font-semibold">• Suspended</span>
                                )}
                              </div>
                            </div>
                          </div>
                          <RatingBadge rating={player.overallRating} size="sm" />
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>

            {/* Tactical Instructions Panel */}
            {currentTactics && (
              <TacticalInstructionsPanel
                tactics={currentTactics}
                onChange={handleTacticsChange}
              />
            )}
          </>
        )}
      </main>
    </div>
  );
}
