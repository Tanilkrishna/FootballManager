'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Navbar } from '@/components/layout/Navbar';
import {
  DollarSign,
  ArrowRightLeft,
  Clock,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  FileText,
  TrendingUp,
  TrendingDown,
  Building,
  UserCheck,
  Shield,
  Loader2,
  Calendar,
  X,
} from 'lucide-react';
import { TransferHubDto, EnrichedTransferOfferDto, EnrichedContractProposalDto } from '@/server/services/transfer.service';
import { SquadRole } from '@fbm/engine';

export default function TransfersPage() {
  const params = useParams();
  const router = useRouter();
  const saveId = params.saveId as string;

  const [hub, setHub] = useState<TransferHubDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Active sub-tab
  const [activeTab, setActiveTab] = useState<'negotiations' | 'history' | 'installments'>('negotiations');

  // Counter Modal State
  const [counterModalOffer, setCounterModalOffer] = useState<EnrichedTransferOfferDto | null>(null);
  const [counterFee, setCounterFee] = useState<number>(0);
  const [isBuyerCounter, setIsBuyerCounter] = useState<boolean>(false);
  const [submittingAction, setSubmittingAction] = useState<boolean>(false);
  const [actionMessage, setActionMessage] = useState<{ text: string; isError: boolean } | null>(null);

  // Contract Modal State
  const [contractModalOffer, setContractModalOffer] = useState<EnrichedTransferOfferDto | null>(null);
  const [contractWage, setContractWage] = useState<number>(30000);
  const [contractYears, setContractYears] = useState<number>(3);
  const [contractRole, setContractRole] = useState<SquadRole>('FIRST_TEAM');
  const [contractSubmitting, setContractSubmitting] = useState<boolean>(false);
  const [contractResult, setContractResult] = useState<any>(null);

  // Finalize Submitting State
  const [finalizingOfferId, setFinalizingOfferId] = useState<string | null>(null);

  // Fetch Transfer Hub State
  const fetchHub = useCallback(async () => {
    try {
      const res = await fetch(`/api/careers/${saveId}/transfers`);
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Failed to load transfer hub data');
      }
      const data: TransferHubDto = await res.json();
      setHub(data);
    } catch (e: any) {
      setError(e.message || 'An error occurred loading transfers.');
    } finally {
      setLoading(false);
    }
  }, [saveId]);

  useEffect(() => {
    if (saveId) {
      fetchHub();
    }
  }, [saveId, fetchHub]);

  // Handle Respond to Offer (Accept / Reject)
  const handleOfferResponse = async (offer: EnrichedTransferOfferDto, action: 'ACCEPT' | 'REJECT') => {
    setSubmittingAction(true);
    setActionMessage(null);
    try {
      const isBuyer = offer.buyingClubId === hub?.finances.clubId;
      const res = await fetch(`/api/careers/${saveId}/transfers/offers/${offer.id}/respond`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, isBuyerResponse: isBuyer }),
      });
      const data = await res.json();
      if (!res.ok) {
        setActionMessage({ text: data.error || 'Failed to process offer action', isError: true });
      } else {
        setActionMessage({ text: data.reason || `Offer ${action.toLowerCase()}ed successfully.`, isError: false });
        fetchHub();
      }
    } catch (e: any) {
      setActionMessage({ text: e.message || 'Network error processing response', isError: true });
    } finally {
      setSubmittingAction(false);
    }
  };

  // Submit Counter-Offer
  const handleCounterSubmit = async () => {
    if (!counterModalOffer || counterFee <= 0) return;
    setSubmittingAction(true);
    try {
      const res = await fetch(`/api/careers/${saveId}/transfers/offers/${counterModalOffer.id}/respond`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'COUNTER',
          counterFeeEur: counterFee,
          isBuyerResponse: isBuyerCounter,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setActionMessage({ text: data.error || 'Counter-offer rejected or failed', isError: true });
      } else {
        setActionMessage({ text: data.reason || 'Counter-offer submitted.', isError: false });
        setCounterModalOffer(null);
        fetchHub();
      }
    } catch (e: any) {
      setActionMessage({ text: e.message || 'Network error submitting counter-offer', isError: true });
    } finally {
      setSubmittingAction(false);
    }
  };

  // Submit Contract Proposal
  const handleContractSubmit = async () => {
    if (!contractModalOffer) return;
    setContractSubmitting(true);
    setContractResult(null);
    try {
      const res = await fetch(`/api/careers/${saveId}/transfers/contracts`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          playerId: contractModalOffer.playerId,
          weeklyWageEur: contractWage,
          durationYears: contractYears,
          squadRole: contractRole,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setContractResult({ error: data.error || 'Failed to submit contract terms' });
      } else {
        setContractResult(data);
        fetchHub();
      }
    } catch (e: any) {
      setContractResult({ error: e.message || 'Network error submitting contract terms' });
    } finally {
      setContractSubmitting(false);
    }
  };

  // Finalize Transfer
  const handleFinalizeTransfer = async (offerId: string) => {
    setFinalizingOfferId(offerId);
    setActionMessage(null);
    try {
      const res = await fetch(`/api/careers/${saveId}/transfers/finalize`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ offerId }),
      });
      const data = await res.json();
      if (!res.ok) {
        setActionMessage({ text: data.error || 'Failed to finalize transfer', isError: true });
      } else {
        setActionMessage({ text: `Transfer completed! ${data.transfer.playerName} has officially joined!`, isError: false });
        fetchHub();
      }
    } catch (e: any) {
      setActionMessage({ text: e.message || 'Network error finalizing transfer', isError: true });
    } finally {
      setFinalizingOfferId(null);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#07090e] text-slate-100 flex items-center justify-center">
        <div className="text-center space-y-3">
          <Loader2 className="w-8 h-8 animate-spin mx-auto text-emerald-500" />
          <div className="text-sm font-mono text-slate-400">Loading Transfer Hub & Finances...</div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#07090e] text-slate-100 flex flex-col font-sans">
      <Navbar
        club={hub ? { id: hub.finances.clubId, name: hub.finances.clubName, shortName: hub.finances.clubName, primaryColor: '#059669', secondaryColor: '#10b981' } : undefined}
        saveId={saveId}
      />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        {error && (
          <div role="alert" className="p-3.5 rounded-xl bg-rose-950/40 border border-rose-500/40 text-xs text-rose-200 flex items-center justify-between gap-3">
            <span>{error}</span>
            <button type="button" onClick={fetchHub} className="px-2.5 py-1 rounded bg-rose-600 hover:bg-rose-500 text-white font-semibold">
              Retry
            </button>
          </div>
        )}
        {/* Header & Window Status */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-5">
          <div>
            <div className="flex items-center gap-2">
              <span className="p-2 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-400">
                <DollarSign className="w-5 h-5" />
              </span>
              <h1 className="text-2xl font-black tracking-tight text-white">Transfer Centre & Negotiations</h1>
            </div>
            <p className="text-xs text-slate-400 mt-1">
              Active transfer market, multi-round negotiations, installment schedules, and contract proposals.
            </p>
          </div>

          {/* Transfer Window Status Pill */}
          <div className="flex items-center gap-2">
            {hub?.isDeadlineDay ? (
              <span className="px-3 py-1.5 rounded-lg bg-amber-500/20 text-amber-300 border border-amber-500/40 text-xs font-bold font-mono uppercase animate-pulse flex items-center gap-1.5">
                <Clock className="w-4 h-4" /> Transfer Deadline Day!
              </span>
            ) : hub?.isWindowOpen ? (
              <span className="px-3 py-1.5 rounded-lg bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 text-xs font-bold font-mono uppercase flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4" /> Transfer Window Open
              </span>
            ) : (
              <span className="px-3 py-1.5 rounded-lg bg-rose-500/10 text-rose-400 border border-rose-500/20 text-xs font-bold font-mono uppercase flex items-center gap-1.5">
                <XCircle className="w-4 h-4" /> Transfer Window Closed
              </span>
            )}
            <button
              onClick={() => router.push(`/career/${saveId}/scouting`)}
              className="px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 hover:bg-slate-800 text-slate-300 text-xs font-medium transition-colors"
            >
              Scout Network
            </button>
          </div>
        </div>

        {/* Global Feedback Banner */}
        {actionMessage && (
          <div
            className={`p-3 rounded-xl border text-xs flex items-center justify-between ${
              actionMessage.isError
                ? 'bg-rose-950/40 border-rose-800/80 text-rose-300'
                : 'bg-emerald-950/40 border-emerald-800/80 text-emerald-300'
            }`}
          >
            <span>{actionMessage.text}</span>
            <button onClick={() => setActionMessage(null)} className="p-1 hover:text-white">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Financial Overview Cards */}
        {hub && (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {/* Transfer Budget */}
            <div className="p-4 rounded-xl bg-slate-900/80 border border-slate-800">
              <div className="text-[10px] text-slate-400 uppercase font-mono tracking-wider">Transfer Budget</div>
              <div className="text-xl font-black font-mono text-emerald-400 mt-1">
                €{(hub.finances.transferBudgetEur / 1_000_000).toFixed(2)}M
              </div>
              <div className="text-[10px] text-slate-500 mt-1">Available for upfront & installment fees</div>
            </div>

            {/* Wage Headroom */}
            <div className="p-4 rounded-xl bg-slate-900/80 border border-slate-800">
              <div className="text-[10px] text-slate-400 uppercase font-mono tracking-wider">Wage Headroom</div>
              <div className="text-xl font-black font-mono text-cyan-400 mt-1">
                €{hub.finances.wageHeadroomEur.toLocaleString()}
                <span className="text-xs font-normal text-slate-400">/wk</span>
              </div>
              <div className="text-[10px] text-slate-500 mt-1">
                Committed: €{(hub.finances.committedWeeklyWagesEur / 1000).toFixed(0)}k/wk
              </div>
            </div>

            {/* Overall Balance */}
            <div className="p-4 rounded-xl bg-slate-900/80 border border-slate-800">
              <div className="text-[10px] text-slate-400 uppercase font-mono tracking-wider">Club Balance</div>
              <div className="text-xl font-black font-mono text-white mt-1">
                €{(hub.finances.balanceEur / 1_000_000).toFixed(1)}M
              </div>
              <div className="text-[10px] text-slate-500 mt-1">Liquid club treasury</div>
            </div>

            {/* Net Transfer Spend */}
            <div className="p-4 rounded-xl bg-slate-900/80 border border-slate-800">
              <div className="text-[10px] text-slate-400 uppercase font-mono tracking-wider">Season Net Spend</div>
              <div className="text-xl font-black font-mono text-slate-200 mt-1">
                €{((hub.finances.transferSpendingSeasonEur - hub.finances.transferIncomeSeasonEur) / 1_000_000).toFixed(1)}M
              </div>
              <div className="text-[10px] text-slate-500 mt-1">
                Spent: €{(hub.finances.transferSpendingSeasonEur / 1_000_000).toFixed(1)}M • Recv: €{(hub.finances.transferIncomeSeasonEur / 1_000_000).toFixed(1)}M
              </div>
            </div>
          </div>
        )}

        {/* Tab Navigation */}
        <div className="flex border-b border-slate-800 gap-6 overflow-x-auto whitespace-nowrap">
          <button
            onClick={() => setActiveTab('negotiations')}
            className={`pb-3 text-sm font-semibold border-b-2 transition-colors flex items-center gap-2 ${
              activeTab === 'negotiations'
                ? 'border-emerald-500 text-emerald-400'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <ArrowRightLeft className="w-4 h-4" /> Active Negotiations ({
              (hub?.incomingOffers.length || 0) + (hub?.outgoingOffers.length || 0)
            })
          </button>
          <button
            onClick={() => setActiveTab('history')}
            className={`pb-3 text-sm font-semibold border-b-2 transition-colors flex items-center gap-2 ${
              activeTab === 'history'
                ? 'border-cyan-500 text-cyan-400'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Clock className="w-4 h-4" /> Transfer Feed ({hub?.recentCompletedTransfers.length || 0})
          </button>
          <button
            onClick={() => setActiveTab('installments')}
            className={`pb-3 text-sm font-semibold border-b-2 transition-colors flex items-center gap-2 ${
              activeTab === 'installments'
                ? 'border-amber-500 text-amber-400'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <FileText className="w-4 h-4" /> Installments & Ledger ({hub?.installments.length || 0})
          </button>
        </div>

        {/* ========================================================================= */}
        {/* TAB 1: ACTIVE NEGOTIATIONS */}
        {/* ========================================================================= */}
        {activeTab === 'negotiations' && (
          <div className="space-y-6">
            {/* Section A: Incoming Offers (Bids on Your Players) */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-white flex items-center gap-2">
                  <TrendingDown className="w-4 h-4 text-rose-400" /> Incoming Offers on Your Squad (
                  {hub?.incomingOffers.length || 0})
                </h2>
                <span className="text-xs text-slate-400">AI clubs offering to purchase your players</span>
              </div>

              {hub?.incomingOffers.length === 0 ? (
                <div className="p-6 rounded-xl border border-slate-800 bg-slate-900/30 text-center text-xs text-slate-500">
                  No pending incoming offers on your players at this time.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {hub?.incomingOffers.map(offer => (
                    <div
                      key={offer.id}
                      className="p-4 rounded-xl border border-slate-800 bg-slate-900/80 flex flex-col justify-between space-y-4"
                    >
                      <div>
                        <div className="flex items-start justify-between">
                          <div>
                            <div className="font-bold text-white text-base">{offer.playerName}</div>
                            <div className="text-xs text-slate-400">
                              Bidder: <span className="text-slate-200 font-semibold">{offer.buyingClubName}</span> •{' '}
                              <span className="font-mono text-emerald-400">{offer.type}</span>
                            </div>
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase font-mono ${
                              offer.status === 'TERMS_AGREED'
                                ? 'bg-emerald-500/20 text-emerald-400'
                                : offer.status === 'COUNTER_OFFER'
                                ? 'bg-amber-500/20 text-amber-400'
                                : offer.status === 'REJECTED'
                                ? 'bg-rose-500/20 text-rose-400'
                                : 'bg-slate-800 text-slate-300'
                            }`}
                          >
                            {offer.status}
                          </span>
                        </div>

                        <div className="mt-4 p-3 rounded-lg bg-slate-950 border border-slate-800/80 flex items-center justify-between text-xs">
                          <div>
                            <span className="text-[10px] uppercase font-mono text-slate-500">Offered Fee</span>
                            <div className="text-base font-black font-mono text-white">
                              €{offer.offeredFeeEur.toLocaleString()}
                            </div>
                          </div>
                          {offer.counterOfferFeeEur && (
                            <div className="text-right">
                              <span className="text-[10px] uppercase font-mono text-amber-500">Counter Fee</span>
                              <div className="text-base font-black font-mono text-amber-400">
                                €{offer.counterOfferFeeEur.toLocaleString()}
                              </div>
                            </div>
                          )}
                        </div>

                        {offer.rejectionReason && (
                          <div className="mt-2 text-xs text-rose-400 italic">
                            Reason: {offer.rejectionReason}
                          </div>
                        )}
                      </div>

                      {/* Manager Controls */}
                      {offer.status !== 'TERMS_AGREED' && offer.status !== 'COMPLETED' && offer.status !== 'REJECTED' && offer.status !== 'CANCELLED' && (
                        <div className="pt-3 border-t border-slate-800/80 flex items-center justify-end gap-2">
                          <button
                            onClick={() => handleOfferResponse(offer, 'REJECT')}
                            disabled={submittingAction}
                            className="px-3 py-1.5 rounded bg-rose-950/40 hover:bg-rose-900/60 text-rose-300 border border-rose-800 text-xs font-semibold transition-colors"
                          >
                            Reject
                          </button>
                          <button
                            onClick={() => {
                              setCounterModalOffer(offer);
                              setCounterFee(Math.round(offer.offeredFeeEur * 1.25));
                              setIsBuyerCounter(false);
                            }}
                            disabled={submittingAction}
                            className="px-3 py-1.5 rounded bg-amber-950/40 hover:bg-amber-900/60 text-amber-300 border border-amber-800 text-xs font-semibold transition-colors"
                          >
                            Counter-Offer
                          </button>
                          <button
                            onClick={() => handleOfferResponse(offer, 'ACCEPT')}
                            disabled={submittingAction}
                            className="px-3 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition-colors"
                          >
                            Accept Offer
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Section B: Outgoing Offers (Your Bids on External Players) */}
            <div className="space-y-3 pt-4 border-t border-slate-800">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-white flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-emerald-400" /> Outgoing Transfer Bids (
                  {hub?.outgoingOffers.length || 0})
                </h2>
                <span className="text-xs text-slate-400">Offers submitted by your club to sign players</span>
              </div>

              {hub?.outgoingOffers.length === 0 ? (
                <div className="p-6 rounded-xl border border-slate-800 bg-slate-900/30 text-center text-xs text-slate-500">
                  No outgoing transfer bids in progress. Search players in the Scouting tab to submit offers.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {hub?.outgoingOffers.map(offer => {
                    const isTermsAgreed = offer.status === 'TERMS_AGREED';
                    const isCounter = offer.status === 'COUNTER_OFFER';

                    return (
                      <div
                        key={offer.id}
                        className="p-4 rounded-xl border border-slate-800 bg-slate-900/80 flex flex-col justify-between space-y-4"
                      >
                        <div>
                          <div className="flex items-start justify-between">
                            <div>
                              <div className="font-bold text-white text-base">{offer.playerName}</div>
                              <div className="text-xs text-slate-400">
                                Seller: <span className="text-slate-200 font-semibold">{offer.sellingClubName}</span> •{' '}
                                <span className="font-mono text-emerald-400">{offer.type}</span>
                              </div>
                            </div>
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase font-mono ${
                                isTermsAgreed
                                  ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                                  : isCounter
                                  ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                                  : offer.status === 'REJECTED'
                                  ? 'bg-rose-500/20 text-rose-400'
                                  : 'bg-slate-800 text-slate-300'
                              }`}
                            >
                              {offer.status}
                            </span>
                          </div>

                          <div className="mt-4 p-3 rounded-lg bg-slate-950 border border-slate-800/80 flex items-center justify-between text-xs">
                            <div>
                              <span className="text-[10px] uppercase font-mono text-slate-500">Your Bid</span>
                              <div className="text-base font-black font-mono text-white">
                                €{offer.offeredFeeEur.toLocaleString()}
                              </div>
                            </div>
                            {offer.counterOfferFeeEur && (
                              <div className="text-right">
                                <span className="text-[10px] uppercase font-mono text-amber-500">Seller Demand</span>
                                <div className="text-base font-black font-mono text-amber-400">
                                  €{offer.counterOfferFeeEur.toLocaleString()}
                                </div>
                              </div>
                            )}
                          </div>

                          {/* Seller Counter Notice */}
                          {isCounter && (
                            <div className="mt-2 p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/20 text-xs text-amber-300">
                              Selling club countered with{' '}
                              <span className="font-bold">€{offer.counterOfferFeeEur?.toLocaleString()}</span>. Accept the
                              counter or submit a revised bid.
                            </div>
                          )}

                          {/* Terms Agreed Notice */}
                          {isTermsAgreed && (
                            <div className="mt-2 p-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-xs text-emerald-300 flex items-center gap-1.5">
                              <CheckCircle2 className="w-4 h-4" />
                              <span>Transfer fee agreed! Proceed to negotiate personal contract terms.</span>
                            </div>
                          )}
                        </div>

                        {/* Actions */}
                        <div className="pt-3 border-t border-slate-800/80 flex items-center justify-end gap-2">
                          {isCounter && (
                            <>
                              <button
                                onClick={() => handleOfferResponse(offer, 'REJECT')}
                                className="px-3 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs"
                              >
                                Walk Away
                              </button>
                              <button
                                onClick={() => {
                                  setCounterModalOffer(offer);
                                  setCounterFee(offer.counterOfferFeeEur || offer.offeredFeeEur);
                                  setIsBuyerCounter(true);
                                }}
                                className="px-3 py-1.5 rounded bg-amber-600/30 text-amber-300 border border-amber-600/40 text-xs font-semibold"
                              >
                                Re-bid
                              </button>
                              <button
                                onClick={() => handleOfferResponse(offer, 'ACCEPT')}
                                className="px-3 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold"
                              >
                                Accept €{offer.counterOfferFeeEur?.toLocaleString()}
                              </button>
                            </>
                          )}

                          {isTermsAgreed && (
                            <button
                              onClick={() => {
                                setContractModalOffer(offer);
                                setContractResult(null);
                              }}
                              className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-lg shadow-emerald-900/30 flex items-center gap-1.5"
                            >
                              <UserCheck className="w-4 h-4" /> Negotiate Personal Terms
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Section C: Contract Negotiations & Deal Finalization */}
            {hub?.contractProposals && hub.contractProposals.length > 0 && (
              <div className="space-y-3 pt-4 border-t border-slate-800">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-white flex items-center gap-2">
                    <UserCheck className="w-4 h-4 text-cyan-400" /> Player Contract Proposals (
                    {hub.contractProposals.length})
                  </h2>
                  <span className="text-xs text-slate-400">Personal terms offered to players</span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {hub.contractProposals.map(prop => {
                    const isAgreed = prop.status === 'TERMS_AGREED';
                    const matchingOffer = hub.outgoingOffers.find(o => o.playerId === prop.playerId && o.status === 'TERMS_AGREED');

                    return (
                      <div
                        key={prop.id}
                        className="p-4 rounded-xl border border-slate-800 bg-slate-900/80 flex flex-col justify-between space-y-4"
                      >
                        <div>
                          <div className="flex items-start justify-between">
                            <div>
                              <div className="font-bold text-white text-base">{prop.playerName}</div>
                              <div className="text-xs text-slate-400 font-mono">
                                Role: {prop.squadRole} • Duration: {prop.durationYears} Years
                              </div>
                            </div>
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase font-mono ${
                                isAgreed
                                  ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                                  : 'bg-amber-500/20 text-amber-400'
                              }`}
                            >
                              {prop.status}
                            </span>
                          </div>

                          <div className="mt-3 p-3 rounded-lg bg-slate-950 border border-slate-800 text-xs flex justify-between items-center">
                            <div>
                              <span className="text-[10px] uppercase font-mono text-slate-500">Agreed Weekly Wage</span>
                              <div className="text-base font-black font-mono text-emerald-400">
                                €{prop.weeklyWageEur.toLocaleString()}/wk
                              </div>
                            </div>
                            {prop.signingBonusEur && (
                              <div className="text-right">
                                <span className="text-[10px] uppercase font-mono text-slate-500">Signing Bonus</span>
                                <div className="text-xs font-mono text-slate-300">
                                  €{prop.signingBonusEur.toLocaleString()}
                                </div>
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Finalize Button */}
                        {isAgreed && matchingOffer && (
                          <div className="pt-3 border-t border-slate-800 flex justify-end">
                            <button
                              disabled={finalizingOfferId === matchingOffer.id}
                              onClick={() => handleFinalizeTransfer(matchingOffer.id)}
                              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-bold rounded-lg shadow-lg shadow-emerald-900/30 flex items-center gap-1.5 transition-colors"
                            >
                              {finalizingOfferId === matchingOffer.id ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <CheckCircle2 className="w-3.5 h-3.5" />
                              )}
                              Complete Signing & Register Player
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* ========================================================================= */}
        {/* TAB 2: TRANSFER FEED (HISTORY) */}
        {/* ========================================================================= */}
        {activeTab === 'history' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-white flex items-center gap-2">
                <Clock className="w-4 h-4 text-cyan-400" /> Official World Transfer Ledger ({hub?.recentCompletedTransfers.length || 0})
              </h2>
              <span className="text-xs text-slate-400">Completed transfer deals</span>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-900/60 overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-800 bg-slate-950/70 text-slate-400 font-mono text-[10px] uppercase">
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-3">Player</th>
                    <th className="py-3 px-3">From Club</th>
                    <th className="py-3 px-3">To Club</th>
                    <th className="py-3 px-3">Type</th>
                    <th className="py-3 px-4 text-right">Fee</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60 font-mono">
                  {hub?.recentCompletedTransfers.map(trf => (
                    <tr key={trf.id} className="hover:bg-slate-800/30 transition-colors">
                      <td className="py-3 px-4 text-slate-400">{trf.date}</td>
                      <td className="py-3 px-3 font-bold text-white font-sans">{trf.playerName}</td>
                      <td className="py-3 px-3 text-slate-300 font-sans">{trf.fromClubName}</td>
                      <td className="py-3 px-3 text-emerald-400 font-sans font-semibold">{trf.toClubName}</td>
                      <td className="py-3 px-3">
                        <span className="px-1.5 py-0.5 rounded bg-slate-800 text-[10px] text-slate-300">
                          {trf.transferType}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right font-black text-white">
                        {trf.feeEur > 0 ? `€${trf.feeEur.toLocaleString()}` : 'Free'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* TAB 3: INSTALLMENTS & LEDGER */}
        {/* ========================================================================= */}
        {activeTab === 'installments' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-white flex items-center gap-2">
                <FileText className="w-4 h-4 text-amber-400" /> Scheduled Installments Schedule ({hub?.installments.length || 0})
              </h2>
              <span className="text-xs text-slate-400">Automated calendar execution on due dates</span>
            </div>

            {hub?.installments.length === 0 ? (
              <div className="p-8 rounded-xl border border-slate-800 bg-slate-900/30 text-center text-xs text-slate-500">
                No active installment obligations or receivables scheduled.
              </div>
            ) : (
              <div className="rounded-xl border border-slate-800 bg-slate-900/60 overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-800 bg-slate-950/70 text-slate-400 font-mono text-[10px] uppercase">
                      <th className="py-3 px-4">Due Date</th>
                      <th className="py-3 px-3">Direction</th>
                      <th className="py-3 px-3">Counterparty</th>
                      <th className="py-3 px-3">Status</th>
                      <th className="py-3 px-4 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60 font-mono">
                    {hub?.installments.map(inst => {
                      const isPayable = inst.buyerClubId === hub.finances.clubId;
                      return (
                        <tr key={inst.id} className="hover:bg-slate-800/30 transition-colors">
                          <td className="py-3 px-4 text-slate-400">{inst.dueDate}</td>
                          <td className="py-3 px-3">
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                                isPayable ? 'bg-rose-500/20 text-rose-400' : 'bg-emerald-500/20 text-emerald-400'
                              }`}
                            >
                              {isPayable ? 'Payable (Expense)' : 'Receivable (Income)'}
                            </span>
                          </td>
                          <td className="py-3 px-3 text-slate-300 font-sans">
                            {isPayable
                              ? ((inst as any).sellerClubName || inst.sellerClubId)
                              : ((inst as any).buyerClubName || inst.buyerClubId)}
                          </td>
                          <td className="py-3 px-3">
                            <span className="text-slate-400 text-[10px] uppercase font-bold">{inst.status}</span>
                          </td>
                          <td
                            className={`py-3 px-4 text-right font-black ${
                              isPayable ? 'text-rose-400' : 'text-emerald-400'
                            }`}
                          >
                            {isPayable ? '-' : '+'}€{inst.amountEur.toLocaleString()}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* ========================================================================= */}
        {/* COUNTER-OFFER MODAL */}
        {/* ========================================================================= */}
        {counterModalOffer && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
            <div className="bg-[#0c1017] border border-slate-800 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <h3 className="text-lg font-bold text-white">
                  Counter-Offer: {counterModalOffer.playerName}
                </h3>
                <button onClick={() => setCounterModalOffer(null)} className="text-slate-400 hover:text-white">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div>
                <label className="text-xs text-slate-400 block mb-1 font-mono uppercase">
                  Proposed Fee: €{counterFee.toLocaleString()}
                </label>
                <input
                  type="range"
                  min={100_000}
                  max={Math.max(100_000_000, counterFee * 2)}
                  step={250_000}
                  value={counterFee}
                  onChange={e => setCounterFee(Number(e.target.value))}
                  className="w-full accent-amber-500 cursor-pointer"
                />
              </div>

              <div className="pt-3 border-t border-slate-800 flex justify-end gap-2">
                <button
                  onClick={() => setCounterModalOffer(null)}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs rounded-lg"
                >
                  Cancel
                </button>
                <button
                  disabled={submittingAction || counterFee <= 0}
                  onClick={handleCounterSubmit}
                  className="px-4 py-2 bg-amber-600 hover:bg-amber-500 disabled:opacity-40 text-white text-xs font-semibold rounded-lg flex items-center gap-1.5"
                >
                  {submittingAction ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
                  Submit Counter-Offer
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* CONTRACT NEGOTIATION MODAL */}
        {/* ========================================================================= */}
        {contractModalOffer && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
            <div className="bg-[#0c1017] border border-slate-800 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <div>
                  <h3 className="text-lg font-bold text-white">Player Contract Terms</h3>
                  <div className="text-xs text-slate-400">{contractModalOffer.playerName}</div>
                </div>
                <button onClick={() => setContractModalOffer(null)} className="text-slate-400 hover:text-white">
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Weekly Wage */}
              <div>
                <div className="flex justify-between items-center mb-1">
                  <label className="text-xs text-slate-400 font-mono uppercase">Weekly Wage</label>
                  <span className="font-mono font-bold text-emerald-400 text-sm">
                    €{contractWage.toLocaleString()}/wk
                  </span>
                </div>
                <input
                  type="range"
                  min={1_000}
                  max={Math.min(500_000, Math.max(100_000, (hub?.finances.wageHeadroomEur || 100_000) * 1.5))}
                  step={1_000}
                  value={contractWage}
                  onChange={e => setContractWage(Number(e.target.value))}
                  className="w-full accent-emerald-500 cursor-pointer"
                />
              </div>

              {/* Duration Years */}
              <div>
                <label className="text-xs text-slate-400 block mb-1 font-mono uppercase">Contract Length</label>
                <div className="grid grid-cols-5 gap-1.5">
                  {[1, 2, 3, 4, 5].map(yr => (
                    <button
                      key={yr}
                      type="button"
                      onClick={() => setContractYears(yr)}
                      className={`py-2 rounded-lg text-xs font-mono font-bold border transition-colors ${
                        contractYears === yr
                          ? 'bg-emerald-600/20 border-emerald-500 text-emerald-400'
                          : 'bg-slate-950 border-slate-800 text-slate-400'
                      }`}
                    >
                      {yr} {yr === 1 ? 'Yr' : 'Yrs'}
                    </button>
                  ))}
                </div>
              </div>

              {/* Squad Role */}
              <div>
                <label className="text-xs text-slate-400 block mb-1 font-mono uppercase">Promised Squad Role</label>
                <select
                  value={contractRole}
                  onChange={e => setContractRole(e.target.value as SquadRole)}
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-xs text-white focus:outline-none focus:border-emerald-500"
                >
                  <option value="KEY_PLAYER">Key Player (Starts every match)</option>
                  <option value="FIRST_TEAM">First Team (Regular starter)</option>
                  <option value="ROTATION">Rotation (Frequent appearances)</option>
                  <option value="BACKUP">Backup (Squad depth)</option>
                  <option value="YOUTH_PROSPECT">Youth Prospect (Future development)</option>
                </select>
              </div>

              {/* Feedback */}
              {contractResult && (
                <div
                  className={`p-3 rounded-lg text-xs border ${
                    contractResult.error
                      ? 'bg-rose-950/30 border-rose-800 text-rose-300'
                      : contractResult.status === 'TERMS_AGREED'
                      ? 'bg-emerald-950/30 border-emerald-800 text-emerald-300'
                      : 'bg-amber-950/30 border-amber-800 text-amber-300'
                  }`}
                >
                  {contractResult.error ? (
                    <div>{contractResult.error}</div>
                  ) : (
                    <div>
                      <div className="font-bold">Player Decision: {contractResult.status}</div>
                      <div>{contractResult.reason || 'Player accepted proposed personal terms!'}</div>
                    </div>
                  )}
                </div>
              )}

              <div className="pt-3 border-t border-slate-800 flex justify-end gap-2">
                <button
                  onClick={() => setContractModalOffer(null)}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs rounded-lg"
                >
                  Close
                </button>
                <button
                  disabled={contractSubmitting}
                  onClick={handleContractSubmit}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-xs font-semibold rounded-lg flex items-center gap-1.5"
                >
                  {contractSubmitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
                  Propose Contract Terms
                </button>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
