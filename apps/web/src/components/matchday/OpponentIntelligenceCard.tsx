'use client';

import React from 'react';
import { Eye, ShieldAlert, AlertCircle, Compass, Zap, HelpCircle } from 'lucide-react';
import type { OpponentBriefing } from '@fbm/engine';

interface OpponentIntelligenceCardProps {
  briefing: OpponentBriefing | null;
}

export function OpponentIntelligenceCard({ briefing }: OpponentIntelligenceCardProps) {
  if (!briefing) {
    return (
      <div className="rounded-xl bg-card border border-border p-6 shadow-md text-center">
        <p className="text-slate-400 text-sm">No opponent intelligence available.</p>
      </div>
    );
  }

  const getGradeBadge = (grade: string) => {
    switch (grade) {
      case 'A':
        return 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30';
      case 'B':
        return 'bg-cyan-500/20 text-cyan-400 border-cyan-500/30';
      case 'C':
        return 'bg-blue-500/20 text-blue-400 border-blue-500/30';
      case 'D':
        return 'bg-amber-500/20 text-amber-400 border-amber-500/30';
      default:
        return 'bg-slate-700/40 text-slate-400 border-slate-700';
    }
  };

  const getDangerBadge = (danger: string) => {
    switch (danger) {
      case 'CRITICAL':
        return 'bg-red-500/20 text-red-400 border-red-500/30';
      case 'HIGH':
        return 'bg-amber-500/20 text-amber-400 border-amber-500/30';
      default:
        return 'bg-slate-700/40 text-slate-300 border-slate-700';
    }
  };

  return (
    <div className="rounded-xl bg-card border border-border p-6 shadow-md">
      {/* Header */}
      <div className="flex items-center justify-between pb-4 mb-4 border-b border-border/60">
        <div className="flex items-center gap-2.5">
          <Eye className="w-5 h-5 text-emerald-400" />
          <div>
            <h3 className="text-base font-bold text-white leading-tight">
              Opponent Intelligence & Scouting Brief
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Scouting network report on {briefing.opponentName} • Fog of War strictly applied
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span
            className={`px-2.5 py-1 rounded text-xs font-mono font-bold border ${getGradeBadge(
              briefing.scoutingGrade
            )}`}
          >
            Grade {briefing.scoutingGrade} ({briefing.knowledgeLevel}%)
          </span>
        </div>
      </div>

      {/* Tactical Profiles Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <div className="p-3.5 rounded-lg bg-card-hover border border-border/60">
          <span className="text-[11px] font-mono uppercase text-slate-400 tracking-wider">
            Expected Formation
          </span>
          <p className="text-base font-bold text-white mt-1">
            {briefing.knownFormation || 'Unknown'}
          </p>
        </div>

        <div className="p-3.5 rounded-lg bg-card-hover border border-border/60">
          <span className="text-[11px] font-mono uppercase text-slate-400 tracking-wider">
            Tactical Philosophy
          </span>
          <p className="text-base font-bold text-emerald-400 mt-1">
            {briefing.tacticalPhilosophy || 'Unknown'}
          </p>
        </div>

        <div className="p-3.5 rounded-lg bg-card-hover border border-border/60">
          <span className="text-[11px] font-mono uppercase text-slate-400 tracking-wider">
            Pressing Tendency
          </span>
          <p className="text-base font-bold text-white mt-1">
            {briefing.pressingTendency || 'Unknown'}
          </p>
        </div>

        <div className="p-3.5 rounded-lg bg-card-hover border border-border/60">
          <span className="text-[11px] font-mono uppercase text-slate-400 tracking-wider">
            Defensive Approach
          </span>
          <p className="text-base font-bold text-white mt-1">
            {briefing.defensiveApproach || 'Unknown'}
          </p>
        </div>
      </div>

      {/* Key Threats */}
      <div className="mb-6">
        <h4 className="text-xs font-bold uppercase tracking-wider text-slate-300 mb-3 flex items-center gap-1.5">
          <Zap className="w-4 h-4 text-amber-400" />
          Key Threats & Scouted Opponents
        </h4>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {briefing.keyPlayers && briefing.keyPlayers.length > 0 ? (
            briefing.keyPlayers.map((player) => (
              <div
                key={player.id}
                className="p-3.5 rounded-lg bg-card-hover/70 border border-border/80 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-xs font-mono font-bold text-emerald-400 bg-emerald-500/10 px-1.5 py-0.5 rounded border border-emerald-500/20">
                      {player.position}
                    </span>
                    <span
                      className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded border ${getDangerBadge(
                        player.dangerLevel
                      )}`}
                    >
                      {player.dangerLevel} THREAT
                    </span>
                  </div>
                  <h5 className="text-sm font-bold text-white leading-tight">
                    {player.name}
                  </h5>
                  <div className="text-xs font-mono text-slate-400 mt-1">
                    Rating Estimate: <span className="text-slate-200 font-bold">{player.ratingDisplay}</span>
                  </div>
                </div>

                {player.knownStrengths && player.knownStrengths.length > 0 && (
                  <div className="mt-2.5 pt-2 border-t border-border/50">
                    <span className="text-[10px] font-mono uppercase text-slate-400">
                      Scouted Strengths:
                    </span>
                    <ul className="text-xs text-slate-300 mt-0.5 list-disc list-inside">
                      {player.knownStrengths.map((str, idx) => (
                        <li key={idx} className="truncate">
                          {str}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            ))
          ) : (
            <p className="text-xs text-slate-400 italic">No individual player scouting available.</p>
          )}
        </div>
      </div>

      {/* Strengths & Weaknesses */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="p-4 rounded-lg bg-emerald-950/20 border border-emerald-500/20">
          <h5 className="text-xs font-bold uppercase tracking-wider text-emerald-400 mb-2 flex items-center gap-1.5">
            <Zap className="w-3.5 h-3.5" />
            Tactical Strengths
          </h5>
          <ul className="space-y-1.5 text-xs text-slate-200">
            {briefing.strengths && briefing.strengths.length > 0 ? (
              briefing.strengths.map((s, idx) => (
                <li key={idx} className="flex items-start gap-1.5">
                  <span className="text-emerald-400 font-bold">•</span>
                  <span>{s}</span>
                </li>
              ))
            ) : (
              <li className="text-slate-400 italic">Strengths unclear; scouting required.</li>
            )}
          </ul>
        </div>

        <div className="p-4 rounded-lg bg-amber-950/20 border border-amber-500/20">
          <h5 className="text-xs font-bold uppercase tracking-wider text-amber-400 mb-2 flex items-center gap-1.5">
            <AlertCircle className="w-3.5 h-3.5" />
            Vulnerabilities & Exploitation Opportunities
          </h5>
          <ul className="space-y-1.5 text-xs text-slate-200">
            {briefing.weaknesses && briefing.weaknesses.length > 0 ? (
              briefing.weaknesses.map((w, idx) => (
                <li key={idx} className="flex items-start gap-1.5">
                  <span className="text-amber-400 font-bold">•</span>
                  <span>{w}</span>
                </li>
              ))
            ) : (
              <li className="text-slate-400 italic">Weaknesses obscured by fog of war.</li>
            )}
          </ul>
        </div>
      </div>
    </div>
  );
}
