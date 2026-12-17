'use client';

import React from 'react';
import { Sparkles, AlertTriangle, CheckCircle2 } from 'lucide-react';

interface IntelligenceReport {
  momentum: number;
  humanMomentumLabel: string;
  warnings: Array<{
    id: string;
    severity: 'INFO' | 'WARNING' | 'CRITICAL';
    category: string;
    message: string;
  }>;
  recommendations: Array<{
    id: string;
    type: 'SUBSTITUTION' | 'TACTICAL';
    title: string;
    rationale: string;
    substitution?: {
      playerOutId: string;
      playerOutName: string;
      playerInId: string;
      playerInName: string;
    };
    tacticalAdjustment?: Record<string, any>;
  }>;
}

interface AssistantManagerPanelProps {
  intelligence: IntelligenceReport | null;
  isSubmitting: boolean;
  onApplyTactics: (adj: Record<string, any>) => Promise<void>;
  onApplySubstitutions: (subs: Array<{ playerOutId: string; playerInId: string }>) => Promise<void>;
}

export function AssistantManagerPanel({
  intelligence,
  isSubmitting,
  onApplyTactics,
  onApplySubstitutions,
}: AssistantManagerPanelProps) {
  if (!intelligence) return null;

  return (
    <div className="rounded-xl bg-card border border-border p-4 shadow-md flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <h4 className="text-xs font-bold uppercase tracking-wider text-slate-200 flex items-center gap-1.5">
          <Sparkles className="w-3.5 h-3.5 text-amber-400" />
          Assistant Manager & Match Intelligence
        </h4>
        <span className="px-2 py-0.5 rounded bg-slate-800 border border-border text-[10px] font-mono text-slate-300">
          Momentum: {intelligence.humanMomentumLabel.replace(/_/g, ' ')}
        </span>
      </div>

      {intelligence.warnings.length > 0 && (
        <div className="space-y-1.5">
          {intelligence.warnings.map((w) => (
            <div
              key={w.id}
              className={`p-2 rounded-lg border text-[11px] flex items-start gap-2 ${
                w.severity === 'CRITICAL'
                  ? 'bg-red-950/30 border-red-500/40 text-red-200'
                  : w.severity === 'WARNING'
                  ? 'bg-amber-950/30 border-amber-500/30 text-amber-200'
                  : 'bg-slate-900/60 border-border text-slate-300'
              }`}
            >
              <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <span>{w.message}</span>
            </div>
          ))}
        </div>
      )}

      {intelligence.recommendations.length > 0 ? (
        <div className="space-y-2">
          {intelligence.recommendations.map((rec) => (
            <div
              key={rec.id}
              className="p-2.5 rounded-lg bg-slate-900/70 border border-border/80 flex items-center justify-between gap-3"
            >
              <div className="text-xs">
                <p className="font-bold text-white">{rec.title}</p>
                <p className="text-[11px] text-slate-400 mt-0.5">{rec.rationale}</p>
              </div>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => {
                  if (rec.type === 'SUBSTITUTION' && rec.substitution) {
                    void onApplySubstitutions([
                      {
                        playerOutId: rec.substitution.playerOutId,
                        playerInId: rec.substitution.playerInId,
                      },
                    ]);
                  } else if (rec.type === 'TACTICAL' && rec.tacticalAdjustment) {
                    void onApplyTactics(rec.tacticalAdjustment);
                  }
                }}
                className="px-3 py-1.5 rounded-lg bg-emerald-600/90 hover:bg-emerald-500 text-white text-[11px] font-bold shrink-0 disabled:opacity-40"
              >
                Apply
              </button>
            </div>
          ))}
        </div>
      ) : (
        <p className="text-[11px] text-slate-400 flex items-center gap-1.5">
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
          No urgent tactical warnings at this stage of the match.
        </p>
      )}
    </div>
  );
}
