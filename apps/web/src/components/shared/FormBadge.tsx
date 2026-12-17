import React from 'react';

interface FormBadgeProps {
  result: 'W' | 'D' | 'L';
  score?: string;
  opponent?: string;
}

export function FormBadge({ result, score, opponent }: FormBadgeProps) {
  const styles = {
    W: 'bg-emerald-500/20 text-emerald-400 border-emerald-500/40',
    D: 'bg-amber-500/20 text-amber-400 border-amber-500/40',
    L: 'bg-red-500/20 text-red-400 border-red-500/40',
  };

  const title = score && opponent ? `${result} (${score} vs ${opponent})` : result;

  return (
    <span
      className={`inline-flex items-center justify-center w-6 h-6 rounded-md font-mono text-xs font-bold border ${styles[result]}`}
      title={title}
    >
      {result}
    </span>
  );
}
