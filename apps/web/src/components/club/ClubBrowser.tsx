'use client';

import React, { useState, useEffect } from 'react';
import { ClubBadge } from '../shared/ClubBadge';
import { ClubDetailModal } from './ClubDetailModal';
import { formatCurrency } from '@/lib/formatting';
import { Search, Filter, ArrowUpDown, ChevronLeft, ChevronRight, Loader2, Info } from 'lucide-react';

interface ClubBrowserProps {
  selectedClub: any;
  onSelectClub: (club: any) => void;
  onBack: () => void;
  onNext: () => void;
}

export function ClubBrowser({
  selectedClub,
  onSelectClub,
  onBack,
  onNext,
}: ClubBrowserProps) {
  const [clubs, setClubs] = useState<any[]>([]);
  const [competitions, setCompetitions] = useState<any[]>([]);
  const [countries, setCountries] = useState<string[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters state
  const [search, setSearch] = useState('');
  const [competitionId, setCompetitionId] = useState('');
  const [country, setCountry] = useState('');
  const [sortBy, setSortBy] = useState('reputation');
  const [sortOrder, setSortOrder] = useState('desc');

  // Modal inspection state
  const [inspectingClubId, setInspectingClubId] = useState<string | null>(null);

  const fetchClubs = () => {
    setLoading(true);
    const params = new URLSearchParams({
      page: String(page),
      limit: '12',
      sortBy,
      sortOrder,
    });

    if (search.trim()) params.set('search', search.trim());
    if (competitionId) params.set('competitionId', competitionId);
    if (country) params.set('country', country);

    setLoading(true);
    setError(null);
    fetch(`/api/clubs?${params.toString()}`)
      .then(async (res) => {
        if (!res.ok) throw new Error('Unable to load clubs. Please try again.');
        return res.json();
      })
      .then((data) => {
        setClubs(data.clubs || []);
        setTotal(data.total || 0);
        setTotalPages(data.totalPages || 1);
        if (data.availableCompetitions) setCompetitions(data.availableCompetitions);
        if (data.availableCountries) setCountries(data.availableCountries);
        setLoading(false);
      })
      .catch((err) => {
        console.error('Failed to load clubs:', err);
        setError((err as Error).message || 'Network error while loading clubs.');
        setLoading(false);
      });
  };

  useEffect(() => {
    fetchClubs();
  }, [page, competitionId, country, sortBy, sortOrder]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    fetchClubs();
  };

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      {/* Header */}
      <div className="border-b border-border pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-extrabold text-white tracking-tight">
            Select Your Club
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Browse available clubs across European leagues and compare budgets, squads, and ambition.
          </p>
        </div>

        {error && (
          <div role="alert" className="w-full sm:w-auto px-3 py-2 rounded-lg bg-rose-950/40 border border-rose-500/40 text-xs text-rose-200 flex items-center gap-2">
            <span>{error}</span>
            <button type="button" onClick={fetchClubs} className="underline font-semibold hover:text-white">Retry</button>
          </div>
        )}

        {selectedClub && (
          <div className="flex items-center gap-3 bg-emerald-950/30 border border-emerald-500/40 px-3.5 py-2 rounded-xl">
            <ClubBadge
              name={selectedClub.name}
              shortName={selectedClub.shortName}
              primaryColor={selectedClub.primaryColor}
              secondaryColor={selectedClub.secondaryColor}
              size="sm"
            />
            <div className="text-xs">
              <span className="text-[10px] uppercase font-bold text-emerald-400 block leading-tight">
                Selected Club
              </span>
              <span className="font-bold text-white">{selectedClub.name}</span>
            </div>
            <button
              onClick={onNext}
              className="ml-2 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs transition-colors"
            >
              Confirm →
            </button>
          </div>
        )}
      </div>

      {/* Filter and Search Bar */}
      <div className="p-4 rounded-xl bg-card border border-border space-y-3">
        <form onSubmit={handleSearchSubmit} className="flex gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by club name or short code (e.g. Arsenal, Real Madrid, MCI)..."
              className="w-full pl-9 pr-4 py-2.5 rounded-xl bg-card-hover border border-border text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500/80 transition-colors"
            />
          </div>
          <button
            type="submit"
            className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs transition-colors shrink-0"
          >
            Search
          </button>
        </form>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
          {/* Competition Filter */}
          <select
            value={competitionId}
            onChange={(e) => {
              setCompetitionId(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 rounded-lg bg-card-hover border border-border text-slate-200 focus:outline-none focus:border-emerald-500/80"
          >
            <option value="">All Competitions</option>
            {competitions.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          {/* Country Filter */}
          <select
            value={country}
            onChange={(e) => {
              setCountry(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 rounded-lg bg-card-hover border border-border text-slate-200 focus:outline-none focus:border-emerald-500/80"
          >
            <option value="">All Countries</option>
            {countries.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          {/* Sort By Filter */}
          <select
            value={sortBy}
            onChange={(e) => {
              setSortBy(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 rounded-lg bg-card-hover border border-border text-slate-200 focus:outline-none focus:border-emerald-500/80"
          >
            <option value="reputation">Sort: Reputation</option>
            <option value="squadValue">Sort: Squad Value</option>
            <option value="budget">Sort: Transfer Budget</option>
            <option value="name">Sort: Club Name</option>
          </select>

          {/* Sort Order */}
          <select
            value={sortOrder}
            onChange={(e) => {
              setSortOrder(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 rounded-lg bg-card-hover border border-border text-slate-200 focus:outline-none focus:border-emerald-500/80"
          >
            <option value="desc">Highest First</option>
            <option value="asc">Lowest First</option>
          </select>
        </div>
      </div>

      {/* Clubs Grid */}
      {loading ? (
        <div className="flex flex-col items-center justify-center py-20 text-slate-400">
          <Loader2 className="w-8 h-8 animate-spin text-emerald-400 mb-2" />
          <p className="text-sm">Loading clubs from database...</p>
        </div>
      ) : clubs.length === 0 ? (
        <div className="p-12 text-center rounded-xl bg-card border border-dashed border-border">
          <p className="text-sm text-slate-300 font-semibold">No clubs found matching your filters.</p>
          <p className="text-xs text-slate-500 mt-1">Try clearing search parameters or selecting All Competitions.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {clubs.map((club) => {
            const isSelected = selectedClub?.id === club.id;

            return (
              <div
                key={club.id}
                className={`p-4 rounded-xl border transition-all flex flex-col justify-between ${
                  isSelected
                    ? 'bg-emerald-950/20 border-emerald-500 shadow-md shadow-emerald-950/40 ring-1 ring-emerald-500'
                    : 'bg-card border-border hover:border-slate-600 hover:bg-card-hover'
                }`}
              >
                <div>
                  {/* Top info */}
                  <div className="flex items-start justify-between gap-3 mb-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <ClubBadge
                        name={club.name}
                        shortName={club.shortName}
                        primaryColor={club.primaryColor}
                        secondaryColor={club.secondaryColor}
                        size="md"
                      />
                      <div className="min-w-0">
                        <h3 className="text-sm font-bold text-white truncate leading-tight">
                          {club.name}
                        </h3>
                        <p className="text-[11px] text-slate-400 truncate">
                          {club.competitionName}
                        </p>
                      </div>
                    </div>

                    <span className="shrink-0 font-mono text-[11px] font-bold px-1.5 py-0.5 rounded bg-slate-800 text-amber-400 border border-slate-700">
                      ★ {club.reputation}
                    </span>
                  </div>

                  {/* Financial & Squad Stats */}
                  <div className="grid grid-cols-2 gap-2 text-xs py-2 border-y border-border/50 font-mono">
                    <div>
                      <span className="text-[10px] text-slate-500 block uppercase">Budget</span>
                      <span className="font-bold text-emerald-400">
                        {formatCurrency(club.transferBudgetEur)}
                      </span>
                    </div>

                    <div>
                      <span className="text-[10px] text-slate-500 block uppercase">Squad Value</span>
                      <span className="font-bold text-slate-200">
                        {formatCurrency(club.squadValueEur)}
                      </span>
                    </div>

                    <div>
                      <span className="text-[10px] text-slate-500 block uppercase">Wage Budget</span>
                      <span className="font-bold text-cyan-400">
                        {formatCurrency(club.weeklyWageBudgetEur)}/wk
                      </span>
                    </div>

                    <div>
                      <span className="text-[10px] text-slate-500 block uppercase">Squad Size</span>
                      <span className="font-bold text-slate-300">
                        {club.squadSize} Players
                      </span>
                    </div>
                  </div>
                </div>

                {/* Card Actions */}
                <div className="flex items-center gap-2 mt-4 pt-2">
                  <button
                    onClick={() => setInspectingClubId(club.id)}
                    className="flex-1 px-3 py-1.5 rounded-lg bg-card-hover border border-border text-xs text-slate-300 hover:text-white hover:border-slate-500 transition-colors flex items-center justify-center gap-1.5"
                  >
                    <Info className="w-3.5 h-3.5" />
                    <span>Inspect</span>
                  </button>

                  <button
                    onClick={() => onSelectClub(club)}
                    className={`flex-1 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                      isSelected
                        ? 'bg-emerald-600 text-white shadow-md shadow-emerald-950'
                        : 'bg-white/10 hover:bg-emerald-600 hover:text-white text-slate-200'
                    }`}
                  >
                    {isSelected ? '✓ Selected' : 'Select Club'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Pagination Bar */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between border-t border-border pt-4 text-xs font-mono text-slate-400">
          <span>
            Showing {(page - 1) * 12 + 1} - {Math.min(page * 12, total)} of {total} clubs
          </span>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setPage(Math.max(1, page - 1))}
              disabled={page <= 1}
              className="px-3 py-1.5 rounded-lg bg-card border border-border disabled:opacity-40 disabled:cursor-not-allowed hover:bg-card-hover"
            >
              Previous
            </button>
            <span>
              Page {page} of {totalPages}
            </span>
            <button
              onClick={() => setPage(Math.min(totalPages, page + 1))}
              disabled={page >= totalPages}
              className="px-3 py-1.5 rounded-lg bg-card border border-border disabled:opacity-40 disabled:cursor-not-allowed hover:bg-card-hover"
            >
              Next
            </button>
          </div>
        </div>
      )}

      {/* Navigation Buttons */}
      <div className="flex items-center justify-between pt-4 border-t border-border">
        <button
          onClick={onBack}
          className="px-5 py-2.5 rounded-xl bg-card border border-border hover:bg-card-hover text-xs font-semibold text-slate-300 transition-colors"
        >
          ← Back to Manager Profile
        </button>

        {selectedClub && (
          <button
            onClick={onNext}
            className="px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 active:scale-[0.98] text-white font-bold text-xs tracking-wide transition-all shadow-lg shadow-emerald-900/30 flex items-center gap-2"
          >
            <span>Proceed to Confirmation ({selectedClub.name})</span>
            <span>→</span>
          </button>
        )}
      </div>

      {/* Inspect Modal */}
      {inspectingClubId && (
        <ClubDetailModal
          clubId={inspectingClubId}
          onClose={() => setInspectingClubId(null)}
          onSelectClub={(club) => {
            onSelectClub(club);
            setInspectingClubId(null);
          }}
        />
      )}
    </div>
  );
}
