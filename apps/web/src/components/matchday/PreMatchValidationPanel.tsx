'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  XCircle,
  AlertTriangle,
  RefreshCw,
  ShieldCheck,
  ShieldAlert,
  Lock,
  ChevronDown,
  ChevronUp,
  Play,
} from 'lucide-react';
import type { PreMatchValidationResult, PreparationStatus } from '@fbm/engine';

interface PreMatchValidationPanelProps {
  validation: PreMatchValidationResult | null;
  preparationStatus: PreparationStatus;
  isValidating: boolean;
  isMarkingReady: boolean;
  onValidate: () => Promise<void>;
  onMarkReady: () => Promise<void>;
  saveId?: string;
  fixtureId?: string;
}

export function PreMatchValidationPanel({
  validation,
  preparationStatus,
  isValidating,
  isMarkingReady,
  onValidate,
  onMarkReady,
  saveId,
  fixtureId,
}: PreMatchValidationPanelProps) {
  const [showPassedChecks, setShowPassedChecks] = useState(false);

  if (!validation) {
    return (
      <div className="rounded-xl bg-card border border-border p-6 shadow-md text-center">
        <p className="text-slate-400 text-sm">Validation report unavailable.</p>
        <button
          onClick={onValidate}
          disabled={isValidating}
          className="mt-3 px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs rounded-lg transition-colors"
        >
          Run Validation
        </button>
      </div>
    );
  }

  const passedChecks = validation.checks.filter((c) => c.result === 'PASS');
  const failedChecks = validation.checks.filter((c) => c.result === 'FAIL');
  const warningChecks = validation.checks.filter((c) => c.result === 'WARN');

  return (
    <div className="rounded-xl bg-card border border-border p-6 shadow-md">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 mb-4 border-b border-border/60 gap-3">
        <div>
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-emerald-400" />
            <h3 className="text-base font-bold text-white leading-tight">
              Pre-Match Regulatory & Tactical Validation
            </h3>
          </div>
          <p className="text-xs text-slate-400 mt-0.5">
            Server-side authoritative audit across all 20 mandatory matchday criteria
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={onValidate}
            disabled={isValidating}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-card-hover hover:bg-card-hover/80 text-slate-300 border border-border transition-colors disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isValidating ? 'animate-spin' : ''}`} />
            Re-Audit Checks
          </button>

          <button
            onClick={onMarkReady}
            disabled={!validation.valid || isMarkingReady || preparationStatus === 'READY'}
            className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold transition-all shadow-sm ${
              preparationStatus === 'READY'
                ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 cursor-default'
                : validation.valid
                ? 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-emerald-950/40'
                : 'bg-slate-800 text-slate-500 border border-slate-700/60 cursor-not-allowed'
            }`}
          >
            <CheckCircle2 className="w-4 h-4" />
            {preparationStatus === 'READY'
              ? 'MATCH PREPARATION READY'
              : isMarkingReady
              ? 'CONFIRMING READY...'
              : 'CONFIRM & MARK READY'}
          </button>

          {preparationStatus === 'READY' && saveId && fixtureId && (
            <Link
              href={`/career/${saveId}/matchday/${fixtureId}/live`}
              className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white shadow-md shadow-emerald-950/40 transition-all"
            >
              <Play className="w-3.5 h-3.5" />
              Enter Matchday Simulation
            </Link>
          )}
        </div>
      </div>

      {/* Status Notice Banner */}
      {validation.valid ? (
        <div className="p-4 rounded-lg bg-emerald-950/20 border border-emerald-500/30 flex items-start gap-3 mb-6">
          <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
          <div>
            <h4 className="text-sm font-bold text-emerald-400">
              All 20 Mandatory Validation Checks Passed
            </h4>
            <p className="text-xs text-slate-300 mt-0.5">
              Starting XI, substitutes, goalkeeper position, registration clearance, and recovery window satisfy all competition criteria.
            </p>
          </div>
        </div>
      ) : (
        <div className="p-4 rounded-lg bg-red-950/20 border border-red-500/30 flex items-start gap-3 mb-6">
          <XCircle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
          <div>
            <h4 className="text-sm font-bold text-red-400">
              {validation.errors.length} Critical Issue(s) Must Be Resolved Before Matchday Kickoff
            </h4>
            <p className="text-xs text-slate-300 mt-0.5">
              The match preparation cannot transition to READY until every mandatory check passes.
            </p>
          </div>
        </div>
      )}

      {/* Errors Section */}
      {validation.errors.length > 0 && (
        <div className="mb-6">
          <h4 className="text-xs font-bold uppercase tracking-wider text-red-400 mb-2 flex items-center gap-1.5">
            <XCircle className="w-4 h-4 text-red-400" />
            Blocking Errors ({validation.errors.length})
          </h4>
          <div className="space-y-2">
            {failedChecks.map((check, idx) => (
              <div
                key={idx}
                className="p-3 rounded-lg bg-red-950/15 border border-red-500/20 flex items-start justify-between gap-3"
              >
                <div>
                  <span className="text-[10px] font-mono font-bold text-red-400 uppercase bg-red-500/10 px-1.5 py-0.5 rounded border border-red-500/20">
                    {check.id}
                  </span>
                  <p className="text-xs font-medium text-slate-200 mt-1">{check.message}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Warnings Section */}
      {validation.warnings.length > 0 && (
        <div className="mb-6">
          <h4 className="text-xs font-bold uppercase tracking-wider text-amber-400 mb-2 flex items-center gap-1.5">
            <AlertTriangle className="w-4 h-4 text-amber-400" />
            Tactical & Fatigue Warnings ({validation.warnings.length})
          </h4>
          <div className="space-y-2">
            {validation.warnings.map((warn, idx) => (
              <div
                key={idx}
                className="p-3 rounded-lg bg-amber-950/15 border border-amber-500/20 text-xs text-slate-200"
              >
                {warn}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Passed Checks Accordion */}
      <div>
        <button
          onClick={() => setShowPassedChecks(!showPassedChecks)}
          className="flex items-center justify-between w-full py-2.5 px-3 rounded-lg bg-card-hover border border-border/80 text-xs font-bold text-slate-300 hover:text-white transition-colors"
        >
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            Verified Regulatory Checks ({passedChecks.length})
          </span>
          {showPassedChecks ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>

        {showPassedChecks && (
          <div className="mt-2 space-y-1.5">
            {passedChecks.map((check, idx) => (
              <div
                key={idx}
                className="py-2 px-3 rounded bg-card-hover/40 border border-border/40 flex items-center justify-between text-xs"
              >
                <span className="font-mono text-emerald-400 font-semibold">{check.id}</span>
                <span className="text-slate-300">{check.message}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="mt-4 pt-4 border-t border-border/60 flex items-center justify-between text-[11px] font-mono text-slate-500">
        <span>Audited at: {validation.checkedAt}</span>
        <span>Preparation Version: {validation.preparationVersion}</span>
      </div>
    </div>
  );
}
