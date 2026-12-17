'use client';

import React, { useEffect, useState, useMemo } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Navbar } from '@/components/layout/Navbar';
import { ClubBadge } from '@/components/shared/ClubBadge';
import { RatingBadge } from '@/components/shared/RatingBadge';
import { PlayerProfileModal } from '@/components/squad/PlayerProfileModal';
import { formatCurrencyEur } from '@/lib/formatting';
import {
  Users,
  Shield,
  Activity,
  AlertTriangle,
  Search,
  Filter,
  ArrowUpDown,
  UserX,
  UserCheck,
  Eye,
  RefreshCw,
  SlidersHorizontal,
} from 'lucide-react';
import type { SquadOverviewDto, SquadPlayerDto, PlayerProfileDto, SquadDynamicsDto } from '@/server/services/squad.service';
import type { SquadRegistrationOverviewDto } from '@/server/services/squad-operations.service';

export default function SquadPage() {
  const params = useParams();
  const router = useRouter();
  const saveId = params?.saveId as string;

  const [squadData, setSquadData] = useState<SquadOverviewDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters & Sorting state
  const [activeSection, setActiveSection] = useState<'ROSTER' | 'DEPTH' | 'LOANS' | 'REGISTRATION' | 'DYNAMICS'>('ROSTER');
  const [dynamicsData, setDynamicsData] = useState<SquadDynamicsDto | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [sectorFilter, setSectorFilter] = useState<'ALL' | 'GK' | 'DEF' | 'MID' | 'ATT'>('ALL');
  const [availabilityFilter, setAvailabilityFilter] = useState<'ALL' | 'AVAILABLE' | 'INJURED' | 'SUSPENDED' | 'UNREGISTERED'>('ALL');
  const [sortBy, setSortBy] = useState<'rating' | 'age' | 'condition' | 'morale' | 'wage' | 'value' | 'name'>('rating');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');

  // Registration & Loan action state
  const [regData, setRegData] = useState<SquadRegistrationOverviewDto | null>(null);
  const [regSelectedIds, setRegSelectedIds] = useState<string[]>([]);
  const [regSubmitting, setRegSubmitting] = useState(false);
  const [regFeedback, setRegFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [loanFeedback, setLoanFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [recallingLoanId, setRecallingLoanId] = useState<string | null>(null);

  // Selected player for profile modal
  const [selectedPlayer, setSelectedPlayer] = useState<PlayerProfileDto | null>(null);
  const [loadingProfile, setLoadingProfile] = useState(false);

  const fetchSquad = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await fetch(`/api/careers/${saveId}/squad`);
      if (!res.ok) {
        throw new Error(`Failed to load squad: ${res.statusText}`);
      }
      const data = await res.json();
      setSquadData(data);
    } catch (err: any) {
      setError(err.message || 'An error occurred loading squad.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (saveId) {
      fetchSquad();
    }
  }, [saveId]);

  const fetchRegistration = async () => {
    try {
      const res = await fetch(`/api/careers/${saveId}/registration`);
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        setRegFeedback({ type: 'err', text: json.error || 'Failed to load squad registration.' });
        return;
      }
      const data: SquadRegistrationOverviewDto = await res.json();
      setRegData(data);
      setRegSelectedIds(data.players.filter((p) => p.isRegistered).map((p) => p.id));
    } catch {
      setRegFeedback({ type: 'err', text: 'Network error while loading squad registration.' });
    }
  };

  useEffect(() => {
    if (activeSection === 'REGISTRATION' && saveId) {
      void fetchRegistration();
    } else if (activeSection === 'DYNAMICS' && saveId) {
      void (async () => {
        try {
          const res = await fetch(`/api/careers/${saveId}/squad/dynamics`);
          if (!res.ok) {
            setError('Failed to load squad dynamics.');
            return;
          }
          setDynamicsData(await res.json());
        } catch {
          setError('Network error while loading squad dynamics.');
        }
      })();
    }
  }, [activeSection, saveId]);

  const handleRecallLoan = async (loanId: string) => {
    if (!squadData) return;
    setRecallingLoanId(loanId);
    setLoanFeedback(null);
    try {
      const res = await fetch(`/api/careers/${saveId}/transfers/loans/${loanId}/recall`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ expectedVersion: squadData.version }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || 'Failed to recall player.');
      setLoanFeedback({ type: 'ok', text: 'Player recalled to parent club squad.' });
      await fetchSquad();
    } catch (err: any) {
      setLoanFeedback({ type: 'err', text: err.message || 'Recall failed.' });
    } finally {
      setRecallingLoanId(null);
    }
  };

  const handleSubmitRegistration = async () => {
    if (!regData) return;
    setRegSubmitting(true);
    setRegFeedback(null);
    try {
      const res = await fetch(`/api/careers/${saveId}/registration`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          playerIds: regSelectedIds,
          expectedVersion: regData.version,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status === 409) await fetchRegistration();
        throw new Error(json.error || 'Registration rejected.');
      }
      setRegFeedback({ type: 'ok', text: 'Competition squad registration updated successfully.' });
      await fetchRegistration();
      await fetchSquad();
    } catch (err: any) {
      setRegFeedback({ type: 'err', text: err.message || 'Registration failed.' });
    } finally {
      setRegSubmitting(false);
    }
  };

  const handleInspectPlayer = async (playerId: string) => {
    try {
      setLoadingProfile(true);
      const res = await fetch(`/api/careers/${saveId}/players/${playerId}`);
      if (!res.ok) throw new Error('Failed to load player profile');
      const data = await res.json();
      setSelectedPlayer(data);
    } catch (err: any) {
      setError(err.message || 'Error fetching player details');
    } finally {
      setLoadingProfile(false);
    }
  };

  // Filter and sort players
  const filteredPlayers = useMemo(() => {
    if (!squadData) return [];

    const defPositions = ['CB', 'LB', 'RB', 'LWB', 'RWB'];
    const midPositions = ['DM', 'CM', 'LM', 'RM', 'CAM'];
    const attPositions = ['LW', 'RW', 'ST', 'CF'];

    return squadData.players
      .filter((p) => {
        // Search
        if (searchTerm && !p.name.toLowerCase().includes(searchTerm.toLowerCase())) {
          return false;
        }

        // Sector
        if (sectorFilter === 'GK' && p.primaryPosition !== 'GK') return false;
        if (sectorFilter === 'DEF' && !defPositions.includes(p.primaryPosition)) return false;
        if (sectorFilter === 'MID' && !midPositions.includes(p.primaryPosition)) return false;
        if (sectorFilter === 'ATT' && !attPositions.includes(p.primaryPosition)) return false;

        // Availability
        if (availabilityFilter === 'AVAILABLE' && (p.isInjured || p.isSuspended || !p.isRegistered)) return false;
        if (availabilityFilter === 'INJURED' && !p.isInjured) return false;
        if (availabilityFilter === 'SUSPENDED' && !p.isSuspended) return false;
        if (availabilityFilter === 'UNREGISTERED' && p.isRegistered) return false;

        return true;
      })
      .sort((a, b) => {
        let valA: any = a.overallRating;
        let valB: any = b.overallRating;

        if (sortBy === 'age') {
          valA = a.age ?? (sortOrder === 'asc' ? 999 : -1);
          valB = b.age ?? (sortOrder === 'asc' ? 999 : -1);
        } else if (sortBy === 'condition') {
          valA = a.condition;
          valB = b.condition;
        } else if (sortBy === 'morale') {
          valA = a.morale;
          valB = b.morale;
        } else if (sortBy === 'wage') {
          valA = a.wageWeeklyEur;
          valB = b.wageWeeklyEur;
        } else if (sortBy === 'value') {
          valA = a.marketValueEur;
          valB = b.marketValueEur;
        } else if (sortBy === 'name') {
          valA = a.name.toLowerCase();
          valB = b.name.toLowerCase();
        }

        if (valA < valB) return sortOrder === 'asc' ? -1 : 1;
        if (valA > valB) return sortOrder === 'asc' ? 1 : -1;
        return 0;
      });
  }, [squadData, searchTerm, sectorFilter, availabilityFilter, sortBy, sortOrder]);

  return (
    <div className="min-h-screen bg-background flex flex-col text-slate-100">
      <Navbar
        club={squadData?.club}
        saveId={saveId}
      />

      <main className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 lg:p-8 space-y-6">
        {/* Page Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-border">
          <div className="flex items-center gap-3.5">
            {squadData?.club && (
              <ClubBadge
                name={squadData.club.name}
                shortName={squadData.club.shortName}
                primaryColor={squadData.club.primaryColor}
                secondaryColor={squadData.club.secondaryColor}
                size="lg"
              />
            )}
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
                  Squad Management
                </h1>
                <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-emerald-950/80 text-emerald-400 border border-emerald-800/50">
                  {squadData?.summary.totalPlayers || 0} Players
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Roster condition, registration eligibility, and detailed 1-100 attributes.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => router.push(`/career/${saveId}/tactics`)}
              className="px-4 py-2 text-xs font-bold rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white transition-colors shadow-lg shadow-emerald-950/30 flex items-center gap-1.5"
            >
              <Shield className="w-4 h-4" /> Go To Tactical Control
            </button>
            <button
              onClick={fetchSquad}
              className="p-2 rounded-lg bg-card border border-border text-slate-300 hover:text-white hover:bg-slate-800 transition-colors"
              title="Refresh Squad"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>
        </div>

        {error && (
          <div className="p-4 rounded-xl bg-rose-950/60 border border-rose-800/60 text-rose-300 text-sm flex items-center gap-3">
            <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {loading ? (
          <div className="flex flex-col items-center justify-center py-24 space-y-3">
            <RefreshCw className="w-8 h-8 text-emerald-400 animate-spin" />
            <p className="text-sm text-slate-400">Loading squad from simulation engine...</p>
          </div>
        ) : squadData ? (
          <>
            {/* Squad Overview Stats (Section 3.A) */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              <div className="p-3.5 rounded-xl bg-card border border-border">
                <span className="text-xs text-slate-400 block font-medium">Total Squad</span>
                <span className="text-2xl font-extrabold text-white mt-1 block">
                  {squadData.summary.totalPlayers}
                </span>
                <span className="text-[10px] text-slate-500">100% Real Players</span>
              </div>

              <div className="p-3.5 rounded-xl bg-card border border-border">
                <span className="text-xs text-slate-400 block font-medium">Positional Balance</span>
                <div className="text-xs font-semibold text-slate-200 mt-1 space-x-1.5">
                  <span title="Goalkeepers" className="text-amber-400">{squadData.summary.goalkeepers} GK</span>
                  <span>•</span>
                  <span title="Defenders" className="text-blue-400">{squadData.summary.defenders} DEF</span>
                  <span>•</span>
                  <span title="Midfielders" className="text-cyan-400">{squadData.summary.midfielders} MID</span>
                  <span>•</span>
                  <span title="Forwards" className="text-emerald-400">{squadData.summary.forwards} FWD</span>
                </div>
                <span className="text-[10px] text-slate-500">Balanced Depth</span>
              </div>

              <div className="p-3.5 rounded-xl bg-card border border-border">
                <span className="text-xs text-slate-400 block font-medium">Average Condition</span>
                <span className="text-2xl font-extrabold text-emerald-400 mt-1 block">
                  {squadData.summary.averageCondition}%
                </span>
                <span className="text-[10px] text-slate-500">Match Fitness</span>
              </div>

              <div className="p-3.5 rounded-xl bg-card border border-border">
                <span className="text-xs text-slate-400 block font-medium">Average Rating</span>
                <span className="text-2xl font-extrabold text-white mt-1 block">
                  {squadData.summary.averageRating} <span className="text-xs text-slate-400 font-normal">OVR</span>
                </span>
                <span className="text-[10px] text-slate-500">Engine Positional</span>
              </div>

              <div className="p-3.5 rounded-xl bg-card border border-border">
                <span className="text-xs text-slate-400 block font-medium">Availability & Registration</span>
                <div className="flex items-center gap-1.5 mt-1">
                  <span className="text-sm font-bold text-emerald-400" title="Senior players registered in competition quota">
                    {squadData.summary.seniorRegisteredCount} Senior Reg
                  </span>
                  <span className="text-slate-600">•</span>
                  <span className="text-sm font-bold text-cyan-400" title="Under-21 youth players exempt from squad quota">
                    {squadData.summary.youthExemptCount} Youth Exempt
                  </span>
                </div>
                <div className="flex items-center gap-1.5 mt-0.5 text-[10px] text-slate-400">
                  <span className={squadData.summary.seniorUnregisteredCount > 0 ? 'text-rose-400 font-semibold' : 'text-slate-500'}>
                    {squadData.summary.seniorUnregisteredCount} Unregistered
                  </span>
                  {squadData.summary.unverifiedCount > 0 && (
                    <>
                      <span>•</span>
                      <span className="text-amber-400 font-semibold">
                        {squadData.summary.unverifiedCount} Unverified
                      </span>
                    </>
                  )}
                  <span>•</span>
                  <span className={squadData.summary.injuredCount > 0 ? 'text-rose-400 font-semibold' : 'text-slate-500'}>
                    {squadData.summary.injuredCount} Injured
                  </span>
                  <span>•</span>
                  <span className={squadData.summary.suspendedCount > 0 ? 'text-amber-400 font-semibold' : 'text-slate-500'}>
                    {squadData.summary.suspendedCount} Ban
                  </span>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-card border border-border">
                <span className="text-xs text-slate-400 block font-medium">Weekly Wage Bill</span>
                <span className="text-lg font-extrabold text-slate-200 mt-1 block truncate">
                  {formatCurrencyEur(squadData.summary.totalWageBillWeekly)}
                </span>
                <span className="text-[10px] text-slate-500">Committed / Wk</span>
              </div>
            </div>

            {/* S9.4 Section Tabs */}
            <div className="flex flex-wrap gap-2 border-b border-border pb-3">
              {([
                { id: 'ROSTER', label: 'Squad Roster' },
                { id: 'DEPTH', label: 'Squad Depth' },
                { id: 'LOANS', label: `Loans (${(squadData.loans?.loanedIn.length ?? 0) + (squadData.loans?.loanedOut.length ?? 0)})` },
                { id: 'REGISTRATION', label: 'Registration' },
                { id: 'DYNAMICS', label: 'Dynamics' },
              ] as const).map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setActiveSection(tab.id)}
                  className={`px-4 py-2 rounded-lg text-xs font-bold transition-colors ${
                    activeSection === tab.id
                      ? 'bg-emerald-600 text-white'
                      : 'bg-card border border-border text-slate-400 hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {activeSection === 'ROSTER' && (
              <>
            {/* Filter and Search Controls */}
            <div className="p-4 rounded-xl bg-card border border-border space-y-3">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                {/* Search */}
                <div className="relative flex-1 max-w-md">
                  <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Search player name..."
                    className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-900 border border-slate-700/80 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                  />
                </div>

                {/* Sort dropdown */}
                <div className="flex items-center gap-2 text-xs">
                  <span className="text-slate-400 flex items-center gap-1">
                    <ArrowUpDown className="w-3.5 h-3.5 text-slate-500" /> Sort:
                  </span>
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as any)}
                    className="bg-slate-900 border border-slate-700/80 rounded-lg px-2.5 py-1.5 text-slate-200 focus:outline-none focus:border-emerald-500"
                  >
                    <option value="rating">Overall Rating (OVR)</option>
                    <option value="condition">Match Condition</option>
                    <option value="morale">Morale</option>
                    <option value="age">Age</option>
                    <option value="wage">Weekly Wage</option>
                    <option value="value">Market Value</option>
                    <option value="name">Name</option>
                  </select>
                  <button
                    onClick={() => setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc')}
                    className="p-1.5 rounded-lg bg-slate-900 border border-slate-700/80 text-slate-300 hover:text-white"
                    title={sortOrder === 'asc' ? 'Ascending' : 'Descending'}
                  >
                    {sortOrder === 'asc' ? '↑' : '↓'}
                  </button>
                </div>
              </div>

              {/* Filter Pills */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800">
                {/* Position sector pills */}
                <div className="flex flex-wrap gap-1.5">
                  {(['ALL', 'GK', 'DEF', 'MID', 'ATT'] as const).map((sector) => (
                    <button
                      key={sector}
                      onClick={() => setSectorFilter(sector)}
                      className={`px-3 py-1 text-xs font-semibold rounded-lg transition-colors ${
                        sectorFilter === sector
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-900 text-slate-400 hover:text-white hover:bg-slate-800 border border-slate-800'
                      }`}
                    >
                      {sector === 'ALL' ? 'All Sectors' : sector}
                    </button>
                  ))}
                </div>

                {/* Availability pills */}
                <div className="flex flex-wrap gap-1.5">
                  {(['ALL', 'AVAILABLE', 'INJURED', 'SUSPENDED', 'UNREGISTERED'] as const).map((avail) => (
                    <button
                      key={avail}
                      onClick={() => setAvailabilityFilter(avail)}
                      className={`px-2.5 py-1 text-[11px] font-semibold rounded-lg transition-colors ${
                        availabilityFilter === avail
                          ? 'bg-cyan-600 text-white'
                          : 'bg-slate-900 text-slate-400 hover:text-white hover:bg-slate-800 border border-slate-800'
                      }`}
                    >
                      {avail === 'ALL'
                        ? 'All Statuses'
                        : avail.charAt(0) + avail.slice(1).toLowerCase()}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Players Table (Section 3.B) */}
            <div className="rounded-xl bg-card border border-border overflow-hidden shadow-xl">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-900/90 text-slate-400 uppercase font-mono tracking-wider border-b border-border">
                    <tr>
                      <th className="py-3 px-3 w-12 text-center">Pos</th>
                      <th className="py-3 px-3">Player</th>
                      <th className="py-3 px-2 w-14 text-center">Age</th>
                      <th className="py-3 px-2 w-14 text-center">OVR</th>
                      <th className="py-3 px-2 w-14 text-center">POT</th>
                      <th className="py-3 px-3 w-32">Condition</th>
                      <th className="py-3 px-2 w-16 text-center">Morale</th>
                      <th className="py-3 px-3">Status</th>
                      <th className="py-3 px-3">Contract End</th>
                      <th className="py-3 px-3 text-right">Wage/Wk</th>
                      <th className="py-3 px-3 text-right">Market Value</th>
                      <th className="py-3 px-3 text-center w-16">Profile</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {filteredPlayers.length === 0 ? (
                      <tr>
                        <td colSpan={12} className="py-12 text-center text-slate-500">
                          No players match the selected filters.
                        </td>
                      </tr>
                    ) : (
                      filteredPlayers.map((player) => {
                        const condition = player.condition;
                        let condColor = 'bg-emerald-500';
                        if (condition < 80) condColor = 'bg-amber-500';
                        if (condition < 65) condColor = 'bg-rose-500';

                        return (
                          <tr
                            key={player.id}
                            className="hover:bg-slate-800/40 transition-colors group cursor-pointer"
                            onClick={() => handleInspectPlayer(player.id)}
                          >
                            <td className="py-2.5 px-3 text-center">
                              <span className="font-mono font-bold text-slate-300 px-1.5 py-0.5 rounded bg-slate-800 border border-slate-700">
                                {player.primaryPosition}
                              </span>
                            </td>
                            <td className="py-2.5 px-3">
                              <div className="flex items-center gap-1.5">
                                <span className="font-semibold text-white group-hover:text-emerald-400 transition-colors">
                                  {player.name}
                                </span>
                                {player.loanStatus === 'LOANED_IN' && (
                                  <span className="text-[9px] font-mono px-1 py-0.5 rounded bg-indigo-950/80 text-indigo-300 border border-indigo-800/60">
                                    LOAN
                                  </span>
                                )}
                                {player.affiliationProvenance === 'CUSTOM_DATAPACK' && (
                                  <span className="text-[9px] font-mono px-1 py-0.5 rounded bg-amber-950/80 text-amber-300 border border-amber-800/60" title={`Club affiliation from ${player.datapackName || 'Custom Datapack'}`}>
                                    Pack
                                  </span>
                                )}
                              </div>
                              {player.secondaryPositions && player.secondaryPositions.length > 0 && (
                                <div className="text-[10px] text-slate-400 font-mono">
                                  Also: {player.secondaryPositions.join(', ')}
                                </div>
                              )}
                            </td>
                            <td className="py-2.5 px-2 text-center font-mono text-slate-300">
                              {player.age !== null ? player.age : '—'}
                            </td>
                            <td className="py-2.5 px-2 text-center">
                              <RatingBadge rating={player.overallRating} size="sm" />
                            </td>
                            <td className="py-2.5 px-2 text-center font-mono text-slate-400 text-[11px]">
                              {player.potentialRating}
                            </td>
                            <td className="py-2.5 px-3">
                              <div className="flex items-center gap-2">
                                <div className="w-16 h-1.5 bg-slate-800 rounded-full overflow-hidden">
                                  <div
                                    className={`h-full ${condColor}`}
                                    style={{ width: `${condition}%` }}
                                  />
                                </div>
                                <span className="font-mono text-slate-300 text-[11px]">{condition}%</span>
                              </div>
                            </td>
                            <td className="py-2.5 px-2 text-center font-mono text-cyan-300 text-[11px]">
                              {player.morale}
                            </td>
                            <td className="py-2.5 px-3">
                              {player.isInjured ? (
                                <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-rose-950/80 text-rose-400 border border-rose-800/60 flex items-center gap-1 w-max">
                                  <AlertTriangle className="w-3 h-3" /> Injured ({player.injuryDaysRemaining ? `${player.injuryDaysRemaining}d` : 'Medical'})
                                </span>
                              ) : player.isSuspended ? (
                                <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-amber-950/80 text-amber-400 border border-amber-800/60 w-max">
                                  Suspended ({player.suspensionMatchesRemaining ?? 1}m)
                                </span>
                              ) : player.registrationCategory === 'AGE_VERIFICATION_REQUIRED' ? (
                                <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-rose-950/80 text-rose-300 border border-rose-800/60 flex items-center gap-1 w-max" title="Unknown date of birth; registration requires official age verification">
                                  <AlertTriangle className="w-3 h-3" /> Verification Req
                                </span>
                              ) : !player.isRegistered ? (
                                <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-800 text-slate-400 border border-slate-700 w-max">
                                  Unregistered
                                </span>
                              ) : player.registrationCategory === 'YOUTH_EXEMPT' ? (
                                <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-cyan-950/60 text-cyan-300 border border-cyan-800/40 flex items-center gap-1 w-max">
                                  <UserCheck className="w-3 h-3" /> U21 Exempt
                                </span>
                              ) : (
                                <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-950/60 text-emerald-400 border border-emerald-800/40 flex items-center gap-1 w-max">
                                  <UserCheck className="w-3 h-3" /> Senior Reg
                                </span>
                              )}
                            </td>
                            <td className="py-2.5 px-3 font-mono text-slate-400 text-[11px]">
                              {player.contractExpiry}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono font-medium text-slate-200">
                              {formatCurrencyEur(player.wageWeeklyEur)}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono text-slate-300">
                              {formatCurrencyEur(player.marketValueEur)}
                            </td>
                            <td className="py-2.5 px-3 text-center" onClick={(e) => e.stopPropagation()}>
                              <button
                                onClick={() => handleInspectPlayer(player.id)}
                                className="p-1 rounded text-slate-400 hover:text-emerald-400 hover:bg-slate-800 transition-colors"
                                title="Inspect Attributes & Profile"
                              >
                                <Eye className="w-4 h-4" />
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
              </>
            )}

            {activeSection === 'DEPTH' && squadData.depth && (
              <div className="space-y-4">
                {squadData.depth.alerts.length > 0 && (
                  <div className="p-4 rounded-xl bg-amber-950/30 border border-amber-800/50 space-y-1 text-xs text-amber-200">
                    <p className="font-bold text-amber-300">Squad Depth Alerts</p>
                    {squadData.depth.alerts.map((al, idx) => (
                      <p key={idx}>• {al}</p>
                    ))}
                  </div>
                )}
                <div className="rounded-xl bg-card border border-border overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-900/90 text-slate-400 uppercase font-mono border-b border-border">
                      <tr>
                        <th className="py-2.5 px-3">Position</th>
                        <th className="py-2.5 px-3 text-center">Eligible Natural</th>
                        <th className="py-2.5 px-3 text-center">Secondary Cover</th>
                        <th className="py-2.5 px-3 text-center">Injured</th>
                        <th className="py-2.5 px-3 text-center">Suspended</th>
                        <th className="py-2.5 px-3 text-center">Unregistered</th>
                        <th className="py-2.5 px-3 text-center">Expiring (&le;12m)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/60">
                      {squadData.depth.positions.map((row) => (
                        <tr key={row.position} className="hover:bg-slate-800/30">
                          <td className="py-2 px-3 font-mono font-bold text-white">{row.position}</td>
                          <td className={`py-2 px-3 text-center font-mono font-bold ${row.naturalEligibleCount === 0 ? 'text-rose-400' : 'text-emerald-400'}`}>
                            {row.naturalEligibleCount}
                          </td>
                          <td className="py-2 px-3 text-center font-mono text-cyan-300">{row.secondaryEligibleCount}</td>
                          <td className="py-2 px-3 text-center font-mono text-slate-400">{row.injuredCount}</td>
                          <td className="py-2 px-3 text-center font-mono text-slate-400">{row.suspendedCount}</td>
                          <td className="py-2 px-3 text-center font-mono text-slate-400">{row.unregisteredCount}</td>
                          <td className="py-2 px-3 text-center font-mono text-amber-300">{row.expiringContractsCount}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {activeSection === 'LOANS' && squadData.loans && (
              <div className="space-y-4">
                {loanFeedback && (
                  <div className={`p-3 rounded-xl text-xs border ${loanFeedback.type === 'ok' ? 'bg-emerald-950/40 border-emerald-700 text-emerald-300' : 'bg-rose-950/40 border-rose-700 text-rose-300'}`}>
                    {loanFeedback.text}
                  </div>
                )}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <div className="rounded-xl bg-card border border-border p-4 space-y-3">
                    <h3 className="text-sm font-bold text-white">Loaned In ({squadData.loans.loanedIn.length})</h3>
                    {squadData.loans.loanedIn.length === 0 ? (
                      <p className="text-xs text-slate-500">No players currently loaned in. Submit loan proposals via Scouting.</p>
                    ) : (
                      <div className="space-y-2 text-xs">
                        {squadData.loans.loanedIn.map((l) => (
                          <div key={l.id} className="p-3 rounded-lg bg-slate-900/70 border border-border/60 flex items-center justify-between gap-2">
                            <div>
                              <p className="font-bold text-white">{l.playerName} ({l.primaryPosition}, OVR {l.overallRating})</p>
                              <p className="text-[11px] text-slate-400">From {l.parentClubName} • Wage {l.wageContributionPct}% • Ends {l.endDate}</p>
                            </div>
                            <span className="px-2 py-0.5 rounded bg-indigo-950 text-indigo-300 text-[10px] font-mono">ACTIVE</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="rounded-xl bg-card border border-border p-4 space-y-3">
                    <h3 className="text-sm font-bold text-white">Loaned Out ({squadData.loans.loanedOut.length})</h3>
                    {squadData.loans.loanedOut.length === 0 ? (
                      <p className="text-xs text-slate-500">No players currently loaned out.</p>
                    ) : (
                      <div className="space-y-2 text-xs">
                        {squadData.loans.loanedOut.map((l) => (
                          <div key={l.id} className="p-3 rounded-lg bg-slate-900/70 border border-border/60 flex items-center justify-between gap-2">
                            <div>
                              <p className="font-bold text-white">{l.playerName} ({l.primaryPosition}, OVR {l.overallRating})</p>
                              <p className="text-[11px] text-slate-400">At {l.borrowingClubName} • Wage {l.wageContributionPct}% • Ends {l.endDate}</p>
                            </div>
                            {l.canBeRecalled ? (
                              <button
                                type="button"
                                disabled={recallingLoanId === l.id}
                                onClick={() => handleRecallLoan(l.id)}
                                className="px-3 py-1.5 rounded bg-amber-600 hover:bg-amber-500 text-white text-[11px] font-bold shrink-0"
                              >
                                {recallingLoanId === l.id ? 'Recalling...' : 'Recall'}
                              </button>
                            ) : (
                              <span className="text-[10px] text-slate-500">No Recall</span>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {activeSection === 'REGISTRATION' && (
              <div className="space-y-4">
                {!regData ? (
                  <div className="p-8 text-center text-xs text-slate-400">Loading competition registration rules...</div>
                ) : (
                  <>
                    <div className="rounded-xl bg-card border border-border p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                      <div className="space-y-1">
                        <p className="font-bold text-white text-sm">{regData.competitionName} ({regData.season})</p>
                        <p className="text-slate-400">
                          Max Senior: <strong className="text-white">{regData.rules.maxSquadSize}</strong> •
                          Min Homegrown: <strong className="text-white">{regData.rules.minHomegrownPlayers}</strong> •
                          Max Non-EU: <strong className="text-white">{regData.rules.foreignPlayerLimit ?? 'Unlimited'}</strong> •
                          Window: <strong className={regData.isRegistrationWindowOpen ? 'text-emerald-400' : 'text-rose-400'}>{regData.isRegistrationWindowOpen ? 'OPEN' : 'CLOSED'}</strong>
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={regSubmitting || !regData.isRegistrationWindowOpen}
                        onClick={handleSubmitRegistration}
                        className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white font-bold text-xs"
                      >
                        {regSubmitting ? 'Submitting...' : `Submit Registration (${regSelectedIds.length})`}
                      </button>
                    </div>

                    {regFeedback && (
                      <div className={`p-3 rounded-xl text-xs border ${regFeedback.type === 'ok' ? 'bg-emerald-950/40 border-emerald-700 text-emerald-300' : 'bg-rose-950/40 border-rose-700 text-rose-300'}`}>
                        {regFeedback.text}
                      </div>
                    )}

                    <div className="rounded-xl bg-card border border-border overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-900/90 text-slate-400 uppercase font-mono border-b border-border">
                          <tr>
                            <th className="py-2.5 px-3 w-10 text-center">Reg</th>
                            <th className="py-2.5 px-3">Player</th>
                            <th className="py-2.5 px-3 text-center">Pos</th>
                            <th className="py-2.5 px-3 text-center">Age</th>
                            <th className="py-2.5 px-3">Homegrown</th>
                            <th className="py-2.5 px-3">Category</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border/60">
                          {regData.players.map((rp) => {
                            const checked = regSelectedIds.includes(rp.id);
                            return (
                              <tr key={rp.id} className="hover:bg-slate-800/30">
                                <td className="py-2 px-3 text-center">
                                  <input
                                    type="checkbox"
                                    disabled={!regData.isRegistrationWindowOpen}
                                    checked={checked}
                                    onChange={(e) => {
                                      setRegSelectedIds((prev) =>
                                        e.target.checked ? [...prev, rp.id] : prev.filter((id) => id !== rp.id)
                                      );
                                    }}
                                  />
                                </td>
                                <td className="py-2 px-3 font-semibold text-white">{rp.name}</td>
                                <td className="py-2 px-3 text-center font-mono text-slate-300">{rp.primaryPosition}</td>
                                <td className="py-2 px-3 text-center font-mono text-slate-400">{rp.age ?? 'N/A'}</td>
                                <td className="py-2 px-3 font-mono text-slate-300">{rp.homegrownClassification}</td>
                                <td className="py-2 px-3 text-[11px]">
                                  {rp.isAgeVerificationRequired ? (
                                    <span className="text-rose-400 font-semibold">Age Verification Req</span>
                                  ) : rp.isYouthExempt ? (
                                    <span className="text-cyan-400 font-semibold">U21 Exempt</span>
                                  ) : checked ? (
                                    <span className="text-emerald-400 font-semibold">Senior Registered</span>
                                  ) : (
                                    <span className="text-slate-500">Unregistered</span>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}
              </div>
            )}

            {activeSection === 'DYNAMICS' && (
              <div className="space-y-4">
                {!dynamicsData ? (
                  <div className="p-8 text-center text-xs text-slate-400 rounded-xl bg-card border border-border">
                    Loading dressing-room dynamics...
                  </div>
                ) : (
                  <>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      <div className="p-3.5 rounded-xl bg-card border border-border">
                        <span className="text-xs text-slate-400 block">Team Atmosphere</span>
                        <span className={`text-2xl font-extrabold mt-1 block ${dynamicsData.atmosphere >= 65 ? 'text-emerald-400' : dynamicsData.atmosphere >= 45 ? 'text-amber-400' : 'text-rose-400'}`}>
                          {dynamicsData.atmosphere}/100
                        </span>
                      </div>
                      <div className="p-3.5 rounded-xl bg-card border border-border">
                        <span className="text-xs text-slate-400 block">Squad Cohesion</span>
                        <span className="text-2xl font-extrabold text-cyan-400 mt-1 block">
                          {dynamicsData.cohesion}/100
                        </span>
                      </div>
                      <div className="p-3.5 rounded-xl bg-card border border-border">
                        <span className="text-xs text-slate-400 block">Managerial Support</span>
                        <span className={`text-2xl font-extrabold mt-1 block ${dynamicsData.managerialSupport >= 60 ? 'text-emerald-400' : dynamicsData.managerialSupport >= 45 ? 'text-amber-400' : 'text-rose-400'}`}>
                          {dynamicsData.managerialSupport}/100
                        </span>
                      </div>
                      <div className="p-3.5 rounded-xl bg-card border border-border">
                        <span className="text-xs text-slate-400 block">Leadership Stability</span>
                        <span className="text-2xl font-extrabold text-white mt-1 block">
                          {dynamicsData.leadershipStability}/100
                        </span>
                      </div>
                    </div>

                    {dynamicsData.activeTensions.length > 0 && (
                      <div className="p-3.5 rounded-xl bg-rose-950/30 border border-rose-800/50 space-y-1">
                        <span className="text-xs font-bold text-rose-300 flex items-center gap-1.5">
                          <AlertTriangle className="w-4 h-4" /> Squad Concerns
                        </span>
                        <ul className="text-xs text-rose-200 list-disc list-inside">
                          {dynamicsData.activeTensions.map((t) => (
                            <li key={t}>{t}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                      <div className="p-4 rounded-xl bg-card border border-border space-y-3">
                        <h3 className="text-sm font-bold text-white">Squad Hierarchy</h3>
                        <div className="space-y-3">
                          {dynamicsData.hierarchy.map((group) => (
                            <div key={group.tier} className="space-y-1.5">
                              <div className="flex items-center justify-between text-xs">
                                <span className="font-semibold text-slate-300">{group.label}</span>
                                <span className="text-[11px] text-slate-500">{group.players.length}</span>
                              </div>
                              {group.players.length === 0 ? (
                                <div className="text-[11px] text-slate-500 italic">None</div>
                              ) : (
                                <div className="flex flex-wrap gap-1.5">
                                  {group.players.map((p) => (
                                    <button
                                      key={p.id}
                                      onClick={() => handleInspectPlayer(p.id)}
                                      className="px-2 py-1 rounded bg-slate-800/80 hover:bg-slate-700 border border-slate-700 text-xs text-slate-200 flex items-center gap-1.5"
                                    >
                                      <span className="font-mono text-[10px] text-cyan-400">{p.position}</span>
                                      <span>{p.name}</span>
                                    </button>
                                  ))}
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>

                      <div className="space-y-4">
                        <div className="p-4 rounded-xl bg-card border border-border space-y-3">
                          <h3 className="text-sm font-bold text-white">Social Groups</h3>
                          <div className="space-y-2.5">
                            {dynamicsData.socialGroups.map((sg) => (
                              <div key={sg.id} className="p-3 rounded-lg bg-slate-900/60 border border-slate-800 space-y-1">
                                <div className="flex items-center justify-between text-xs">
                                  <span className="font-semibold text-white">{sg.name}</span>
                                  <span className="text-emerald-400 font-mono">Cohesion {sg.cohesion}%</span>
                                </div>
                                <div className="text-[11px] text-slate-400">
                                  {sg.members.length} members{sg.leaderName ? ` • Anchor: ${sg.leaderName}` : ''}
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>

                        <div className="p-4 rounded-xl bg-card border border-border space-y-2">
                          <h3 className="text-sm font-bold text-white">Recent Dressing-Room Events</h3>
                          {dynamicsData.recentEvents.length === 0 ? (
                            <p className="text-xs text-slate-500">No major dressing-room events recorded yet.</p>
                          ) : (
                            <div className="space-y-2 max-h-48 overflow-y-auto">
                              {dynamicsData.recentEvents.map((ev) => (
                                <div key={ev.id} className="p-2.5 rounded bg-slate-900/50 border border-slate-800 text-xs">
                                  <div className="flex justify-between text-[11px] text-slate-400">
                                    <span>{ev.type.replace(/_/g, ' ')}</span>
                                    <span>{ev.date}</span>
                                  </div>
                                  <p className="text-slate-200 mt-0.5">{ev.summary}</p>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  </>
                )}
              </div>
            )}
          </>
        ) : null}
      </main>

      {/* Player Profile Modal */}
      {selectedPlayer && (
        <PlayerProfileModal
          player={selectedPlayer}
          saveId={saveId}
          onContractRenewed={fetchSquad}
          onClose={() => setSelectedPlayer(null)}
        />
      )}
    </div>
  );
}
