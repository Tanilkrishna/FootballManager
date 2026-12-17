'use client';

import React, { useEffect, useState } from 'react';
import { X, Shield, Activity, Calendar, AlertTriangle, UserCheck, Star, Award, HeartHandshake, Loader2 } from 'lucide-react';
import { RatingBadge } from '../shared/RatingBadge';
import { formatCurrencyEur, formatNumber } from '@/lib/formatting';
import type { PlayerProfileDto } from '@/server/services/squad.service';
import type { PlayerContractRenewalStateDto } from '@/server/services/squad-operations.service';

interface PlayerProfileModalProps {
  player: PlayerProfileDto | null;
  saveId?: string;
  onContractRenewed?: () => void;
  onClose: () => void;
}

export function PlayerProfileModal({ player, saveId, onContractRenewed, onClose }: PlayerProfileModalProps) {
  const [localPlayer, setLocalPlayer] = useState<PlayerProfileDto | null>(player);
  const [activeTab, setActiveTab] = useState<'attributes' | 'contract' | 'coach' | 'stats'>('attributes');
  const [interactSubmitting, setInteractSubmitting] = useState<string | null>(null);
  const [interactFeedback, setInteractFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [confirmType, setConfirmType] = useState<string | null>(null);
  const [promiseType, setPromiseType] = useState<'PLAYING_TIME' | 'CONTRACT_REVIEW' | 'LOAN_OPPORTUNITY' | 'TRANSFER_CONSIDERATION' | 'SQUAD_ROLE_ADJUSTMENT'>('PLAYING_TIME');
  const [promiseSubmitting, setPromiseSubmitting] = useState(false);
  const [promiseFeedback, setPromiseFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [renewalState, setRenewalState] = useState<PlayerContractRenewalStateDto | null>(null);
  const [renewalLoading, setRenewalLoading] = useState(false);
  const [renewalSubmitting, setRenewalSubmitting] = useState(false);
  const [renewalError, setRenewalError] = useState<string | null>(null);
  const [renewalSuccess, setRenewalSuccess] = useState<string | null>(null);
  const [showRenewalForm, setShowRenewalForm] = useState(false);

  const [proposedWage, setProposedWage] = useState<number>(0);
  const [proposedYears, setProposedYears] = useState<number>(3);
  const [proposedRole, setProposedRole] = useState<'KEY_PLAYER' | 'FIRST_TEAM' | 'ROTATION' | 'BACKUP' | 'YOUTH_PROSPECT'>('FIRST_TEAM');
  const [signingBonus, setSigningBonus] = useState<number>(0);
  const [agentFee, setAgentFee] = useState<number>(0);

  const loadRenewalState = async () => {
    if (!saveId || !player) return;
    setRenewalLoading(true);
    setRenewalError(null);
    try {
      const res = await fetch(`/api/careers/${saveId}/players/${player.id}/contract`);
      if (res.ok) {
        const data: PlayerContractRenewalStateDto = await res.json();
        setRenewalState(data);
        if (data.currentContract) {
          setProposedWage(Math.round(data.currentContract.weeklyWageEur * 1.1));
          setProposedRole(data.currentContract.squadRole);
        }
      }
    } catch {
      // Non-fatal
    } finally {
      setRenewalLoading(false);
    }
  };

  useEffect(() => {
    setLocalPlayer(player);
    setInteractFeedback(null);
    setConfirmType(null);
  }, [player]);

  useEffect(() => {
    if (activeTab === 'contract' && saveId && player) {
      void loadRenewalState();
    }
  }, [activeTab, saveId, player?.id]);

  const handleCreatePromise = async () => {
    if (!saveId || !localPlayer) return;
    setPromiseSubmitting(true);
    setPromiseFeedback(null);
    try {
      const res = await fetch(`/api/careers/${saveId}/promises`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          playerId: localPlayer.id,
          type: promiseType,
          targetRole: promiseType === 'SQUAD_ROLE_ADJUSTMENT' ? 'REGULAR_STARTER' : undefined,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || 'Failed to make promise.');
      if (json.player) setLocalPlayer(json.player);
      setPromiseFeedback({ type: 'ok', text: `Promise registered: ${json.promise?.title ?? promiseType}` });
      onContractRenewed?.();
    } catch (err: any) {
      setPromiseFeedback({ type: 'err', text: err.message || 'Failed to make promise.' });
    } finally {
      setPromiseSubmitting(false);
    }
  };

  const handleInteract = async (type: string, requiresConfirmation: boolean) => {
    if (!saveId || !localPlayer) return;
    if (requiresConfirmation && confirmType !== type) {
      setConfirmType(type);
      return;
    }
    setConfirmType(null);
    setInteractSubmitting(type);
    setInteractFeedback(null);
    try {
      const res = await fetch(`/api/careers/${saveId}/players/${localPlayer.id}/interact`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json.error || 'Interaction failed.');
      }
      if (json.player) {
        setLocalPlayer(json.player);
      }
      setInteractFeedback({
        type: 'ok',
        text: json.record?.playerResponse
          ? `${localPlayer.name}: "${json.record.playerResponse}"`
          : 'Conversation completed.',
      });
      onContractRenewed?.();
    } catch (err: any) {
      setInteractFeedback({ type: 'err', text: err.message || 'Interaction failed.' });
    } finally {
      setInteractSubmitting(null);
    }
  };

  const submitRenewalAction = async (
    action: 'PROPOSE' | 'ACCEPT_COUNTER' | 'WITHDRAW' | 'FINALIZE',
    proposalId?: string
  ) => {
    if (!saveId || !player || !renewalState) return;
    setRenewalSubmitting(true);
    setRenewalError(null);
    setRenewalSuccess(null);
    try {
      const res = await fetch(`/api/careers/${saveId}/players/${player.id}/contract/renew`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action,
          proposalId,
          weeklyWageEur: proposedWage,
          durationYears: proposedYears,
          squadRole: proposedRole,
          signingBonusEur: signingBonus,
          agentFeeEur: agentFee,
          expectedVersion: renewalState.version,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status === 409) {
          await loadRenewalState();
        }
        throw new Error(json.error || 'Contract renewal action failed.');
      }
      if (action === 'FINALIZE') {
        setRenewalSuccess(
          `Contract renewed: ${formatCurrencyEur(json.renewedContract?.weeklyWageEur ?? proposedWage)}/wk until ${json.renewedContract?.endDate}.`
        );
        setShowRenewalForm(false);
        onContractRenewed?.();
      } else if (json.proposal?.status === 'TERMS_AGREED') {
        setRenewalSuccess('Terms agreed by player! Click Finalize Agreement to commit.');
      } else if (json.proposal?.status === 'COUNTER_OFFER') {
        setRenewalSuccess(
          `Player countered at ${formatCurrencyEur(json.proposal.weeklyWageEur)}/wk.`
        );
      } else if (json.proposal?.status === 'REJECTED') {
        setRenewalError(json.proposal.rejectionReason || 'Player rejected the contract proposal.');
      }
      await loadRenewalState();
    } catch (err: any) {
      setRenewalError(err.message || 'Contract renewal failed.');
    } finally {
      setRenewalSubmitting(false);
    }
  };

  if (!player) return null;
  const displayPlayer = localPlayer ?? player;

  const renderAttributeBar = (name: string, value: number) => {
    let barColor = 'bg-slate-500';
    let textColor = 'text-slate-300';
    if (value >= 80) {
      barColor = 'bg-emerald-500';
      textColor = 'text-emerald-400 font-bold';
    } else if (value >= 70) {
      barColor = 'bg-cyan-500';
      textColor = 'text-cyan-400 font-semibold';
    } else if (value >= 60) {
      barColor = 'bg-blue-500';
      textColor = 'text-blue-300';
    } else if (value >= 50) {
      barColor = 'bg-amber-500';
      textColor = 'text-amber-300';
    } else {
      barColor = 'bg-rose-500';
      textColor = 'text-rose-400';
    }

    return (
      <div key={name} className="flex items-center justify-between text-xs py-1 px-1.5 rounded hover:bg-slate-800/40">
        <span className="text-slate-400 truncate mr-2">{name}</span>
        <div className="flex items-center gap-2">
          <div className="w-16 h-1.5 bg-slate-800 rounded-full overflow-hidden hidden sm:block">
            <div className={`h-full ${barColor}`} style={{ width: `${Math.min(100, value)}%` }} />
          </div>
          <span className={`w-6 text-right font-mono ${textColor}`}>{value}</span>
        </div>
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-150">
      <div className="relative w-full max-w-4xl max-h-[92vh] flex flex-col rounded-xl bg-card border border-border shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-start justify-between p-5 border-b border-border bg-slate-900/60">
          <div className="flex items-start gap-4">
            <div className="w-14 h-14 rounded-xl bg-slate-800 border border-slate-700/80 flex flex-col items-center justify-center text-slate-200">
              <span className="text-xs font-mono font-bold text-slate-400">{player.primaryPosition}</span>
              <span className="text-xl font-extrabold text-white">{player.overallRating}</span>
            </div>
            <div>
              <div className="flex items-center gap-2.5">
                <h2 className="text-xl sm:text-2xl font-bold text-white tracking-tight">{player.name}</h2>
                <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-emerald-950/80 text-emerald-400 border border-emerald-800/50">
                  POT {player.potentialRating}
                </span>
                <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-cyan-950/80 text-cyan-300 border border-cyan-800/50">
                  Morale {displayPlayer.morale ?? 70}
                </span>
                {player.loan?.status === 'LOANED_IN' && (
                  <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-indigo-950/80 text-indigo-300 border border-indigo-800/50">
                    Loaned In ({player.loan.parentClubName})
                  </span>
                )}
                {player.status.isInjured && (
                  <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-rose-950/80 text-rose-400 border border-rose-800/50 flex items-center gap-1">
                    <AlertTriangle className="w-3 h-3" /> Injured
                  </span>
                )}
                {player.status.isSuspended && (
                  <span
                    className="px-2 py-0.5 rounded text-[11px] font-semibold bg-amber-950/80 text-amber-400 border border-amber-800/50"
                    title={player.status.suspensionMatchesRemaining ? `${player.status.suspensionMatchesRemaining} match ban active` : 'Suspended'}
                  >
                    Suspended {player.status.suspensionMatchesRemaining ? `(${player.status.suspensionMatchesRemaining}m)` : ''}
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-400 mt-1">
                <span>{player.clubName}</span>
                {player.provenance?.affiliationProvenance === 'CUSTOM_DATAPACK' ? (
                  <span className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-amber-950/70 text-amber-300 border border-amber-800/50" title="Club affiliation supplied by custom datapack (not 2024/25 historical baseline)">
                    Custom Pack Affiliation ({player.provenance.datapackName || 'Custom Pack'})
                  </span>
                ) : (
                  <span className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-slate-800 text-slate-300 border border-slate-700">
                    Historical 2024 Squad
                  </span>
                )}
                <span>•</span>
                <span>{player.nationality}</span>
                <span>•</span>
                <span>{player.age !== null ? `${player.age} yrs` : 'Age Unknown'} {player.birthDate ? `(${player.birthDate})` : '(DOB Unknown)'}</span>
                {player.provenance?.bioStatus === 'VERIFIED_REAL_WORLD' ? (
                  <span className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-emerald-950/70 text-emerald-300 border border-emerald-800/50">
                    Verified Real-World Bio
                  </span>
                ) : (
                  <span className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-amber-950/70 text-amber-300 border border-amber-800/50">
                    Unverified Bio (DOB Missing)
                  </span>
                )}
                {player.status?.registrationCategory === 'AGE_VERIFICATION_REQUIRED' && (
                  <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-rose-950/80 text-rose-300 border border-rose-800/60 flex items-center gap-1">
                    <AlertTriangle className="w-3 h-3" /> Age Verification Required
                  </span>
                )}
                <span>•</span>
                <span>Market Value: <strong className="text-slate-200">{formatCurrencyEur(player.marketValueEur)}</strong> <span className="text-[10px] text-blue-400">(Engine Est.)</span></span>
                <span>•</span>
                <span>Wage: <strong className="text-slate-200">{formatCurrencyEur(player.contract.wageWeeklyEur)}/wk</strong> <span className="text-[10px] text-blue-400">(Engine Est.)</span></span>
              </div>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab navigation */}
        <div className="flex border-b border-border bg-slate-900/40 px-5 gap-2 overflow-x-auto">
          <button
            onClick={() => setActiveTab('attributes')}
            className={`py-2.5 px-3 text-xs font-semibold border-b-2 transition-colors flex items-center gap-1.5 ${
              activeTab === 'attributes'
                ? 'border-emerald-500 text-emerald-400'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Shield className="w-3.5 h-3.5" /> 1-100 Attributes
          </button>
          <button
            onClick={() => setActiveTab('contract')}
            className={`py-2.5 px-3 text-xs font-semibold border-b-2 transition-colors flex items-center gap-1.5 ${
              activeTab === 'contract'
                ? 'border-emerald-500 text-emerald-400'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Calendar className="w-3.5 h-3.5" /> Contract & Registration
          </button>
          <button
            onClick={() => setActiveTab('coach')}
            className={`py-2.5 px-3 text-xs font-semibold border-b-2 transition-colors flex items-center gap-1.5 ${
              activeTab === 'coach'
                ? 'border-emerald-500 text-emerald-400'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <HeartHandshake className="w-3.5 h-3.5" /> Coach Personality Report
          </button>
          <button
            onClick={() => setActiveTab('stats')}
            className={`py-2.5 px-3 text-xs font-semibold border-b-2 transition-colors flex items-center gap-1.5 ${
              activeTab === 'stats'
                ? 'border-emerald-500 text-emerald-400'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Activity className="w-3.5 h-3.5" /> Season Statistics
          </button>
        </div>

        {/* Body content */}
        <div className="p-5 overflow-y-auto flex-1 space-y-5">
          {activeTab === 'attributes' && (
            <div className="space-y-4">
              <div className="p-2.5 rounded-lg bg-blue-950/40 border border-blue-900/40 text-[11px] text-blue-300 flex items-center justify-between">
                <span><strong>Data Provenance:</strong> Player attributes & Overall Ratings are <em>Engine-Calculated Estimates</em> synthesized from performance metrics and positional models.</span>
                <span className="text-[10px] uppercase font-mono px-1.5 py-0.5 rounded bg-blue-900/60 text-blue-200 shrink-0 ml-2">Engine-Calculated</span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {/* Technical */}
                <div className="bg-slate-900/60 p-3.5 rounded-lg border border-border">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-emerald-400 mb-2 flex items-center gap-1.5">
                    <Star className="w-3.5 h-3.5" /> Technical
                  </h3>
                  <div className="space-y-0.5">
                    {Object.entries(player.attributes.technical).map(([name, val]) =>
                      renderAttributeBar(name, val)
                    )}
                  </div>
                </div>

                {/* Mental */}
                <div className="bg-slate-900/60 p-3.5 rounded-lg border border-border">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-cyan-400 mb-2 flex items-center gap-1.5">
                    <Award className="w-3.5 h-3.5" /> Mental
                  </h3>
                  <div className="space-y-0.5">
                    {Object.entries(player.attributes.mental).map(([name, val]) =>
                      renderAttributeBar(name, val)
                    )}
                  </div>
                </div>

                {/* Physical & Goalkeeping */}
                <div className="space-y-4">
                  <div className="bg-slate-900/60 p-3.5 rounded-lg border border-border">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-blue-400 mb-2 flex items-center gap-1.5">
                      <Activity className="w-3.5 h-3.5" /> Physical
                    </h3>
                    <div className="space-y-0.5">
                      {Object.entries(player.attributes.physical).map(([name, val]) =>
                        renderAttributeBar(name, val)
                      )}
                    </div>
                  </div>

                  <div className="bg-slate-900/60 p-3.5 rounded-lg border border-border">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-amber-400 mb-2 flex items-center gap-1.5">
                      <Shield className="w-3.5 h-3.5" /> Goalkeeping
                    </h3>
                    <div className="space-y-0.5">
                      {Object.entries(player.attributes.goalkeeping).map(([name, val]) =>
                        renderAttributeBar(name, val)
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'contract' && (
            <div className="space-y-4">
              <div className="p-2.5 rounded-lg bg-purple-950/40 border border-purple-900/40 text-[11px] text-purple-300 flex items-center justify-between">
                <span><strong>Data Provenance:</strong> Contract duration, squad roles, and expiry dates are <em>Simulation-Generated Values</em> initialized by ContractEngine.</span>
                <span className="text-[10px] uppercase font-mono px-1.5 py-0.5 rounded bg-purple-900/60 text-purple-200 shrink-0 ml-2">Simulation-Generated</span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="bg-slate-900/60 p-4 rounded-lg border border-border space-y-3">
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-emerald-400" /> Contract Details
                </h3>
                <div className="space-y-2 text-xs">
                  <div className="flex justify-between py-1 border-b border-border">
                    <span className="text-slate-400">Weekly Wage</span>
                    <span className="font-semibold text-white">
                      {formatCurrencyEur(player.contract.wageWeeklyEur)}
                      {player.contract.isEstimate && (
                        <span className="ml-1 text-[10px] text-amber-400">(Est.)</span>
                      )}
                    </span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-border">
                    <span className="text-slate-400">Contract End Date</span>
                    <span className="font-semibold text-white">{player.contract.endDate}</span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-border">
                    <span className="text-slate-400">Squad Role</span>
                    <span className="font-semibold text-white">{player.contract.squadRole}</span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-border">
                    <span className="text-slate-400">Status</span>
                    <span className="font-semibold text-emerald-400">{player.contract.status}</span>
                  </div>
                  {player.contract.releaseClauseEur && (
                    <div className="flex justify-between py-1 border-b border-border">
                      <span className="text-slate-400">Release Clause</span>
                      <span className="font-semibold text-white">{formatCurrencyEur(player.contract.releaseClauseEur)}</span>
                    </div>
                  )}
                </div>

                {/* S9.4.2 Contract Renewal Action & Negotiation Panel */}
                {saveId && (
                  <div className="pt-3 border-t border-border space-y-3">
                    {renewalLoading ? (
                      <div className="text-xs text-slate-400 flex items-center gap-2">
                        <Loader2 className="w-3.5 h-3.5 animate-spin" /> Loading contract terms...
                      </div>
                    ) : renewalState && !renewalState.canRenew ? (
                      <p className="text-[11px] text-amber-300">{renewalState.blockedReason}</p>
                    ) : renewalState ? (
                      <>
                        <div className="flex items-center justify-between text-[11px] text-slate-400">
                          <span>Wage Headroom: <strong className="text-emerald-400">{formatCurrencyEur(renewalState.finances.wageHeadroomEur)}/wk</strong></span>
                          {!showRenewalForm && !renewalState.activeProposal && (
                            <button
                              type="button"
                              onClick={() => setShowRenewalForm(true)}
                              className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs"
                            >
                              Renew Contract
                            </button>
                          )}
                        </div>

                        {renewalError && (
                          <div className="p-2.5 rounded bg-rose-950/50 border border-rose-800 text-[11px] text-rose-300">
                            {renewalError}
                          </div>
                        )}
                        {renewalSuccess && (
                          <div className="p-2.5 rounded bg-emerald-950/50 border border-emerald-800 text-[11px] text-emerald-300">
                            {renewalSuccess}
                          </div>
                        )}

                        {renewalState.activeProposal && (
                          <div className="p-3 rounded-lg bg-slate-950 border border-slate-800 space-y-2 text-xs">
                            <div className="flex items-center justify-between">
                              <span className="font-bold text-white">Active Negotiation</span>
                              <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-slate-800 text-amber-300">
                                {renewalState.activeProposal.status}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-300">
                              Wage: <strong>{formatCurrencyEur(renewalState.activeProposal.weeklyWageEur)}/wk</strong> • {renewalState.activeProposal.durationYears} yr(s) • {renewalState.activeProposal.squadRole}
                            </div>
                            <div className="flex flex-wrap gap-2 pt-1">
                              {renewalState.activeProposal.status === 'COUNTER_OFFER' && (
                                <button
                                  type="button"
                                  disabled={renewalSubmitting}
                                  onClick={() => submitRenewalAction('ACCEPT_COUNTER', renewalState.activeProposal!.id)}
                                  className="px-3 py-1.5 rounded bg-amber-600 hover:bg-amber-500 text-white text-[11px] font-bold"
                                >
                                  Accept Counter
                                </button>
                              )}
                              {renewalState.activeProposal.status === 'TERMS_AGREED' && (
                                <button
                                  type="button"
                                  disabled={renewalSubmitting}
                                  onClick={() => submitRenewalAction('FINALIZE', renewalState.activeProposal!.id)}
                                  className="px-3 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold"
                                >
                                  Finalize Agreement
                                </button>
                              )}
                              <button
                                type="button"
                                disabled={renewalSubmitting}
                                onClick={() => submitRenewalAction('WITHDRAW', renewalState.activeProposal!.id)}
                                className="px-3 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 text-[11px]"
                              >
                                Withdraw
                              </button>
                            </div>
                          </div>
                        )}

                        {showRenewalForm && (
                          <div className="p-3 rounded-lg bg-slate-950 border border-slate-800 space-y-2.5 text-xs">
                            <div className="grid grid-cols-2 gap-2">
                              <div>
                                <label className="text-[10px] text-slate-400 block mb-1">Weekly Wage (€)</label>
                                <input
                                  type="number"
                                  min={500}
                                  step={500}
                                  value={proposedWage}
                                  onChange={(e) => setProposedWage(Number(e.target.value))}
                                  className="w-full px-2.5 py-1.5 rounded bg-slate-900 border border-slate-700 text-white font-mono text-xs"
                                />
                              </div>
                              <div>
                                <label className="text-[10px] text-slate-400 block mb-1">Duration (Years)</label>
                                <select
                                  value={proposedYears}
                                  onChange={(e) => setProposedYears(Number(e.target.value))}
                                  className="w-full px-2.5 py-1.5 rounded bg-slate-900 border border-slate-700 text-white text-xs"
                                >
                                  {[1, 2, 3, 4, 5].map((y) => (
                                    <option key={y} value={y}>{y} yr(s)</option>
                                  ))}
                                </select>
                              </div>
                              <div>
                                <label className="text-[10px] text-slate-400 block mb-1">Squad Role</label>
                                <select
                                  value={proposedRole}
                                  onChange={(e) => setProposedRole(e.target.value as any)}
                                  className="w-full px-2.5 py-1.5 rounded bg-slate-900 border border-slate-700 text-white text-xs"
                                >
                                  <option value="KEY_PLAYER">KEY_PLAYER</option>
                                  <option value="FIRST_TEAM">FIRST_TEAM</option>
                                  <option value="ROTATION">ROTATION</option>
                                  <option value="BACKUP">BACKUP</option>
                                  <option value="YOUTH_PROSPECT">YOUTH_PROSPECT</option>
                                </select>
                              </div>
                              <div>
                                <label className="text-[10px] text-slate-400 block mb-1">Signing Bonus (€)</label>
                                <input
                                  type="number"
                                  min={0}
                                  step={5000}
                                  value={signingBonus}
                                  onChange={(e) => setSigningBonus(Number(e.target.value))}
                                  className="w-full px-2.5 py-1.5 rounded bg-slate-900 border border-slate-700 text-white font-mono text-xs"
                                />
                              </div>
                            </div>
                            <div className="flex items-center justify-between pt-1">
                              <span className="text-[11px] text-slate-400">
                                Annual Wage: <strong className="text-white">{formatCurrencyEur(proposedWage * 52)}</strong>
                              </span>
                              <div className="flex gap-2">
                                <button
                                  type="button"
                                  onClick={() => setShowRenewalForm(false)}
                                  className="px-3 py-1.5 rounded bg-slate-800 text-slate-300 text-[11px]"
                                >
                                  Cancel
                                </button>
                                <button
                                  type="button"
                                  disabled={renewalSubmitting}
                                  onClick={() => submitRenewalAction('PROPOSE')}
                                  className="px-3 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[11px]"
                                >
                                  {renewalSubmitting ? 'Submitting...' : 'Submit Proposal'}
                                </button>
                              </div>
                            </div>
                          </div>
                        )}
                      </>
                    ) : null}
                  </div>
                )}
              </div>

              <div className="bg-slate-900/60 p-4 rounded-lg border border-border space-y-3">
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <UserCheck className="w-4 h-4 text-cyan-400" /> Competition Registration
                </h3>
                <div className="space-y-2 text-xs">
                  <div className="flex justify-between py-1 border-b border-border">
                    <span className="text-slate-400">Registration Status</span>
                    <span className={`font-semibold ${player.status.isRegistered ? 'text-emerald-400' : 'text-rose-400'}`}>
                      {player.status.isRegistered ? 'Registered (Eligible)' : 'Unregistered (Ineligible)'}
                    </span>
                  </div>
                  {player.status.registrationReason && (
                    <div className="p-2.5 rounded bg-slate-800/80 text-[11px] text-slate-300">
                      {player.status.registrationReason}
                    </div>
                  )}
                  <div className="flex justify-between py-1 border-b border-border">
                    <span className="text-slate-400">Yellow Cards Accumulated</span>
                    <span className="font-mono text-white">{player.status.yellowCardCount}</span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-border">
                    <span className="text-slate-400">Red Cards</span>
                    <span className="font-mono text-white">{player.status.redCardCount}</span>
                  </div>
                </div>
              </div>
              </div>
            </div>
          )}

          {activeTab === 'coach' && (
            <div className="space-y-4">
              <div className="p-2.5 rounded-lg bg-amber-950/40 border border-amber-900/40 text-[11px] text-amber-300 flex items-center justify-between">
                <span><strong>Data Provenance:</strong> Psychological indicators and personality traits are <em>Simulation-Generated Values</em> reflecting internal gameplay attributes.</span>
                <span className="text-[10px] uppercase font-mono px-1.5 py-0.5 rounded bg-amber-900/60 text-amber-200 shrink-0 ml-2">Simulation-Generated</span>
              </div>

              {player.personalitySummary && (
                <div className="bg-slate-900/60 p-5 rounded-lg border border-border space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold text-white">Personality Profile</h3>
                      <p className="text-xs text-slate-400 mt-0.5">{player.personalitySummary.summary}</p>
                    </div>
                    <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-indigo-950/70 text-indigo-300 border border-indigo-700/50">
                      {player.personalitySummary.classificationLabel}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div className="p-3 rounded-lg bg-slate-800/50 border border-slate-700/40">
                      <span className="text-slate-400 block text-[11px]">Leadership Characteristic</span>
                      <span className="text-slate-100 font-semibold mt-0.5 block">{player.personalitySummary.leadershipTrait}</span>
                    </div>
                    <div className="p-3 rounded-lg bg-slate-800/50 border border-slate-700/40">
                      <span className="text-slate-400 block text-[11px]">Professional Attitude</span>
                      <span className="text-slate-100 font-semibold mt-0.5 block">{player.personalitySummary.professionalAttitude}</span>
                    </div>
                  </div>

                  {player.personalitySummary.knownTraits.length > 0 && (
                    <div>
                      <span className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold block mb-1.5">Known Traits</span>
                      <div className="flex flex-wrap gap-1.5">
                        {player.personalitySummary.knownTraits.map((trait) => (
                          <span key={trait} className="text-xs px-2 py-0.5 rounded bg-slate-800 text-slate-200 border border-slate-700">
                            {trait}
                          </span>
                        ))}
                        {player.personalitySummary.unknownTraitsCount > 0 && (
                          <span className="text-xs px-2 py-0.5 rounded bg-slate-800/40 text-slate-400 border border-slate-700/40">
                            +{player.personalitySummary.unknownTraitsCount} unknown
                          </span>
                        )}
                      </div>
                    </div>
                  )}

                  {player.personalitySummary.behavioralTendencies.length > 0 && (
                    <div>
                      <span className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold block mb-1.5">Behavioral Tendencies</span>
                      <ul className="space-y-1 text-xs text-slate-300 list-disc list-inside">
                        {player.personalitySummary.behavioralTendencies.map((t) => (
                          <li key={t}>{t}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {player.personalitySummary.managerObservations.length > 0 && (
                    <div className="p-3 rounded-lg bg-slate-800/40 border border-slate-700/40">
                      <span className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold block mb-1">Manager Observations</span>
                      <ul className="space-y-1 text-xs text-slate-300">
                        {player.personalitySummary.managerObservations.map((obs) => (
                          <li key={obs}>• {obs}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}

              {displayPlayer.happinessSummary && (
                <div className="bg-slate-900/60 p-5 rounded-lg border border-border space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold text-white">Morale &amp; Happiness</h3>
                      <p className="text-xs text-slate-400 mt-0.5">
                        Short-term form mood vs. long-term squad satisfaction.
                      </p>
                    </div>
                    <div className="flex items-center gap-2 text-xs">
                      <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-200 border border-slate-700">
                        Morale: <strong className="text-emerald-400">{displayPlayer.happinessSummary.moraleLabel} ({displayPlayer.happinessSummary.shortTermMorale})</strong>
                      </span>
                      <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-200 border border-slate-700">
                        Happiness: <strong className="text-cyan-400">{displayPlayer.happinessSummary.happinessLabel} ({displayPlayer.happinessSummary.longTermHappiness})</strong>
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs">
                    {[
                      { label: 'Playing Time', val: displayPlayer.happinessSummary.dimensions.playingTimeSatisfaction },
                      { label: 'Contract', val: displayPlayer.happinessSummary.dimensions.contractSatisfaction },
                      { label: 'Manager Rel.', val: displayPlayer.happinessSummary.dimensions.managerRelationship },
                      { label: 'Club', val: displayPlayer.happinessSummary.dimensions.clubSatisfaction },
                      { label: 'Dressing Room', val: displayPlayer.happinessSummary.dimensions.dressingRoomSatisfaction },
                    ].map((d) => (
                      <div key={d.label} className="p-2.5 rounded bg-slate-800/50 border border-slate-700/40 text-center">
                        <span className="text-[10px] text-slate-400 block">{d.label}</span>
                        <span className={`font-mono font-bold text-sm ${d.val >= 65 ? 'text-emerald-400' : d.val >= 45 ? 'text-amber-400' : 'text-rose-400'}`}>
                          {d.val}
                        </span>
                      </div>
                    ))}
                  </div>

                  {displayPlayer.happinessSummary.activeConcerns.length > 0 && (
                    <div className="p-3 rounded-lg bg-rose-950/30 border border-rose-800/40 text-xs text-rose-200">
                      <span className="font-semibold block mb-1">Active Concerns</span>
                      <ul className="list-disc list-inside space-y-0.5">
                        {displayPlayer.happinessSummary.activeConcerns.map((c) => (
                          <li key={c}>{c}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {displayPlayer.happinessSummary.mainReasons.length > 0 && (
                    <div className="space-y-1.5">
                      <span className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold block">Recent Morale Factors</span>
                      <div className="space-y-1">
                        {displayPlayer.happinessSummary.mainReasons.map((r, idx) => (
                          <div key={`${r.date}_${idx}`} className="flex items-center justify-between text-xs px-2.5 py-1.5 rounded bg-slate-800/40">
                            <span className="text-slate-300">{r.label}</span>
                            <span className={`font-mono font-semibold ${r.delta >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                              {r.delta >= 0 ? `+${r.delta}` : r.delta} ({r.date})
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {player.playingTime && (
                <div className="bg-slate-900/60 p-5 rounded-lg border border-border space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-sm font-bold text-white">Playing Time &amp; Promises</h3>
                      <p className="text-xs text-slate-400 mt-0.5">
                        Season {player.playingTime.season} involvement and active commitments.
                      </p>
                    </div>
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-slate-800 text-cyan-300 border border-slate-700">
                      {player.playingTime.extendedRole.replace(/_/g, ' ')}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                    <div className="p-2.5 rounded bg-slate-800/50 text-center">
                      <span className="text-[10px] text-slate-400 block">Starts</span>
                      <span className="font-mono font-bold text-white">{player.playingTime.starts}</span>
                    </div>
                    <div className="p-2.5 rounded bg-slate-800/50 text-center">
                      <span className="text-[10px] text-slate-400 block">Sub Apps</span>
                      <span className="font-mono font-bold text-white">{player.playingTime.subAppearances}</span>
                    </div>
                    <div className="p-2.5 rounded bg-slate-800/50 text-center">
                      <span className="text-[10px] text-slate-400 block">Minutes</span>
                      <span className="font-mono font-bold text-emerald-400">{player.playingTime.minutesPlayed}</span>
                    </div>
                    <div className="p-2.5 rounded bg-slate-800/50 text-center">
                      <span className="text-[10px] text-slate-400 block">Eligible / Unavail</span>
                      <span className="font-mono font-bold text-slate-300">
                        {player.playingTime.eligibleFixtures} / {player.playingTime.unavailableFixtures}
                      </span>
                    </div>
                  </div>
                  {displayPlayer.activePromises && displayPlayer.activePromises.length > 0 && (
                    <div className="space-y-1.5 pt-1">
                      <span className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold block">Promises</span>
                      {displayPlayer.activePromises.map((pr) => (
                        <div key={pr.id} className="flex items-center justify-between text-xs p-2.5 rounded bg-slate-800/40 border border-slate-700/40">
                          <div>
                            <span className="text-slate-200 font-medium block">{pr.title}</span>
                            <span className="text-[10px] text-slate-400">Deadline: {pr.deadlineDate}</span>
                          </div>
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                            pr.status === 'FULFILLED' ? 'bg-emerald-950 text-emerald-400' :
                            pr.status === 'BROKEN' ? 'bg-rose-950 text-rose-400' :
                            pr.status === 'ACTIVE' ? 'bg-amber-950 text-amber-300' :
                            'bg-slate-800 text-slate-400'
                          }`}>
                            {pr.status}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  {saveId && (
                    <div className="pt-2 border-t border-slate-800 space-y-2">
                      <span className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold block">Make Manager Promise</span>
                      {promiseFeedback && (
                        <div className={`p-2 rounded text-xs ${promiseFeedback.type === 'ok' ? 'bg-emerald-950/40 text-emerald-300' : 'bg-rose-950/40 text-rose-300'}`}>
                          {promiseFeedback.text}
                        </div>
                      )}
                      <div className="flex flex-col sm:flex-row gap-2">
                        <select
                          aria-label="Promise type"
                          value={promiseType}
                          onChange={(e) => setPromiseType(e.target.value as any)}
                          className="flex-1 px-2.5 py-1.5 rounded bg-slate-800 border border-slate-700 text-xs text-slate-200"
                        >
                          <option value="PLAYING_TIME">Regular Playing Time (3+ starts)</option>
                          <option value="CONTRACT_REVIEW">Improved Contract Review</option>
                          <option value="LOAN_OPPORTUNITY">Arrange Loan Opportunity</option>
                          <option value="TRANSFER_CONSIDERATION">Transfer Consideration</option>
                          <option value="SQUAD_ROLE_ADJUSTMENT">Adjust Squad Role</option>
                        </select>
                        <button
                          onClick={handleCreatePromise}
                          disabled={promiseSubmitting}
                          className="px-3 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-bold"
                        >
                          {promiseSubmitting ? 'Saving...' : 'Make Promise'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {displayPlayer.relationship && (
                <div className="bg-slate-900/60 p-5 rounded-lg border border-border space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold text-white">Manager Relationship &amp; Interactions</h3>
                      <p className="text-xs text-slate-400 mt-0.5">
                        Direct conversations with {displayPlayer.name}. Cooldowns apply per topic.
                      </p>
                    </div>
                    <div className="flex items-center gap-2 text-xs">
                      <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300">Trust: <strong className="text-emerald-400">{displayPlayer.relationship.trust}</strong></span>
                      <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300">Respect: <strong className="text-cyan-400">{displayPlayer.relationship.respect}</strong></span>
                      <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300">Confidence: <strong className="text-indigo-400">{displayPlayer.relationship.confidence}</strong></span>
                    </div>
                  </div>

                  {interactFeedback && (
                    <div className={`p-3 rounded-lg text-xs border ${
                      interactFeedback.type === 'ok'
                        ? 'bg-emerald-950/40 border-emerald-800/50 text-emerald-200'
                        : 'bg-rose-950/40 border-rose-800/50 text-rose-200'
                    }`}>
                      {interactFeedback.text}
                    </div>
                  )}

                  {saveId && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {displayPlayer.relationship.availableInteractions.map((opt) => {
                        const isConfirming = confirmType === opt.type;
                        const disabled = Boolean(opt.onCooldownUntil) || interactSubmitting !== null;
                        return (
                          <button
                            key={opt.type}
                            disabled={disabled}
                            onClick={() => handleInteract(opt.type, opt.requiresConfirmation)}
                            className={`text-left p-3 rounded-lg border transition-colors ${
                              disabled
                                ? 'bg-slate-800/30 border-slate-800 text-slate-500 cursor-not-allowed'
                                : isConfirming
                                  ? 'bg-amber-950/50 border-amber-600 text-amber-200'
                                  : 'bg-slate-800/60 hover:bg-slate-800 border-slate-700 text-slate-200'
                            }`}
                          >
                            <div className="flex items-center justify-between text-xs font-semibold">
                              <span>{isConfirming ? `Confirm: ${opt.label}?` : opt.label}</span>
                              {opt.onCooldownUntil && (
                                <span className="text-[10px] font-mono text-slate-500">Until {opt.onCooldownUntil}</span>
                              )}
                            </div>
                            <span className="text-[11px] text-slate-400 block mt-0.5">{opt.description}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {displayPlayer.relationship.recentInteractions.length > 0 && (
                    <div className="space-y-1.5 pt-1">
                      <span className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold block">Recent Conversations</span>
                      <div className="space-y-1.5 max-h-40 overflow-y-auto">
                        {displayPlayer.relationship.recentInteractions.map((ri) => (
                          <div key={ri.id} className="p-2.5 rounded bg-slate-800/40 border border-slate-700/40 text-xs">
                            <div className="flex items-center justify-between text-[11px] text-slate-400">
                              <span>{ri.type.replace(/_/g, ' ')} • <strong className="text-slate-200">{ri.outcome}</strong></span>
                              <span>{ri.date}</span>
                            </div>
                            <p className="text-slate-300 mt-0.5 italic">&ldquo;{ri.playerResponse}&rdquo;</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
              <div className="bg-slate-900/60 p-5 rounded-lg border border-border space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-white">Coach Assessment & Hidden Traits</h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Internal coaching staff evaluation regarding mental fortitude, consistency, and professional habits.
                  </p>
                </div>
                <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700">
                  Staff Confidential
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                {Object.entries(player.attributes.coachAssessment).map(([name, val]) => (
                  <div key={name} className="p-3 rounded-lg bg-slate-800/50 border border-slate-700/40 flex items-center justify-between">
                    <div>
                      <span className="text-xs font-semibold text-slate-200 block">{name}</span>
                      <span className="text-[11px] text-slate-400">
                        {val >= 75 ? 'Excellent / Very High' : val >= 60 ? 'Reliable / Good' : val >= 45 ? 'Average' : 'Area of Concern'}
                      </span>
                    </div>
                    <span className={`text-sm font-mono font-bold ${val >= 75 ? 'text-emerald-400' : val >= 60 ? 'text-cyan-400' : 'text-amber-400'}`}>
                      {val}/100
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'stats' && (
          <div className="space-y-4">
            <div className="p-2.5 rounded-lg bg-emerald-950/40 border border-emerald-900/40 text-[11px] text-emerald-300 flex items-center justify-between">
              <span><strong>Data Provenance:</strong> Season match appearances and goals reflect <em>Simulation-Recorded Results</em> compiled from simulated match events.</span>
              <span className="text-[10px] uppercase font-mono px-1.5 py-0.5 rounded bg-emerald-900/60 text-emerald-200 shrink-0 ml-2">Simulation-Recorded</span>
            </div>
            <div className="bg-slate-900/60 p-5 rounded-lg border border-border text-center py-8">
              {player.historicalStats.hasHistoricalRecords ? (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-center">
                  <div className="p-3 bg-slate-800 rounded-lg">
                    <div className="text-2xl font-bold text-white">{player.historicalStats.appearances}</div>
                    <div className="text-xs text-slate-400">Appearances</div>
                  </div>
                  <div className="p-3 bg-slate-800 rounded-lg">
                    <div className="text-2xl font-bold text-emerald-400">{player.historicalStats.goals}</div>
                    <div className="text-xs text-slate-400">Goals</div>
                  </div>
                  <div className="p-3 bg-slate-800 rounded-lg">
                    <div className="text-2xl font-bold text-cyan-400">{player.historicalStats.assists}</div>
                    <div className="text-xs text-slate-400">Assists</div>
                  </div>
                  <div className="p-3 bg-slate-800 rounded-lg">
                    <div className="text-2xl font-bold text-white">
                      {player.historicalStats.averageRating ? player.historicalStats.averageRating.toFixed(2) : '-'}
                    </div>
                    <div className="text-xs text-slate-400">Avg Rating</div>
                  </div>
                </div>
              ) : (
                <div className="max-w-md mx-auto space-y-2">
                  <Activity className="w-10 h-10 text-slate-600 mx-auto" />
                  <h4 className="text-sm font-semibold text-slate-300">No Matchday Statistics Recorded Yet</h4>
                  <p className="text-xs text-slate-500">
                    This player has not logged verified match appearances in completed fixtures for the active season. Live statistics will accumulate dynamically as matches are simulated.
                  </p>
                </div>
              )}
            </div>
          </div>
        )}
        </div>
      </div>
    </div>
  );
}
