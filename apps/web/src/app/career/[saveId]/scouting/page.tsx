'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Navbar } from '@/components/layout/Navbar';
import {
  Search,
  Filter,
  Star,
  Users,
  Compass,
  FileText,
  DollarSign,
  Shield,
  Eye,
  CheckCircle2,
  Clock,
  X,
  ArrowUpDown,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import { MaskedPlayerProfile, Position, ShortlistPriority, Scout, ScoutingAssignment } from '@fbm/engine';
import { ShortlistPlayerDto, ScoutNetworkDto } from '@/server/services/scouting.service';

const POSITIONS = ['ALL', 'GK', 'CB', 'LB', 'RB', 'DM', 'CM', 'AM', 'LW', 'RW', 'ST'];

export default function ScoutingPage() {
  const params = useParams();
  const router = useRouter();
  const saveId = params.saveId as string;

  // Active Main Tab
  const [activeTab, setActiveTab] = useState<'search' | 'shortlist' | 'network'>('search');

  // Navbar context
  const [navbarData, setNavbarData] = useState<{
    manager?: any;
    club?: any;
    calendar?: any;
  }>({});

  // Search state
  const [query, setQuery] = useState('');
  const [position, setPosition] = useState<string>('ALL');
  const [scoutingStatus, setScoutingStatus] = useState<'ALL' | 'SCOUTED' | 'UNSCOUTED' | 'SHORTLISTED'>('ALL');
  const [sortField, setSortField] = useState<'value' | 'wage' | 'age' | 'name' | 'ratingRange'>('value');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [players, setPlayers] = useState<(MaskedPlayerProfile & { isShortlisted: boolean; activeAssignmentId?: string | null })[]>([]);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  // Shortlist state
  const [shortlist, setShortlist] = useState<ShortlistPlayerDto[]>([]);
  const [loadingShortlist, setLoadingShortlist] = useState(false);

  // Scout network state
  const [network, setNetwork] = useState<ScoutNetworkDto | null>(null);
  const [loadingNetwork, setLoadingNetwork] = useState(false);

  // Selected player for detail modal
  const [selectedPlayer, setSelectedPlayer] = useState<MaskedPlayerProfile | null>(null);
  const [loadingPlayerDetail, setLoadingPlayerDetail] = useState(false);

  // Modals
  const [assignModalPlayer, setAssignModalPlayer] = useState<MaskedPlayerProfile | null>(null);
  const [selectedScoutId, setSelectedScoutId] = useState<string>('');
  const [assignDuration, setAssignDuration] = useState<number>(14);
  const [assignSubmitting, setAssignSubmitting] = useState(false);

  // Offer modal
  const [offerModalPlayer, setOfferModalPlayer] = useState<MaskedPlayerProfile | null>(null);
  const [offerType, setOfferType] = useState<'PERMANENT' | 'LOAN'>('PERMANENT');
  const [offeredFee, setOfferedFee] = useState<number>(0);
  const [loanDurationMonths, setLoanDurationMonths] = useState<number>(12);
  const [loanFeeEur, setLoanFeeEur] = useState<number>(0);
  const [loanWageContributionPct, setLoanWageContributionPct] = useState<number>(100);
  const [buyOptionEur, setBuyOptionEur] = useState<number>(0);
  const [offerSubmitting, setOfferSubmitting] = useState(false);
  const [offerResult, setOfferResult] = useState<any>(null);

  // Fetch Navbar & Metadata
  const fetchMetadata = async () => {
    try {
      const res = await fetch(`/api/careers/${saveId}/dashboard`);
      if (res.ok) {
        const data = await res.json();
        setNavbarData({
          manager: data.manager,
          club: data.club,
          calendar: data.calendar,
        });
      }
    } catch (e) {
      console.error('Failed to load career metadata', e);
    }
  };

  // Fetch Player Search Results
  const fetchPlayers = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (query.trim()) params.set('query', query.trim());
      if (position !== 'ALL') params.set('position', position);
      if (scoutingStatus !== 'ALL') params.set('scoutingStatus', scoutingStatus);
      params.set('sortField', sortField);
      params.set('sortOrder', sortOrder);
      params.set('page', String(page));
      params.set('pageSize', '25');

      const res = await fetch(`/api/careers/${saveId}/scouting?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setPlayers(data.players || []);
        setTotalPages(data.totalPages || 1);
        setTotalCount(data.totalCount || 0);
      }
    } catch (e) {
      console.error('Failed to fetch scouting players', e);
    } finally {
      setLoading(false);
    }
  }, [saveId, query, position, scoutingStatus, sortField, sortOrder, page]);

  // Fetch Shortlist
  const fetchShortlist = useCallback(async () => {
    setLoadingShortlist(true);
    try {
      const res = await fetch(`/api/careers/${saveId}/scouting/shortlist`);
      if (res.ok) {
        const data = await res.json();
        setShortlist(data || []);
      }
    } catch (e) {
      console.error('Failed to fetch shortlist', e);
    } finally {
      setLoadingShortlist(false);
    }
  }, [saveId]);

  // Fetch Scout Network
  const fetchNetwork = useCallback(async () => {
    setLoadingNetwork(true);
    try {
      const res = await fetch(`/api/careers/${saveId}/scouting/network`);
      if (res.ok) {
        const data = await res.json();
        setNetwork(data);
      }
    } catch (e) {
      console.error('Failed to fetch scout network', e);
    } finally {
      setLoadingNetwork(false);
    }
  }, [saveId]);

  useEffect(() => {
    if (saveId) {
      fetchMetadata();
      fetchPlayers();
      fetchShortlist();
      fetchNetwork();
    }
  }, [saveId]);

  useEffect(() => {
    if (activeTab === 'search') fetchPlayers();
    if (activeTab === 'shortlist') fetchShortlist();
    if (activeTab === 'network') fetchNetwork();
  }, [activeTab, fetchPlayers, fetchShortlist, fetchNetwork]);

  // Shortlist Toggle
  const handleToggleShortlist = async (player: MaskedPlayerProfile, isCurrentlyShortlisted: boolean) => {
    try {
      if (isCurrentlyShortlisted) {
        await fetch(`/api/careers/${saveId}/scouting/shortlist?playerId=${player.id}`, {
          method: 'DELETE',
        });
      } else {
        await fetch(`/api/careers/${saveId}/scouting/shortlist`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ playerId: player.id, priority: 'MEDIUM' }),
        });
      }
      fetchShortlist();
      // Update in-place in players list
      setPlayers(prev =>
        prev.map(p => (p.id === player.id ? { ...p, isShortlisted: !isCurrentlyShortlisted } : p))
      );
    } catch (e) {
      console.error('Shortlist toggle failed', e);
    }
  };

  // Open Player Detail Modal
  const handleOpenDetail = async (playerId: string) => {
    setLoadingPlayerDetail(true);
    try {
      const res = await fetch(`/api/careers/${saveId}/scouting/players/${playerId}`);
      if (res.ok) {
        const data = await res.json();
        setSelectedPlayer(data);
      }
    } catch (e) {
      console.error('Failed to fetch player details', e);
    } finally {
      setLoadingPlayerDetail(false);
    }
  };

  // Assign Scout
  const handleAssignScout = async () => {
    if (!assignModalPlayer || !selectedScoutId) return;
    setAssignSubmitting(true);
    try {
      const res = await fetch(`/api/careers/${saveId}/scouting/assign`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          scoutId: selectedScoutId,
          targetPlayerId: assignModalPlayer.id,
          durationDays: assignDuration,
        }),
      });
      if (res.ok) {
        setAssignModalPlayer(null);
        fetchPlayers();
        fetchNetwork();
      }
    } catch (e) {
      console.error('Assign scout failed', e);
    } finally {
      setAssignSubmitting(false);
    }
  };

  // Cancel Assignment
  const handleCancelAssignment = async (assignmentId: string) => {
    try {
      await fetch(`/api/careers/${saveId}/scouting/assign?assignmentId=${assignmentId}`, {
        method: 'DELETE',
      });
      fetchNetwork();
      fetchPlayers();
    } catch (e) {
      console.error('Cancel assignment failed', e);
    }
  };

  // Make Transfer / Loan Offer
  const handleSubmitOffer = async () => {
    if (!offerModalPlayer) return;
    if (offerType === 'PERMANENT' && offeredFee <= 0) return;
    setOfferSubmitting(true);
    setOfferResult(null);
    try {
      const payload =
        offerType === 'LOAN'
          ? {
              playerId: offerModalPlayer.id,
              type: 'LOAN',
              offeredFeeEur: loanFeeEur,
              loanDurationMonths,
              loanFeeEur,
              loanWageContributionPct,
              buyOptionEur: buyOptionEur > 0 ? buyOptionEur : undefined,
            }
          : {
              playerId: offerModalPlayer.id,
              type: 'PERMANENT',
              offeredFeeEur: offeredFee,
            };
      const res = await fetch(`/api/careers/${saveId}/transfers/offers`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setOfferResult({ error: data.error || 'Failed to submit offer' });
      } else {
        setOfferResult(data);
      }
    } catch (e: any) {
      setOfferResult({ error: e.message || 'Network error submitting offer' });
    } finally {
      setOfferSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#07090e] text-slate-100 flex flex-col font-sans">
      <Navbar
        manager={navbarData.manager}
        club={navbarData.club}
        calendar={navbarData.calendar}
        saveId={saveId}
      />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        {/* Top Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-5">
          <div>
            <div className="flex items-center gap-2">
              <span className="p-2 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-400">
                <Compass className="w-5 h-5" />
              </span>
              <h1 className="text-2xl font-black tracking-tight text-white">Scouting & Recruitment</h1>
            </div>
            <p className="text-xs text-slate-400 mt-1">
              Browse players and assign scouts to uncover full ratings, potential, and attributes.
            </p>
          </div>

          {/* Quick Metrics */}
          <div className="flex items-center gap-3">
            <div className="px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-center">
              <div className="text-[10px] uppercase font-mono text-slate-400">Shortlisted</div>
              <div className="text-base font-bold text-amber-400">{shortlist.length}</div>
            </div>
            <div className="px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-center">
              <div className="text-[10px] uppercase font-mono text-slate-400">Active Scouts</div>
              <div className="text-base font-bold text-emerald-400">
                {network?.activeAssignments.length || 0} / {network?.scouts.length || 0}
              </div>
            </div>
            <button
              onClick={() => router.push(`/career/${saveId}/transfers`)}
              className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs tracking-wider uppercase transition-colors shadow-lg shadow-emerald-900/30 flex items-center gap-1.5"
            >
              <DollarSign className="w-4 h-4" /> Transfer Hub
            </button>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="flex border-b border-slate-800 gap-6 overflow-x-auto whitespace-nowrap">
          <button
            onClick={() => setActiveTab('search')}
            className={`pb-3 text-sm font-semibold border-b-2 transition-colors flex items-center gap-2 ${
              activeTab === 'search'
                ? 'border-emerald-500 text-emerald-400'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Search className="w-4 h-4" /> Player Database ({totalCount.toLocaleString()})
          </button>
          <button
            onClick={() => setActiveTab('shortlist')}
            className={`pb-3 text-sm font-semibold border-b-2 transition-colors flex items-center gap-2 ${
              activeTab === 'shortlist'
                ? 'border-amber-500 text-amber-400'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Star className="w-4 h-4" /> Shortlist ({shortlist.length})
          </button>
          <button
            onClick={() => setActiveTab('network')}
            className={`pb-3 text-sm font-semibold border-b-2 transition-colors flex items-center gap-2 ${
              activeTab === 'network'
                ? 'border-cyan-500 text-cyan-400'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Users className="w-4 h-4" /> Scouting Staff ({network?.scouts.length || 0})
          </button>
        </div>

        {/* ========================================================================= */}
        {/* TAB 1: PLAYER DATABASE */}
        {/* ========================================================================= */}
        {activeTab === 'search' && (
          <div className="space-y-4">
            {/* Filter Bar */}
            <div className="p-4 rounded-xl bg-slate-900/80 border border-slate-800 grid grid-cols-1 md:grid-cols-4 gap-3">
              {/* Search input */}
              <div className="relative">
                <Search className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search player name..."
                  value={query}
                  onChange={e => {
                    setQuery(e.target.value);
                    setPage(1);
                  }}
                  className="w-full pl-9 pr-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                />
              </div>

              {/* Position Filter */}
              <div>
                <select
                  value={position}
                  onChange={e => {
                    setPosition(e.target.value);
                    setPage(1);
                  }}
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-xs text-slate-200 focus:outline-none focus:border-emerald-500"
                >
                  <option value="ALL">All Positions</option>
                  {POSITIONS.filter(p => p !== 'ALL').map(p => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>

              {/* Scouting Status */}
              <div>
                <select
                  value={scoutingStatus}
                  onChange={e => {
                    setScoutingStatus(e.target.value as any);
                    setPage(1);
                  }}
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-xs text-slate-200 focus:outline-none focus:border-emerald-500"
                >
                  <option value="ALL">All Scouting Statuses</option>
                  <option value="SCOUTED">Scouted (50%+ Knowledge)</option>
                  <option value="UNSCOUTED">Unscouted (Fog of War)</option>
                  <option value="SHORTLISTED">Shortlisted Only</option>
                </select>
              </div>

              {/* Sort By */}
              <div className="flex gap-2">
                <select
                  value={sortField}
                  onChange={e => setSortField(e.target.value as any)}
                  className="flex-1 px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-xs text-slate-200 focus:outline-none focus:border-emerald-500"
                >
                  <option value="value">Sort: Market Value</option>
                  <option value="wage">Sort: Weekly Wage</option>
                  <option value="age">Sort: Age</option>
                  <option value="name">Sort: Player Name</option>
                  <option value="ratingRange">Sort: Rating Range</option>
                </select>
                <button
                  onClick={() => setSortOrder(prev => (prev === 'asc' ? 'desc' : 'asc'))}
                  className="px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-xs text-slate-300 hover:text-white"
                  title="Toggle Asc/Desc"
                >
                  <ArrowUpDown className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Players Table */}
            <div className="rounded-xl border border-slate-800 bg-slate-900/60 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-800 bg-slate-950/70 text-slate-400 font-mono text-[10px] uppercase">
                      <th className="py-3 px-4">Player / Club</th>
                      <th className="py-3 px-3">Pos</th>
                      <th className="py-3 px-3">Age</th>
                      <th className="py-3 px-3">Nat</th>
                      <th className="py-3 px-3">Scouting Visibility</th>
                      <th className="py-3 px-3">OVR Rating</th>
                      <th className="py-3 px-3">Est. Value</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60">
                    {loading ? (
                      <tr>
                        <td colSpan={8} className="py-12 text-center text-slate-500">
                          <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-emerald-500" />
                          Searching player database...
                        </td>
                      </tr>
                    ) : players.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="py-12 text-center text-slate-500">
                          No players matching your filter criteria.
                        </td>
                      </tr>
                    ) : (
                      players.map(p => {
                        const isOwn = p.isOwnPlayer;
                        const isFully = p.isFullyScouted;
                        const ovrBadge = isFully
                          ? `${p.overallRating}`
                          : `${p.overallRatingRange.min}–${p.overallRatingRange.max}`;
                        const valueText = `€${(p.estimatedMarketValueRangeEur.min / 1_000_000).toFixed(1)}M – €${(
                          p.estimatedMarketValueRangeEur.max / 1_000_000
                        ).toFixed(1)}M`;

                        return (
                          <tr
                            key={p.id}
                            className="hover:bg-slate-800/40 transition-colors group cursor-pointer"
                            onClick={() => handleOpenDetail(p.id)}
                          >
                            {/* Name & Club */}
                            <td className="py-3 px-4">
                              <div className="font-semibold text-white group-hover:text-emerald-400 transition-colors">
                                {p.name}
                              </div>
                              <div className="text-[11px] text-slate-400">
                                {p.clubName} {isOwn && <span className="text-emerald-400 text-[10px]">(Your Club)</span>}
                              </div>
                            </td>

                            {/* Position */}
                            <td className="py-3 px-3">
                              <span className="px-1.5 py-0.5 rounded bg-slate-800 font-mono text-[10px] font-bold text-slate-200">
                                {p.primaryPosition}
                              </span>
                            </td>

                            {/* Age */}
                            <td className="py-3 px-3 text-slate-300 font-mono">
                              {p.age !== null ? p.age : <span className="text-amber-400 text-[10px]">Unknown</span>}
                            </td>

                            {/* Nationality */}
                            <td className="py-3 px-3 text-slate-400">{p.nationality}</td>

                            {/* Scouting Visibility Pill */}
                            <td className="py-3 px-3">
                              {isOwn ? (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                                  Own Squad (100%)
                                </span>
                              ) : isFully ? (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                                  Fully Scouted (100%)
                                </span>
                              ) : p.knowledgeLevel > 0 ? (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/10 text-amber-400 border border-amber-500/20">
                                  {p.knowledgeLevel}% Scouted
                                </span>
                              ) : (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-800 text-slate-400 border border-slate-700">
                                  Fog of War (0%)
                                </span>
                              )}
                            </td>

                            {/* OVR Rating */}
                            <td className="py-3 px-3">
                              <span
                                className={`px-2 py-1 rounded font-mono font-bold text-xs ${
                                  isFully
                                    ? 'bg-emerald-950/80 text-emerald-300 border border-emerald-800'
                                    : 'bg-slate-800/80 text-slate-300 border border-slate-700'
                                }`}
                              >
                                {ovrBadge}
                              </span>
                            </td>

                            {/* Est. Value */}
                            <td className="py-3 px-3 font-mono text-slate-300">{valueText}</td>

                            {/* Action Buttons */}
                            <td className="py-3 px-4 text-right" onClick={e => e.stopPropagation()}>
                              <div className="flex items-center justify-end gap-1.5">
                                {/* Shortlist Toggle */}
                                <button
                                  onClick={() => handleToggleShortlist(p, p.isShortlisted)}
                                  className={`p-1.5 rounded hover:bg-slate-800 transition-colors ${
                                    p.isShortlisted ? 'text-amber-400' : 'text-slate-500 hover:text-slate-300'
                                  }`}
                                  title={p.isShortlisted ? 'Remove from Shortlist' : 'Add to Shortlist'}
                                >
                                  <Star className={`w-4 h-4 ${p.isShortlisted ? 'fill-amber-400' : ''}`} />
                                </button>

                                {/* Scout Button */}
                                {!isOwn && !isFully && (
                                  <button
                                    onClick={() => {
                                      setAssignModalPlayer(p);
                                      if (network && network.scouts.length > 0) {
                                        const idle = network.scouts.find(s => !s.activeAssignment);
                                        setSelectedScoutId(idle ? idle.id : network.scouts[0].id);
                                      }
                                    }}
                                    className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-medium border border-slate-700 transition-colors flex items-center gap-1"
                                    title="Assign scout"
                                  >
                                    <Eye className="w-3.5 h-3.5" /> Scout
                                  </button>
                                )}

                                {/* Make Offer Button */}
                                {!isOwn && (
                                  <button
                                    onClick={() => {
                                      setOfferModalPlayer(p);
                                      setOfferedFee(p.estimatedMarketValueRangeEur.min);
                                      setOfferResult(null);
                                    }}
                                    className="px-2.5 py-1 rounded bg-emerald-600/20 hover:bg-emerald-600/40 text-emerald-300 border border-emerald-500/30 text-[11px] font-medium transition-colors flex items-center gap-1"
                                  >
                                    <DollarSign className="w-3.5 h-3.5" /> Bid
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              {/* Pagination Controls */}
              <div className="px-4 py-3 bg-slate-950/70 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400">
                <div>
                  Page <span className="font-semibold text-white">{page}</span> of{' '}
                  <span className="font-semibold text-white">{totalPages}</span> ({totalCount.toLocaleString()} players)
                </div>
                <div className="flex gap-2">
                  <button
                    disabled={page <= 1}
                    onClick={() => setPage(prev => Math.max(1, prev - 1))}
                    className="px-3 py-1 bg-slate-900 border border-slate-800 rounded hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed text-white"
                  >
                    Previous
                  </button>
                  <button
                    disabled={page >= totalPages}
                    onClick={() => setPage(prev => Math.min(totalPages, prev + 1))}
                    className="px-3 py-1 bg-slate-900 border border-slate-800 rounded hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed text-white"
                  >
                    Next
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* TAB 2: SHORTLIST */}
        {/* ========================================================================= */}
        {activeTab === 'shortlist' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-white flex items-center gap-2">
                <Star className="w-4 h-4 text-amber-400 fill-amber-400" /> Career Shortlist ({shortlist.length})
              </h2>
              <span className="text-xs text-slate-400">Strictly isolated to your career save</span>
            </div>

            {loadingShortlist ? (
              <div className="py-12 text-center text-slate-500">
                <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-amber-400" />
                Loading career shortlist...
              </div>
            ) : shortlist.length === 0 ? (
              <div className="py-16 text-center border border-dashed border-slate-800 rounded-xl bg-slate-900/30">
                <Star className="w-8 h-8 text-slate-600 mx-auto mb-3" />
                <div className="text-sm font-semibold text-slate-300">Your shortlist is currently empty</div>
                <p className="text-xs text-slate-500 max-w-sm mx-auto mt-1">
                  Browse the player database and click the star icon to track transfer targets here.
                </p>
                <button
                  onClick={() => setActiveTab('search')}
                  className="mt-4 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs rounded-lg transition-colors"
                >
                  Browse Player Database
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {shortlist.map(item => (
                  <div
                    key={item.id}
                    className="p-4 rounded-xl border border-slate-800 bg-slate-900/70 hover:border-slate-700 transition-colors flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-bold text-white text-base hover:text-emerald-400 transition-colors cursor-pointer" onClick={() => handleOpenDetail(item.id)}>
                            {item.name}
                          </div>
                          <div className="text-xs text-slate-400">
                            {item.clubName} • <span className="font-mono text-slate-300">{item.primaryPosition}</span>
                          </div>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase font-mono ${
                            item.shortlistPriority === 'HIGH'
                              ? 'bg-rose-500/20 text-rose-400 border border-rose-500/30'
                              : item.shortlistPriority === 'MEDIUM'
                              ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                              : 'bg-slate-800 text-slate-400'
                          }`}
                        >
                          {item.shortlistPriority}
                        </span>
                      </div>

                      <div className="mt-4 grid grid-cols-2 gap-2 text-xs">
                        <div className="p-2 rounded bg-slate-950/60 border border-slate-800/80">
                          <div className="text-[10px] text-slate-500 uppercase font-mono">Rating</div>
                          <div className="font-bold font-mono text-emerald-400">
                            {item.isFullyScouted
                              ? item.overallRating
                              : `${item.overallRatingRange.min}–${item.overallRatingRange.max}`}
                          </div>
                        </div>
                        <div className="p-2 rounded bg-slate-950/60 border border-slate-800/80">
                          <div className="text-[10px] text-slate-500 uppercase font-mono">Est. Value</div>
                          <div className="font-bold font-mono text-slate-200">
                            €{(item.estimatedMarketValueRangeEur.min / 1_000_000).toFixed(1)}M
                          </div>
                        </div>
                      </div>

                      {item.shortlistNotes && (
                        <p className="mt-3 text-xs text-slate-400 italic bg-slate-950/40 p-2 rounded border border-slate-800/60">
                          &quot;{item.shortlistNotes}&quot;
                        </p>
                      )}
                    </div>

                    <div className="mt-4 pt-3 border-t border-slate-800/80 flex items-center justify-between">
                      <button
                        onClick={() => handleToggleShortlist(item, true)}
                        className="text-xs text-rose-400 hover:text-rose-300 transition-colors"
                      >
                        Remove
                      </button>
                      <button
                        onClick={() => {
                          setOfferModalPlayer(item);
                          setOfferedFee(item.estimatedMarketValueRangeEur.min);
                          setOfferResult(null);
                        }}
                        className="px-3 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded text-xs font-semibold shadow transition-colors flex items-center gap-1"
                      >
                        <DollarSign className="w-3.5 h-3.5" /> Make Offer
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ========================================================================= */}
        {/* TAB 3: SCOUTING STAFF & NETWORK */}
        {/* ========================================================================= */}
        {activeTab === 'network' && (
          <div className="space-y-6">
            {/* Active Assignments */}
            <div>
              <h2 className="text-sm font-semibold text-white mb-3 flex items-center gap-2">
                <Clock className="w-4 h-4 text-cyan-400" /> Active Scouting Missions
              </h2>
              {network?.activeAssignments.length === 0 ? (
                <div className="p-6 rounded-xl border border-slate-800 bg-slate-900/40 text-center text-xs text-slate-500">
                  No scouts currently on active missions. Assign a scout from the player database.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {network?.activeAssignments.map(asgn => (
                    <div
                      key={asgn.id}
                      className="p-4 rounded-xl border border-slate-800 bg-slate-900/80 flex flex-col justify-between"
                    >
                      <div>
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-white">{asgn.targetPlayerName || 'Scouting Assignment'}</span>
                          <span className="px-2 py-0.5 rounded bg-cyan-500/20 text-cyan-300 font-mono text-[10px]">
                            {asgn.daysCompleted} / {asgn.durationDays} Days ({asgn.percentComplete}%)
                          </span>
                        </div>
                        <div className="text-xs text-slate-400 mt-0.5">Assigned Scout: {asgn.scoutName}</div>

                        {/* Progress Bar */}
                        <div className="w-full bg-slate-950 rounded-full h-2 mt-3 overflow-hidden border border-slate-800">
                          <div
                            className="bg-cyan-500 h-full rounded-full transition-all duration-300"
                            style={{ width: `${asgn.percentComplete}%` }}
                          />
                        </div>
                      </div>

                      <div className="mt-4 pt-3 border-t border-slate-800 flex justify-end">
                        <button
                          onClick={() => handleCancelAssignment(asgn.id)}
                          className="text-xs text-rose-400 hover:text-rose-300 font-medium"
                        >
                          Cancel Mission
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Scouts Roster */}
            <div>
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-sm font-semibold text-white flex items-center gap-2">
                  <Users className="w-4 h-4 text-emerald-400" /> Scouting Staff ({network?.scouts.length || 0})
                </h2>
                <span className="text-[10px] font-mono text-slate-400 bg-slate-800/70 border border-slate-700 px-2 py-0.5 rounded">
                  Scouting Team
                </span>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-900/60 overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-800 bg-slate-950/70 text-slate-400 font-mono text-[10px] uppercase">
                      <th className="py-3 px-4">Scout Name</th>
                      <th className="py-3 px-3">Nat</th>
                      <th className="py-3 px-3">Judging Ability</th>
                      <th className="py-3 px-3">Judging Potential</th>
                      <th className="py-3 px-3">Adaptability</th>
                      <th className="py-3 px-3">Salary/wk</th>
                      <th className="py-3 px-4 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60">
                    {network?.scouts.map(scout => (
                      <tr key={scout.id} className="hover:bg-slate-800/30 transition-colors">
                        <td className="py-3 px-4 font-bold text-white">
                          <div className="flex items-center gap-2">
                            <span>{scout.name}</span>
                            <span className="text-[9px] font-mono px-1 py-0.5 rounded bg-slate-800 text-slate-400 border border-slate-700">
                              Generated
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-3 text-slate-400">{scout.nationality}</td>
                        <td className="py-3 px-3 font-mono">
                          <span className="font-bold text-emerald-400">{scout.judgingAbility}</span>
                          <span className="text-slate-500">/100</span>
                        </td>
                        <td className="py-3 px-3 font-mono">
                          <span className="font-bold text-cyan-400">{scout.judgingPotential}</span>
                          <span className="text-slate-500">/100</span>
                        </td>
                        <td className="py-3 px-3 font-mono text-slate-300">{Math.round(scout.adaptability)}</td>
                        <td className="py-3 px-3 font-mono text-slate-300">€{scout.salaryWeeklyEur.toLocaleString()}</td>
                        <td className="py-3 px-4 text-right">
                          {scout.activeAssignment ? (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-cyan-500/10 text-cyan-400 border border-cyan-500/20">
                              On Mission
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                              Available
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* MODAL 1: PLAYER DETAIL / SCOUT REPORT */}
        {/* ========================================================================= */}
        {selectedPlayer && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
            <div className="bg-[#0c1017] border border-slate-800 rounded-2xl max-w-2xl w-full p-6 space-y-5 shadow-2xl max-h-[90vh] overflow-y-auto">
              {/* Header */}
              <div className="flex items-start justify-between border-b border-slate-800 pb-4">
                <div>
                  <h3 className="text-xl font-bold text-white">{selectedPlayer.name}</h3>
                  <div className="text-xs text-slate-400 mt-0.5">
                    {selectedPlayer.clubName} • {selectedPlayer.primaryPosition} • {selectedPlayer.nationality}
                  </div>
                </div>
                <button
                  onClick={() => setSelectedPlayer(null)}
                  className="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-white"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Fog of War Alert / Notice */}
              {!selectedPlayer.isFullyScouted && (
                <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/20 text-xs text-amber-300 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 flex-shrink-0" />
                  <span>
                    Fog of War Active: Knowledge is at {selectedPlayer.knowledgeLevel}%. True ratings and attributes are masked until fully scouted.
                  </span>
                </div>
              )}

              {/* Core Ratings Overview */}
              <div className="grid grid-cols-3 gap-3">
                <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 text-center">
                  <div className="text-[10px] text-slate-500 uppercase font-mono">Overall Rating</div>
                  <div className="text-xl font-black text-emerald-400 font-mono mt-1">
                    {selectedPlayer.isFullyScouted
                      ? selectedPlayer.overallRating
                      : `${selectedPlayer.overallRatingRange.min}–${selectedPlayer.overallRatingRange.max}`}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 text-center">
                  <div className="text-[10px] text-slate-500 uppercase font-mono">Potential</div>
                  <div className="text-xl font-black text-cyan-400 font-mono mt-1">
                    {selectedPlayer.isFullyScouted
                      ? selectedPlayer.potentialRating
                      : `${selectedPlayer.potentialRatingRange.min}–${selectedPlayer.potentialRatingRange.max}`}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 text-center">
                  <div className="text-[10px] text-slate-500 uppercase font-mono">Est. Valuation</div>
                  <div className="text-sm font-bold text-slate-200 font-mono mt-2">
                    €{(selectedPlayer.estimatedMarketValueRangeEur.min / 1_000_000).toFixed(1)}M – €{(
                      selectedPlayer.estimatedMarketValueRangeEur.max / 1_000_000
                    ).toFixed(1)}M
                  </div>
                </div>
              </div>

              {/* Attribute Ranges (Server-Authoritative Fog of War) */}
              <div>
                <h4 className="text-xs font-bold text-white uppercase font-mono mb-2">
                  Attribute Profile {selectedPlayer.isFullyScouted ? '(Exact)' : '(Estimated Ranges)'}
                </h4>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {selectedPlayer.isFullyScouted && selectedPlayer.exactAttributes
                    ? Object.entries(selectedPlayer.exactAttributes).map(([attr, val]) => (
                        <div key={attr} className="p-2 rounded bg-slate-950 border border-slate-800/80 flex items-center justify-between text-xs">
                          <span className="capitalize text-slate-400">{attr}</span>
                          <span className="font-mono font-bold text-emerald-400">{val}</span>
                        </div>
                      ))
                    : selectedPlayer.attributeRanges
                    ? Object.entries(selectedPlayer.attributeRanges).map(([attr, range]) => (
                        <div key={attr} className="p-2 rounded bg-slate-950 border border-slate-800/80 flex items-center justify-between text-xs">
                          <span className="capitalize text-slate-400">{attr}</span>
                          <span className="font-mono font-bold text-slate-300">{range.min}–{range.max}</span>
                        </div>
                      ))
                    : null}
                </div>
              </div>

              {/* Scout Report Pros / Cons */}
              {selectedPlayer.coachReport && (
                <div className="space-y-3 pt-2">
                  <h4 className="text-xs font-bold text-white uppercase font-mono">Scout Assessment</h4>
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div className="p-3 rounded-xl bg-emerald-950/20 border border-emerald-800/30">
                      <div className="text-emerald-400 font-bold mb-1.5 flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Strengths
                      </div>
                      <ul className="list-disc list-inside text-slate-300 space-y-1">
                        {selectedPlayer.coachReport.pros.length > 0 ? (
                          selectedPlayer.coachReport.pros.map((pro, idx) => <li key={idx}>{pro}</li>)
                        ) : (
                          <li className="text-slate-500 italic">Scout further to uncover pros</li>
                        )}
                      </ul>
                    </div>

                    <div className="p-3 rounded-xl bg-rose-950/20 border border-rose-800/30">
                      <div className="text-rose-400 font-bold mb-1.5 flex items-center gap-1">
                        <AlertCircle className="w-3.5 h-3.5" /> Weaknesses
                      </div>
                      <ul className="list-disc list-inside text-slate-300 space-y-1">
                        {selectedPlayer.coachReport.cons.length > 0 ? (
                          selectedPlayer.coachReport.cons.map((con, idx) => <li key={idx}>{con}</li>)
                        ) : (
                          <li className="text-slate-500 italic">Scout further to uncover cons</li>
                        )}
                      </ul>
                    </div>
                  </div>
                </div>
              )}

              {/* Modal Actions */}
              <div className="pt-4 border-t border-slate-800 flex justify-end gap-2">
                <button
                  onClick={() => setSelectedPlayer(null)}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium rounded-lg transition-colors"
                >
                  Close
                </button>
                {!selectedPlayer.isOwnPlayer && (
                  <button
                    onClick={() => {
                      setOfferModalPlayer(selectedPlayer);
                      setOfferedFee(selectedPlayer.estimatedMarketValueRangeEur.min);
                      setSelectedPlayer(null);
                    }}
                    className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold rounded-lg transition-colors shadow-lg shadow-emerald-900/30"
                  >
                    Make Transfer Offer
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* MODAL 2: ASSIGN SCOUT */}
        {/* ========================================================================= */}
        {assignModalPlayer && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
            <div className="bg-[#0c1017] border border-slate-800 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <h3 className="text-lg font-bold text-white">Assign Scout to {assignModalPlayer.name}</h3>
                <button onClick={() => setAssignModalPlayer(null)} className="text-slate-400 hover:text-white">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div>
                <label className="text-xs text-slate-400 block mb-1 font-mono uppercase">Select Scout</label>
                <select
                  value={selectedScoutId}
                  onChange={e => setSelectedScoutId(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-xs text-white focus:outline-none focus:border-emerald-500"
                >
                  {network?.scouts.map(s => (
                    <option key={s.id} value={s.id}>
                      {s.name} (Ability: {s.judgingAbility}, Potential: {s.judgingPotential}){' '}
                      {s.activeAssignment ? '[Busy]' : '[Available]'}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-xs text-slate-400 block mb-1 font-mono uppercase">Duration (Days)</label>
                <div className="grid grid-cols-3 gap-2">
                  {[7, 14, 28].map(d => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setAssignDuration(d)}
                      className={`py-2 rounded-lg text-xs font-mono font-semibold border ${
                        assignDuration === d
                          ? 'bg-emerald-600/20 border-emerald-500 text-emerald-400'
                          : 'bg-slate-950 border-slate-800 text-slate-400'
                      }`}
                    >
                      {d} Days
                    </button>
                  ))}
                </div>
              </div>

              <div className="pt-3 border-t border-slate-800 flex justify-end gap-2">
                <button
                  onClick={() => setAssignModalPlayer(null)}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs rounded-lg"
                >
                  Cancel
                </button>
                <button
                  disabled={assignSubmitting || !selectedScoutId}
                  onClick={handleAssignScout}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-xs font-semibold rounded-lg flex items-center gap-1.5"
                >
                  {assignSubmitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
                  Confirm Assignment
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* MODAL 3: MAKE TRANSFER OFFER */}
        {/* ========================================================================= */}
        {offerModalPlayer && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
            <div className="bg-[#0c1017] border border-slate-800 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <h3 className="text-lg font-bold text-white">Transfer Bid: {offerModalPlayer.name}</h3>
                <button onClick={() => setOfferModalPlayer(null)} className="text-slate-400 hover:text-white">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-3 rounded-lg bg-slate-950 border border-slate-800 text-xs space-y-1">
                <div className="text-slate-400">Current Club: <span className="text-white font-semibold">{offerModalPlayer.clubName}</span></div>
                <div className="text-slate-400">
                  Estimated Value:{' '}
                  <span className="text-emerald-400 font-mono font-semibold">
                    €{(offerModalPlayer.estimatedMarketValueRangeEur.min / 1_000_000).toFixed(1)}M – €{(
                      offerModalPlayer.estimatedMarketValueRangeEur.max / 1_000_000
                    ).toFixed(1)}M
                  </span>
                </div>
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setOfferType('PERMANENT')}
                  className={`flex-1 py-2 rounded-lg text-xs font-bold border ${
                    offerType === 'PERMANENT'
                      ? 'bg-emerald-600 text-white border-emerald-500'
                      : 'bg-slate-900 text-slate-400 border-slate-800'
                  }`}
                >
                  Permanent Transfer
                </button>
                <button
                  type="button"
                  onClick={() => setOfferType('LOAN')}
                  className={`flex-1 py-2 rounded-lg text-xs font-bold border ${
                    offerType === 'LOAN'
                      ? 'bg-cyan-600 text-white border-cyan-500'
                      : 'bg-slate-900 text-slate-400 border-slate-800'
                  }`}
                >
                  Loan Proposal
                </button>
              </div>

              {offerType === 'PERMANENT' ? (
                <div>
                  <label className="text-xs text-slate-400 block mb-1 font-mono uppercase">
                    Transfer Fee: €{offeredFee.toLocaleString()}
                  </label>
                  <input
                    type="range"
                    min={Math.max(100_000, Math.round(offerModalPlayer.estimatedMarketValueRangeEur.min * 0.4))}
                    max={Math.round(offerModalPlayer.estimatedMarketValueRangeEur.max * 2.5)}
                    step={250_000}
                    value={offeredFee}
                    onChange={e => setOfferedFee(Number(e.target.value))}
                    className="w-full accent-emerald-500 cursor-pointer"
                  />
                </div>
              ) : (
                <div className="space-y-3 text-xs">
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[10px] text-slate-400 block mb-1">Loan Duration</label>
                      <select
                        value={loanDurationMonths}
                        onChange={(e) => setLoanDurationMonths(Number(e.target.value))}
                        className="w-full px-2.5 py-1.5 rounded bg-slate-900 border border-slate-700 text-white"
                      >
                        <option value={6}>6 Months</option>
                        <option value={12}>12 Months (Season)</option>
                      </select>
                    </div>
                    <div>
                      <label className="text-[10px] text-slate-400 block mb-1">Wage Share ({loanWageContributionPct}%)</label>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        step={10}
                        value={loanWageContributionPct}
                        onChange={(e) => setLoanWageContributionPct(Number(e.target.value))}
                        className="w-full accent-cyan-500 mt-2"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-slate-400 block mb-1">Loan Fee (€)</label>
                      <input
                        type="number"
                        min={0}
                        step={50000}
                        value={loanFeeEur}
                        onChange={(e) => setLoanFeeEur(Number(e.target.value))}
                        className="w-full px-2.5 py-1.5 rounded bg-slate-900 border border-slate-700 text-white font-mono"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-slate-400 block mb-1">Buy Option (€, optional)</label>
                      <input
                        type="number"
                        min={0}
                        step={250000}
                        value={buyOptionEur}
                        onChange={(e) => setBuyOptionEur(Number(e.target.value))}
                        className="w-full px-2.5 py-1.5 rounded bg-slate-900 border border-slate-700 text-white font-mono"
                      />
                    </div>
                  </div>
                </div>
              )}

              {offerResult && (
                <div
                  className={`p-3 rounded-lg text-xs border ${
                    offerResult.error
                      ? 'bg-rose-950/30 border-rose-800 text-rose-300'
                      : offerResult.status === 'TERMS_AGREED'
                      ? 'bg-emerald-950/30 border-emerald-800 text-emerald-300'
                      : offerResult.status === 'COUNTER_OFFER'
                      ? 'bg-amber-950/30 border-amber-800 text-amber-300'
                      : 'bg-slate-950 border-slate-800 text-slate-300'
                  }`}
                >
                  {offerResult.error ? (
                    <div>{offerResult.error}</div>
                  ) : (
                    <div>
                      <div className="font-bold">Status: {offerResult.status}</div>
                      <div>{offerResult.reason || 'Offer submitted to selling club.'}</div>
                      {offerResult.counterFeeEur && (
                        <div className="mt-1 font-mono font-bold">
                          Counter-Offer: €{offerResult.counterFeeEur.toLocaleString()}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              <div className="pt-3 border-t border-slate-800 flex justify-end gap-2">
                <button
                  onClick={() => setOfferModalPlayer(null)}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs rounded-lg"
                >
                  Close
                </button>
                <button
                  disabled={offerSubmitting || (offerType === 'PERMANENT' && offeredFee <= 0)}
                  onClick={handleSubmitOffer}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-xs font-semibold rounded-lg flex items-center gap-1.5"
                >
                  {offerSubmitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
                  {offerType === 'LOAN' ? 'Submit Loan Proposal' : 'Submit Transfer Bid'}
                </button>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
