'use client';

import React, { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { Navbar } from '@/components/layout/Navbar';
import { Loader2, Building2, AlertTriangle, CheckCircle2 } from 'lucide-react';

export default function InfrastructurePage() {
  const params = useParams();
  const saveId = params.saveId as string;

  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ text: string; rejected: boolean } | null>(null);

  const load = async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await fetch(`/api/careers/${saveId}/infrastructure`, { cache: 'no-store' });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to load infrastructure.');
      setData(json);
      setError(null);
    } catch (e: any) {
      setError(e.message);
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    if (saveId) load();
  }, [saveId]);

  const submitRequest = async (payload: any) => {
    setBusy(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch(`/api/careers/${saveId}/infrastructure/request`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...payload, expectedVersion: data?.version }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Board request failed.');
      const status = String(json.request?.status ?? '');
      const rejected = /REJECT|DENI/i.test(status);
      setFeedback({ text: `Board Decision (${status}): ${json.request.reason}`, rejected });
      await load(true);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const infra = data?.infrastructure;
  const ops = data?.stadiumOps;

  return (
    <div className="min-h-screen bg-[#070a10] text-slate-100">
      <Navbar
        saveId={saveId}
        club={data?.club ? { ...data.club, primaryColor: '#10b981', secondaryColor: '#0f172a' } : null}
        manager={{ name: 'Manager', nationality: '', employmentStatus: data?.employmentStatus }}
      />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h1 className="text-2xl font-bold text-white flex items-center gap-2">
              <Building2 className="w-6 h-6 text-emerald-400" />
              Club Facilities & Stadium Operations
            </h1>
            <p className="text-xs text-slate-400 mt-1">
              Upgrade training, youth, medical, analysis, and scouting facilities or request stadium expansion from the board.
            </p>
          </div>
          {data?.club && (
            <div className="px-3 py-1.5 rounded-lg bg-card border border-border text-xs font-mono text-emerald-400">
              Cash: €{(data.cashBalanceEur ?? 0).toLocaleString()}
            </div>
          )}
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-red-300 text-sm flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}
        {feedback && (
          <div
            role={feedback.rejected ? 'alert' : 'status'}
            className={`p-3 rounded-lg border text-sm flex items-center gap-2 ${
              feedback.rejected
                ? 'bg-amber-500/10 border-amber-500/35 text-amber-200'
                : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
            }`}
          >
            {feedback.rejected ? (
              <AlertTriangle className="w-4 h-4 shrink-0 text-amber-400" />
            ) : (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
        )}

        {loading ? (
          <div className="py-16 flex items-center justify-center text-slate-400 gap-2">
            <Loader2 className="w-5 h-5 animate-spin text-emerald-400" />
            <span>Loading infrastructure...</span>
          </div>
        ) : !data?.club ? (
          <div className="p-6 rounded-xl bg-card border border-border text-sm text-slate-400">
            Infrastructure management requires an active club appointment (status: {data?.employmentStatus}).
          </div>
        ) : (
          <>
            {/* Stadium Card */}
            <div className="p-4 rounded-xl bg-card border border-border flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold text-white">
                  {data.stadiumInfo?.name ?? 'Club Stadium'} {data.stadiumInfo?.city ? `(${data.stadiumInfo.city})` : ''}
                </h2>
                <p className="text-xs text-slate-400 mt-1">
                  Effective Capacity: <span className="text-white font-semibold">{data.effectiveCapacity.toLocaleString()}</span> ·
                  Verified Base: {ops.baseCapacity.toLocaleString()} · Expansions: +{ops.completedExpansionSeats.toLocaleString()} ·
                  Construction Restriction: -{ops.constructionCapacityPenalty.toLocaleString()}
                </p>
              </div>
              <button
                type="button"
                disabled={busy || data.employmentStatus === 'RETIRED'}
                onClick={() => submitRequest({ type: 'EXPAND_STADIUM', requestedSeats: 2500 })}
                className="px-3.5 py-2 rounded bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white disabled:opacity-50 shrink-0"
              >
                Request +2,500 Seats (€{(data.upgradeEstimates?.STADIUM_2500 ?? 0).toLocaleString()})
              </button>
            </div>

            {/* Active Staff & Facility Effects */}
            {data.activeEffects && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="p-3.5 rounded-xl bg-card border border-border">
                  <span className="text-[10px] font-mono uppercase text-slate-400 block">Medical & Physio Recovery</span>
                  <span className="text-sm font-bold text-emerald-400">
                    +{data.activeEffects.medicalRecoveryBonusPct}% Recovery Speed
                  </span>
                  <span className="text-[11px] text-slate-400 block mt-0.5">
                    Includes +{data.activeEffects.injuryRecoveryReductionPct}% Head Physio effect (max 25%)
                  </span>
                </div>
                <div className="p-3.5 rounded-xl bg-card border border-border">
                  <span className="text-[10px] font-mono uppercase text-slate-400 block">Analysis & Opponent Intel</span>
                  <span className="text-sm font-bold text-cyan-400">
                    {data.activeEffects.matchPrepInsightLevel}/100 Insight Level
                  </span>
                  <span className="text-[11px] text-slate-400 block mt-0.5">
                    Boosts pre-match opponent briefing (Fog of War preserved)
                  </span>
                </div>
                <div className="p-3.5 rounded-xl bg-card border border-border">
                  <span className="text-[10px] font-mono uppercase text-slate-400 block">Scouting Network Speed</span>
                  <span className="text-sm font-bold text-amber-400">
                    +{data.activeEffects.scoutingSpeedBonusPct}% Assignment Speed
                  </span>
                  <span className="text-[11px] text-slate-400 block mt-0.5">
                    Bounded network efficiency bonus (max +40%)
                  </span>
                </div>
              </div>
            )}

            {/* Facilities Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {[
                { key: 'TRAINING', label: 'Training Facilities', val: infra.trainingFacilities },
                { key: 'YOUTH_FACILITIES', label: 'Youth Facilities', val: infra.youthFacilities },
                { key: 'YOUTH_RECRUITMENT', label: 'Youth Recruitment', val: infra.youthRecruitment },
                { key: 'MEDICAL', label: 'Medical Facilities', val: infra.medicalFacilities },
                { key: 'ANALYSIS', label: 'Analysis Facilities', val: infra.analysisFacilities },
                { key: 'SCOUTING_NETWORK', label: 'Scouting Network', val: infra.scoutingNetworkLevel },
              ].map((fac) => (
                <div key={fac.key} className="p-4 rounded-xl bg-card border border-border flex flex-col justify-between gap-3">
                  <div>
                    <div className="flex items-center justify-between">
                      <p className="text-sm font-semibold text-white">{fac.label}</p>
                      <span className="text-xs font-mono text-emerald-400">{fac.val}/100</span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-slate-800 mt-2 overflow-hidden">
                      <div className="h-full bg-emerald-500" style={{ width: `${fac.val}%` }} />
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={busy || fac.val >= 100 || data.employmentStatus === 'RETIRED'}
                    onClick={() => submitRequest({ type: 'UPGRADE_FACILITY', facilityType: fac.key, requestedLevels: 5 })}
                    className="w-full px-3 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 disabled:opacity-50"
                  >
                    Request +5 Upgrade (€{(data.upgradeEstimates?.[fac.key] ?? 0).toLocaleString()})
                  </button>
                </div>
              ))}
            </div>

            {/* Budget & Staff Capacity Board Requests */}
            <div className="p-4 rounded-xl bg-card border border-border flex flex-wrap gap-3">
              <button
                type="button"
                disabled={busy || data.employmentStatus === 'RETIRED'}
                onClick={() => submitRequest({ type: 'INCREASE_TRANSFER_BUDGET', requestedAmountEur: 1000000 })}
                className="px-3 py-2 rounded bg-card border border-border hover:border-emerald-500/40 text-xs text-slate-200 disabled:opacity-50"
              >
                Request +€1,000,000 Transfer Budget
              </button>
              <button
                type="button"
                disabled={busy || data.employmentStatus === 'RETIRED'}
                onClick={() => submitRequest({ type: 'INCREASE_WAGE_BUDGET', requestedAmountEur: 15000 })}
                className="px-3 py-2 rounded bg-card border border-border hover:border-emerald-500/40 text-xs text-slate-200 disabled:opacity-50"
              >
                Request +€15,000/wk Wage Budget
              </button>
              <button
                type="button"
                disabled={busy || data.employmentStatus === 'RETIRED'}
                onClick={() => submitRequest({ type: 'EXPAND_STAFF_CAPACITY' })}
                className="px-3 py-2 rounded bg-card border border-border hover:border-emerald-500/40 text-xs text-slate-200 disabled:opacity-50"
              >
                Request +1 Coaching Staff Slot (€150,000)
              </button>
            </div>

            {/* Active Projects & Request History */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="p-4 rounded-xl bg-card border border-border space-y-2">
                <h2 className="text-sm font-semibold text-white">Active Construction Projects</h2>
                {infra.activeProjects.length === 0 ? (
                  <p className="text-xs text-slate-400">No active construction projects.</p>
                ) : (
                  infra.activeProjects.map((p: any) => (
                    <div key={p.id} className="p-2.5 rounded bg-[#0a0d14] border border-border text-xs">
                      <p className="font-semibold text-white">{p.facilityType}</p>
                      <p className="text-slate-400">Completes {p.completionDate} · Cost €{p.costEur.toLocaleString()}</p>
                    </div>
                  ))
                )}
              </div>

              <div className="p-4 rounded-xl bg-card border border-border space-y-2">
                <h2 className="text-sm font-semibold text-white">Recent Board Request History</h2>
                {data.boardRequests.length === 0 ? (
                  <p className="text-xs text-slate-400">No board requests submitted yet.</p>
                ) : (
                  data.boardRequests.slice(0, 6).map((r: any) => (
                    <div key={r.id} className="p-2.5 rounded bg-[#0a0d14] border border-border text-xs">
                      <div className="flex justify-between">
                        <span className="font-semibold text-white">{r.type}</span>
                        <span className={r.status === 'APPROVED' ? 'text-emerald-400' : 'text-red-400'}>
                          {r.status}
                        </span>
                      </div>
                      <p className="text-slate-400 mt-0.5">{r.reason}</p>
                    </div>
                  ))
                )}
              </div>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
