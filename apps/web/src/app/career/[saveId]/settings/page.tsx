'use client';

import React, { useEffect, useState } from 'react';
import { Settings, CheckCircle2 } from 'lucide-react';

interface UiPreferences {
  defaultMatchSpeed: '1x' | '2x' | '4x';
  tableDensity: 'comfortable' | 'compact';
  showTooltipHints: boolean;
}

const STORAGE_KEY = 'fbm_ui_preferences_v1';

const DEFAULT_PREFS: UiPreferences = {
  defaultMatchSpeed: '1x',
  tableDensity: 'comfortable',
  showTooltipHints: true,
};

export default function SettingsPage() {
  const [prefs, setPrefs] = useState<UiPreferences>(DEFAULT_PREFS);
  const [savedBanner, setSavedBanner] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        setPrefs({ ...DEFAULT_PREFS, ...JSON.parse(raw) });
      }
    } catch {
      // Ignore storage read issues
    }
  }, []);

  const updatePref = <K extends keyof UiPreferences>(key: K, value: UiPreferences[K]) => {
    const next = { ...prefs, [key]: value };
    setPrefs(next);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      setSavedBanner(true);
      setTimeout(() => setSavedBanner(false), 2500);
    } catch {
      // Ignore storage write issues
    }
  };

  return (
    <main className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      <div>
        <h1 className="text-2xl font-black text-white tracking-tight flex items-center gap-2.5">
          <Settings className="w-6 h-6 text-emerald-400" />
          Preferences &amp; Display Settings
        </h1>
        <p className="text-xs text-slate-400 mt-1">
          Display preferences are saved locally in your browser. Irreversible action confirmations cannot be disabled.
        </p>
      </div>

      {savedBanner && (
        <div
          role="status"
          className="px-4 py-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs flex items-center gap-2"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>Preferences saved.</span>
        </div>
      )}

      <section className="rounded-2xl bg-card border border-border divide-y divide-border/70">
        <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <label htmlFor="pref-match-speed" className="text-sm font-bold text-white block">
              Default Match Playback Speed
            </label>
            <p className="text-xs text-slate-400 mt-0.5">
              Starting speed when entering live matchday playback.
            </p>
          </div>
          <select
            id="pref-match-speed"
            value={prefs.defaultMatchSpeed}
            onChange={(e) => updatePref('defaultMatchSpeed', e.target.value as UiPreferences['defaultMatchSpeed'])}
            className="px-3 py-2 rounded-lg bg-background border border-border text-xs font-semibold text-white focus:outline-none focus:border-emerald-500"
          >
            <option value="1x">1x (Standard)</option>
            <option value="2x">2x (Fast)</option>
            <option value="4x">4x (Rapid)</option>
          </select>
        </div>

        <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <label htmlFor="pref-density" className="text-sm font-bold text-white block">
              Table Density
            </label>
            <p className="text-xs text-slate-400 mt-0.5">
              Controls row spacing preference across squad, scouting, and standings tables.
            </p>
          </div>
          <select
            id="pref-density"
            value={prefs.tableDensity}
            onChange={(e) => updatePref('tableDensity', e.target.value as UiPreferences['tableDensity'])}
            className="px-3 py-2 rounded-lg bg-background border border-border text-xs font-semibold text-white focus:outline-none focus:border-emerald-500"
          >
            <option value="comfortable">Comfortable</option>
            <option value="compact">Compact</option>
          </select>
        </div>

        <div className="p-5 flex items-center justify-between gap-3">
          <div>
            <span className="text-sm font-bold text-white block">Safety Confirmations</span>
            <p className="text-xs text-slate-400 mt-0.5">
              Always required before retiring, resigning, releasing staff, or deleting saves.
            </p>
          </div>
          <span className="px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-[11px] font-bold">
            Always On
          </span>
        </div>
      </section>
    </main>
  );
}
