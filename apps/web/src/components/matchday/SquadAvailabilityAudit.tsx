'use client';

import React, { useState } from 'react';
import {
  ShieldCheck,
  ShieldAlert,
  AlertTriangle,
  HeartPulse,
  Ban,
  FileCheck,
  UserCheck,
  UserX,
} from 'lucide-react';
import type { PlayerAvailabilityDto } from '@/server/services/matchday.service';

interface SquadAvailabilityAuditProps {
  summary: {
    totalSquadCount: number;
    availableCount: number;
    injuredCount: number;
    suspendedCount: number;
    unregisteredCount: number;
    fatiguedCount: number;
  };
  players: PlayerAvailabilityDto[];
  onSelectPlayer?: (player: PlayerAvailabilityDto) => void;
}

export function SquadAvailabilityAudit({
  summary,
  players,
  onSelectPlayer,
}: SquadAvailabilityAuditProps) {
  const [filter, setFilter] = useState<'ALL' | 'ELIGIBLE' | 'INJURED' | 'SUSPENDED' | 'INELIGIBLE'>('ALL');

  const filteredPlayers = players.filter((p) => {
    if (filter === 'ELIGIBLE') return p.isEligibleForSelection;
    if (filter === 'INJURED') return p.isInjured;
    if (filter === 'SUSPENDED') return p.isSuspended;
    if (filter === 'INELIGIBLE') return !p.isEligibleForSelection;
    return true;
  });

  return (
    <div className="rounded-xl bg-card border border-border p-6 shadow-md">
      {/* Header */}
      <div className="flex items-center justify-between pb-4 mb-4 border-b border-border/60">
        <div>
          <h3 className="text-base font-bold text-white leading-tight">
            Squad Availability & Selection Clearance Audit
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Authoritative medical, disciplinary, and regulatory competition eligibility
          </p>
        </div>
      </div>

      {/* Metric Badges Summary */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 mb-6">
        <div className="p-3 rounded-lg bg-card-hover border border-border/60">
          <span className="text-[10px] font-mono uppercase text-slate-400">Total Squad</span>
          <p className="text-lg font-black text-white mt-0.5">{summary.totalSquadCount}</p>
        </div>

        <div className="p-3 rounded-lg bg-emerald-950/20 border border-emerald-500/20">
          <span className="text-[10px] font-mono uppercase text-emerald-400">Cleared & Eligible</span>
          <p className="text-lg font-black text-emerald-400 mt-0.5">{summary.availableCount}</p>
        </div>

        <div className="p-3 rounded-lg bg-red-950/20 border border-red-500/20">
          <span className="text-[10px] font-mono uppercase text-red-400">Injured</span>
          <p className="text-lg font-black text-red-400 mt-0.5">{summary.injuredCount}</p>
        </div>

        <div className="p-3 rounded-lg bg-amber-950/20 border border-amber-500/20">
          <span className="text-[10px] font-mono uppercase text-amber-400">Suspended</span>
          <p className="text-lg font-black text-amber-400 mt-0.5">{summary.suspendedCount}</p>
        </div>

        <div className="p-3 rounded-lg bg-purple-950/20 border border-purple-500/20">
          <span className="text-[10px] font-mono uppercase text-purple-400">Unregistered</span>
          <p className="text-lg font-black text-purple-400 mt-0.5">{summary.unregisteredCount}</p>
        </div>

        <div className="p-3 rounded-lg bg-blue-950/20 border border-blue-500/20">
          <span className="text-[10px] font-mono uppercase text-blue-400">Fatigued (&lt;80%)</span>
          <p className="text-lg font-black text-blue-400 mt-0.5">{summary.fatiguedCount}</p>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="flex items-center gap-2 mb-4 overflow-x-auto pb-1">
        {(['ALL', 'ELIGIBLE', 'INJURED', 'SUSPENDED', 'INELIGIBLE'] as const).map((tab) => (
          <button
            key={tab}
            onClick={() => setFilter(tab)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold uppercase tracking-wider transition-colors ${
              filter === tab
                ? 'bg-emerald-600 text-white'
                : 'bg-card-hover text-slate-400 hover:text-white border border-border/80'
            }`}
          >
            {tab === 'ALL'
              ? `All Players (${players.length})`
              : tab === 'ELIGIBLE'
              ? `Eligible (${summary.availableCount})`
              : tab === 'INJURED'
              ? `Injured (${summary.injuredCount})`
              : tab === 'SUSPENDED'
              ? `Suspended (${summary.suspendedCount})`
              : `Ineligible (${players.length - summary.availableCount})`}
          </button>
        ))}
      </div>

      {/* Players List Table */}
      <div className="overflow-x-auto rounded-lg border border-border">
        <table className="w-full text-left text-xs text-slate-300">
          <thead className="bg-[#0f1422] text-slate-400 uppercase font-mono text-[11px] border-b border-border">
            <tr>
              <th className="py-2.5 px-3">Player</th>
              <th className="py-2.5 px-3">Pos</th>
              <th className="py-2.5 px-3">Age</th>
              <th className="py-2.5 px-3">Condition</th>
              <th className="py-2.5 px-3">Registration</th>
              <th className="py-2.5 px-3">Status / Clearance</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/60">
            {filteredPlayers.map((player) => (
              <tr
                key={player.id}
                onClick={() => onSelectPlayer?.(player)}
                className={`hover:bg-card-hover/80 transition-colors ${
                  !player.isEligibleForSelection ? 'bg-red-950/10' : ''
                }`}
              >
                <td className="py-2.5 px-3">
                  <div className="font-bold text-white">{player.name}</div>
                  <div className="text-[10px] text-slate-400 font-mono">OVR {player.overallRating}</div>
                </td>
                <td className="py-2.5 px-3 font-mono font-bold text-emerald-400">
                  {player.primaryPosition}
                </td>
                <td className="py-2.5 px-3 font-mono">
                  {player.age !== null ? `${player.age}y` : <span className="text-amber-400">Unknown</span>}
                </td>
                <td className="py-2.5 px-3">
                  <div className="flex items-center gap-2">
                    <div className="w-16 bg-slate-800 rounded-full h-1.5 overflow-hidden">
                      <div
                        className={`h-full ${
                          player.condition >= 85
                            ? 'bg-emerald-500'
                            : player.condition >= 70
                            ? 'bg-amber-500'
                            : 'bg-red-500'
                        }`}
                        style={{ width: `${player.condition}%` }}
                      />
                    </div>
                    <span className="font-mono text-[11px]">{player.condition}%</span>
                  </div>
                </td>
                <td className="py-2.5 px-3">
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold border ${
                      player.isRegistered
                        ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                        : 'bg-purple-500/10 text-purple-400 border-purple-500/20'
                    }`}
                  >
                    {player.registrationCategory}
                  </span>
                </td>
                <td className="py-2.5 px-3">
                  {player.isEligibleForSelection ? (
                    <span className="flex items-center gap-1 text-emerald-400 font-bold">
                      <UserCheck className="w-3.5 h-3.5" />
                      Eligible
                    </span>
                  ) : (
                    <div className="flex flex-col">
                      <span className="flex items-center gap-1 text-red-400 font-bold">
                        <UserX className="w-3.5 h-3.5" />
                        {player.selectionStatus}
                      </span>
                      {player.ineligibilityReason && (
                        <span className="text-[10px] text-slate-400 mt-0.5 truncate max-w-xs">
                          {player.ineligibilityReason}
                        </span>
                      )}
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
