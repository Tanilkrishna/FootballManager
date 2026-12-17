'use client';

import React, { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Navbar } from '@/components/layout/Navbar';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { notifyCareerUpdated } from '@/components/layout/CareerContext';
import { Loader2, ShieldCheck, AlertTriangle } from 'lucide-react';

export default function BoardRoomPage() {
  const params = useParams();
  const router = useRouter();
  const saveId = params.saveId as string;

  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [counterWage, setCounterWage] = useState<number>(0);
  const [counterYears, setCounterYears] = useState<number>(2);
  const [resignOpen, setResignOpen] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/careers/${saveId}/board`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to load board state.');
      setData(json);
      if (json.boardState?.pendingRenewalOffer) {
        setCounterWage(json.boardState.pendingRenewalOffer.weeklyWageEur);
        setCounterYears(json.boardState.pendingRenewalOffer.durationYears);
      }
      setError(null);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (saveId) load();
  }, [saveId]);

  const handleRenewal = async (action: 'ACCEPT' | 'REJECT' | 'COUNTER') => {
    setBusy(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch(`/api/careers/${saveId}/board/contract/respond`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action,
          requestedWeeklyWageEur: counterWage,
          requestedDurationYears: counterYears,
          expectedVersion: data?.version,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Renewal action failed.');
      setFeedback(`Contract renewal ${action.toLowerCase()} processed.`);
      await load();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const handleResign = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/careers/${saveId}/manager/resign`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ expectedVersion: data?.version }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Resignation failed.');
      setResignOpen(false);
      notifyCareerUpdated();
      router.push(`/career/${saveId}/dashboard`);
    } catch (e: any) {
      setError(e.message);
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-background text-slate-100 flex flex-col">
      <Navbar saveId={saveId} club={data?.club ?? null} />
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-white flex items-center gap-2">
              <ShieldCheck className="w-6 h-6 text-emerald-400" />
              Board Room &amp; Contract
            </h1>
            <p className="text-xs text-slate-400 mt-1">
              Board expectations, confidence evaluation, and employment terms
            </p>
          </div>
          {data?.employmentStatus === 'EMPLOYED' && (
            <button
              type="button"
              onClick={() => setResignOpen(true)}
              disabled={busy}
              className="px-4 py-2 rounded-lg bg-red-600/20 hover:bg-red-600/30 border border-red-500/40 text-red-300 text-xs font-bold disabled:opacity-50"
            >
              Resign From Club
            </button>
          )}
        </div>

        {error && (
          <div className="p-4 rounded-xl bg-red-950/40 border border-red-500/40 text-red-200 text-xs flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
            <span>{error}</span>
          </div>
        )}
        {feedback && (
          <div className="p-3 rounded-xl bg-emerald-950/40 border border-emerald-500/40 text-emerald-300 text-xs">
            ✓ {feedback}
          </div>
        )}

        {loading ? (
          <div className="flex items-center justify-center py-20 text-slate-400">
            <Loader2 className="w-8 h-8 animate-spin text-emerald-400" />
          </div>
        ) : !data?.boardState ? (
          <div className="rounded-xl bg-card border border-border p-8 text-center space-y-3">
            <p className="text-sm font-semibold text-white">No Active Club Board</p>
            <p className="text-xs text-slate-400">
              You are currently {data?.employmentStatus ?? 'UNEMPLOYED'}. Visit the Job Centre to apply for a managerial role.
            </p>
            <button
              onClick={() => router.push(`/career/${saveId}/jobs`)}
              className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold"
            >
              Open Job Centre
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 space-y-6">
              <div className="rounded-xl bg-card border border-border p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold uppercase tracking-wider text-slate-300">Board Confidence</h2>
                  <span className="px-2.5 py-1 rounded bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-mono font-bold">
                    {data.boardState.confidence}/100 • {data.jobSecurity}
                  </span>
                </div>
                <div className="w-full h-3 rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-emerald-500 transition-all"
                    style={{ width: `${data.boardState.confidence}%` }}
                  />
                </div>
                <p className="text-xs text-slate-400">
                  Matches evaluated in current stint: <strong className="text-white">{data.boardState.matchesEvaluatedInStint}</strong>
                </p>
              </div>

              <div className="rounded-xl bg-card border border-border p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold uppercase tracking-wider text-slate-300">Supporter Confidence</h2>
                  <span className="px-2.5 py-1 rounded bg-cyan-500/15 border border-cyan-500/30 text-cyan-300 text-xs font-mono font-bold">
                    {data.boardState.supporterConfidence ?? 65}/100
                  </span>
                </div>
                <div className="w-full h-2.5 rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-cyan-500 transition-all"
                    style={{ width: `${data.boardState.supporterConfidence ?? 65}%` }}
                  />
                </div>
                {Array.isArray(data.boardState.supporterReasons) && data.boardState.supporterReasons.length > 0 ? (
                  <div className="space-y-1 pt-1">
                    {data.boardState.supporterReasons.slice(0, 4).map((sr: any) => (
                      <div key={sr.eventKey} className="flex items-center justify-between text-xs px-2.5 py-1.5 rounded bg-slate-900/60">
                        <span className="text-slate-300">{sr.reason}</span>
                        <span className={`font-mono font-semibold ${sr.delta >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                          {sr.delta >= 0 ? `+${sr.delta}` : sr.delta}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-500">Supporters are awaiting upcoming match results.</p>
                )}
              </div>

              <div className="rounded-xl bg-card border border-border p-5 space-y-3">
                <h2 className="text-sm font-bold uppercase tracking-wider text-slate-300">Season Objectives (Simulated)</h2>
                <div className="space-y-2.5">
                  {data.boardState.objectives.map((obj: any) => (
                    <div key={obj.id} className="p-3 rounded-lg bg-slate-900/70 border border-border/60 flex items-center justify-between gap-3">
                      <div>
                        <p className="text-xs font-bold text-white">{obj.description}</p>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          {obj.category} • Priority: {obj.priority} • Period: {obj.evaluationPeriod}
                        </p>
                      </div>
                      <span className="px-2 py-0.5 rounded bg-slate-800 text-[10px] font-mono font-bold text-emerald-300">
                        {obj.status}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-xl bg-card border border-border p-5 space-y-3">
                <h2 className="text-sm font-bold uppercase tracking-wider text-slate-300">Evaluation History</h2>
                {data.boardState.evaluations.length === 0 ? (
                  <p className="text-xs text-slate-400">No monthly or seasonal board evaluations recorded yet.</p>
                ) : (
                  <div className="space-y-2">
                    {data.boardState.evaluations.map((ev: any) => (
                      <div key={ev.evaluationId} className="p-3 rounded-lg bg-slate-900/60 border border-border/60 text-xs">
                        <div className="flex justify-between font-bold text-white">
                          <span>{ev.type} Review ({ev.date})</span>
                          <span>{ev.previousConfidence} → {ev.newConfidence}</span>
                        </div>
                        <p className="text-slate-400 mt-1">{ev.summary}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="lg:col-span-5 space-y-6">
              {data.activeContract && (
                <div className="rounded-xl bg-card border border-border p-5 space-y-3">
                  <h2 className="text-sm font-bold uppercase tracking-wider text-slate-300">Active Contract</h2>
                  <div className="space-y-1.5 text-xs">
                    <p className="flex justify-between"><span className="text-slate-400">Weekly Salary</span><span className="text-white font-mono">€{data.activeContract.weeklyWageEur.toLocaleString()}</span></p>
                    <p className="flex justify-between"><span className="text-slate-400">Start Date</span><span className="text-white font-mono">{data.activeContract.startDate}</span></p>
                    <p className="flex justify-between"><span className="text-slate-400">Expiry Date</span><span className="text-white font-mono">{data.activeContract.endDate}</span></p>
                    <p className="flex justify-between"><span className="text-slate-400">Severance Terms</span><span className="text-white font-mono">{Math.round(data.activeContract.compensationPct * 100)}% (max {data.activeContract.maxCompensationWeeks}w)</span></p>
                    <p className="flex justify-between"><span className="text-slate-400">Status</span><span className="text-emerald-400 font-mono">{data.activeContract.status}</span></p>
                  </div>
                </div>
              )}

              {data.boardState.pendingRenewalOffer && (
                <div className="rounded-xl bg-card border border-emerald-500/40 p-5 space-y-3">
                  <h2 className="text-sm font-bold text-emerald-300">Pending Renewal Offer</h2>
                  <p className="text-xs text-slate-300">
                    Offered €{data.boardState.pendingRenewalOffer.weeklyWageEur.toLocaleString()}/week for {data.boardState.pendingRenewalOffer.durationYears} years (expires {data.boardState.pendingRenewalOffer.expiresDate}).
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="number"
                      value={counterWage}
                      onChange={(e) => setCounterWage(Number(e.target.value))}
                      className="px-2.5 py-1.5 rounded bg-slate-900 border border-border text-xs text-white"
                      aria-label="Counter weekly wage"
                    />
                    <input
                      type="number"
                      min={1}
                      max={5}
                      value={counterYears}
                      onChange={(e) => setCounterYears(Number(e.target.value))}
                      className="px-2.5 py-1.5 rounded bg-slate-900 border border-border text-xs text-white"
                      aria-label="Counter duration years"
                    />
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button onClick={() => handleRenewal('ACCEPT')} disabled={busy} className="px-3 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold">Accept</button>
                    <button onClick={() => handleRenewal('COUNTER')} disabled={busy} className="px-3 py-1.5 rounded bg-slate-800 hover:bg-slate-700 border border-border text-white text-xs font-bold">Counter</button>
                    <button onClick={() => handleRenewal('REJECT')} disabled={busy} className="px-3 py-1.5 rounded bg-red-600/20 border border-red-500/40 text-red-300 text-xs font-bold">Reject</button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </main>
      <ConfirmDialog
        open={resignOpen}
        title="Resign From Club?"
        description={`Are you sure you want to resign as manager of ${data?.club?.name ?? 'your club'}?`}
        consequences={[
          'You will immediately become unemployed.',
          'You will need to apply for a new position in the Job Centre to return to management.',
        ]}
        confirmLabel="Resign Now"
        variant="danger"
        pending={busy}
        error={error}
        onConfirm={handleResign}
        onCancel={() => setResignOpen(false)}
      />
    </div>
  );
}
