'use client';

import React, { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Navbar } from '@/components/layout/Navbar';
import { Briefcase, Loader2, AlertTriangle } from 'lucide-react';

export default function JobCentrePage() {
  const params = useParams();
  const router = useRouter();
  const saveId = params.saveId as string;

  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [wageInputs, setWageInputs] = useState<Record<string, number>>({});
  const [yearInputs, setYearInputs] = useState<Record<string, number>>({});

  const load = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/careers/${saveId}/jobs`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to load job market.');
      setData(json);
      const w: Record<string, number> = {};
      const y: Record<string, number> = {};
      for (const o of json.offers || []) {
        w[o.id] = o.weeklyWageEur;
        y[o.id] = o.durationYears;
      }
      setWageInputs(w);
      setYearInputs(y);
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

  const handleApply = async (vacancyId: string) => {
    setBusy(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch(`/api/careers/${saveId}/jobs/${vacancyId}/apply`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ expectedVersion: data?.version }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Application failed.');
      setFeedback(json.offer ? `Interview passed! Job offer received from ${json.offer.clubName}.` : `Application status: ${json.application?.status}`);
      await load();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const handleOfferResponse = async (offerId: string, action: 'ACCEPT' | 'REJECT' | 'COUNTER') => {
    setBusy(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch(`/api/careers/${saveId}/jobs/offers/${offerId}/respond`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action,
          requestedWeeklyWageEur: wageInputs[offerId],
          requestedDurationYears: yearInputs[offerId],
          expectedVersion: data?.version,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Offer response failed.');
      if (action === 'ACCEPT') {
        router.push(`/career/${saveId}/dashboard`);
        return;
      }
      setFeedback(`Offer ${action.toLowerCase()} processed (${json.offer?.status}).`);
      await load();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-background text-slate-100 flex flex-col">
      <Navbar saveId={saveId} manager={data?.humanManager} />
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-white flex items-center gap-2">
              <Briefcase className="w-6 h-6 text-emerald-400" />
              Managerial Job Centre
            </h1>
            <p className="text-xs text-slate-400 mt-1">
              Browse club vacancies, submit applications, and negotiate employment offers
            </p>
          </div>
          {data?.humanManager && (
            <span className="px-3 py-1 rounded-lg bg-card border border-border text-xs font-mono text-emerald-300">
              Reputation: {data.humanManager.reputation}/100 • {data.humanManager.employmentStatus}
            </span>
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
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 space-y-4">
              <h2 className="text-sm font-bold uppercase tracking-wider text-slate-300">Open Club Vacancies</h2>
              {data.vacancies.length === 0 ? (
                <div className="rounded-xl bg-card border border-border p-6 text-xs text-slate-400">
                  No open managerial vacancies on {data.currentDate}. Advance days to see new club openings.
                </div>
              ) : (
                data.vacancies.map((v: any) => (
                  <div key={v.id} className="rounded-xl bg-card border border-border p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-sm font-bold text-white">{v.clubName}</h3>
                        <span className="px-2 py-0.5 rounded bg-slate-800 text-[10px] font-mono text-slate-300">{v.status}</span>
                      </div>
                      <p className="text-xs text-slate-400 mt-1">
                        {v.competitionName} • Rep {v.clubReputation} (Min {v.minReputation}) • €{v.offeredWeeklyWageMin.toLocaleString()}–€{v.offeredWeeklyWageMax.toLocaleString()}/wk
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5">Opened {v.openedDate} • Reason: {v.reason}{typeof v.suitabilityScore === 'number' ? ` • Match ${v.suitabilityScore}%` : ''}</p>
                      {Array.isArray(v.interestReasons) && v.interestReasons.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 mt-1.5">
                          {v.interestReasons.map((r: string) => (
                            <span key={r} className="text-[10px] px-2 py-0.5 rounded bg-slate-800/80 text-slate-300 border border-slate-700/60">
                              {r}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                    {(v.status === 'OPEN' || v.status === 'INTERVIEWING') && data.humanManager.employmentStatus !== 'RETIRED' && (
                      <button
                        onClick={() => handleApply(v.id)}
                        disabled={busy || data.humanManager.currentClubId === v.clubId}
                        className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-xs font-bold shrink-0"
                      >
                        Apply
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>

            <div className="lg:col-span-5 space-y-6">
              <div className="rounded-xl bg-card border border-border p-5 space-y-3">
                <h2 className="text-sm font-bold uppercase tracking-wider text-slate-300">Job Offers</h2>
                {data.offers.length === 0 ? (
                  <p className="text-xs text-slate-400">No job offers yet.</p>
                ) : (
                  data.offers.map((o: any) => (
                    <div key={o.id} className="p-3.5 rounded-lg bg-slate-900/70 border border-border/60 space-y-2.5 text-xs">
                      <div className="flex justify-between font-bold text-white">
                        <span>{o.clubName}</span>
                        <span className="text-emerald-400 font-mono">{o.status}</span>
                      </div>
                      <p className="text-slate-400">
                        €{o.weeklyWageEur.toLocaleString()}/wk • {o.durationYears}y • Bonus €{o.signingBonusEur.toLocaleString()} • Expires {o.expiresDate}
                      </p>
                      {(o.status === 'PENDING' || o.status === 'NEGOTIATING') && data.humanManager.employmentStatus !== 'RETIRED' && (
                        <>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <label className="space-y-1">
                              <span className="text-[10px] font-semibold text-slate-400 uppercase block">Weekly Wage (€)</span>
                              <input
                                type="number"
                                value={wageInputs[o.id] ?? o.weeklyWageEur}
                                onChange={(e) => setWageInputs({ ...wageInputs, [o.id]: Number(e.target.value) })}
                                className="w-full px-2 py-1 rounded bg-slate-950 border border-border text-white text-xs"
                                aria-label="Requested weekly wage"
                              />
                            </label>
                            <label className="space-y-1">
                              <span className="text-[10px] font-semibold text-slate-400 uppercase block">Contract Years (1–5)</span>
                              <input
                                type="number"
                                min={1}
                                max={5}
                                value={yearInputs[o.id] ?? o.durationYears}
                                onChange={(e) => setYearInputs({ ...yearInputs, [o.id]: Number(e.target.value) })}
                                className="w-full px-2 py-1 rounded bg-slate-950 border border-border text-white text-xs"
                                aria-label="Requested years"
                              />
                            </label>
                          </div>
                          <div className="flex flex-wrap gap-2">
                            <button onClick={() => handleOfferResponse(o.id, 'ACCEPT')} disabled={busy} className="px-3 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-bold">Accept &amp; Join</button>
                            <button onClick={() => handleOfferResponse(o.id, 'COUNTER')} disabled={busy} className="px-3 py-1.5 rounded bg-slate-800 hover:bg-slate-700 border border-border text-white font-bold">Negotiate</button>
                            <button onClick={() => handleOfferResponse(o.id, 'REJECT')} disabled={busy} className="px-3 py-1.5 rounded bg-red-600/20 border border-red-500/40 text-red-300 font-bold">Decline</button>
                          </div>
                        </>
                      )}
                      {o.rejectionReason && <p className="text-red-300 text-[11px]">{o.rejectionReason}</p>}
                    </div>
                  ))
                )}
              </div>

              <div className="rounded-xl bg-card border border-border p-5 space-y-3">
                <h2 className="text-sm font-bold uppercase tracking-wider text-slate-300">Applications</h2>
                {data.applications.length === 0 ? (
                  <p className="text-xs text-slate-400">No submitted applications.</p>
                ) : (
                  data.applications.map((a: any) => {
                    const vacancy = (data.vacancies || []).find((v: any) => v.id === a.vacancyId);
                    return (
                    <div key={a.id} className="p-3 rounded-lg bg-slate-900/60 border border-border/60 text-xs flex justify-between">
                      <div>
                        <p className="font-bold text-white">{a.clubName || vacancy?.clubName || 'Club Vacancy'}</p>
                        <p className="text-slate-400">Suitability: {a.suitabilityScore}/100 • {a.appliedDate}</p>
                      </div>
                      <span className="font-mono text-emerald-300">{a.status}</span>
                    </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
