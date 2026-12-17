'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ClubBadge } from '../shared/ClubBadge';
import { formatDate } from '@/lib/formatting';
import { useCareerShell } from './CareerContext';
import {
  Calendar,
  Shield,
  User,
  Menu,
  X,
  Clock,
  ArrowLeft,
  ChevronDown,
  Mail,
} from 'lucide-react';

interface NavbarProps {
  manager?: {
    name: string;
    nationality: string;
    tacticalPhilosophy?: string;
    employmentStatus?: 'EMPLOYED' | 'UNEMPLOYED' | 'RETIRED';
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
  saveId?: string;
  unreadInboxCount?: number;
  pendingDecisionCount?: number;
}

export function Navbar({
  manager: propManager,
  club: propClub,
  calendar: propCalendar,
  saveId,
  unreadInboxCount: propUnreadCount,
  pendingDecisionCount: propPendingDecisions,
}: NavbarProps) {
  const shell = useCareerShell();
  const pathname = usePathname();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [clubMenuOpen, setClubMenuOpen] = useState(false);
  const [hydrated, setHydrated] = useState<{
    manager?: NavbarProps['manager'];
    club?: NavbarProps['club'];
    calendar?: NavbarProps['calendar'];
    unreadInboxCount?: number;
    pendingDecisionCount?: number;
  } | null>(null);

  useEffect(() => {
    if (shell?.insideAppShell) return;
    if (!saveId) return;
    if (propManager && propCalendar && propUnreadCount !== undefined) return;
    let cancelled = false;
    fetch(`/api/careers/${saveId}/dashboard`)
      .then((res) => (res.ok ? res.json() : null))
      .then((d) => {
        if (!d || cancelled) return;
        setHydrated({
          manager: d.manager,
          club: d.club,
          calendar: d.calendar,
          unreadInboxCount: d.careerSummary?.unreadInboxCount ?? 0,
          pendingDecisionCount: d.progression?.mandatoryDecisionCount ?? d.careerSummary?.mandatoryDecisionCount ?? 0,
        });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [shell?.insideAppShell, saveId, propManager, propCalendar, propUnreadCount]);

  if (shell?.insideAppShell) {
    return null;
  }

  const manager = propManager ?? hydrated?.manager;
  const club = propClub !== undefined ? propClub : hydrated?.club;
  const calendar = propCalendar ?? hydrated?.calendar;
  const unreadInboxCount = propUnreadCount ?? hydrated?.unreadInboxCount ?? 0;
  const pendingDecisionCount = propPendingDecisions ?? hydrated?.pendingDecisionCount ?? 0;

  const hasClub = Boolean(club) && manager?.employmentStatus !== 'UNEMPLOYED' && manager?.employmentStatus !== 'RETIRED';

  const clubOpsItems: Array<{ label: string; href: string; active: boolean; available: boolean }> = [
    {
      label: 'Finances',
      href: saveId && hasClub ? `/career/${saveId}/finances` : '#',
      active: Boolean(pathname?.includes('/finances')),
      available: hasClub,
    },
    {
      label: 'Staff',
      href: saveId && hasClub ? `/career/${saveId}/staff` : '#',
      active: Boolean(pathname?.includes('/staff')),
      available: hasClub,
    },
    {
      label: 'Training',
      href: saveId && hasClub ? `/career/${saveId}/training` : '#',
      active: Boolean(pathname?.includes('/training')),
      available: hasClub,
    },
    {
      label: 'Academy',
      href: saveId && hasClub ? `/career/${saveId}/academy` : '#',
      active: Boolean(pathname?.includes('/academy')),
      available: hasClub,
    },
    {
      label: 'Facilities',
      href: saveId && hasClub ? `/career/${saveId}/infrastructure` : '#',
      active: Boolean(pathname?.includes('/infrastructure')),
      available: hasClub,
    },
  ];
  const isClubOpActive = clubOpsItems.some((c) => c.active);

  const navItems: Array<{ label: string; href: string; active?: boolean; available: boolean; badge?: string }> = [
    {
      label: 'Dashboard',
      href: saveId ? `/career/${saveId}/dashboard` : '#',
      active: pathname?.includes('/dashboard'),
      available: true,
    },
    {
      label: 'Squad',
      href: saveId && hasClub ? `/career/${saveId}/squad` : '#',
      active: pathname?.includes('/squad'),
      available: hasClub,
    },
    {
      label: 'Tactics',
      href: saveId && hasClub ? `/career/${saveId}/tactics` : '#',
      active: pathname?.includes('/tactics'),
      available: hasClub,
    },
    {
      label: 'Scouting',
      href: saveId && hasClub ? `/career/${saveId}/scouting` : '#',
      active: pathname?.includes('/scouting'),
      available: hasClub,
    },
    {
      label: 'Transfers',
      href: saveId && hasClub ? `/career/${saveId}/transfers` : '#',
      active: pathname?.includes('/transfers'),
      available: hasClub,
    },
    {
      label: 'Board',
      href: saveId && hasClub ? `/career/${saveId}/board` : '#',
      active: pathname?.includes('/board'),
      available: hasClub,
    },
    {
      label: 'Jobs',
      href: saveId ? `/career/${saveId}/jobs` : '#',
      active: pathname?.includes('/jobs'),
      available: manager?.employmentStatus !== 'RETIRED',
    },
    {
      label: 'Profile',
      href: saveId ? `/career/${saveId}/profile` : '#',
      active: pathname?.includes('/profile'),
      available: true,
    },
  ];

  return (
    <header className="sticky top-0 z-40 w-full border-b border-border bg-[#0a0d14]/95 backdrop-blur supports-[backdrop-filter]:bg-[#0a0d14]/80">
      <div className="flex h-16 items-center justify-between px-4 sm:px-6 lg:px-8">
        {/* Brand / Game identity */}
        <div className="flex items-center gap-6">
          <Link href="/" className="flex items-center gap-2.5 group">
            <div className="w-8 h-8 rounded-lg bg-emerald-600/20 border border-emerald-500/30 flex items-center justify-center text-emerald-400 group-hover:border-emerald-500/50 transition-colors">
              ⚽
            </div>
            <div className="flex flex-col">
              <span className="font-extrabold tracking-tight text-white text-base leading-none">
                FOOTBALL<span className="text-emerald-400">MANAGER</span>
              </span>
              <span className="text-[10px] uppercase font-mono tracking-wider text-slate-400 mt-0.5">
                Career Edition
              </span>
            </div>
          </Link>

          {/* Club & Manager Identity pill if active career */}
          {club && manager && (
            <div className="hidden md:flex items-center gap-3 pl-4 border-l border-border">
              <ClubBadge
                name={club.name}
                shortName={club.shortName}
                primaryColor={club.primaryColor}
                secondaryColor={club.secondaryColor}
                size="sm"
              />
              <div className="flex flex-col whitespace-nowrap">
                <span className="text-sm font-semibold text-slate-100 leading-tight">
                  {club.name}
                </span>
                <span className="text-xs text-slate-400 flex items-center gap-1.5">
                  <User className="w-3 h-3 text-slate-500" />
                  {manager.name} ({manager.nationality})
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Date, Season & Transfer Window Badge */}
        {calendar && (
          <div className="hidden lg:flex items-center gap-3 bg-card px-3.5 py-1.5 rounded-lg border border-border">
            <Calendar className="w-4 h-4 text-emerald-400" />
            <div className="flex flex-col">
              <span className="text-xs font-mono font-semibold text-slate-200">
                {formatDate(calendar.currentDate)}
              </span>
              <span className="text-[10px] font-mono text-slate-400 leading-none">
                Season {calendar.currentSeason}
              </span>
            </div>

            {calendar.isTransferWindowOpen && (
              <span
                className={`ml-2 px-2 py-0.5 rounded text-[10px] font-bold font-mono tracking-wide uppercase ${
                  calendar.isDeadlineDay
                    ? 'bg-red-500/20 text-red-400 border border-red-500/40 animate-pulse'
                    : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                }`}
              >
                {calendar.isDeadlineDay ? 'Deadline Day' : 'Window Open'}
              </span>
            )}

            {calendar.isInternationalBreak && (
              <span className="ml-1 px-1.5 py-0.5 rounded text-[10px] font-bold font-mono bg-cyan-500/20 text-cyan-300 border border-cyan-500/30">
                Intl Break
              </span>
            )}
          </div>
        )}

        {/* Desktop Navigation Links */}
        <div className="hidden xl:flex items-center gap-1">
          {navItems.map((item) => (
            <Link
              key={item.label}
              href={item.href}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors relative flex items-center gap-1.5 ${
                item.active
                  ? 'bg-card text-emerald-400 border border-emerald-500/30'
                  : item.available
                  ? 'text-slate-300 hover:text-white hover:bg-card'
                  : 'text-slate-500 cursor-not-allowed'
              }`}
              onClick={(e) => {
                if (!item.available) e.preventDefault();
              }}
            >
              {item.label}
              {item.badge && (
                <span className="text-[9px] px-1 py-0.2 rounded bg-slate-800 text-slate-400 border border-slate-700">
                  {item.badge}
                </span>
              )}
            </Link>
          ))}

          {/* Club Operations Dropdown */}
          <div className="relative">
            <button
              type="button"
              disabled={!hasClub}
              onClick={() => setClubMenuOpen(!clubMenuOpen)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors flex items-center gap-1 ${
                isClubOpActive
                  ? 'bg-card text-emerald-400 border border-emerald-500/30'
                  : hasClub
                  ? 'text-slate-300 hover:text-white hover:bg-card'
                  : 'text-slate-500 cursor-not-allowed'
              }`}
            >
              Club
              <ChevronDown className="w-3.5 h-3.5" />
            </button>
            {clubMenuOpen && hasClub && (
              <div
                className="absolute right-0 mt-1.5 w-44 rounded-lg border border-border bg-[#0d121c] shadow-xl py-1 z-50"
                onMouseLeave={() => setClubMenuOpen(false)}
              >
                {clubOpsItems.map((c) => (
                  <Link
                    key={c.label}
                    href={c.href}
                    onClick={() => setClubMenuOpen(false)}
                    className={`block px-3.5 py-2 text-xs font-medium transition-colors ${
                      c.active
                        ? 'bg-emerald-500/10 text-emerald-400'
                        : 'text-slate-300 hover:bg-card hover:text-white'
                    }`}
                  >
                    {c.label}
                  </Link>
                ))}
              </div>
            )}
          </div>

          {saveId && (
            <Link
              href={`/career/${saveId}/inbox`}
              className={`ml-2 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors flex items-center gap-1.5 border ${
                pathname?.includes('/inbox')
                  ? 'bg-card text-emerald-400 border-emerald-500/40'
                  : pendingDecisionCount > 0
                  ? 'bg-amber-500/15 text-amber-200 border-amber-500/40 hover:bg-amber-500/25'
                  : 'text-slate-200 hover:text-white hover:bg-card border-border'
              }`}
              title="Career Inbox"
            >
              <Mail className="w-3.5 h-3.5 text-emerald-400" />
              <span>Inbox</span>
              {(unreadInboxCount > 0 || pendingDecisionCount > 0) && (
                <span
                  className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono font-bold ${
                    pendingDecisionCount > 0
                      ? 'bg-amber-500 text-slate-950'
                      : 'bg-emerald-500 text-slate-950'
                  }`}
                >
                  {unreadInboxCount > 0 ? unreadInboxCount : pendingDecisionCount}
                </span>
              )}
            </Link>
          )}

          <Link
            href="/"
            className="ml-2 px-2.5 py-1 rounded-md text-xs font-medium text-slate-400 hover:text-slate-200 hover:bg-card border border-border flex items-center gap-1 transition-colors"
            title="Return to Career Select"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Saves
          </Link>
        </div>

        {/* Mobile menu button */}
        <div className="flex xl:hidden items-center gap-1.5 shrink-0">
          {saveId && (
            <Link
              href={`/career/${saveId}/inbox`}
              className="relative p-2 rounded-lg bg-card text-slate-200 border border-border flex items-center gap-1 text-xs font-mono"
              aria-label="Inbox"
            >
              <Mail className="w-4 h-4 text-emerald-400" />
              {(unreadInboxCount > 0 || pendingDecisionCount > 0) && (
                <span className="px-1 rounded-full bg-emerald-500 text-slate-950 text-[10px] font-bold">
                  {unreadInboxCount > 0 ? unreadInboxCount : pendingDecisionCount}
                </span>
              )}
            </Link>
          )}
          {calendar && (
            <div className="hidden sm:flex items-center gap-1.5 bg-card px-2.5 py-1 rounded border border-border text-xs font-mono text-slate-300">
              <Calendar className="w-3.5 h-3.5 text-emerald-400" />
              <span>{formatDate(calendar.currentDate)}</span>
            </div>
          )}
          <button
            type="button"
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileMenuOpen}
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="p-2 rounded-lg bg-card text-slate-300 hover:text-white border border-border"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile dropdown */}
      {mobileMenuOpen && (
        <div className="xl:hidden border-t border-border bg-[#0a0d14] px-4 py-3 space-y-2">
          {club && manager && (
            <div className="flex items-center gap-3 py-2 border-b border-border/50">
              <ClubBadge
                name={club.name}
                shortName={club.shortName}
                primaryColor={club.primaryColor}
                secondaryColor={club.secondaryColor}
                size="sm"
              />
              <div>
                <p className="text-sm font-semibold text-white">{club.name}</p>
                <p className="text-xs text-slate-400">
                  {manager.name} ({manager.nationality})
                </p>
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-1.5 pt-1">
            {navItems.map((item) => (
              <Link
                key={item.label}
                href={item.href}
                className={`px-3 py-2 rounded-md text-xs font-medium flex items-center justify-between ${
                  item.active
                    ? 'bg-card text-emerald-400 border border-emerald-500/30'
                    : item.available
                    ? 'text-slate-300 hover:text-white bg-card/50'
                    : 'text-slate-500 bg-card/20 cursor-not-allowed'
                }`}
                onClick={(e) => {
                  if (!item.available) e.preventDefault();
                  else setMobileMenuOpen(false);
                }}
              >
                <span>{item.label}</span>
                {item.badge && (
                  <span className="text-[9px] px-1 rounded bg-slate-800 text-slate-400">
                    {item.badge}
                  </span>
                )}
              </Link>
            ))}
          </div>

          <div className="pt-2 border-t border-border/50">
            <p className="text-[10px] font-mono uppercase tracking-wider text-slate-500 px-1 mb-1.5">
              Club Operations
            </p>
            <div className="grid grid-cols-2 gap-1.5">
              {clubOpsItems.map((c) => (
                <Link
                  key={c.label}
                  href={c.href}
                  className={`px-3 py-2 rounded-md text-xs font-medium ${
                    c.active
                      ? 'bg-card text-emerald-400 border border-emerald-500/30'
                      : c.available
                      ? 'text-slate-300 hover:text-white bg-card/50'
                      : 'text-slate-500 bg-card/20 cursor-not-allowed'
                  }`}
                  onClick={(e) => {
                    if (!c.available) e.preventDefault();
                    else setMobileMenuOpen(false);
                  }}
                >
                  {c.label}
                </Link>
              ))}
            </div>
          </div>

          <div className="pt-2 border-t border-border/50">
            <Link
              href="/"
              className="w-full px-3 py-2 rounded-md text-xs font-medium text-slate-300 bg-card border border-border flex items-center justify-center gap-2"
              onClick={() => setMobileMenuOpen(false)}
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Exit to Career Saves
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}
