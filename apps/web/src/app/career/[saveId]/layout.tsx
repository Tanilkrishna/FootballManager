'use client';

import React from 'react';
import { useParams } from 'next/navigation';
import { CareerProvider } from '@/components/layout/CareerContext';
import { AppShell } from '@/components/layout/AppShell';

export default function CareerLayout({ children }: { children: React.ReactNode }) {
  const params = useParams();
  const saveId = typeof params?.saveId === 'string' ? params.saveId : '';

  return (
    <CareerProvider saveId={saveId}>
      <AppShell saveId={saveId}>{children}</AppShell>
    </CareerProvider>
  );
}
