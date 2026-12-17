'use client';

import React, { useEffect, useState } from 'react';
import { Sliders, ArrowLeftRight, Plus, Trash2, Check } from 'lucide-react';

interface PlayerLite {
  id: string;
  name: string;
  primaryPosition: string;
  activePosition?: string;
  condition: number;
  yellowCards: number;
  isSentOff: boolean;
  isOnField: boolean;
}

interface TacticalSetup {
  formation: string;
  mentality: string;
  tempo: string;
  pressingIntensity: string;
  defensiveLine?: string;
  width?: string;
  passingStyle?: string;
}

interface TacticalControlsDrawerProps {
  tactics: TacticalSetup;
  activePlayers: PlayerLite[];
  benchPlayers: PlayerLite[];
  subsUsed: number;
  maxSubs: number;
  windowsUsed: number;
  maxWindows: number;
  isPausedAtBreak: boolean;
  isSubmitting: boolean;
  onApplyTactics: (adj: Partial<TacticalSetup>) => Promise<void>;
  onApplySubstitutions: (subs: Array<{ playerOutId: string; playerInId: string }>) => Promise<void>;
}

const FORMATIONS = ['4-3-3', '4-2-3-1', '3-5-2', '4-4-2', '5-3-2', '3-4-3'];
const MENTALITIES = ['VERY_DEFENSIVE', 'DEFENSIVE', 'BALANCED', 'ATTACKING', 'VERY_ATTACKING'];
const PRESSING = ['LOW', 'BALANCED', 'HIGH'];
const TEMPOS = ['SLOW', 'NORMAL', 'FAST'];
const LINES = ['DEEP', 'BALANCED', 'HIGH'];
const PASSING = ['SHORT', 'MIXED', 'DIRECT'];

export function TacticalControlsDrawer({
  tactics,
  activePlayers,
  benchPlayers,
  subsUsed,
  maxSubs,
  windowsUsed,
  maxWindows,
  isPausedAtBreak,
  isSubmitting,
  onApplyTactics,
  onApplySubstitutions,
}: TacticalControlsDrawerProps) {
  const [draft, setDraft] = useState<TacticalSetup>({ ...tactics });
  useEffect(() => {
    setDraft({ ...tactics });
  }, [tactics]);
  const [selectedOut, setSelectedOut] = useState<string>('');
  const [selectedIn, setSelectedIn] = useState<string>('');
  const [queuedSubs, setQueuedSubs] = useState<Array<{ playerOutId: string; playerInId: string }>>([]);

  const eligibleOut = activePlayers.filter(
    (p) => p.isOnField && !p.isSentOff && !queuedSubs.some((q) => q.playerOutId === p.id)
  );
  const eligibleIn = benchPlayers.filter(
    (p) => !p.isOnField && !queuedSubs.some((q) => q.playerInId === p.id)
  );

  const subsRemaining = maxSubs - subsUsed;
  const canSubNow = subsRemaining > 0 && (isPausedAtBreak || windowsUsed < maxWindows);

  const handleQueueSub = () => {
    if (!selectedOut || !selectedIn) return;
    if (queuedSubs.length >= subsRemaining) return;
    setQueuedSubs((prev) => [...prev, { playerOutId: selectedOut, playerInId: selectedIn }]);
    setSelectedOut('');
    setSelectedIn('');
  };

  const handleCommitSubs = async () => {
    if (queuedSubs.length === 0) return;
    await onApplySubstitutions(queuedSubs);
    setQueuedSubs([]);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      {/* Live Tactics */}
      <div className="rounded-xl bg-card border border-border p-4 shadow-md flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-200 flex items-center gap-1.5">
            <Sliders className="w-3.5 h-3.5 text-emerald-400" />
            Live Tactical Instructions
          </h4>
          <button
            disabled={isSubmitting}
            onClick={() => void onApplyTactics(draft)}
            className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1 disabled:opacity-40"
          >
            <Check className="w-3.5 h-3.5" />
            Apply Tactics
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
          <label className="flex flex-col gap-1">
            <span className="text-[10px] uppercase text-slate-400">Formation</span>
            <select
              value={draft.formation}
              onChange={(e) => setDraft({ ...draft, formation: e.target.value })}
              className="bg-slate-900 border border-border rounded px-2 py-1.5 text-xs text-white"
            >
              {FORMATIONS.map((f) => (
                <option key={f} value={f}>{f}</option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-[10px] uppercase text-slate-400">Mentality</span>
            <select
              value={draft.mentality}
              onChange={(e) => setDraft({ ...draft, mentality: e.target.value })}
              className="bg-slate-900 border border-border rounded px-2 py-1.5 text-xs text-white"
            >
              {MENTALITIES.map((m) => (
                <option key={m} value={m}>{m.replace(/_/g, ' ')}</option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-[10px] uppercase text-slate-400">Pressing</span>
            <select
              value={draft.pressingIntensity}
              onChange={(e) => setDraft({ ...draft, pressingIntensity: e.target.value })}
              className="bg-slate-900 border border-border rounded px-2 py-1.5 text-xs text-white"
            >
              {PRESSING.map((p) => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-[10px] uppercase text-slate-400">Tempo</span>
            <select
              value={draft.tempo}
              onChange={(e) => setDraft({ ...draft, tempo: e.target.value })}
              className="bg-slate-900 border border-border rounded px-2 py-1.5 text-xs text-white"
            >
              {TEMPOS.map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-[10px] uppercase text-slate-400">Defensive Line</span>
            <select
              value={draft.defensiveLine || 'BALANCED'}
              onChange={(e) => setDraft({ ...draft, defensiveLine: e.target.value })}
              className="bg-slate-900 border border-border rounded px-2 py-1.5 text-xs text-white"
            >
              {LINES.map((l) => (
                <option key={l} value={l}>{l}</option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-[10px] uppercase text-slate-400">Passing</span>
            <select
              value={draft.passingStyle || 'MIXED'}
              onChange={(e) => setDraft({ ...draft, passingStyle: e.target.value })}
              className="bg-slate-900 border border-border rounded px-2 py-1.5 text-xs text-white"
            >
              {PASSING.map((p) => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>
          </label>
        </div>
      </div>

      {/* Grouped Substitutions */}
      <div className="rounded-xl bg-card border border-border p-4 shadow-md flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-200 flex items-center gap-1.5">
            <ArrowLeftRight className="w-3.5 h-3.5 text-sky-400" />
            Substitutions ({subsUsed}/{maxSubs})
          </h4>
          <span className="text-[11px] font-mono text-slate-400">
            {isPausedAtBreak ? 'Break (Free Window)' : `Windows: ${windowsUsed}/${maxWindows}`}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
          <select
            value={selectedOut}
            disabled={!canSubNow || isSubmitting}
            onChange={(e) => setSelectedOut(e.target.value)}
            className="bg-slate-900 border border-border rounded px-2 py-1.5 text-xs text-white disabled:opacity-40"
          >
            <option value="">Player Off...</option>
            {eligibleOut.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.activePosition || p.primaryPosition}) • {Math.round(p.condition)}%
                {p.yellowCards > 0 ? ' [YC]' : ''}
              </option>
            ))}
          </select>

          <select
            value={selectedIn}
            disabled={!canSubNow || isSubmitting}
            onChange={(e) => setSelectedIn(e.target.value)}
            className="bg-slate-900 border border-border rounded px-2 py-1.5 text-xs text-white disabled:opacity-40"
          >
            <option value="">Substitute On...</option>
            {eligibleIn.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.primaryPosition}) • {Math.round(p.condition)}%
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            disabled={!canSubNow || !selectedOut || !selectedIn || queuedSubs.length >= subsRemaining}
            onClick={handleQueueSub}
            className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-border text-xs font-semibold text-slate-200 flex items-center gap-1 disabled:opacity-40"
          >
            <Plus className="w-3.5 h-3.5" />
            Queue Change
          </button>

          <button
            type="button"
            disabled={!canSubNow || queuedSubs.length === 0 || isSubmitting}
            onClick={() => void handleCommitSubs()}
            className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold disabled:opacity-40"
          >
            Confirm {queuedSubs.length > 0 ? `(${queuedSubs.length})` : ''} Sub{queuedSubs.length > 1 ? 's' : ''}
          </button>
        </div>

        {queuedSubs.length > 0 && (
          <div className="space-y-1 pt-1 border-t border-border/60">
            {queuedSubs.map((q, idx) => {
              const pOut = activePlayers.find((p) => p.id === q.playerOutId);
              const pIn = benchPlayers.find((p) => p.id === q.playerInId);
              return (
                <div key={`${q.playerOutId}-${q.playerInId}`} className="flex items-center justify-between text-[11px] bg-slate-900/70 px-2.5 py-1 rounded">
                  <span className="text-slate-300">
                    <span className="text-red-400">{pOut?.name}</span> → <span className="text-emerald-400">{pIn?.name}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setQueuedSubs((prev) => prev.filter((_, i) => i !== idx))}
                    className="text-slate-500 hover:text-red-400"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
