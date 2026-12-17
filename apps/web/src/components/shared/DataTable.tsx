'use client';

import React from 'react';

export function DataTable({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`w-full overflow-x-auto rounded-xl border border-border bg-card ${className}`}>
      {children}
    </div>
  );
}
