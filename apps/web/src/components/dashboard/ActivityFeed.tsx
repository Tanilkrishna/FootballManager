import React from 'react';
import { Bell, Newspaper, Trophy, ArrowRightLeft, HeartPulse } from 'lucide-react';
import { formatDate } from '@/lib/formatting';

interface ActivityFeedProps {
  activities: Array<{
    id: string;
    type: 'MATCH' | 'TRANSFER' | 'INJURY';
    date: string;
    title: string;
    description: string;
    badge?: string;
  }>;
}

export function ActivityFeed({ activities }: ActivityFeedProps) {
  if (!activities || activities.length === 0) {
    return (
      <div className="rounded-xl bg-card border border-border p-5 shadow-md">
        <div className="flex items-center gap-2 border-b border-border/60 pb-3 mb-3">
          <Newspaper className="w-4 h-4 text-emerald-400" />
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-300">
            Recent Career Events
          </h2>
        </div>
        <p className="text-xs text-slate-400 italic py-4 text-center">
          No matches or world events recorded yet for this career save. Advance the day to begin simulation.
        </p>
      </div>
    );
  }

  const getIcon = (type: string) => {
    switch (type) {
      case 'MATCH':
        return <Trophy className="w-4 h-4 text-emerald-400" />;
      case 'TRANSFER':
        return <ArrowRightLeft className="w-4 h-4 text-cyan-400" />;
      case 'INJURY':
        return <HeartPulse className="w-4 h-4 text-red-400" />;
      default:
        return <Bell className="w-4 h-4 text-slate-400" />;
    }
  };

  return (
    <div className="rounded-xl bg-card border border-border p-5 shadow-md">
      <div className="flex items-center justify-between border-b border-border/60 pb-3 mb-4">
        <div className="flex items-center gap-2">
          <Newspaper className="w-4 h-4 text-emerald-400" />
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-300">
            Recent Career Events
          </h2>
        </div>
        <span className="text-[10px] font-mono text-slate-400">
          Chronological Feed
        </span>
      </div>

      <div className="space-y-2.5">
        {activities.map((item) => (
          <div
            key={item.id}
            className="flex items-start gap-3 p-3 rounded-lg bg-card-hover/50 border border-border/60 transition-colors"
          >
            <div className="p-2 rounded-md bg-card border border-border shrink-0 mt-0.5">
              {getIcon(item.type)}
            </div>

            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-2 mb-0.5">
                <h4 className="text-xs font-bold text-slate-200 truncate">{item.title}</h4>
                {item.badge && (
                  <span
                    className={`text-[9px] font-mono font-bold px-1.5 py-0.2 rounded shrink-0 ${
                      item.badge === 'WIN'
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                        : item.badge === 'LOSS'
                        ? 'bg-red-500/20 text-red-300 border border-red-500/30'
                        : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-400 line-clamp-2">{item.description}</p>
              <span className="text-[10px] font-mono text-slate-500 mt-1 block">
                {formatDate(item.date)}
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
