'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import { Trophy, Calendar, History, ListOrdered, ChevronLeft, ChevronRight, ArrowRight } from 'lucide-react';
import { Tabs } from '@/components/shared/Tabs';
import { AlertBanner } from '@/components/shared/AlertBanner';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/components/shared/States';
import { DataTable } from '@/components/shared/DataTable';
import { formatDate, formatEnum } from '@/lib/formatting';

type CompTab = 'standings' | 'fixtures' | 'calendar' | 'history';

const ARCHIVE_PAGE_SIZE = 25;

export default function CompetitionsPage() {
  const params = useParams();
  const searchParams = useSearchParams();
  const saveId = params.saveId as string;

  const initialTab = (searchParams.get('tab') as CompTab) || 'standings';
  const [activeTab, setActiveTab] = useState<CompTab>(
    ['standings', 'fixtures', 'calendar', 'history'].includes(initialTab) ? initialTab : 'standings'
  );

  const [dashboard, setDashboard] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [archiveType, setArchiveType] = useState<'fixtures' | 'players'>('fixtures');
  const [archiveItems, setArchiveItems] = useState<any[]>([]);
  const [archiveOffset, setArchiveOffset] = useState(0);
  const [archiveLoading, setArchiveLoading] = useState(false);
  const [archiveError, setArchiveError] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/careers/${saveId}/dashboard`, { cache: 'no-store' });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to load competition data.');
      setDashboard(json);
    } catch (e: any) {
      setError(e.message || 'Network error loading competitions.');
    } finally {
      setLoading(false);
    }
  }, [saveId]);

  const loadArchives = useCallback(
    async (type: 'fixtures' | 'players', offset: number) => {
      setArchiveLoading(true);
      setArchiveError(null);
      try {
        const res = await fetch(
          `/api/careers/${saveId}/archives?type=${type}&limit=${ARCHIVE_PAGE_SIZE}&offset=${offset}`,
          { cache: 'no-store' }
        );
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || 'Failed to load archived records.');
        setArchiveItems(json.items || []);
      } catch (e: any) {
        setArchiveError(e.message || 'Unable to load archive history.');
      } finally {
        setArchiveLoading(false);
      }
    },
    [saveId]
  );

  useEffect(() => {
    if (saveId) void loadDashboard();
  }, [saveId, loadDashboard]);

  useEffect(() => {
    if (activeTab === 'history' && saveId) {
      void loadArchives(archiveType, archiveOffset);
    }
  }, [activeTab, archiveType, archiveOffset, saveId, loadArchives]);

  const standings: any[] = dashboard?.standings ?? [];
  const nextFixture = dashboard?.nextFixture;
  const calendar = dashboard?.calendar;
  const activity: any[] = dashboard?.recentActivity ?? [];

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      <div>
        <h1 className="text-2xl font-black text-white tracking-tight flex items-center gap-2.5">
          <Trophy className="w-6 h-6 text-emerald-400" />
          Competitions, Calendar &amp; History
        </h1>
        <p className="text-xs text-slate-400 mt-1">
          Full league standings, upcoming fixtures, key calendar dates, and archived season records.
        </p>
      </div>

      <Tabs<CompTab>
        ariaLabel="Competitions sections"
        activeId={activeTab}
        onChange={setActiveTab}
        items={[
          { id: 'standings', label: 'Standings', icon: <ListOrdered className="w-3.5 h-3.5" />, badge: standings.length || undefined },
          { id: 'fixtures', label: 'Next Fixture', icon: <ArrowRight className="w-3.5 h-3.5" /> },
          { id: 'calendar', label: 'Calendar', icon: <Calendar className="w-3.5 h-3.5" /> },
          { id: 'history', label: 'History & Records', icon: <History className="w-3.5 h-3.5" /> },
        ]}
      />

      {loading ? (
        <LoadingSkeleton label="Loading competition overview..." />
      ) : error ? (
        <ErrorState message={error} onRetry={loadDashboard} />
      ) : (
        <>
          {activeTab === 'standings' && (
            <div className="space-y-3">
              {standings.length === 0 ? (
                <EmptyState
                  title="No standings available"
                  description="League standings appear once your club is assigned to an active competition."
                />
              ) : (
                <DataTable>
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-border bg-background/60 text-[11px] font-mono uppercase text-slate-400">
                        <th className="py-3 px-3 w-10 text-center">#</th>
                        <th className="py-3 px-3">Club</th>
                        <th className="py-3 px-2 text-center">P</th>
                        <th className="py-3 px-2 text-center">W</th>
                        <th className="py-3 px-2 text-center">D</th>
                        <th className="py-3 px-2 text-center">L</th>
                        <th className="py-3 px-2 text-center hidden sm:table-cell">GF</th>
                        <th className="py-3 px-2 text-center hidden sm:table-cell">GA</th>
                        <th className="py-3 px-2 text-center">GD</th>
                        <th className="py-3 px-3 text-right">Pts</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/50 font-mono">
                      {standings.map((row, idx) => (
                        <tr
                          key={row.clubId || idx}
                          className={
                            row.isUserClub
                              ? 'bg-emerald-500/10 text-white font-bold'
                              : 'hover:bg-card-hover text-slate-200'
                          }
                        >
                          <td className="py-2.5 px-3 text-center">{row.position ?? idx + 1}</td>
                          <td className="py-2.5 px-3 font-sans">
                            {row.clubName || row.name}
                            {row.isUserClub && (
                              <span className="ml-2 text-[10px] font-mono px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300">
                                Your Club
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-2 text-center">{row.played}</td>
                          <td className="py-2.5 px-2 text-center">{row.won}</td>
                          <td className="py-2.5 px-2 text-center">{row.drawn}</td>
                          <td className="py-2.5 px-2 text-center">{row.lost}</td>
                          <td className="py-2.5 px-2 text-center hidden sm:table-cell">{row.goalsFor}</td>
                          <td className="py-2.5 px-2 text-center hidden sm:table-cell">{row.goalsAgainst}</td>
                          <td className="py-2.5 px-2 text-center">
                            {row.goalDifference > 0 ? `+${row.goalDifference}` : row.goalDifference}
                          </td>
                          <td className="py-2.5 px-3 text-right font-black text-emerald-400">{row.points}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </DataTable>
              )}
            </div>
          )}

          {activeTab === 'fixtures' && (
            <div className="space-y-4">
              {!nextFixture ? (
                <EmptyState
                  title="No upcoming fixture scheduled"
                  description="Advance the calendar from the dashboard or top bar to reach the next scheduled fixture."
                />
              ) : (
                <div className="p-6 rounded-2xl bg-card border border-border flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <span className="text-[10px] font-mono uppercase tracking-wider text-emerald-400 font-bold">
                      {nextFixture.competitionName || 'Next Competitive Fixture'}
                    </span>
                    <h2 className="text-xl font-black text-white">
                      {nextFixture.homeClubName} vs {nextFixture.awayClubName}
                    </h2>
                    <p className="text-xs text-slate-400 font-mono">
                      {formatDate(nextFixture.date)} {nextFixture.venue ? `· ${nextFixture.venue}` : ''}
                    </p>
                  </div>
                  <Link
                    href={`/career/${saveId}/matchday/${nextFixture.id}`}
                    className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center gap-2 w-fit"
                  >
                    <span>Prepare Matchday</span>
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                </div>
              )}

              {activity.length > 0 && (
                <div className="p-5 rounded-2xl bg-card border border-border space-y-3">
                  <h3 className="text-sm font-bold text-white">Recent Career Activity</h3>
                  <div className="divide-y divide-border/50">
                    {activity.slice(0, 10).map((item: any, idx: number) => (
                      <div key={item.id ?? idx} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                        <span className="text-slate-200">{item.title || item.message || item.summary}</span>
                        <span className="text-slate-500 font-mono shrink-0">{formatDate(item.date)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {activeTab === 'calendar' && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="p-5 rounded-2xl bg-card border border-border space-y-1">
                <p className="text-[11px] font-mono uppercase text-slate-400">Current Date</p>
                <p className="text-xl font-black text-white">{formatDate(calendar?.currentDate)}</p>
                <p className="text-xs text-emerald-400">Season {calendar?.currentSeason ?? '—'}</p>
              </div>
              <div className="p-5 rounded-2xl bg-card border border-border space-y-1">
                <p className="text-[11px] font-mono uppercase text-slate-400">Transfer Window</p>
                <p className="text-xl font-black text-white">
                  {calendar?.isTransferWindowOpen ? (calendar.isDeadlineDay ? 'Deadline Day' : 'Open') : 'Closed'}
                </p>
                <p className="text-xs text-slate-400">
                  {calendar?.activeTransferWindow ? formatEnum(calendar.activeTransferWindow) : 'Next window opens automatically on schedule'}
                </p>
              </div>
              <div className="p-5 rounded-2xl bg-card border border-border space-y-1">
                <p className="text-[11px] font-mono uppercase text-slate-400">International Break</p>
                <p className="text-xl font-black text-white">
                  {calendar?.isInternationalBreak ? 'Active' : 'Not Active'}
                </p>
                <p className="text-xs text-slate-400">Domestic fixtures resume after the break window</p>
              </div>
            </div>
          )}

          {activeTab === 'history' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setArchiveType('fixtures');
                      setArchiveOffset(0);
                    }}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                      archiveType === 'fixtures'
                        ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                        : 'bg-card border-border text-slate-400 hover:text-white'
                    }`}
                  >
                    Archived Fixtures
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setArchiveType('players');
                      setArchiveOffset(0);
                    }}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                      archiveType === 'players'
                        ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                        : 'bg-card border-border text-slate-400 hover:text-white'
                    }`}
                  >
                    Archived Player Records
                  </button>
                </div>

                <div className="flex items-center gap-2 text-xs text-slate-400">
                  <button
                    type="button"
                    disabled={archiveOffset === 0 || archiveLoading}
                    onClick={() => setArchiveOffset((o) => Math.max(0, o - ARCHIVE_PAGE_SIZE))}
                    className="px-3 py-1.5 rounded-lg bg-card border border-border disabled:opacity-40 inline-flex items-center gap-1"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    Prev
                  </button>
                  <span className="font-mono">
                    {archiveOffset + 1}–{archiveOffset + archiveItems.length}
                  </span>
                  <button
                    type="button"
                    disabled={archiveItems.length < ARCHIVE_PAGE_SIZE || archiveLoading}
                    onClick={() => setArchiveOffset((o) => o + ARCHIVE_PAGE_SIZE)}
                    className="px-3 py-1.5 rounded-lg bg-card border border-border disabled:opacity-40 inline-flex items-center gap-1"
                  >
                    Next
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {archiveError && (
                <AlertBanner
                  variant="error"
                  message={archiveError}
                  onRetry={() => loadArchives(archiveType, archiveOffset)}
                />
              )}

              {archiveLoading ? (
                <LoadingSkeleton label="Loading archived records..." />
              ) : archiveItems.length === 0 ? (
                <EmptyState
                  title="No archived records yet"
                  description="Historical fixtures and player records are archived automatically at the end of each completed season."
                />
              ) : (
                <DataTable>
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-border bg-background/60 text-[11px] font-mono uppercase text-slate-400">
                        {archiveType === 'fixtures' ? (
                          <>
                            <th className="py-3 px-3">Date</th>
                            <th className="py-3 px-3">Season</th>
                            <th className="py-3 px-3">Matchup</th>
                            <th className="py-3 px-3 text-right">Score</th>
                          </>
                        ) : (
                          <>
                            <th className="py-3 px-3">Record</th>
                            <th className="py-3 px-3">Type</th>
                            <th className="py-3 px-3">Club</th>
                            <th className="py-3 px-3 text-right">Season</th>
                          </>
                        )}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/50">
                      {archiveItems.map((item, idx) =>
                        archiveType === 'fixtures' ? (
                          <tr key={item.id ?? idx} className="hover:bg-card-hover">
                            <td className="py-2.5 px-3 font-mono text-slate-400">{formatDate(item.date)}</td>
                            <td className="py-2.5 px-3 font-mono text-slate-300">{item.season || '—'}</td>
                            <td className="py-2.5 px-3 text-white font-semibold">
                              {item.homeClubName || item.homeClubId} vs {item.awayClubName || item.awayClubId}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono font-bold text-emerald-400">
                              {item.homeScore ?? '-'} : {item.awayScore ?? '-'}
                            </td>
                          </tr>
                        ) : (
                          <tr key={item.id ?? idx} className="hover:bg-card-hover">
                            <td className="py-2.5 px-3 text-white font-semibold">{item.name || item.playerName || item.playerId}</td>
                            <td className="py-2.5 px-3 text-slate-300">{formatEnum(item.recordType)}</td>
                            <td className="py-2.5 px-3 text-slate-400">{item.clubName || item.clubId || '—'}</td>
                            <td className="py-2.5 px-3 text-right font-mono text-slate-300">{item.season || '—'}</td>
                          </tr>
                        )
                      )}
                    </tbody>
                  </table>
                </DataTable>
              )}
            </div>
          )}
        </>
      )}
    </main>
  );
}
