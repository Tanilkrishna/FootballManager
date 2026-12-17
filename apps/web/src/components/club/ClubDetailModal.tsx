'use client';

import React, { useEffect, useState } from 'react';
import { ClubBadge } from '../shared/ClubBadge';
import { RatingBadge } from '../shared/RatingBadge';
import { formatCurrency } from '@/lib/formatting';
import { X, Trophy, Shield, MapPin, Coins, Users, Check, Loader2 } from 'lucide-react';

interface ClubDetailModalProps {
  clubId: string;
  onClose: () => void;
  onSelectClub: (club: any) => void;
}

export function ClubDetailModal({ clubId, onClose, onSelectClub }: ClubDetailModalProps) {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let isMounted = true;
    setLoading(true);

    fetch(`/api/clubs/${clubId}`)
      .then((res) => {
        if (!res.ok) throw new Error('Failed to load club details');
        return res.json();
      })
      .then((json) => {
        if (isMounted) {
          setData(json);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (isMounted) {
          setError(err.message);
          setLoading(false);
        }
      });

    return () => {
      isMounted = false;
    };
  }, [clubId]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="relative w-full max-w-4xl max-h-[90vh] flex flex-col rounded-2xl bg-card border border-border shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-border bg-card-hover/50">
          <div className="flex items-center gap-3">
            {data?.club && (
              <ClubBadge
                name={data.club.name}
                shortName={data.club.shortName}
                primaryColor={data.club.primaryColor}
                secondaryColor={data.club.secondaryColor}
                size="md"
              />
            )}
            <div>
              <h3 className="text-lg font-extrabold text-white leading-tight">
                {loading ? 'Loading Club Details...' : data?.club?.name}
              </h3>
              <p className="text-xs text-slate-400">
                {data?.club?.competitionName} • {data?.club?.country}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-card border border-transparent hover:border-border transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          {loading && (
            <div className="flex flex-col items-center justify-center py-16 text-slate-400">
              <Loader2 className="w-8 h-8 animate-spin text-emerald-400 mb-2" />
              <p className="text-sm">Loading club details...</p>
            </div>
          )}

          {error && (
            <div className="p-4 rounded-xl bg-red-950/20 border border-red-900/40 text-red-400 text-sm">
              {error}
            </div>
          )}

          {data && (
            <>
              {/* Financial & Facilities Summary */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3 rounded-xl bg-card-hover border border-border">
                  <span className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                    Transfer Budget
                  </span>
                  <span className="text-base font-black font-mono text-emerald-400">
                    {formatCurrency(data.club.finances.transferBudgetEur)}
                  </span>
                </div>

                <div className="p-3 rounded-xl bg-card-hover border border-border">
                  <span className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                    Wage Budget
                  </span>
                  <span className="text-base font-black font-mono text-cyan-400">
                    {formatCurrency(data.club.finances.weeklyWageBudgetEur)} /wk
                  </span>
                </div>

                <div className="p-3 rounded-xl bg-card-hover border border-border">
                  <span className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                    Squad Value
                  </span>
                  <span className="text-base font-black font-mono text-slate-200">
                    {formatCurrency(data.club.squadValueEur)}
                  </span>
                </div>

                <div className="p-3 rounded-xl bg-card-hover border border-border">
                  <span className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                    Club Reputation
                  </span>
                  <span className="text-base font-black font-mono text-amber-400">
                    {data.club.reputation} / 100
                  </span>
                </div>
              </div>

              {/* Stadium & Infrastructure */}
              <div className="p-4 rounded-xl bg-card-hover border border-border flex flex-wrap items-center justify-between gap-4 text-xs">
                <div className="flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-slate-400" />
                  <div>
                    <span className="font-bold text-slate-200">
                      {data.club.stadium?.name || 'Home Stadium'}
                    </span>
                    <span className="text-slate-400 block text-[11px]">
                      Capacity: {data.club.stadium?.capacity?.toLocaleString() || 'N/A'} • {data.club.stadium?.city || data.club.country}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-4 text-slate-300 font-mono text-[11px]">
                  <span>Training Facilities: {data.club.facilities.training}/100</span>
                  <span>Youth Academy: {data.club.facilities.youth}/100</span>
                </div>
              </div>

              {/* Real Squad Roster */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-emerald-400" />
                    First Team Squad ({data.squad.length} Players)
                  </h4>
                  <span className="text-[10px] text-slate-500 font-mono">
                    Ranked by Overall Rating (OVR)
                  </span>
                </div>

                <div className="overflow-x-auto rounded-xl border border-border bg-card">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-border/60 text-[10px] font-mono text-slate-400 uppercase tracking-wider bg-card-hover/40">
                        <th className="py-2.5 px-3 w-12 text-center">POS</th>
                        <th className="py-2.5 px-2 w-12 text-center">OVR</th>
                        <th className="py-2.5 px-3">Player Name</th>
                        <th className="py-2.5 px-3 hidden sm:table-cell">Nat</th>
                        <th className="py-2.5 px-3 text-right">Market Value</th>
                        <th className="py-2.5 px-3 text-right">Wage/wk</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/20">
                      {data.squad.map((player: any) => (
                        <tr key={player.id} className="hover:bg-card-hover/30 transition-colors">
                          <td className="py-2 px-3 text-center font-mono">
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-slate-800 text-slate-300 border border-slate-700">
                              {player.primaryPosition}
                            </span>
                          </td>
                          <td className="py-2 px-2 text-center font-mono">
                            <RatingBadge rating={player.overallRating} size="sm" />
                          </td>
                          <td className="py-2 px-3 font-semibold text-slate-200">
                            {player.name}
                          </td>
                          <td className="py-2 px-3 text-slate-400 hidden sm:table-cell text-[11px]">
                            {player.nationality}
                          </td>
                          <td className="py-2 px-3 text-right font-mono text-slate-300">
                            {formatCurrency(player.marketValueEur)}
                          </td>
                          <td className="py-2 px-3 text-right font-mono text-emerald-400">
                            {formatCurrency(player.wageWeeklyEur)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Footer actions */}
        <div className="p-4 border-t border-border bg-card-hover/50 flex items-center justify-between">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-300 hover:text-white hover:bg-card border border-border transition-colors"
          >
            ← Back to Browser
          </button>

          {data?.club && (
            <button
              onClick={() => onSelectClub(data.club)}
              className="px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 active:scale-[0.98] text-white font-bold text-xs tracking-wide transition-all shadow-lg shadow-emerald-900/30 flex items-center gap-2"
            >
              <Check className="w-4 h-4" />
              <span>Select {data.club.name}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
