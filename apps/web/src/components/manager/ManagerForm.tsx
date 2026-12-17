'use client';

import React from 'react';
import { REAL_NATIONALITIES, TACTICAL_PHILOSOPHIES, TacticalPhilosophyId } from '@/lib/constants';
import { User, Globe, Compass, Shield, Zap } from 'lucide-react';

interface ManagerFormProps {
  name: string;
  nationality: string;
  philosophy: TacticalPhilosophyId;
  difficulty: 'BEGINNER' | 'STANDARD' | 'PROFESSIONAL' | 'EXPERT';
  errors: Record<string, string>;
  onChange: (field: string, value: string) => void;
  onNext: () => void;
}

const DIFFICULTY_OPTIONS: Array<{
  id: 'BEGINNER' | 'STANDARD' | 'PROFESSIONAL' | 'EXPERT';
  label: string;
  desc: string;
}> = [
  { id: 'BEGINNER', label: 'Beginner', desc: 'Patient board, flexible negotiations, forgiving finances.' },
  { id: 'STANDARD', label: 'Standard', desc: 'Balanced core simulation challenge.' },
  { id: 'PROFESSIONAL', label: 'Professional', desc: 'Stricter board expectations and sharper AI squad management.' },
  { id: 'EXPERT', label: 'Expert', desc: 'Demanding board, tough negotiations, and tight financial scrutiny.' },
];

export function ManagerForm({
  name,
  nationality,
  philosophy,
  difficulty,
  errors,
  onChange,
  onNext,
}: ManagerFormProps) {
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onNext();
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-8 max-w-3xl mx-auto">
      {/* Step Header */}
      <div className="border-b border-border pb-4">
        <h2 className="text-xl font-extrabold text-white tracking-tight flex items-center gap-2">
          <User className="w-5 h-5 text-emerald-400" />
          Manager Identity & Tactical Philosophy
        </h2>
        <p className="text-xs text-slate-400 mt-1">
          Create your human manager profile and establish your club management philosophy.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Manager Name */}
        <div>
          <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-2">
            Manager Full Name <span className="text-emerald-400">*</span>
          </label>
          <div className="relative">
            <input
              type="text"
              value={name}
              onChange={(e) => onChange('name', e.target.value)}
              placeholder="e.g. Alex Ferguson"
              maxLength={50}
              className={`w-full px-3.5 py-2.5 rounded-xl bg-card border text-sm text-white placeholder-slate-500 focus:outline-none transition-colors ${
                errors.name
                  ? 'border-red-500/80 focus:border-red-500'
                  : 'border-border focus:border-emerald-500/80'
              }`}
            />
            <span className="absolute right-3 top-2.5 text-[11px] font-mono text-slate-500">
              {name.length}/50
            </span>
          </div>
          {errors.name && (
            <p className="text-xs text-red-400 mt-1.5 font-medium">{errors.name}</p>
          )}
        </div>

        {/* Nationality */}
        <div>
          <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-2">
            Nationality <span className="text-emerald-400">*</span>
          </label>
          <div className="relative">
            <select
              value={nationality}
              onChange={(e) => onChange('nationality', e.target.value)}
              className={`w-full px-3.5 py-2.5 rounded-xl bg-card border text-sm text-white focus:outline-none transition-colors appearance-none cursor-pointer ${
                errors.nationality
                  ? 'border-red-500/80 focus:border-red-500'
                  : 'border-border focus:border-emerald-500/80'
              }`}
            >
              {REAL_NATIONALITIES.map((country) => (
                <option key={country} value={country} className="bg-card text-white">
                  {country}
                </option>
              ))}
            </select>
            <div className="pointer-events-none absolute right-3 top-3 text-slate-400 text-xs">
              ▼
            </div>
          </div>
          {errors.nationality && (
            <p className="text-xs text-red-400 mt-1.5 font-medium">{errors.nationality}</p>
          )}
        </div>
      </div>

      {/* Tactical Philosophy Selection */}
      <div>
        <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-2">
          Tactical Philosophy <span className="text-emerald-400">*</span>
        </label>
        <p className="text-xs text-slate-400 mb-3">
          Sets your preferred mentality, pressing, defensive line, and formations.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {TACTICAL_PHILOSOPHIES.map((p) => {
            const isSelected = philosophy === p.id;
            return (
              <button
                key={p.id}
                type="button"
                aria-pressed={isSelected}
                onClick={() => onChange('philosophy', p.id)}
                className={`text-left p-4 rounded-xl border cursor-pointer transition-all ${
                  isSelected
                    ? 'bg-emerald-500/10 border-emerald-500 shadow-md shadow-emerald-950/40'
                    : 'bg-card border-border hover:border-slate-600 hover:bg-card-hover'
                }`}
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold text-white">{p.name}</span>
                  {isSelected && (
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
                  )}
                </div>

                <p className="text-[11px] text-slate-400 leading-relaxed mb-3">
                  {p.description}
                </p>

                <div className="pt-2 border-t border-border/50 flex flex-wrap items-center justify-between text-[10px] font-mono text-slate-400">
                  <span className="text-emerald-400 font-semibold">{p.style}</span>
                  <span>{p.formations.join(', ')}</span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Difficulty Mode Selection */}
      <div>
        <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-2">
          Difficulty Mode <span className="text-emerald-400">*</span>
        </label>
        <p className="text-xs text-slate-400 mb-3">
          Adjusts board patience, negotiation flexibility, and AI management sharpness without rigging match outcomes.
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {DIFFICULTY_OPTIONS.map((opt) => {
            const isSelected = difficulty === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                aria-pressed={isSelected}
                onClick={() => onChange('difficulty', opt.id)}
                className={`text-left p-3.5 rounded-xl border cursor-pointer transition-all ${
                  isSelected
                    ? 'bg-emerald-500/10 border-emerald-500 shadow-md shadow-emerald-950/40'
                    : 'bg-card border-border hover:border-slate-600 hover:bg-card-hover'
                }`}
              >
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-xs font-bold text-white">{opt.label}</span>
                  {isSelected && <span className="w-2 h-2 rounded-full bg-emerald-400" />}
                </div>
                <p className="text-[11px] text-slate-400 leading-relaxed">{opt.desc}</p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Next Step Action */}
      <div className="pt-4 flex justify-end">
        <button
          type="submit"
          className="px-6 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 active:scale-[0.98] text-white font-bold text-sm tracking-wide transition-all shadow-lg shadow-emerald-900/30 flex items-center gap-2"
        >
          <span>Continue to Club Selection</span>
          <span>→</span>
        </button>
      </div>
    </form>
  );
}
