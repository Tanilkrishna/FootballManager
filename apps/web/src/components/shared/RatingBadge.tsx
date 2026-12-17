import React from 'react';
import { getRatingColor } from '@/lib/formatting';

interface RatingBadgeProps {
  rating: number;
  label?: string;
  size?: 'sm' | 'md';
}

export function RatingBadge({ rating, label, size = 'md' }: RatingBadgeProps) {
  const colorClass = getRatingColor(rating);
  const sizeClass = size === 'sm' ? 'px-1.5 py-0.5 text-xs' : 'px-2.5 py-1 text-sm';

  return (
    <span
      className={`inline-flex items-center gap-1 font-mono font-bold rounded border ${colorClass} ${sizeClass}`}
    >
      {label && <span className="text-[10px] uppercase text-slate-400">{label}</span>}
      {rating}
    </span>
  );
}
