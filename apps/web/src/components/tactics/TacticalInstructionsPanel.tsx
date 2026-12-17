'use client';

import React from 'react';
import type { TacticalSetup } from '@fbm/engine';
import {
  MENTALITY_OPTIONS,
  PRESSING_OPTIONS,
  DEFENSIVE_LINE_OPTIONS,
  WIDTH_OPTIONS,
  TEMPO_OPTIONS,
  PASSING_OPTIONS,
  BUILDUP_OPTIONS,
  DEFENSIVE_TRANSITION_OPTIONS,
} from '@/lib/constants';
import { TACTICAL_PRESETS } from '@/lib/tactical-presets';
import { Sliders, Shield, Zap, Wind, Compass, RefreshCw } from 'lucide-react';

interface TacticalInstructionsPanelProps {
  tactics: TacticalSetup;
  onChange: (updated: Partial<TacticalSetup>) => void;
}

export function TacticalInstructionsPanel({ tactics, onChange }: TacticalInstructionsPanelProps) {
  return (
    <div id="tactical-instructions-panel" className="rounded-xl bg-card border border-border p-4 sm:p-5 space-y-5">
      <div className="flex items-center justify-between pb-3 border-b border-border">
        <div className="flex items-center gap-2">
          <Sliders className="w-4 h-4 text-emerald-400" />
          <h3 className="text-sm font-bold text-white uppercase tracking-wider font-mono">
            Tactical Instructions
          </h3>
        </div>
        <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-emerald-950/80 text-emerald-400 border border-emerald-800/50">
          Engine Connected
        </span>
      </div>

      {/* Tactical Presets */}
      <div className="space-y-1.5">
        <span className="text-[11px] font-mono uppercase tracking-wider text-slate-400 block">
          Tactical Presets
        </span>
        <div className="flex flex-wrap gap-1.5">
          {TACTICAL_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => onChange(preset.setup)}
              title={preset.description}
              className="px-2.5 py-1 rounded-md bg-slate-900 hover:bg-emerald-950/60 border border-slate-700/80 hover:border-emerald-500/40 text-[11px] font-semibold text-slate-200 transition-colors"
            >
              {preset.name}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {/* Team Mentality */}
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
            <Compass className="w-3.5 h-3.5 text-emerald-400" /> Mentality
          </label>
          <select
            value={tactics.mentality}
            onChange={(e) => onChange({ mentality: e.target.value as any })}
            className="w-full bg-slate-900 border border-slate-700/80 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-emerald-500 font-medium"
          >
            {MENTALITY_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label} — {opt.desc}
              </option>
            ))}
          </select>
        </div>

        {/* Pressing Intensity */}
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
            <Zap className="w-3.5 h-3.5 text-cyan-400" /> Pressing Intensity
          </label>
          <select
            value={tactics.pressingIntensity}
            onChange={(e) => onChange({ pressingIntensity: e.target.value as any })}
            className="w-full bg-slate-900 border border-slate-700/80 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-emerald-500 font-medium"
          >
            {PRESSING_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label} — {opt.desc}
              </option>
            ))}
          </select>
        </div>

        {/* Defensive Line */}
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
            <Shield className="w-3.5 h-3.5 text-blue-400" /> Defensive Line
          </label>
          <select
            value={tactics.defensiveLine || 'BALANCED'}
            onChange={(e) => onChange({ defensiveLine: e.target.value as any })}
            className="w-full bg-slate-900 border border-slate-700/80 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-emerald-500 font-medium"
          >
            {DEFENSIVE_LINE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label} — {opt.desc}
              </option>
            ))}
          </select>
        </div>

        {/* Tactical Width */}
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
            <Wind className="w-3.5 h-3.5 text-teal-400" /> Pitch Width
          </label>
          <select
            value={tactics.width || 'BALANCED'}
            onChange={(e) => onChange({ width: e.target.value as any })}
            className="w-full bg-slate-900 border border-slate-700/80 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-emerald-500 font-medium"
          >
            {WIDTH_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label} — {opt.desc}
              </option>
            ))}
          </select>
        </div>

        {/* Tempo */}
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
            <RefreshCw className="w-3.5 h-3.5 text-amber-400" /> Passing Tempo
          </label>
          <select
            value={tactics.tempo}
            onChange={(e) => onChange({ tempo: e.target.value as any })}
            className="w-full bg-slate-900 border border-slate-700/80 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-emerald-500 font-medium"
          >
            {TEMPO_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label} — {opt.desc}
              </option>
            ))}
          </select>
        </div>

        {/* Passing Style */}
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
            <Sliders className="w-3.5 h-3.5 text-emerald-400" /> Passing Style
          </label>
          <select
            value={tactics.passingStyle || 'SHORT'}
            onChange={(e) => onChange({ passingStyle: e.target.value as any })}
            className="w-full bg-slate-900 border border-slate-700/80 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-emerald-500 font-medium"
          >
            {PASSING_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label} — {opt.desc}
              </option>
            ))}
          </select>
        </div>

        {/* Build-Up Approach */}
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
            <Compass className="w-3.5 h-3.5 text-cyan-400" /> Build-Up Progression
          </label>
          <select
            value={tactics.buildUp || 'PATIENT'}
            onChange={(e) => onChange({ buildUp: e.target.value as any })}
            className="w-full bg-slate-900 border border-slate-700/80 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-emerald-500 font-medium"
          >
            {BUILDUP_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label} — {opt.desc}
              </option>
            ))}
          </select>
        </div>

        {/* Defensive Transition */}
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
            <Shield className="w-3.5 h-3.5 text-rose-400" /> Defensive Transition
          </label>
          <select
            value={tactics.defensiveTransition || 'REGROUP'}
            onChange={(e) => onChange({ defensiveTransition: e.target.value as any })}
            className="w-full bg-slate-900 border border-slate-700/80 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-emerald-500 font-medium"
          >
            {DEFENSIVE_TRANSITION_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label} — {opt.desc}
              </option>
            ))}
          </select>
        </div>

        {/* Counter-Attack Toggle */}
        <div className="flex items-center justify-between p-2.5 bg-slate-900 border border-slate-700/80 rounded-lg">
          <div>
            <span className="text-xs font-semibold text-white block">Counter-Attack</span>
            <span className="text-[10px] text-slate-400">Pounce on turnovers with fast breaks</span>
          </div>
          <button
            type="button"
            onClick={() => onChange({ counterAttack: !tactics.counterAttack })}
            className={`w-11 h-6 rounded-full transition-colors relative ${
              tactics.counterAttack ? 'bg-emerald-500' : 'bg-slate-700'
            }`}
          >
            <div
              className={`w-4 h-4 rounded-full bg-white transition-transform absolute top-1 ${
                tactics.counterAttack ? 'left-6' : 'left-1'
              }`}
            />
          </button>
        </div>
      </div>
    </div>
  );
}
