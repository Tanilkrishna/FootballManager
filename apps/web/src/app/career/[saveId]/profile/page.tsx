'use client';

import React, { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { Navbar } from '@/components/layout/Navbar';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { formatEnum } from '@/lib/formatting';
import { notifyCareerUpdated } from '@/components/layout/CareerContext';
import { Award, Loader2, UserCheck, AlertTriangle } from 'lucide-react';

export default function ManagerProfilePage() {
  const params = useParams();
  const saveId = params.saveId as string;

  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [retireOpen, setRetireOpen] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/careers/${saveId}/manager`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to load manager profile.');
      setData(json);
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

  const handleRetire = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/careers/${saveId}/manager/retire`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ expectedVersion: data?.version }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Retirement failed.');
      setRetireOpen(false);
      await load();
      notifyCareerUpdated();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-background text-slate-100 flex flex-col">
      <Navbar saveId={saveId} manager={data?.humanManager} club={data?.currentClub} />
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-white flex items-center gap-2">
              <UserCheck className="w-6 h-6 text-emerald-400" />
              Manager Profile &amp; Career Legacy
            </h1>
            <p className="text-xs text-slate-400 mt-1">
              Persistent managerial identity, employment history, and recorded achievements
            </p>
          </div>
          {data?.humanManager && data.humanManager.employmentStatus !== 'RETIRED' && (
            <button
              type="button"
              onClick={() => setRetireOpen(true)}
              disabled={busy}
              className="px-4 py-2 rounded-lg bg-amber-600/20 hover:bg-amber-600/30 border border-amber-500/40 text-amber-300 text-xs font-bold disabled:opacity-50"
            >
              Retire From Management
            </button>
          )}
        </div>

        {error && (
          <div className="p-4 rounded-xl bg-red-950/40 border border-red-500/40 text-red-200 text-xs flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {loading ? (
          <div className="flex items-center justify-center py-20 text-slate-400">
            <Loader2 className="w-8 h-8 animate-spin text-emerald-400" />
          </div>
        ) : data?.humanManager && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div className="rounded-xl bg-card border border-border p-4">
                <p className="text-[11px] text-slate-400 uppercase font-bold">Manager</p>
                <p className="text-lg font-bold text-white mt-1">{data.humanManager.name}</p>
                <p className="text-xs text-slate-400">{data.humanManager.nationality} • Age {data.humanManager.age}</p>
              </div>
              <div className="rounded-xl bg-card border border-border p-4">
                <p className="text-[11px] text-slate-400 uppercase font-bold">Status</p>
                <p className="text-lg font-bold text-emerald-400 mt-1">{formatEnum(data.humanManager.employmentStatus)}</p>
                <p className="text-xs text-slate-400">{data.currentClub?.name ?? (data.humanManager.retiredAt ? `Retired ${data.humanManager.retiredAt}` : 'Free Agent')}</p>
              </div>
              <div className="rounded-xl bg-card border border-border p-4">
                <p className="text-[11px] text-slate-400 uppercase font-bold">Reputation</p>
                <p className="text-lg font-bold text-white mt-1">{data.humanManager.reputation} / 100</p>
                <p className="text-xs text-slate-400">{data.humanManager.experienceYears} yr(s) experience</p>
              </div>
              <div className="rounded-xl bg-card border border-border p-4">
                <p className="text-[11px] text-slate-400 uppercase font-bold">Philosophy</p>
                <p className="text-lg font-bold text-white mt-1">{formatEnum(data.humanManager.tacticalPhilosophy)}</p>
                <p className="text-xs text-slate-400">Achievements: {data.achievements.length}</p>
              </div>
            </div>

            {data.humanManager.reputationBreakdown && (
              <div className="rounded-xl bg-card border border-border p-5 space-y-3">
                <h2 className="text-sm font-bold uppercase tracking-wider text-slate-300">Reputation Breakdown</h2>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div className="p-3 rounded-lg bg-slate-900/70 border border-border/60 flex items-center justify-between">
                    <span className="text-slate-400">Club Standing</span>
                    <span className="font-mono font-bold text-emerald-400">{data.humanManager.reputationBreakdown.clubStanding}/100</span>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-900/70 border border-border/60 flex items-center justify-between">
                    <span className="text-slate-400">Domestic Reputation</span>
                    <span className="font-mono font-bold text-cyan-400">{data.humanManager.reputationBreakdown.domesticReputation}/100</span>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-900/70 border border-border/60 flex items-center justify-between">
                    <span className="text-slate-400">Continental Reputation</span>
                    <span className="font-mono font-bold text-indigo-400">{data.humanManager.reputationBreakdown.continentalReputation}/100</span>
                  </div>
                </div>
              </div>
            )}

            {data.hallOfFame && (
              <div className="rounded-xl bg-card border border-border p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-bold uppercase tracking-wider text-slate-300">Hall of Fame &amp; Career Totals</h2>
                    <p className="text-[11px] text-slate-400 mt-0.5">{data.hallOfFame.methodology}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="px-2.5 py-1 rounded bg-amber-500/15 border border-amber-500/30 text-amber-300 text-xs font-bold">
                      {data.hallOfFame.tierLabel}
                    </span>
                    <span className="px-2.5 py-1 rounded bg-slate-800 text-white text-xs font-mono font-bold">
                      {data.hallOfFame.totalScore} pts
                    </span>
                  </div>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
                  <div className="p-3 rounded-lg bg-slate-900/70 border border-border/60 text-center">
                    <span className="text-[11px] text-slate-400 block">Matches</span>
                    <span className="text-lg font-bold text-white">{data.hallOfFame.careerTotals.matchesManaged}</span>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-900/70 border border-border/60 text-center">
                    <span className="text-[11px] text-slate-400 block">Win Rate</span>
                    <span className="text-lg font-bold text-emerald-400">{data.hallOfFame.careerTotals.winRatePct}%</span>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-900/70 border border-border/60 text-center">
                    <span className="text-[11px] text-slate-400 block">Trophies</span>
                    <span className="text-lg font-bold text-amber-400">{data.hallOfFame.careerTotals.trophies}</span>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-900/70 border border-border/60 text-center">
                    <span className="text-[11px] text-slate-400 block">Promotions</span>
                    <span className="text-lg font-bold text-cyan-400">{data.hallOfFame.careerTotals.promotions}</span>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-900/70 border border-border/60 text-center">
                    <span className="text-[11px] text-slate-400 block">Difficulty</span>
                    <span className="text-sm font-bold text-slate-200 mt-1 block">{data.difficulty ?? 'STANDARD'}</span>
                  </div>
                </div>
              </div>
            )}

            <div className="rounded-xl bg-card border border-border p-5 space-y-3">
              <h2 className="text-sm font-bold uppercase tracking-wider text-slate-300">Employment Stints</h2>
              {data.careerHistory.length === 0 ? (
                <p className="text-xs text-slate-400">No recorded employment stints yet.</p>
              ) : (
                <div className="space-y-2.5">
                  {data.careerHistory.map((h: any) => (
                    <div key={h.stintId} className="p-3.5 rounded-lg bg-slate-900/70 border border-border/60 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                      <div>
                        <p className="font-bold text-white">{h.clubName}</p>
                        <p className="text-slate-400">
                          {h.startDate} → {h.endDate ?? 'Present'} {h.exitReason ? `(${h.exitReason})` : ''}
                        </p>
                      </div>
                      <div className="font-mono text-slate-200">
                        P:{h.matchesManaged} W:{h.wins} D:{h.draws} L:{h.losses} • GF:{h.goalsFor} GA:{h.goalsAgainst}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-xl bg-card border border-border p-5 space-y-3">
              <h2 className="text-sm font-bold uppercase tracking-wider text-slate-300 flex items-center gap-2">
                <Award className="w-4 h-4 text-amber-400" />
                Achievements &amp; Honours
              </h2>
              {data.achievements.length === 0 ? (
                <p className="text-xs text-slate-400">No trophies or promotions recorded yet.</p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {data.achievements.map((a: any) => (
                    <div key={a.id} className="p-3 rounded-lg bg-slate-900/60 border border-amber-500/30 text-xs">
                      <p className="font-bold text-amber-300">{a.title}</p>
                      <p className="text-slate-400">{a.type} • {a.date}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </main>
      <ConfirmDialog
        open={retireOpen}
        title="Retire From Management?"
        description="This permanently ends your managerial career in this save."
        consequences={[
          'You will step down from your current club immediately.',
          'You will no longer be able to apply for jobs or advance active matches.',
          'Your career history and achievements will remain viewable.',
        ]}
        confirmLabel="Retire Permanently"
        variant="danger"
        pending={busy}
        error={error}
        onConfirm={handleRetire}
        onCancel={() => setRetireOpen(false)}
      />
    </div>
  );
}
