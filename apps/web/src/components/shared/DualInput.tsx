'use client';

import React from 'react';

interface DualInputProps {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unitPrefix?: string;
  unitSuffix?: string;
  displayValue?: string;
  onChange: (value: number) => void;
  disabled?: boolean;
}

export function DualInput({
  id,
  label,
  value,
  min,
  max,
  step = 1,
  unitPrefix,
  unitSuffix,
  displayValue,
  onChange,
  disabled = false,
}: DualInputProps) {
  const clamp = (n: number) => {
    if (Number.isNaN(n)) return min;
    return Math.min(max, Math.max(min, n));
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id} className="text-xs font-semibold text-slate-300">
          {label}
        </label>
        {displayValue && (
          <span className="text-xs font-mono font-bold text-emerald-400">{displayValue}</span>
        )}
      </div>

      <div className="flex items-center gap-3">
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={clamp(value)}
          disabled={disabled}
          aria-label={`${label} slider`}
          onChange={(e) => onChange(clamp(Number(e.target.value)))}
          className="flex-1 accent-emerald-500"
        />
        <div className="flex items-center rounded-lg border border-border bg-background px-2 py-1.5 w-36 shrink-0">
          {unitPrefix && <span className="text-xs text-slate-400 mr-1 font-mono">{unitPrefix}</span>}
          <input
            id={id}
            type="number"
            min={min}
            max={max}
            step={step}
            value={Number.isFinite(value) ? value : ''}
            disabled={disabled}
            onChange={(e) => onChange(clamp(Number(e.target.value)))}
            className="w-full bg-transparent text-xs font-mono text-white outline-none"
          />
          {unitSuffix && <span className="text-xs text-slate-400 ml-1 font-mono">{unitSuffix}</span>}
        </div>
      </div>
    </div>
  );
}
