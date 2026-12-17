'use client';

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';

export interface CareerShellData {
  saveId: string;
  version: number;
  manager?: {
    name: string;
    nationality: string;
    tacticalPhilosophy?: string;
    employmentStatus?: 'EMPLOYED' | 'UNEMPLOYED' | 'RETIRED';
    reputation?: number;
  };
  club?: {
    id: string;
    name: string;
    shortName: string;
    primaryColor: string;
    secondaryColor: string;
  } | null;
  calendar?: {
    currentDate: string;
    currentSeason: string;
    isTransferWindowOpen: boolean;
    activeTransferWindow: string | null;
    isDeadlineDay: boolean;
    isInternationalBreak: boolean;
  };
  nextFixture?: {
    id: string;
    date?: string;
    homeClubName?: string;
    awayClubName?: string;
    competitionName?: string;
  } | null;
  progression?: {
    nextAction?: string;
    label?: string;
    blockingReason?: string | null;
    mandatoryDecisionCount?: number;
    targetUrl?: string | null;
    activeFixtureId?: string | null;
  } | null;
  unreadInboxCount: number;
  mandatoryDecisionCount: number;
}

interface CareerContextValue {
  saveId: string;
  data: CareerShellData | null;
  loading: boolean;
  error: string | null;
  insideAppShell: boolean;
  refresh: () => Promise<void>;
  invalidate: () => void;
}

const CareerContext = createContext<CareerContextValue | null>(null);

export function useCareerShell() {
  return useContext(CareerContext);
}

export function CareerProvider({
  saveId,
  children,
}: {
  saveId: string;
  children: React.ReactNode;
}) {
  const [data, setData] = useState<CareerShellData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const activeSaveRef = useRef(saveId);

  useEffect(() => {
    activeSaveRef.current = saveId;
    setData(null);
    setLoading(true);
    setError(null);
  }, [saveId]);

  const refresh = useCallback(async () => {
    const requestedSaveId = saveId;
    if (!requestedSaveId) return;
    try {
      const res = await fetch(`/api/careers/${requestedSaveId}/dashboard`, { cache: 'no-store' });
      if (!res.ok) {
        if (activeSaveRef.current === requestedSaveId) {
          setError('Unable to load career context.');
          setLoading(false);
        }
        return;
      }
      const d = await res.json();
      if (activeSaveRef.current !== requestedSaveId) return;
      setData({
        saveId: requestedSaveId,
        version: Number(d.version ?? d.careerSummary?.version ?? 0),
        manager: d.manager,
        club: d.club ?? null,
        calendar: d.calendar,
        nextFixture: d.nextFixture ?? null,
        progression: d.progression ?? null,
        unreadInboxCount: Number(d.careerSummary?.unreadInboxCount ?? 0),
        mandatoryDecisionCount: Number(
          d.progression?.mandatoryDecisionCount ?? d.careerSummary?.mandatoryDecisionCount ?? 0
        ),
      });
      setError(null);
    } catch {
      if (activeSaveRef.current === requestedSaveId) {
        setError('Network error loading career context.');
      }
    } finally {
      if (activeSaveRef.current === requestedSaveId) {
        setLoading(false);
      }
    }
  }, [saveId]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  useEffect(() => {
    const onInvalidate = () => {
      refresh();
    };
    window.addEventListener('fbm:career-updated', onInvalidate);
    return () => window.removeEventListener('fbm:career-updated', onInvalidate);
  }, [refresh]);

  const invalidate = useCallback(() => {
    window.dispatchEvent(new CustomEvent('fbm:career-updated'));
  }, []);

  return (
    <CareerContext.Provider
      value={{
        saveId,
        data,
        loading,
        error,
        insideAppShell: true,
        refresh,
        invalidate,
      }}
    >
      {children}
    </CareerContext.Provider>
  );
}

export function notifyCareerUpdated() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('fbm:career-updated'));
  }
}
