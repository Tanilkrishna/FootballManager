'use client';

import React from 'react';
import { AlertCircle, Inbox, Loader2, RefreshCw } from 'lucide-react';

export function EmptyState({
  title,
  description,
  action,
  icon,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
  icon?: React.ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-dashed border-border bg-card/50 p-8 text-center flex flex-col items-center justify-center gap-2">
      <div className="w-10 h-10 rounded-xl bg-slate-800/80 border border-border flex items-center justify-center text-slate-400 mb-1">
        {icon ?? <Inbox className="w-5 h-5" />}
      </div>
      <p className="text-sm font-bold text-slate-200">{title}</p>
      {description && <p className="text-xs text-slate-400 max-w-md">{description}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

export function ErrorState({
  title = 'Unable to load data',
  message,
  onRetry,
}: {
  title?: string;
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="rounded-2xl border border-rose-500/35 bg-rose-950/30 p-8 text-center flex flex-col items-center justify-center gap-2"
    >
      <AlertCircle className="w-8 h-8 text-rose-400 mb-1" />
      <p className="text-sm font-bold text-white">{title}</p>
      <p className="text-xs text-rose-200/90 max-w-md">{message}</p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="mt-2 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Retry</span>
        </button>
      )}
    </div>
  );
}

export function LoadingSkeleton({ label = 'Loading...' }: { label?: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex flex-col items-center justify-center py-12 gap-2.5 text-slate-400"
    >
      <Loader2 className="w-6 h-6 animate-spin text-emerald-400" />
      <span className="text-xs font-medium">{label}</span>
    </div>
  );
}
