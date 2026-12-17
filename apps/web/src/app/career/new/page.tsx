'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Navbar } from '@/components/layout/Navbar';
import { ManagerForm } from '@/components/manager/ManagerForm';
import { ClubBrowser } from '@/components/club/ClubBrowser';
import { ClubBadge } from '@/components/shared/ClubBadge';
import { formatCurrency } from '@/lib/formatting';
import { TacticalPhilosophyId, TACTICAL_PHILOSOPHIES } from '@/lib/constants';
import { CheckCircle2, Shield, User, Trophy, Calendar, Loader2, AlertCircle } from 'lucide-react';

export default function NewCareerPage() {
  const router = useRouter();

  // Wizard steps: 1 = Manager Profile, 2 = Club Selection, 3 = Confirmation
  const [step, setStep] = useState<1 | 2 | 3>(1);

  // Form states
  const [managerName, setManagerName] = useState('');
  const [nationality, setNationality] = useState('England');
  const [tacticalPhilosophy, setTacticalPhilosophy] =
    useState<TacticalPhilosophyId>('GEGENPRESS');
  const [difficulty, setDifficulty] =
    useState<'BEGINNER' | 'STANDARD' | 'PROFESSIONAL' | 'EXPERT'>('STANDARD');
  const [selectedClub, setSelectedClub] = useState<any>(null);

  // Errors & submission states
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isInitializing, setIsInitializing] = useState(false);
  const [initError, setInitError] = useState<string | null>(null);

  const handleManagerFormChange = (field: string, value: string) => {
    if (field === 'name') setManagerName(value);
    if (field === 'nationality') setNationality(value);
    if (field === 'philosophy') setTacticalPhilosophy(value as TacticalPhilosophyId);
    if (field === 'difficulty') setDifficulty(value as 'BEGINNER' | 'STANDARD' | 'PROFESSIONAL' | 'EXPERT');

    if (errors[field]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
  };

  const validateManagerStep = () => {
    const errs: Record<string, string> = {};
    if (!managerName || managerName.trim().length < 2) {
      errs.name = 'Manager name must be at least 2 characters long';
    } else if (managerName.trim().length > 50) {
      errs.name = 'Manager name cannot exceed 50 characters';
    } else if (!/^[a-zA-Z\s.'-]+$/.test(managerName.trim())) {
      errs.name = 'Manager name contains invalid characters';
    }

    if (!nationality) {
      errs.nationality = 'Please select a nationality';
    }

    if (Object.keys(errs).length > 0) {
      setErrors(errs);
      return false;
    }

    setErrors({});
    return true;
  };

  const handleNextToClub = () => {
    if (validateManagerStep()) {
      setStep(2);
    }
  };

  const handleNextToConfirmation = () => {
    if (!selectedClub) return;
    setStep(3);
  };

  const handleInitializeCareer = async () => {
    if (isInitializing) return;
    setIsInitializing(true);
    setInitError(null);

    try {
      const response = await fetch('/api/careers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          managerName: managerName.trim(),
          nationality,
          tacticalPhilosophy,
          clubId: selectedClub.id,
          difficulty,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to initialize career save.');
      }

      // Redirect directly to the initialized career dashboard
      router.push(`/career/${data.saveId}/dashboard`);
    } catch (err: any) {
      setInitError(err.message || 'An unexpected error occurred during save creation.');
      setIsInitializing(false);
    }
  };

  const selectedPhilosophyObj = TACTICAL_PHILOSOPHIES.find((p) => p.id === tacticalPhilosophy);

  return (
    <div className="min-h-screen bg-background text-slate-100 flex flex-col">
      <Navbar />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Stepper Indicator */}
        <div className="max-w-xl mx-auto mb-10">
          <div className="flex items-center justify-between">
            <div
              onClick={() => !isInitializing && setStep(1)}
              className={`flex items-center gap-2 cursor-pointer ${
                step === 1 ? 'text-emerald-400 font-bold' : 'text-slate-400'
              }`}
            >
              <span
                className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold font-mono ${
                  step === 1
                    ? 'bg-emerald-500 text-slate-950'
                    : step > 1
                    ? 'bg-emerald-950 text-emerald-400 border border-emerald-500/40'
                    : 'bg-card text-slate-500 border border-border'
                }`}
              >
                1
              </span>
              <span className="text-xs">Manager Profile</span>
            </div>

            <div className="flex-1 h-0.5 mx-3 bg-border" />

            <div
              onClick={() => !isInitializing && validateManagerStep() && setStep(2)}
              className={`flex items-center gap-2 cursor-pointer ${
                step === 2 ? 'text-emerald-400 font-bold' : 'text-slate-400'
              }`}
            >
              <span
                className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold font-mono ${
                  step === 2
                    ? 'bg-emerald-500 text-slate-950'
                    : step > 2
                    ? 'bg-emerald-950 text-emerald-400 border border-emerald-500/40'
                    : 'bg-card text-slate-500 border border-border'
                }`}
              >
                2
              </span>
              <span className="text-xs">Club Selection</span>
            </div>

            <div className="flex-1 h-0.5 mx-3 bg-border" />

            <div
              className={`flex items-center gap-2 ${
                step === 3 ? 'text-emerald-400 font-bold' : 'text-slate-500'
              }`}
            >
              <span
                className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold font-mono ${
                  step === 3
                    ? 'bg-emerald-500 text-slate-950'
                    : 'bg-card text-slate-500 border border-border'
                }`}
              >
                3
              </span>
              <span className="text-xs">Initialize</span>
            </div>
          </div>
        </div>

        {/* Step 1: Manager Form */}
        {step === 1 && (
          <ManagerForm
            name={managerName}
            nationality={nationality}
            philosophy={tacticalPhilosophy}
            difficulty={difficulty}
            errors={errors}
            onChange={handleManagerFormChange}
            onNext={handleNextToClub}
          />
        )}

        {/* Step 2: Club Selection */}
        {step === 2 && (
          <ClubBrowser
            selectedClub={selectedClub}
            onSelectClub={setSelectedClub}
            onBack={() => setStep(1)}
            onNext={handleNextToConfirmation}
          />
        )}

        {/* Step 3: Confirmation & Save Initialization */}
        {step === 3 && selectedClub && (
          <div className="max-w-2xl mx-auto space-y-6">
            <div className="border-b border-border pb-4 text-center">
              <h2 className="text-2xl font-black text-white tracking-tight">
                Career Confirmation
              </h2>
              <p className="text-xs text-slate-400 mt-1">
                Review your manager profile and appointed club before launching the career simulation.
              </p>
            </div>

            {initError && (
              <div className="p-4 rounded-xl bg-red-950/30 border border-red-800 text-red-300 text-xs flex items-center gap-3">
                <AlertCircle className="w-5 h-5 shrink-0 text-red-400" />
                <div>
                  <p className="font-bold">Initialization Error</p>
                  <p>{initError}</p>
                </div>
              </div>
            )}

            {/* Summary Card */}
            <div className="p-6 rounded-2xl bg-card border border-border shadow-xl space-y-6">
              {/* Appointed Club Header */}
              <div className="flex items-center gap-4 p-4 rounded-xl bg-card-hover border border-border">
                <ClubBadge
                  name={selectedClub.name}
                  shortName={selectedClub.shortName}
                  primaryColor={selectedClub.primaryColor}
                  secondaryColor={selectedClub.secondaryColor}
                  size="xl"
                />
                <div>
                  <span className="text-[10px] font-mono font-bold uppercase text-emerald-400 block">
                    Appointed Head Coach
                  </span>
                  <h3 className="text-xl font-extrabold text-white">
                    {selectedClub.name}
                  </h3>
                  <p className="text-xs text-slate-400">
                    {selectedClub.competitionName} • {selectedClub.country}
                  </p>
                </div>
              </div>

              {/* Manager & Philosophy Details */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs font-mono">
                <div className="p-3 rounded-lg bg-card-hover/40 border border-border">
                  <span className="text-[10px] text-slate-500 uppercase block">Manager Name</span>
                  <span className="font-bold text-white text-sm">{managerName}</span>
                </div>

                <div className="p-3 rounded-lg bg-card-hover/40 border border-border">
                  <span className="text-[10px] text-slate-500 uppercase block">Nationality</span>
                  <span className="font-bold text-slate-200 text-sm">{nationality}</span>
                </div>

                <div className="p-3 rounded-lg bg-card-hover/40 border border-border">
                  <span className="text-[10px] text-slate-500 uppercase block">Tactical Style</span>
                  <span className="font-bold text-emerald-400 text-sm">
                    {selectedPhilosophyObj?.name}
                  </span>
                </div>

                <div className="p-3 rounded-lg bg-card-hover/40 border border-border">
                  <span className="text-[10px] text-slate-500 uppercase block">Difficulty</span>
                  <span className="font-bold text-cyan-400 text-sm">{difficulty}</span>
                </div>
              </div>

              {/* Club Budgets Confirmation */}
              <div className="p-4 rounded-xl bg-card-hover/60 border border-border/80">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-300 mb-2">
                  Starting Club Finances
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs font-mono">
                  <div>
                    <span className="text-[10px] text-slate-500 block">Transfer Funds</span>
                    <span className="font-black text-emerald-400">
                      {formatCurrency(selectedClub.transferBudgetEur)}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-500 block">Wage Budget</span>
                    <span className="font-black text-cyan-400">
                      {formatCurrency(selectedClub.weeklyWageBudgetEur)}/wk
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-500 block">Squad Valuation</span>
                    <span className="font-black text-slate-200">
                      {formatCurrency(selectedClub.squadValueEur)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Engine Isolation Notice */}
              <div className="p-3 rounded-lg bg-slate-900/60 border border-slate-800 text-[11px] text-slate-400 flex items-start gap-2.5">
                <Shield className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <p>
                  You will take control of {selectedClub.name}, while rival clubs are managed autonomously throughout your career.
                </p>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  disabled={isInitializing}
                  className="px-4 py-2.5 rounded-xl bg-card border border-border hover:bg-card-hover text-xs font-semibold text-slate-300 disabled:opacity-40"
                >
                  ← Back to Club Selection
                </button>

                <button
                  type="button"
                  onClick={handleInitializeCareer}
                  disabled={isInitializing}
                  className={`px-8 py-3.5 rounded-xl font-bold text-sm tracking-wide transition-all shadow-xl flex items-center gap-2.5 ${
                    isInitializing
                      ? 'bg-emerald-950 text-emerald-300 border border-emerald-800 cursor-not-allowed'
                      : 'bg-emerald-600 hover:bg-emerald-500 active:scale-[0.98] text-white shadow-emerald-900/40'
                  }`}
                >
                  {isInitializing ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin text-emerald-400" />
                      <span>Starting Your Career...</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-5 h-5" />
                      <span>Initialize Career Save</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
