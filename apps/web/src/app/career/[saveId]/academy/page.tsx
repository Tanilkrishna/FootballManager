'use client';

import React, { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { Navbar } from '@/components/layout/Navbar';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { Loader2, GraduationCap, AlertTriangle, CheckCircle2 } from 'lucide-react';

export default function AcademyPage() {
  const params = useParams();
  const saveId = params.saveId as string;

  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<{ type: 'promote' | 'release'; player: any } | null>(null);

  const load = async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await fetch(`/api/careers/${saveId}/academy`, { cache: 'no-store' });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to load youth academy.');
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

  const handlePromote = async (player: any) => {
    setBusy(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch(`/api/careers/${saveId}/academy/promote`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ playerId: player.id, expectedVersion: data?.version }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to promote player.');
      setFeedback(`${player.name} promoted to the first-team squad.`);
      setConfirmAction(null);
      await load(true);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const handleRelease = async (player: any) => {
    setBusy(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch(`/api/careers/${saveId}/academy/release`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ playerId: player.id, expectedVersion: data?.version }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to release academy player.');
      setFeedback(`${player.name} released from academy.`);
      setConfirmAction(null);
      await load(true);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const activePlayers = (data?.academy?.players ?? []).filter((p: any) => p.status === 'ACTIVE');
  const alumniPlayers = (data?.academy?.players ?? []).filter((p: any) => p.status !== 'ACTIVE');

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
              <GraduationCap className="w-6 h-6 text-emerald-400" />
              Youth Academy
            </h1>
            <p className="text-xs text-slate-400 mt-1">
              Annual youth intakes, training history, home-grown qualification, and first-team promotion.
            </p>
          </div>
          {data?.club && (
            <div className="text-xs font-mono text-slate-300 bg-card px-3 py-1.5 rounded-lg border border-border">
              Youth Facilities: {data.youthFacilities}/100 · Recruitment: {data.youthRecruitment}/100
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
          <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-sm flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{feedback}</span>
          </div>
        )}

        {loading ? (
          <div className="py-16 flex items-center justify-center text-slate-400 gap-2">
            <Loader2 className="w-5 h-5 animate-spin text-emerald-400" />
            <span>Loading youth academy...</span>
          </div>
        ) : !data?.club ? (
          <div className="p-6 rounded-xl bg-card border border-border text-sm text-slate-400">
            Youth academy management requires an active club appointment (status: {data?.employmentStatus}).
          </div>
        ) : (
          <>
            <div className="p-4 rounded-xl bg-card border border-border space-y-3">
              <h2 className="text-sm font-semibold text-white">Active Academy Squad ({activePlayers.length})</h2>
              {activePlayers.length === 0 ? (
                <p className="text-xs text-slate-400">No active academy prospects currently in the youth squad.</p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {activePlayers.map((p: any) => (
                    <div key={p.id} className="p-3 rounded-lg bg-[#0a0d14] border border-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <p className="text-sm font-semibold text-white">
                          {p.name} <span className="text-xs font-mono text-emerald-400 ml-1">{p.primaryPosition}</span>
                        </p>
                        <p className="text-xs text-slate-400">
                          DOB {p.dateOfBirth} · OVR {p.overallRating} · POT {p.potentialRating}
                        </p>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          Intake {p.intakeSeason} · Trained {p.weeksTrainedAtClub} wks ({p.clubTrainedEligible ? 'Club-Trained Eligible' : 'Not yet Club-Trained'})
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={busy || data.employmentStatus === 'RETIRED'}
                          onClick={() => setConfirmAction({ type: 'promote', player: p })}
                          aria-label={`Promote ${p.name}`}
                          className="px-3 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white disabled:opacity-50"
                        >
                          Promote
                        </button>
                        <button
                          type="button"
                          disabled={busy || data.employmentStatus === 'RETIRED'}
                          onClick={() => setConfirmAction({ type: 'release', player: p })}
                          aria-label={`Release ${p.name}`}
                          className="px-2.5 py-1.5 rounded bg-red-500/20 hover:bg-red-500/30 border border-red-500/30 text-xs text-red-300 disabled:opacity-50"
                        >
                          Release
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {alumniPlayers.length > 0 && (
              <div className="p-4 rounded-xl bg-card border border-border space-y-2">
                <h2 className="text-sm font-semibold text-white">Academy Graduates & Transitions</h2>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                  {alumniPlayers.map((p: any) => (
                    <div key={p.id} className="p-2.5 rounded bg-[#0a0d14] border border-border">
                      <p className="font-semibold text-white">{p.name} ({p.primaryPosition})</p>
                      <p className="text-slate-400">Status: {p.status} · OVR {p.overallRating}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </main>
      <ConfirmDialog
        open={Boolean(confirmAction)}
        title={
          confirmAction?.type === 'promote'
            ? 'Promote Prospect to First Team?'
            : 'Release Youth Prospect?'
        }
        description={
          confirmAction
            ? confirmAction.type === 'promote'
              ? `Promote ${confirmAction.player.name} (${confirmAction.player.primaryPosition}, OVR ${confirmAction.player.overallRating}) to the senior squad?`
              : `Permanently release ${confirmAction.player.name} (${confirmAction.player.primaryPosition}) from the youth academy?`
            : ''
        }
        consequences={
          confirmAction?.type === 'promote'
            ? ['The player will become selectable for first-team training, tactics, and matches.']
            : ['This prospect will leave the academy permanently.']
        }
        confirmLabel={confirmAction?.type === 'promote' ? 'Promote Player' : 'Release Prospect'}
        variant={confirmAction?.type === 'promote' ? 'primary' : 'danger'}
        pending={busy}
        error={error}
        onConfirm={() => {
          if (!confirmAction) return;
          if (confirmAction.type === 'promote') void handlePromote(confirmAction.player);
          else void handleRelease(confirmAction.player);
        }}
        onCancel={() => setConfirmAction(null)}
      />
    </div>
  );
}
