'use client';

import React, { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { Navbar } from '@/components/layout/Navbar';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { formatEnum } from '@/lib/formatting';
import { Loader2, Users, AlertTriangle, CheckCircle2 } from 'lucide-react';

export default function StaffPage() {
  const params = useParams();
  const saveId = params.saveId as string;

  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [releaseTarget, setReleaseTarget] = useState<any | null>(null);

  const load = async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await fetch(`/api/careers/${saveId}/staff`, { cache: 'no-store' });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to load staff.');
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

  const handleHire = async (candidate: any) => {
    setBusy(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch(`/api/careers/${saveId}/staff/hire`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          candidateId: candidate.id,
          offeredWeeklyWageEur: candidate.weeklyWageEur,
          contractYears: 2,
          expectedVersion: data?.version,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to hire staff.');
      setFeedback(`Hired ${candidate.name} (${formatEnum(candidate.role)}).`);
      await load(true);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const handleRelease = async (staffMember: any) => {
    setBusy(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch(`/api/careers/${saveId}/staff/${staffMember.id}/release`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ expectedVersion: data?.version }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to release staff.');
      setFeedback(`Released ${staffMember.name}. Severance: €${(json.severanceEur ?? 0).toLocaleString()}.`);
      setReleaseTarget(null);
      await load(true);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const handleRenew = async (staffMember: any) => {
    setBusy(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch(`/api/careers/${saveId}/staff/${staffMember.id}/renew`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          newWeeklyWageEur: Math.round(staffMember.weeklyWageEur * 1.05),
          additionalYears: 2,
          expectedVersion: data?.version,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to renew contract.');
      setFeedback(`Renewed ${staffMember.name} for +2 years.`);
      await load(true);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#070a10] text-slate-100">
      <Navbar
        saveId={saveId}
        club={data?.club ? { ...data.club, primaryColor: '#10b981', secondaryColor: '#0f172a' } : null}
        manager={{ name: 'Manager', nationality: '', employmentStatus: data?.employmentStatus }}
      />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <Users className="w-6 h-6 text-emerald-400" />
            Backroom Staff & Recruitment
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Coaching, medical, performance analysis, and scouting staff supporting daily training and recovery.
          </p>
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-red-300 text-sm flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}
        {feedback && (
          <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-sm flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{feedback}</span>
          </div>
        )}

        {loading ? (
          <div className="py-16 flex items-center justify-center text-slate-400 gap-2">
            <Loader2 className="w-5 h-5 animate-spin text-emerald-400" />
            <span>Loading club staff...</span>
          </div>
        ) : !data?.club ? (
          <div className="p-6 rounded-xl bg-card border border-border text-sm text-slate-400">
            Staff management requires an active club appointment (status: {data?.employmentStatus}).
          </div>
        ) : (
          <>
            {data.effects && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3 rounded-xl bg-card border border-border">
                  <p className="text-[11px] text-slate-400">Training Tech / Tact Bonus</p>
                  <p className="text-lg font-bold text-emerald-400">
                    +{data.effects.trainingTechnicalBonusPct}% / +{data.effects.trainingTacticalBonusPct}%
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-card border border-border">
                  <p className="text-[11px] text-slate-400">Daily Recovery Bonus</p>
                  <p className="text-lg font-bold text-cyan-300">+{data.effects.dailyRecoveryBonusPct}%</p>
                </div>
                <div className="p-3 rounded-xl bg-card border border-border">
                  <p className="text-[11px] text-slate-400">Injury Rehab Reduction</p>
                  <p className="text-lg font-bold text-amber-300">-{data.effects.injuryRecoveryReductionPct}%</p>
                </div>
                <div className="p-3 rounded-xl bg-card border border-border">
                  <p className="text-[11px] text-slate-400">Youth Intake Bonus</p>
                  <p className="text-lg font-bold text-purple-300">+{data.effects.youthIntakeQualityBonusPct}%</p>
                </div>
              </div>
            )}

            {/* Current Staff */}
            <div className="p-4 rounded-xl bg-card border border-border space-y-3">
              <h2 className="text-sm font-semibold text-white">Current Backroom Staff</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {data.staff.map((s: any) => (
                  <div key={s.id} className="p-3 rounded-lg bg-[#0a0d14] border border-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-white">{s.name}</p>
                      <p className="text-xs font-mono text-emerald-400">{formatEnum(s.role)}</p>
                      <p className="text-[11px] text-slate-400 mt-1">
                        €{s.weeklyWageEur.toLocaleString()}/wk · Ends {s.contractEndDate}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={busy || data.employmentStatus === 'RETIRED'}
                        onClick={() => handleRenew(s)}
                        className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 disabled:opacity-50"
                      >
                        Renew
                      </button>
                      <button
                        type="button"
                        disabled={busy || data.employmentStatus === 'RETIRED'}
                        onClick={() => setReleaseTarget(s)}
                        aria-label={`Release ${s.name}`}
                        className="px-2.5 py-1 rounded bg-red-500/20 hover:bg-red-500/30 border border-red-500/30 text-xs text-red-300 disabled:opacity-50"
                      >
                        Release
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Existing Scouting Staff (reused from ScoutingEngine) */}
            <div className="p-4 rounded-xl bg-card border border-border space-y-2">
              <h2 className="text-sm font-semibold text-white">Scouting Department</h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {data.scouts.map((sc: any) => (
                  <div key={sc.id} className="p-3 rounded-lg bg-[#0a0d14] border border-border text-xs">
                    <p className="font-semibold text-white">{sc.name}</p>
                    <p className="text-slate-400">Ability {sc.judgingAbility} · Potential {sc.judgingPotential}</p>
                    <p className="text-slate-500">€{sc.salaryWeeklyEur.toLocaleString()}/wk</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Free Agent Candidates */}
            <div className="p-4 rounded-xl bg-card border border-border space-y-3">
              <h2 className="text-sm font-semibold text-white">Available Staff Candidates</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {data.freeAgents.slice(0, 12).map((fa: any) => (
                  <div key={fa.id} className="p-3 rounded-lg bg-[#0a0d14] border border-border flex items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-white">{fa.name}</p>
                      <p className="text-[11px] font-mono text-cyan-300">{fa.role}</p>
                      <p className="text-[11px] text-slate-400">Ask: €{fa.weeklyWageEur.toLocaleString()}/wk</p>
                    </div>
                    <button
                      type="button"
                      disabled={busy || data.employmentStatus === 'RETIRED'}
                      onClick={() => handleHire(fa)}
                      className="px-3 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white disabled:opacity-50"
                    >
                      Hire
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}
      </main>
      <ConfirmDialog
        open={Boolean(releaseTarget)}
        title="Release Staff Member?"
        description={
          releaseTarget
            ? `Release ${releaseTarget.name} (${formatEnum(releaseTarget.role)}) from your backroom team?`
            : ''
        }
        consequences={[
          'Any remaining contract severance will be deducted from club finances.',
          'You will lose this staff member’s training, recovery, or scouting bonus until replaced.',
        ]}
        confirmLabel="Release Staff"
        variant="danger"
        pending={busy}
        error={error}
        onConfirm={() => releaseTarget && handleRelease(releaseTarget)}
        onCancel={() => setReleaseTarget(null)}
      />
    </div>
  );
}
