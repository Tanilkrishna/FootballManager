'use client';

import React, { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { Navbar } from '@/components/layout/Navbar';
import { Loader2, Dumbbell, AlertTriangle, CheckCircle2 } from 'lucide-react';

const SESSIONS = ['TACTICAL', 'TECHNICAL', 'PHYSICAL', 'GOALKEEPING', 'RECOVERY', 'REST', 'MATCH_PREP'];
const DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'] as const;
const FOCUSES = ['BALANCED', 'ATTACKING', 'PLAYMAKING', 'DEFENDING', 'PHYSICAL', 'GOALKEEPING'];

export default function TrainingPage() {
  const params = useParams();
  const saveId = params.saveId as string;

  const [data, setData] = useState<any>(null);
  const [schedule, setSchedule] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const load = async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await fetch(`/api/careers/${saveId}/training`, { cache: 'no-store' });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to load training.');
      setData(json);
      if (json.training?.schedule) {
        setSchedule(json.training.schedule);
      }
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

  const handleSaveSchedule = async () => {
    setBusy(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch(`/api/careers/${saveId}/training`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ schedule, expectedVersion: data?.version }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to update schedule.');
      setFeedback('Weekly training schedule saved.');
      await load(true);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const handleUpdatePlayerFocus = async (playerId: string, focus: string, intensity: string) => {
    setBusy(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch(`/api/careers/${saveId}/training`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          playerPlan: { playerId, focus, intensity },
          expectedVersion: data?.version,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to update player plan.');
      setFeedback('Individual training focus updated.');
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
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h1 className="text-2xl font-bold text-white flex items-center gap-2">
              <Dumbbell className="w-6 h-6 text-emerald-400" />
              Training & Player Development
            </h1>
            <p className="text-xs text-slate-400 mt-1">
              Fixture-aware weekly training schedule, tactical familiarity, and individual attribute focus.
            </p>
          </div>
          {data?.training && (
            <div className="px-3 py-1.5 rounded-lg bg-card border border-border text-xs font-mono">
              Tactical Familiarity: <span className="text-emerald-400 font-bold">{data.training.tacticalFamiliarity}%</span>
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
            <span>Loading training schedule...</span>
          </div>
        ) : !data?.club ? (
          <div className="p-6 rounded-xl bg-card border border-border text-sm text-slate-400">
            Training management requires an active club appointment (status: {data?.employmentStatus}).
          </div>
        ) : (
          <>
            {schedule && (
              <div className="p-4 rounded-xl bg-card border border-border space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold text-white">Weekly Training Plan</h2>
                  <div className="flex items-center gap-2">
                    <label className="text-xs text-slate-400">Intensity:</label>
                    <select
                      value={schedule.intensity}
                      onChange={(e) => setSchedule({ ...schedule, intensity: e.target.value })}
                      className="px-2.5 py-1 rounded bg-[#0a0d14] border border-border text-xs text-white"
                    >
                      <option value="LIGHT">LIGHT</option>
                      <option value="NORMAL">NORMAL</option>
                      <option value="INTENSE">INTENSE</option>
                    </select>
                    <button
                      type="button"
                      disabled={busy || data.employmentStatus === 'RETIRED'}
                      onClick={handleSaveSchedule}
                      className="px-3 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white disabled:opacity-50"
                    >
                      Save Schedule
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
                  {DAYS.map((day) => (
                    <div key={day} className="p-2.5 rounded-lg bg-[#0a0d14] border border-border space-y-1.5">
                      <p className="text-[11px] font-mono uppercase text-slate-400">{day.slice(0, 3)}</p>
                      <select
                        value={schedule[day]}
                        onChange={(e) => setSchedule({ ...schedule, [day]: e.target.value })}
                        className="w-full px-2 py-1 rounded bg-card border border-border text-xs text-white"
                      >
                        {SESSIONS.map((s) => (
                          <option key={s} value={s}>{s}</option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="p-4 rounded-xl bg-card border border-border">
              <h2 className="text-sm font-semibold text-white mb-3">Individual Development Focus</h2>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="text-slate-400 border-b border-border">
                    <tr>
                      <th className="py-2 pr-3">Player</th>
                      <th className="py-2 pr-3">Pos</th>
                      <th className="py-2 pr-3">OVR / POT</th>
                      <th className="py-2 pr-3">Cond / Sharp</th>
                      <th className="py-2 pr-3">XP Bank</th>
                      <th className="py-2">Individual Focus</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/50">
                    {data.players.map((p: any) => (
                      <tr key={p.id}>
                        <td className="py-2 pr-3 font-medium text-white">
                          {p.name}
                          {p.isInjured && (
                            <span className="ml-2 text-[10px] px-1.5 py-0.5 rounded bg-red-500/20 text-red-300">INJ</span>
                          )}
                        </td>
                        <td className="py-2 pr-3 font-mono text-slate-300">{p.primaryPosition}</td>
                        <td className="py-2 pr-3 font-mono text-emerald-400">{p.overallRating} / {p.potentialRating}</td>
                        <td className="py-2 pr-3 font-mono text-slate-300">{Math.round(p.condition)}% / {Math.round(p.matchSharpness)}%</td>
                        <td className="py-2 pr-3 font-mono text-cyan-300">{p.progressionXp}</td>
                        <td className="py-2">
                          <select
                            disabled={busy || data.employmentStatus === 'RETIRED'}
                            value={p.plan?.focus ?? 'BALANCED'}
                            onChange={(e) =>
                              handleUpdatePlayerFocus(p.id, e.target.value, p.plan?.intensity ?? 'NORMAL')
                            }
                            className="px-2 py-1 rounded bg-[#0a0d14] border border-border text-xs text-white"
                          >
                            {FOCUSES.map((f) => (
                              <option key={f} value={f}>{f}</option>
                            ))}
                          </select>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
