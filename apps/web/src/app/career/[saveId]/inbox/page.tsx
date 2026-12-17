'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Navbar } from '@/components/layout/Navbar';
import { formatEnum } from '@/lib/formatting';
import { notifyCareerUpdated } from '@/components/layout/CareerContext';
import {
  Mail,
  Loader2,
  CheckCheck,
  AlertTriangle,
  Clock,
  CheckCircle2,
  XCircle,
  MessageSquare,
} from 'lucide-react';

type FilterTab = 'ALL' | 'ACTION_REQUIRED' | 'TRANSFERS' | 'CONTRACTS_BOARD' | 'JOBS' | 'CLUB';

const STATUS_BADGE: Record<string, string> = {
  PENDING: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
  COUNTERED: 'bg-sky-500/20 text-sky-300 border-sky-500/40',
  ACCEPTED: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
  RESOLVED: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
  REJECTED: 'bg-rose-500/20 text-rose-300 border-rose-500/40',
  EXPIRED: 'bg-slate-700/60 text-slate-400 border-slate-600',
};

const PRIORITY_BADGE: Record<string, string> = {
  URGENT: 'bg-rose-600/30 text-rose-200 border-rose-500/50',
  HIGH: 'bg-amber-600/25 text-amber-200 border-amber-500/40',
};

export default function CareerInboxPage() {
  const params = useParams();
  const router = useRouter();
  const saveId = params.saveId as string;

  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [filter, setFilter] = useState<FilterTab>('ALL');
  const [counterTargetId, setCounterTargetId] = useState<string | null>(null);
  const [counterFee, setCounterFee] = useState<string>('');
  const [counterWage, setCounterWage] = useState<string>('');
  const [counterYears, setCounterYears] = useState<string>('2');

  const load = async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await fetch(`/api/careers/${saveId}/inbox`, { cache: 'no-store' });
      const json = await res.json();
      if (res.ok) {
        setData(json);
      } else {
        setError(json.error || 'Failed to load inbox.');
      }
    } catch {
      setError('Network error while loading inbox.');
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    if (saveId) load();
  }, [saveId]);

  const toggleRead = async (messageId: string, unread: boolean = false) => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/careers/${saveId}/inbox/${messageId}/read`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ expectedVersion: data?.version, unread }),
      });
      if (res.status === 409) {
        await load(true);
        notifyCareerUpdated();
        setError('Save state changed elsewhere. Refreshed inbox.');
        return;
      }
      await load(true);
      notifyCareerUpdated();
    } finally {
      setBusy(false);
    }
  };

  const openCounterForm = (m: any) => {
    setCounterTargetId(m.id);
    setError(null);
    setFeedback(null);
    const ctx = m.linkedContext || {};
    const defaultFee = ctx.counterOfferFeeEur ?? ctx.offeredFeeEur ?? 1000000;
    setCounterFee(String(defaultFee));
    setCounterWage(String(ctx.weeklyWageEur ?? 25000));
    setCounterYears(String(ctx.durationYears ?? 2));
  };

  const submitDecision = async (
    m: any,
    action: 'ACCEPT' | 'REJECT' | 'COUNTER' | 'FINALIZE' | 'ACKNOWLEDGE' | 'PROMISE_PLAYING_TIME' | 'PROMISE_LOAN' | 'TRANSFER_LIST'
  ) => {
    setBusy(true);
    setError(null);
    setFeedback(null);
    try {
      const payload: Record<string, unknown> = {
        action,
        expectedVersion: data?.version,
      };
      if (action === 'COUNTER') {
        if (
          m.decisionType === 'TRANSFER_INCOMING' ||
          m.decisionType === 'TRANSFER_COUNTER' ||
          m.decisionType === 'LOAN_INCOMING' ||
          m.decisionType === 'LOAN_COUNTER'
        ) {
          payload.counterFeeEur = Number(counterFee);
        } else {
          payload.requestedWeeklyWageEur = Number(counterWage);
          payload.requestedDurationYears = Number(counterYears);
        }
      }

      const res = await fetch(`/api/careers/${saveId}/inbox/${m.id}/action`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        if (res.status === 409) {
          await load(true);
          notifyCareerUpdated();
        }
        setError(json.error || 'Failed to submit decision.');
        return;
      }
      setCounterTargetId(null);
      setFeedback(`Decision "${formatEnum(action)}" processed (${formatEnum(json.actionStatus)}).`);
      await load(true);
      notifyCareerUpdated();
    } catch {
      setError('Network error while submitting decision.');
    } finally {
      setBusy(false);
    }
  };

  const filteredMessages = useMemo(() => {
    const msgs: any[] = data?.messages ?? [];
    if (filter === 'ALL') return msgs;
    if (filter === 'ACTION_REQUIRED') {
      return msgs.filter(
        (m) =>
          Array.isArray(m.availableActions) &&
          m.availableActions.length > 0 &&
          (m.actionStatus === 'PENDING' || m.actionStatus === 'COUNTERED')
      );
    }
    if (filter === 'TRANSFERS') {
      return msgs.filter((m) => m.category === 'TRANSFER_OFFER' || m.category === 'LOAN_OFFER');
    }
    if (filter === 'CONTRACTS_BOARD') {
      return msgs.filter((m) =>
        [
          'RENEWAL_OFFER',
          'CONTRACT_NEGOTIATION',
          'CONTRACT_EXPIRY',
          'BOARD_OBJECTIVES',
          'BOARD_EVALUATION',
          'PERFORMANCE_WARNING',
          'BOARD_REVIEW',
          'BOARD_DECISION',
        ].includes(m.category)
      );
    }
    if (filter === 'JOBS') {
      return msgs.filter((m) =>
        ['JOB_VACANCY', 'INTERVIEW_INVITATION', 'JOB_OFFER', 'OFFER_EXPIRED', 'DISMISSAL', 'RESIGNATION'].includes(
          m.category
        )
      );
    }
    return msgs.filter((m) => ['APPOINTMENT', 'ACHIEVEMENT', 'RETIREMENT'].includes(m.category));
  }, [data?.messages, filter]);

  const isFeeCounter = (decisionType?: string) =>
    decisionType === 'TRANSFER_INCOMING' ||
    decisionType === 'TRANSFER_COUNTER' ||
    decisionType === 'LOAN_INCOMING' ||
    decisionType === 'LOAN_COUNTER';

  return (
    <div className="min-h-screen bg-background text-slate-100 flex flex-col">
      <Navbar saveId={saveId} />
      <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-white flex items-center gap-2">
              <Mail className="w-6 h-6 text-emerald-400" />
              Career Inbox
            </h1>
            <p className="text-xs text-slate-400 mt-1">
              Actionable transfer offers, contract renewals, job offers, and board communications
            </p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {data?.pendingDecisionCount > 0 && (
              <span className="px-2.5 py-1 rounded-lg bg-amber-500/20 border border-amber-500/40 text-xs font-semibold text-amber-200">
                {data.pendingDecisionCount} Action{data.pendingDecisionCount > 1 ? 's' : ''} Pending
              </span>
            )}
            {data?.unreadCount > 0 && (
              <button
                onClick={() => toggleRead('ALL', false)}
                disabled={busy}
                className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-border text-xs font-bold text-white flex items-center gap-1.5"
              >
                <CheckCheck className="w-4 h-4 text-emerald-400" />
                Mark All Read ({data.unreadCount})
              </button>
            )}
          </div>
        </div>

        {/* Category Filter Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {(
            [
              ['ALL', 'All'],
              ['ACTION_REQUIRED', `Action Required (${data?.pendingDecisionCount ?? 0})`],
              ['TRANSFERS', 'Transfers & Loans'],
              ['CONTRACTS_BOARD', 'Contracts & Board'],
              ['JOBS', 'Job Market'],
              ['CLUB', 'Club & Milestones'],
            ] as [FilterTab, string][]
          ).map(([key, label]) => (
            <button
              key={key}
              onClick={() => setFilter(key)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap border transition-colors ${
                filter === key
                  ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-200'
                  : 'bg-slate-900/70 border-border text-slate-300 hover:bg-slate-800'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {error && (
          <div className="rounded-xl bg-rose-950/60 border border-rose-500/40 px-4 py-3 text-xs text-rose-200 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 text-rose-400" />
            <span>{error}</span>
          </div>
        )}
        {feedback && (
          <div className="rounded-xl bg-emerald-950/60 border border-emerald-500/40 px-4 py-3 text-xs text-emerald-200 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
            <span>{feedback}</span>
          </div>
        )}

        {loading ? (
          <div className="flex items-center justify-center py-20 text-slate-400">
            <Loader2 className="w-8 h-8 animate-spin text-emerald-400" />
          </div>
        ) : filteredMessages.length === 0 ? (
          <div className="rounded-xl bg-card border border-border p-8 text-center text-xs text-slate-400">
            No messages match this filter.
          </div>
        ) : (
          <div className="space-y-3">
            {filteredMessages.map((m: any) => {
              const actions: string[] = Array.isArray(m.availableActions) ? m.availableActions : [];
              const hasPendingActions =
                actions.length > 0 && (m.actionStatus === 'PENDING' || m.actionStatus === 'COUNTERED');

              return (
                <div
                  key={m.id}
                  className={`rounded-xl border p-4 space-y-2.5 ${
                    m.read ? 'bg-card border-border/60' : 'bg-slate-900/90 border-emerald-500/40'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      {!m.read && <span className="w-2 h-2 rounded-full bg-emerald-400" title="Unread" />}
                      <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-slate-800 text-slate-300">
                        {m.category}
                      </span>
                      {m.priority && PRIORITY_BADGE[m.priority] && (
                        <span
                          className={`text-[10px] font-mono uppercase px-2 py-0.5 rounded border ${
                            PRIORITY_BADGE[m.priority]
                          }`}
                        >
                          {m.priority}
                        </span>
                      )}
                      {m.mandatory && hasPendingActions && (
                        <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded border bg-rose-500/20 text-rose-200 border-rose-500/40">
                          Mandatory
                        </span>
                      )}
                      {m.actionStatus && (
                        <span
                          className={`text-[10px] font-mono uppercase px-2 py-0.5 rounded border ${
                            STATUS_BADGE[m.actionStatus] || 'bg-slate-800 text-slate-300 border-slate-700'
                          }`}
                        >
                          {m.actionStatus}
                        </span>
                      )}
                      <h3 className="text-sm font-bold text-white">{m.title}</h3>
                    </div>
                    <div className="flex items-center gap-2 text-xs font-mono text-slate-400">
                      {m.deadlineDate && (
                        <span className="flex items-center gap-1 text-amber-300">
                          <Clock className="w-3.5 h-3.5" />
                          Due {m.deadlineDate}
                        </span>
                      )}
                      <span>{m.date}</span>
                    </div>
                  </div>

                  <p className="text-xs text-slate-300 leading-relaxed">{m.content}</p>

                  {m.linkedContext && (m.linkedContext.weeklyWageEur || m.linkedContext.offeredFeeEur) && (
                    <div className="flex flex-wrap gap-3 text-[11px] text-slate-300 bg-slate-950/50 border border-border/50 rounded-lg px-3 py-2">
                      {m.linkedContext.offeredFeeEur !== undefined && (
                        <span>
                          Fee: <strong className="text-white">€{Number(m.linkedContext.offeredFeeEur).toLocaleString()}</strong>
                        </span>
                      )}
                      {m.linkedContext.counterOfferFeeEur !== undefined && (
                        <span>
                          Counter:{' '}
                          <strong className="text-sky-300">
                            €{Number(m.linkedContext.counterOfferFeeEur).toLocaleString()}
                          </strong>
                        </span>
                      )}
                      {m.linkedContext.weeklyWageEur !== undefined && (
                        <span>
                          Wage: <strong className="text-white">€{Number(m.linkedContext.weeklyWageEur).toLocaleString()}/wk</strong>
                        </span>
                      )}
                      {m.linkedContext.durationYears !== undefined && (
                        <span>
                          Duration: <strong className="text-white">{m.linkedContext.durationYears}y</strong>
                        </span>
                      )}
                    </div>
                  )}

                  {counterTargetId === m.id && (
                    <div className="rounded-lg bg-slate-950/80 border border-sky-500/40 p-3 space-y-2.5">
                      <div className="text-xs font-semibold text-sky-200">Submit Counter-Offer</div>
                      {isFeeCounter(m.decisionType) ? (
                        <div className="flex flex-wrap items-center gap-2">
                          <label className="text-xs text-slate-300">
                            Counter Fee (€):
                            <input
                              type="number"
                              min={0}
                              value={counterFee}
                              onChange={(e) => setCounterFee(e.target.value)}
                              className="ml-2 px-2 py-1 rounded bg-slate-900 border border-border text-xs text-white w-36"
                            />
                          </label>
                        </div>
                      ) : (
                        <div className="flex flex-wrap items-center gap-3">
                          <label className="text-xs text-slate-300">
                            Weekly Wage (€):
                            <input
                              type="number"
                              min={500}
                              value={counterWage}
                              onChange={(e) => setCounterWage(e.target.value)}
                              className="ml-2 px-2 py-1 rounded bg-slate-900 border border-border text-xs text-white w-28"
                            />
                          </label>
                          <label className="text-xs text-slate-300">
                            Years:
                            <input
                              type="number"
                              min={1}
                              max={5}
                              value={counterYears}
                              onChange={(e) => setCounterYears(e.target.value)}
                              className="ml-2 px-2 py-1 rounded bg-slate-900 border border-border text-xs text-white w-16"
                            />
                          </label>
                        </div>
                      )}
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => submitDecision(m, 'COUNTER')}
                          disabled={busy}
                          className="px-3 py-1 rounded bg-sky-600 hover:bg-sky-500 text-xs font-semibold text-white"
                        >
                          Send Counter
                        </button>
                        <button
                          onClick={() => setCounterTargetId(null)}
                          disabled={busy}
                          className="px-3 py-1 rounded bg-slate-800 hover:bg-slate-700 text-xs text-slate-300"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {hasPendingActions && actions.includes('ACCEPT') && (
                      <button
                        onClick={() => submitDecision(m, 'ACCEPT')}
                        disabled={busy}
                        className="px-3 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-[11px] font-semibold text-white flex items-center gap-1"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Accept
                      </button>
                    )}
                    {hasPendingActions && actions.includes('FINALIZE') && (
                      <button
                        onClick={() => submitDecision(m, 'FINALIZE')}
                        disabled={busy}
                        className="px-3 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-[11px] font-semibold text-white flex items-center gap-1"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Finalize
                      </button>
                    )}
                    {hasPendingActions && actions.includes('COUNTER') && (
                      <button
                        onClick={() => openCounterForm(m)}
                        disabled={busy}
                        className="px-3 py-1 rounded bg-sky-600/80 hover:bg-sky-500 text-[11px] font-semibold text-white flex items-center gap-1"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        Counter
                      </button>
                    )}
                    {hasPendingActions && actions.includes('REJECT') && (
                      <button
                        onClick={() => submitDecision(m, 'REJECT')}
                        disabled={busy}
                        className="px-3 py-1 rounded bg-rose-600/80 hover:bg-rose-500 text-[11px] font-semibold text-white flex items-center gap-1"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        Reject
                      </button>
                    )}
                    {hasPendingActions && actions.includes('ACKNOWLEDGE') && (
                      <button
                        onClick={() => submitDecision(m, 'ACKNOWLEDGE')}
                        disabled={busy}
                        className="px-3 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-[11px] font-semibold text-white"
                      >
                        Acknowledge
                      </button>
                    )}
                    {hasPendingActions && actions.includes('PROMISE_PLAYING_TIME') && (
                      <button
                        onClick={() => submitDecision(m, 'PROMISE_PLAYING_TIME')}
                        disabled={busy}
                        className="px-3 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-[11px] font-semibold text-white"
                      >
                        Promise Playing Time
                      </button>
                    )}
                    {hasPendingActions && actions.includes('PROMISE_LOAN') && (
                      <button
                        onClick={() => submitDecision(m, 'PROMISE_LOAN')}
                        disabled={busy}
                        className="px-3 py-1 rounded bg-cyan-600 hover:bg-cyan-500 text-[11px] font-semibold text-white"
                      >
                        Promise Loan Move
                      </button>
                    )}
                    {hasPendingActions && actions.includes('TRANSFER_LIST') && (
                      <button
                        onClick={() => submitDecision(m, 'TRANSFER_LIST')}
                        disabled={busy}
                        className="px-3 py-1 rounded bg-amber-600 hover:bg-amber-500 text-[11px] font-semibold text-white"
                      >
                        Transfer List
                      </button>
                    )}

                    <button
                      onClick={() => toggleRead(m.id, Boolean(m.read))}
                      disabled={busy}
                      className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-[11px] font-semibold text-slate-200"
                    >
                      {m.read ? 'Mark Unread' : 'Mark Read'}
                    </button>

                    {m.actionUrl && (
                      <button
                        onClick={() => router.push(`/career/${saveId}/${m.actionUrl}`)}
                        className="px-2.5 py-1 rounded bg-emerald-600/20 border border-emerald-500/30 text-[11px] font-semibold text-emerald-300"
                      >
                        {m.actionLabel || 'Open'}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
