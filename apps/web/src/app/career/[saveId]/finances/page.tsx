'use client';

import React, { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { Navbar } from '@/components/layout/Navbar';
import { Loader2, Wallet, TrendingUp, AlertTriangle, CheckCircle2 } from 'lucide-react';

export default function FinancesPage() {
  const params = useParams();
  const saveId = params.saveId as string;

  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [ticketPrice, setTicketPrice] = useState<number>(35);
  const [archivedTxs, setArchivedTxs] = useState<any[]>([]);
  const [archOffset, setArchOffset] = useState<number>(0);
  const [archLoaded, setArchLoaded] = useState<boolean>(false);
  const [archLoading, setArchLoading] = useState<boolean>(false);

  const loadArchivedLedger = async (offsetVal: number) => {
    if (!saveId || !data?.club?.id) return;
    setArchLoading(true);
    try {
      const res = await fetch(
        `/api/careers/${saveId}/archives?type=transactions&clubId=${encodeURIComponent(data.club.id)}&limit=10&offset=${offsetVal}`
      );
      const json = await res.json();
      if (res.ok && Array.isArray(json.items)) {
        setArchivedTxs(json.items);
        setArchOffset(offsetVal);
        setArchLoaded(true);
      }
    } finally {
      setArchLoading(false);
    }
  };

  const load = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/careers/${saveId}/finances`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to load finances.');
      setData(json);
      if (json.stadiumOps?.ticketPriceEur) {
        setTicketPrice(json.stadiumOps.ticketPriceEur);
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

  const handleUpdateTicketPrice = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch(`/api/careers/${saveId}/finances`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ticketPriceEur: ticketPrice,
          expectedVersion: data?.version,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to update ticket price.');
      setFeedback(`Matchday ticket price updated to €${json.ticketPriceEur}.`);
      await load();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const fin = data?.finances;
  const profile = data?.profile;
  const f30 = data?.forecast30d;
  const f90 = data?.forecast90d;
  const policy = data?.policyAssessment;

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
              <Wallet className="w-6 h-6 text-emerald-400" />
              Club Finances & Cash Flow
            </h1>
            <p className="text-xs text-slate-400 mt-1">
              Club ledger, wage commitments, matchday pricing, and cash-flow projections.
            </p>
          </div>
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
            <span>Loading financial ledger...</span>
          </div>
        ) : !data?.club ? (
          <div className="p-6 rounded-xl bg-card border border-border text-sm text-slate-400">
            Financial management requires an active club appointment (status: {data?.employmentStatus}).
          </div>
        ) : (
          <>
            {/* Top KPI Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="p-4 rounded-xl bg-card border border-border">
                <p className="text-xs text-slate-400">Cash Balance</p>
                <p className="text-xl font-bold text-white mt-1">
                  €{(fin?.balanceEur ?? 0).toLocaleString()}
                </p>
                <p className="text-[11px] text-slate-500 mt-1">
                  Debt: €{(profile?.debtBalanceEur ?? 0).toLocaleString()}
                </p>
              </div>
              <div className="p-4 rounded-xl bg-card border border-border">
                <p className="text-xs text-slate-400">Transfer Budget</p>
                <p className="text-xl font-bold text-emerald-400 mt-1">
                  €{(fin?.transferBudgetEur ?? 0).toLocaleString()}
                </p>
                <p className="text-[11px] text-slate-500 mt-1">
                  Season Spend: €{(fin?.transferSpendingSeasonEur ?? 0).toLocaleString()}
                </p>
              </div>
              <div className="p-4 rounded-xl bg-card border border-border">
                <p className="text-xs text-slate-400">Weekly Wage Budget</p>
                <p className="text-xl font-bold text-white mt-1">
                  €{(fin?.weeklyWageBudgetEur ?? 0).toLocaleString()}/wk
                </p>
                <p className="text-[11px] text-slate-400 mt-1">
                  Players: €{(fin?.committedWeeklyWagesEur ?? 0).toLocaleString()} | Staff+Mgr: €{((profile?.managerAndStaffWeeklyWagesEur ?? 0) + (data?.managerWeeklyWageEur ?? 0)).toLocaleString()}
                </p>
              </div>
              <div className="p-4 rounded-xl bg-card border border-border">
                <p className="text-xs text-slate-400">Annual Commercial & Broadcast</p>
                <p className="text-xl font-bold text-cyan-300 mt-1">
                  €{((profile?.sponsorshipAnnualEur ?? 0) + (profile?.broadcastingAnnualEur ?? 0)).toLocaleString()}
                </p>
                <p className="text-[11px] text-slate-500 mt-1">
                  Simulation-initialized baseline
                </p>
              </div>
            </div>

            {/* Forecasts & Ticket Pricing */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              {[f30, f90].map((fc: any) =>
                fc ? (
                  <div key={fc.horizonDays} className="p-4 rounded-xl bg-card border border-border space-y-2">
                    <div className="flex items-center justify-between">
                      <h2 className="text-sm font-semibold text-white flex items-center gap-1.5">
                        <TrendingUp className="w-4 h-4 text-emerald-400" />
                        {fc.horizonDays}-Day Cash-Flow Forecast
                      </h2>
                      <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-slate-800 text-slate-300">
                        {fc.riskLevel}
                      </span>
                    </div>
                    <div className="text-xs space-y-1 text-slate-300">
                      <div className="flex justify-between">
                        <span>Committed Inflows:</span>
                        <span className="text-emerald-400">+€{fc.contractuallyCommittedIncomeEur.toLocaleString()}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>Estimated Matchday:</span>
                        <span className="text-cyan-300">+€{fc.estimatedFutureIncomeEur.toLocaleString()}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>Committed Outflows:</span>
                        <span className="text-red-400">-€{fc.contractuallyCommittedExpensesEur.toLocaleString()}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>Contingent Upkeep:</span>
                        <span className="text-amber-300">-€{fc.contingentFutureExpensesEur.toLocaleString()}</span>
                      </div>
                      <div className="flex justify-between pt-2 border-t border-border font-semibold text-white">
                        <span>Projected Cash:</span>
                        <span>€{fc.projectedEndCashEur.toLocaleString()}</span>
                      </div>
                    </div>
                  </div>
                ) : null
              )}

              <form onSubmit={handleUpdateTicketPrice} className="p-4 rounded-xl bg-card border border-border space-y-3">
                <h2 className="text-sm font-semibold text-white">Matchday Ticket Pricing</h2>
                <p className="text-xs text-slate-400">
                  Season Ticket Holders: {(data.stadiumOps?.seasonTicketHolders ?? 0).toLocaleString()} (never double-charged at gate)
                </p>
                <div className="flex flex-wrap items-end gap-2">
                  <label className="space-y-1">
                    <span className="text-[10px] font-semibold uppercase text-slate-400 block">
                      Ticket Price (€10–€200)
                    </span>
                    <input
                      id="ticket-price-input"
                      type="number"
                      min={10}
                      max={200}
                      value={ticketPrice}
                      onChange={(e) => setTicketPrice(Number(e.target.value))}
                      className="w-28 px-3 py-1.5 rounded bg-[#0a0d14] border border-border text-sm text-white"
                    />
                  </label>
                  <button
                    type="submit"
                    disabled={busy || data.employmentStatus === 'RETIRED'}
                    className="px-3 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-xs font-semibold text-white"
                  >
                    {busy ? 'Saving...' : 'Update Price (€)'}
                  </button>
                </div>
                {policy && (
                  <div className="pt-2 border-t border-border text-[11px] text-slate-400">
                    <p className="font-semibold text-slate-200">{policy.label}</p>
                    <p>
                      Personnel / Projected Revenue: {(policy.personnelToRevenueRatio * 100).toFixed(0)}% (Policy target ≤ {(policy.maxRecommendedRatio * 100).toFixed(0)}%) —{' '}
                      <span className={policy.compliant ? 'text-emerald-400' : 'text-amber-400'}>
                        {policy.compliant ? 'COMPLIANT' : policy.enforcementAction}
                      </span>
                    </p>
                  </div>
                )}
              </form>
            </div>

            {/* Recent Ledger Transactions */}
            <div className="p-4 rounded-xl bg-card border border-border">
              <h2 className="text-sm font-semibold text-white mb-3">Recent Financial Ledger</h2>
              {data.transactions.length === 0 ? (
                <p className="text-xs text-slate-400">No recorded transactions yet.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="text-slate-400 border-b border-border">
                      <tr>
                        <th className="py-2 pr-3">Date</th>
                        <th className="py-2 pr-3">Type</th>
                        <th className="py-2 pr-3">Description</th>
                        <th className="py-2 text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/50">
                      {data.transactions.map((tx: any) => (
                        <tr key={tx.id}>
                          <td className="py-2 pr-3 font-mono text-slate-400">{tx.date}</td>
                          <td className="py-2 pr-3 font-mono text-slate-300">{tx.type}</td>
                          <td className="py-2 pr-3 text-slate-200">{tx.description}</td>
                          <td className={`py-2 text-right font-mono font-semibold ${tx.amountEur >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                            {tx.amountEur >= 0 ? '+' : ''}€{tx.amountEur.toLocaleString()}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Paginated Archived Financial Ledger (lazy-loaded on demand) */}
            <div className="p-4 rounded-xl bg-card border border-border">
              <div className="flex items-center justify-between gap-2 mb-3">
                <div>
                  <h2 className="text-sm font-semibold text-white">Historical Archived Ledger</h2>
                  <p className="text-[11px] text-slate-400">Prior-season transactions lazy-loaded in pages of 10.</p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => loadArchivedLedger(Math.max(0, archOffset - 10))}
                    disabled={archLoading || !archLoaded || archOffset === 0}
                    className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-xs text-slate-200"
                  >
                    Prev
                  </button>
                  <button
                    type="button"
                    onClick={() => loadArchivedLedger(archLoaded ? archOffset + 10 : 0)}
                    disabled={archLoading || (archLoaded && archivedTxs.length < 10)}
                    className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-xs text-slate-200"
                  >
                    {archLoaded ? 'Next' : 'Load Archived'}
                  </button>
                </div>
              </div>
              {archLoaded && archivedTxs.length === 0 && (
                <p className="text-xs text-slate-400">No archived prior-season transactions for this page.</p>
              )}
              {archivedTxs.length > 0 && (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="text-slate-400 border-b border-border">
                      <tr>
                        <th className="py-2 pr-3">Date</th>
                        <th className="py-2 pr-3">Type</th>
                        <th className="py-2 pr-3">Description</th>
                        <th className="py-2 text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/50">
                      {archivedTxs.map((tx: any) => (
                        <tr key={tx.txId}>
                          <td className="py-2 pr-3 font-mono text-slate-400">{tx.txDate}</td>
                          <td className="py-2 pr-3 font-mono text-slate-300">{tx.txType}</td>
                          <td className="py-2 pr-3 text-slate-200">{tx.description}</td>
                          <td className={`py-2 text-right font-mono font-semibold ${tx.amountEur >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                            {tx.amountEur >= 0 ? '+' : ''}€{Number(tx.amountEur).toLocaleString()}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </>
        )}
      </main>
    </div>
  );
}
