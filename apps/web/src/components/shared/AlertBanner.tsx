'use client';

import React from 'react';
import { CheckCircle2, AlertCircle, AlertTriangle, Info, X, RefreshCw } from 'lucide-react';

interface AlertBannerProps {
  variant?: 'success' | 'error' | 'warning' | 'info';
  title?: string;
  message: string;
  onDismiss?: () => void;
  onRetry?: () => void;
  className?: string;
}

const VARIANT_CONFIG = {
  success: {
    container: 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200',
    icon: CheckCircle2,
    iconColor: 'text-emerald-400',
    role: 'status' as const,
  },
  error: {
    container: 'bg-rose-500/10 border-rose-500/35 text-rose-200',
    icon: AlertCircle,
    iconColor: 'text-rose-400',
    role: 'alert' as const,
  },
  warning: {
    container: 'bg-amber-500/10 border-amber-500/35 text-amber-200',
    icon: AlertTriangle,
    iconColor: 'text-amber-400',
    role: 'alert' as const,
  },
  info: {
    container: 'bg-cyan-500/10 border-cyan-500/30 text-cyan-200',
    icon: Info,
    iconColor: 'text-cyan-400',
    role: 'status' as const,
  },
};

export function AlertBanner({
  variant = 'info',
  title,
  message,
  onDismiss,
  onRetry,
  className = '',
}: AlertBannerProps) {
  const cfg = VARIANT_CONFIG[variant];
  const Icon = cfg.icon;

  return (
    <div
      role={cfg.role}
      aria-live={variant === 'error' ? 'assertive' : 'polite'}
      className={`rounded-xl border px-4 py-3 flex items-start justify-between gap-3 text-xs ${cfg.container} ${className}`}
    >
      <div className="flex items-start gap-2.5 min-w-0">
        <Icon className={`w-4 h-4 shrink-0 mt-0.5 ${cfg.iconColor}`} />
        <div className="min-w-0">
          {title && <p className="font-bold text-white mb-0.5">{title}</p>}
          <p className="leading-relaxed break-words">{message}</p>
        </div>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/15 text-white font-semibold flex items-center gap-1 transition-colors"
          >
            <RefreshCw className="w-3 h-3" />
            <span>Retry</span>
          </button>
        )}
        {onDismiss && (
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss notification"
            className="p-1 rounded-lg hover:bg-white/10 transition-colors"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    </div>
  );
}
