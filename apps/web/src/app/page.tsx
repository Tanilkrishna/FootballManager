'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Navbar } from '@/components/layout/Navbar';
import { ClubBadge } from '@/components/shared/ClubBadge';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { AlertBanner } from '@/components/shared/AlertBanner';
import { EmptyState, LoadingSkeleton } from '@/components/shared/States';
import { formatDate } from '@/lib/formatting';
import {
  Play,
  Plus,
  Clock,
  ArrowRight,
  Trash2,
  Search,
  ChevronLeft,
  ChevronRight,
  Trophy,
  Globe2,
  Users,
  ShieldCheck,
} from 'lucide-react';

interface CareerSave {
  id: string;
  name: string;
  season: string;
  currentDate: string;
  clubId: string;
  clubName: string;
  managerName: string;
  updatedAt: string;
}

const SAVES_PER_PAGE = 12;

export default function HomePage() {
  const [saves, setSaves] = useState<CareerSave[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<'recent' | 'season' | 'club'>('recent');
  const [page, setPage] = useState(1);

  const [deleteTarget, setDeleteTarget] = useState<CareerSave | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const loadSaves = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await fetch('/api/careers', { cache: 'no-store' });
      if (!res.ok) throw new Error('Unable to load your saved careers.');
      const data = await res.json();
      setSaves(data.saves || []);
    } catch (err) {
      setLoadError((err as Error).message || 'Network error while loading career saves.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSaves();
  }, []);

  const mostRecentSave = useMemo(() => {
    if (saves.length === 0) return null;
    return [...saves].sort(
      (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
    )[0];
  }, [saves]);

  const filteredSaves = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = q
      ? saves.filter(
          (s) =>
            s.name?.toLowerCase().includes(q) ||
            s.clubName?.toLowerCase().includes(q) ||
            s.managerName?.toLowerCase().includes(q) ||
            s.season?.toLowerCase().includes(q)
        )
      : [...saves];

    list.sort((a, b) => {
      if (sortBy === 'club') return (a.clubName || '').localeCompare(b.clubName || '');
      if (sortBy === 'season') return (b.season || '').localeCompare(a.season || '');
      return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
    });
    return list;
  }, [saves, search, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filteredSaves.length / SAVES_PER_PAGE));
  const safePage = Math.min(page, totalPages);
  const paginatedSaves = filteredSaves.slice(
    (safePage - 1) * SAVES_PER_PAGE,
    safePage * SAVES_PER_PAGE
  );

  useEffect(() => {
    setPage(1);
  }, [search, sortBy]);

  const confirmDeleteSave = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      const res = await fetch(`/api/careers/${deleteTarget.id}`, { method: 'DELETE' });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setDeleteError(json.error || 'Failed to delete career save.');
        return;
      }
      setSaves((prev) => prev.filter((s) => s.id !== deleteTarget.id));
      setDeleteTarget(null);
    } catch {
      setDeleteError('Network error while deleting career save.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="min-h-screen bg-background text-slate-100 flex flex-col">
      <Navbar />

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10">
        {/* Hero */}
        <section className="text-center py-10 sm:py-12 px-4 rounded-3xl bg-gradient-to-b from-card/90 to-card/30 border border-border shadow-2xl relative overflow-hidden mb-8">
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-emerald-500/10 via-transparent to-transparent pointer-events-none" />

          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs font-semibold mb-5">
            <span className="w-2 h-2 rounded-full bg-emerald-400" />
            Single-Player Football Management
          </div>

          <h1 className="text-3xl sm:text-5xl font-black text-white tracking-tight mb-3">
            FOOTBALL <span className="text-emerald-400">MANAGER</span>
          </h1>

          <p className="text-sm sm:text-base text-slate-400 max-w-2xl mx-auto mb-7 leading-relaxed">
            Take charge of your club, shape your tactics, build a title-winning squad, and guide your career across seasons.
          </p>

          <div className="flex flex-wrap items-center justify-center gap-3">
            <Link
              href="/career/new"
              className="px-7 py-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-500 active:scale-[0.98] text-white font-extrabold text-sm tracking-wide transition-all shadow-xl shadow-emerald-900/40 flex items-center gap-2"
            >
              <Plus className="w-5 h-5" />
              <span>Start New Career</span>
            </Link>

            {mostRecentSave && (
              <Link
                href={`/career/${mostRecentSave.id}/dashboard`}
                className="px-6 py-3.5 rounded-2xl bg-card hover:bg-card-hover border border-emerald-500/35 text-slate-100 font-bold text-sm transition-colors flex items-center gap-2"
              >
                <Play className="w-4 h-4 text-emerald-400" />
                <span>Continue: {mostRecentSave.clubName || mostRecentSave.name}</span>
              </Link>
            )}
          </div>
        </section>

        {/* World highlights */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-10">
          <div className="p-4 rounded-2xl bg-card border border-border flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400 shrink-0">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <span className="text-xs font-bold text-white block">Full Squads</span>
              <span className="text-[11px] text-slate-400">Detailed player profiles</span>
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-card border border-border flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-cyan-500/10 border border-cyan-500/20 flex items-center justify-center text-cyan-400 shrink-0">
              <Globe2 className="w-5 h-5" />
            </div>
            <div>
              <span className="text-xs font-bold text-white block">Multi-League</span>
              <span className="text-[11px] text-slate-400">Global club ecosystem</span>
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-card border border-border flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-400 shrink-0">
              <Trophy className="w-5 h-5" />
            </div>
            <div>
              <span className="text-xs font-bold text-white block">Deep Careers</span>
              <span className="text-[11px] text-slate-400">Multi-season progression</span>
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-card border border-border flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-400 shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <span className="text-xs font-bold text-white block">Isolated Saves</span>
              <span className="text-[11px] text-slate-400">Independent career worlds</span>
            </div>
          </div>
        </div>

        {/* Career Saves */}
        <section id="saved-careers" className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border pb-3">
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-emerald-400" />
              <h2 className="text-sm font-bold uppercase tracking-wider text-slate-200">
                Career Saves
              </h2>
              <span className="text-xs font-mono text-slate-500">({filteredSaves.length})</span>
            </div>

            {saves.length > 0 && (
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search club, manager, season..."
                    aria-label="Search career saves"
                    className="pl-8 pr-3 py-1.5 rounded-lg bg-card border border-border text-xs text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-emerald-500 w-full sm:w-56"
                  />
                </div>
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as 'recent' | 'season' | 'club')}
                  aria-label="Sort career saves"
                  className="px-3 py-1.5 rounded-lg bg-card border border-border text-xs text-slate-200 focus:outline-none focus:border-emerald-500"
                >
                  <option value="recent">Most Recently Played</option>
                  <option value="season">Latest Season</option>
                  <option value="club">Club Name (A–Z)</option>
                </select>
              </div>
            )}
          </div>

          {loadError && (
            <AlertBanner variant="error" message={loadError} onRetry={loadSaves} />
          )}

          {loading ? (
            <LoadingSkeleton label="Loading saved careers..." />
          ) : saves.length === 0 ? (
            <EmptyState
              title="No career saves yet"
              description="Start a new career to create your manager profile and take charge of your first club."
              action={
                <Link
                  href="/career/new"
                  className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs inline-flex items-center gap-1.5 transition-colors"
                >
                  <Plus className="w-4 h-4" />
                  <span>Create First Career</span>
                </Link>
              }
            />
          ) : filteredSaves.length === 0 ? (
            <EmptyState
              title="No matching saves"
              description={`No career saves matched "${search}". Try clearing your search filter.`}
            />
          ) : (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {paginatedSaves.map((save) => {
                  const shortCode = (save.clubName || save.name || 'CLB')
                    .replace(/[^A-Za-z]/g, '')
                    .slice(0, 3)
                    .toUpperCase();
                  return (
                    <div
                      key={save.id}
                      className="p-4 sm:p-5 rounded-2xl bg-card border border-border hover:border-border-accent hover:bg-card-hover transition-all flex flex-col justify-between gap-4"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <ClubBadge
                            name={save.clubName || save.name}
                            shortName={shortCode || 'FBM'}
                            size="md"
                          />
                          <div className="min-w-0">
                            <h3 className="text-sm sm:text-base font-extrabold text-white leading-tight truncate">
                              {save.clubName || save.name}
                            </h3>
                            <p className="text-xs text-slate-400 truncate mt-0.5">
                              {save.managerName} · <span className="text-slate-500">{save.name}</span>
                            </p>
                          </div>
                        </div>

                        <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700 shrink-0">
                          {save.season}
                        </span>
                      </div>

                      <div className="pt-3 border-t border-border/50 flex flex-wrap items-center justify-between text-xs text-slate-400 gap-2">
                        <span className="font-mono text-[11px]">
                          {formatDate(save.currentDate)}
                        </span>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setDeleteError(null);
                              setDeleteTarget(save);
                            }}
                            aria-label={`Delete career save ${save.name}`}
                            className="px-3 py-1.5 rounded-xl bg-rose-950/50 hover:bg-rose-900/60 border border-rose-500/30 text-rose-300 font-semibold text-xs flex items-center gap-1 transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Delete</span>
                          </button>

                          <Link
                            href={`/career/${save.id}/dashboard`}
                            className="px-4 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center gap-1.5 transition-all"
                          >
                            <span>Load</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </Link>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {totalPages > 1 && (
                <div className="flex items-center justify-between pt-2 text-xs text-slate-400">
                  <span>
                    Page <strong className="text-slate-200">{safePage}</strong> of{' '}
                    <strong className="text-slate-200">{totalPages}</strong>
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={safePage <= 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      className="px-3 py-1.5 rounded-lg bg-card border border-border hover:bg-card-hover disabled:opacity-40 flex items-center gap-1"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                      Prev
                    </button>
                    <button
                      type="button"
                      disabled={safePage >= totalPages}
                      onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                      className="px-3 py-1.5 rounded-lg bg-card border border-border hover:bg-card-hover disabled:opacity-40 flex items-center gap-1"
                    >
                      Next
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </section>
      </main>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Career Save?"
        description={
          deleteTarget
            ? `Permanently delete "${deleteTarget.name}" (${deleteTarget.clubName || 'Club'}, Season ${deleteTarget.season})?`
            : ''
        }
        consequences={[
          'All match history, transfers, and archived seasons for this save will be removed.',
          'Other saved careers will not be affected.',
        ]}
        confirmLabel="Delete Permanently"
        variant="danger"
        pending={deleting}
        error={deleteError}
        onConfirm={confirmDeleteSave}
        onCancel={() => setDeleteTarget(null)}
      />

      <footer className="border-t border-border py-6 px-4 text-center text-xs text-slate-500">
        Football Manager • Single-Player Career Edition
      </footer>
    </div>
  );
}
