import React from 'react';
import { Users, Activity, AlertTriangle, ShieldCheck, HeartPulse } from 'lucide-react';
import { getConditionColor } from '@/lib/formatting';

interface SquadConditionWidgetProps {
  squadCondition: {
    totalPlayers: number;
    availablePlayers: number;
    injuredCount: number;
    fatiguedCount: number;
    suspendedCount: number;
    injuredPlayers: Array<{
      id: string;
      name: string;
      position: string;
      description?: string;
      daysRemaining?: number;
    }>;
    fatiguedPlayers: Array<{
      id: string;
      name: string;
      position: string;
      condition: number;
    }>;
  };
}

export function SquadConditionWidget({ squadCondition }: SquadConditionWidgetProps) {
  const {
    totalPlayers,
    availablePlayers,
    injuredCount,
    fatiguedCount,
    suspendedCount,
    injuredPlayers,
    fatiguedPlayers,
  } = squadCondition;

  return (
    <div className="rounded-xl bg-card border border-border p-5 shadow-md mb-6">
      <div className="flex items-center justify-between border-b border-border/60 pb-3 mb-4">
        <div className="flex items-center gap-2">
          <Activity className="w-4 h-4 text-emerald-400" />
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-300">
            Squad Readiness
          </h2>
        </div>
        <span className="text-[11px] font-mono font-semibold text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded">
          {availablePlayers} / {totalPlayers} Available
        </span>
      </div>

      {/* Metrics Row */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center mb-4">
        <div className="p-2.5 rounded-lg bg-card-hover border border-border">
          <span className="block text-lg font-black font-mono text-emerald-400">
            {availablePlayers}
          </span>
          <span className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
            Match Fit
          </span>
        </div>

        <div className="p-2.5 rounded-lg bg-card-hover border border-border">
          <span className={`block text-lg font-black font-mono ${injuredCount > 0 ? 'text-red-400' : 'text-slate-400'}`}>
            {injuredCount}
          </span>
          <span className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
            Injured
          </span>
        </div>

        <div className="p-2.5 rounded-lg bg-card-hover border border-border">
          <span className={`block text-lg font-black font-mono ${fatiguedCount > 0 ? 'text-amber-400' : 'text-slate-400'}`}>
            {fatiguedCount}
          </span>
          <span className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
            Fatigued
          </span>
        </div>

        <div className="p-2.5 rounded-lg bg-card-hover border border-border">
          <span className={`block text-lg font-black font-mono ${suspendedCount > 0 ? 'text-orange-400' : 'text-slate-400'}`}>
            {suspendedCount}
          </span>
          <span className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
            Suspended
          </span>
        </div>
      </div>

      {/* Active Injuries sublist */}
      {injuredCount > 0 && (
        <div className="mb-3 pt-3 border-t border-border/40">
          <p className="text-[11px] font-bold text-red-400 flex items-center gap-1.5 mb-2">
            <HeartPulse className="w-3.5 h-3.5" />
            Active Medical Report ({injuredCount})
          </p>
          <div className="space-y-1.5">
            {injuredPlayers.map((player) => (
              <div
                key={player.id}
                className="flex items-center justify-between text-xs bg-red-950/20 border border-red-900/30 px-2.5 py-1.5 rounded"
              >
                <div className="flex items-center gap-2 truncate">
                  <span className="font-mono text-[10px] bg-red-900/40 text-red-300 px-1 rounded">
                    {player.position}
                  </span>
                  <span className="truncate font-medium text-slate-200">{player.name}</span>
                </div>
                <span className="text-[11px] font-mono text-red-400 shrink-0 ml-2">
                  {player.daysRemaining ? `${player.daysRemaining}d` : player.description || 'Injured'}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Fatigued Players sublist */}
      {fatiguedCount > 0 && (
        <div className="pt-2 border-t border-border/40">
          <p className="text-[11px] font-bold text-amber-400 flex items-center gap-1.5 mb-2">
            <AlertTriangle className="w-3.5 h-3.5" />
            Recovery Required (&lt;90% Condition)
          </p>
          <div className="space-y-1.5">
            {fatiguedPlayers.slice(0, 3).map((player) => (
              <div
                key={player.id}
                className="flex items-center justify-between text-xs bg-amber-950/20 border border-amber-900/30 px-2.5 py-1.5 rounded"
              >
                <div className="flex items-center gap-2 truncate">
                  <span className="font-mono text-[10px] bg-amber-900/40 text-amber-300 px-1 rounded">
                    {player.position}
                  </span>
                  <span className="truncate font-medium text-slate-200">{player.name}</span>
                </div>
                <span className={`text-[11px] font-mono font-bold shrink-0 ml-2 ${getConditionColor(player.condition)}`}>
                  {player.condition}%
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {injuredCount === 0 && fatiguedCount === 0 && (
        <div className="p-3 text-center rounded bg-emerald-950/20 border border-emerald-900/30 text-emerald-400 text-xs flex items-center justify-center gap-2">
          <ShieldCheck className="w-4 h-4" />
          <span>Complete squad is match-fit and ready for selection.</span>
        </div>
      )}
    </div>
  );
}
