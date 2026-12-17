'use client';

import React from 'react';
import { Loader2, AlertTriangle } from 'lucide-react';
import { Modal } from './Modal';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  consequences?: string[];
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'danger' | 'warning' | 'primary';
  pending?: boolean;
  error?: string | null;
  onConfirm: () => void;
  onCancel: () => void;
}

const CONFIRM_STYLES: Record<NonNullable<ConfirmDialogProps['variant']>, string> = {
  danger: 'bg-rose-600 hover:bg-rose-500 text-white',
  warning: 'bg-amber-500 hover:bg-amber-400 text-slate-950',
  primary: 'bg-emerald-600 hover:bg-emerald-500 text-white',
};

export function ConfirmDialog({
  open,
  title,
  description,
  consequences,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  variant = 'danger',
  pending = false,
  error = null,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  return (
    <Modal
      open={open}
      onClose={onCancel}
      title={title}
      size="md"
      closeDisabled={pending}
      footer={
        <>
          <button
            type="button"
            disabled={pending}
            onClick={onCancel}
            className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold transition-colors disabled:opacity-50"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={onConfirm}
            className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors disabled:opacity-50 ${CONFIRM_STYLES[variant]}`}
          >
            {pending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>{confirmLabel}</span>
          </button>
        </>
      }
    >
      <div className="space-y-3">
        <div className="flex items-start gap-3">
          {variant !== 'primary' && (
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border ${
                variant === 'danger'
                  ? 'bg-rose-500/15 border-rose-500/30 text-rose-400'
                  : 'bg-amber-500/15 border-amber-500/30 text-amber-400'
              }`}
            >
              <AlertTriangle className="w-4 h-4" />
            </div>
          )}
          <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">{description}</p>
        </div>

        {consequences && consequences.length > 0 && (
          <ul className="rounded-xl bg-background/60 border border-border px-4 py-3 space-y-1.5 text-xs text-slate-300 list-disc list-inside">
            {consequences.map((item, idx) => (
              <li key={idx}>{item}</li>
            ))}
          </ul>
        )}

        {error && (
          <div
            role="alert"
            className="text-xs text-rose-300 bg-rose-950/60 border border-rose-500/40 rounded-lg px-3 py-2"
          >
            {error}
          </div>
        )}
      </div>
    </Modal>
  );
}
