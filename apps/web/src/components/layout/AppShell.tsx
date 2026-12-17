'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Home,
  Mail,
  Users,
  Dumbbell,
  ArrowLeftRight,
  Trophy,
  Building2,
  User,
  Settings,
  ArrowLeft,
  Calendar,
  Menu,
  X,
  PanelLeftClose,
  PanelLeftOpen,
  Play,
  FastForward,
  Briefcase,
  Loader2,
} from 'lucide-react';
import { ClubBadge } from '../shared/ClubBadge';
import { formatDate } from '@/lib/formatting';
import { useCareerShell } from './CareerContext';

interface NavSubItem {
  label: string;
  href: string;
  match: string;
}

interface NavGroup {
  id: string;
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  matches: string[];
  badge?: number;
  badgeVariant?: 'emerald' | 'amber';
  requiresClub?: boolean;
  children?: NavSubItem[];
}

export function AppShell({ saveId, children }: { saveId: string; children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const shell = useCareerShell();
  const data = shell?.data;

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [advancing, setAdvancing] = useState(false);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mobileOpen]);

  const manager = data?.manager;
  const club = data?.club;
  const calendar = data?.calendar;
  const unreadInbox = data?.unreadInboxCount ?? 0;
  const mandatoryDecisions = data?.mandatoryDecisionCount ?? 0;
  const hasClub =
    Boolean(club) &&
    manager?.employmentStatus !== 'UNEMPLOYED' &&
    manager?.employmentStatus !== 'RETIRED';

  const base = `/career/${saveId}`;

  const navGroups: NavGroup[] = [
    {
      id: 'home',
      label: 'Home',
      href: `${base}/dashboard`,
      icon: Home,
      matches: ['/dashboard'],
    },
    {
      id: 'inbox',
      label: 'Inbox',
      href: `${base}/inbox`,
      icon: Mail,
      matches: ['/inbox'],
      badge: mandatoryDecisions > 0 ? mandatoryDecisions : unreadInbox > 0 ? unreadInbox : undefined,
      badgeVariant: mandatoryDecisions > 0 ? 'amber' : 'emerald',
    },
    {
      id: 'squad',
      label: 'Squad',
      href: `${base}/squad`,
      icon: Users,
      matches: ['/squad', '/tactics'],
      requiresClub: true,
      children: [
        { label: 'Roster & Depth', href: `${base}/squad`, match: '/squad' },
        { label: 'Tactics & Lineup', href: `${base}/tactics`, match: '/tactics' },
      ],
    },
    {
      id: 'training',
      label: 'Training',
      href: `${base}/training`,
      icon: Dumbbell,
      matches: ['/training', '/academy'],
      requiresClub: true,
      children: [
        { label: 'Schedule & Focus', href: `${base}/training`, match: '/training' },
        { label: 'Youth Academy', href: `${base}/academy`, match: '/academy' },
      ],
    },
    {
      id: 'transfers',
      label: 'Transfers',
      href: `${base}/transfers`,
      icon: ArrowLeftRight,
      matches: ['/transfers', '/scouting'],
      requiresClub: true,
      children: [
        { label: 'Negotiations', href: `${base}/transfers`, match: '/transfers' },
        { label: 'Scouting & Shortlist', href: `${base}/scouting`, match: '/scouting' },
      ],
    },
    {
      id: 'competitions',
      label: 'Competitions',
      href: `${base}/competitions`,
      icon: Trophy,
      matches: ['/competitions'],
    },
    {
      id: 'club',
      label: 'Club',
      href: `${base}/club`,
      icon: Building2,
      matches: ['/club', '/finances', '/board', '/staff', '/infrastructure'],
      requiresClub: true,
      children: [
        { label: 'Overview', href: `${base}/club`, match: '/club' },
        { label: 'Finances', href: `${base}/finances`, match: '/finances' },
        { label: 'Board & Objectives', href: `${base}/board`, match: '/board' },
        { label: 'Staff', href: `${base}/staff`, match: '/staff' },
        { label: 'Facilities', href: `${base}/infrastructure`, match: '/infrastructure' },
      ],
    },
  ];

  const isGroupActive = (group: NavGroup) =>
    group.matches.some((m) => pathname?.startsWith(`${base}${m}`));

  const handlePrimaryProgress = async () => {
    if (!data || advancing) return;
    const prog = data.progression;
    if (prog?.targetUrl) {
      router.push(prog.targetUrl);
      return;
    }
    if (mandatoryDecisions > 0) {
      router.push(`${base}/inbox`);
      return;
    }
    if (manager?.employmentStatus === 'RETIRED') {
      router.push(`${base}/profile`);
      return;
    }
    setAdvancing(true);
    try {
      const res = await fetch(`/api/careers/${saveId}/advance-day`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          expectedVersion: data.version,
          mode: 'DAY',
        }),
      });
      await shell?.refresh();
      if (res.status === 409) {
        router.push(`${base}/dashboard`);
      }
    } finally {
      setAdvancing(false);
    }
  };

  const primaryButtonLabel = (() => {
    if (data?.progression?.label) return data.progression.label;
    if (mandatoryDecisions > 0) return `Decisions (${mandatoryDecisions})`;
    if (manager?.employmentStatus === 'RETIRED') return 'Career Ended';
    return 'Continue';
  })();

  const isLiveMatch = pathname?.includes('/matchday/') && pathname?.includes('/live');

  const renderSidebarContent = (isMobile = false) => (
    <div className="flex flex-col h-full">
      {/* Brand */}
      <div className="h-14 px-4 flex items-center justify-between border-b border-border shrink-0">
        <Link href={`${base}/dashboard`} className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-emerald-600/20 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shrink-0 text-sm">
            ⚽
          </div>
          {(!collapsed || isMobile) && (
            <span className="font-extrabold tracking-tight text-white text-sm truncate">
              FOOTBALL<span className="text-emerald-400">MANAGER</span>
            </span>
          )}
        </Link>

        {isMobile ? (
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation menu"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-card"
          >
            <X className="w-5 h-5" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setCollapsed((v) => !v)}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-card transition-colors"
          >
            {collapsed ? (
              <PanelLeftOpen className="w-4 h-4" />
            ) : (
              <PanelLeftClose className="w-4 h-4" />
            )}
          </button>
        )}
      </div>

      {/* Primary Nav */}
      <nav aria-label="Career navigation" className="flex-1 overflow-y-auto px-2.5 py-3 space-y-1">
        {navGroups.map((group) => {
          const Icon = group.icon;
          const active = isGroupActive(group);
          const disabled = Boolean(group.requiresClub && !hasClub && data);

          return (
            <div key={group.id}>
              <Link
                href={disabled ? '#' : group.href}
                onClick={(e) => {
                  if (disabled) e.preventDefault();
                }}
                aria-current={active ? 'page' : undefined}
                aria-disabled={disabled || undefined}
                title={collapsed && !isMobile ? group.label : undefined}
                className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                    : disabled
                    ? 'text-slate-600 cursor-not-allowed'
                    : 'text-slate-300 hover:text-white hover:bg-card-hover'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon className="w-4 h-4 shrink-0" />
                  {(!collapsed || isMobile) && <span className="truncate">{group.label}</span>}
                </span>

                {group.badge !== undefined && (!collapsed || isMobile) && (
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono font-bold ${
                      group.badgeVariant === 'amber'
                        ? 'bg-amber-500 text-slate-950'
                        : 'bg-emerald-500 text-slate-950'
                    }`}
                  >
                    {group.badge}
                  </span>
                )}
              </Link>

              {active && group.children && (!collapsed || isMobile) && !disabled && (
                <div className="mt-1 ml-6 pl-3 border-l border-border/80 space-y-0.5">
                  {group.children.map((sub) => {
                    const subActive = pathname === sub.href || pathname?.startsWith(`${sub.href}/`);
                    return (
                      <Link
                        key={sub.href}
                        href={sub.href}
                        aria-current={subActive ? 'page' : undefined}
                        className={`block px-2.5 py-1.5 rounded-lg text-[11px] font-medium transition-colors ${
                          subActive
                            ? 'text-emerald-300 bg-emerald-500/10'
                            : 'text-slate-400 hover:text-slate-100 hover:bg-card/60'
                        }`}
                      >
                        {sub.label}
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </nav>

      {/* Footer Utilities */}
      <div className="border-t border-border px-2.5 py-2.5 space-y-1 shrink-0">
        <Link
          href={`${base}/profile`}
          aria-current={pathname?.includes('/profile') ? 'page' : undefined}
          title={collapsed && !isMobile ? 'Manager Profile' : undefined}
          className={`flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium transition-colors ${
            pathname?.includes('/profile')
              ? 'bg-emerald-500/15 text-emerald-300'
              : 'text-slate-400 hover:text-white hover:bg-card-hover'
          }`}
        >
          <User className="w-4 h-4 shrink-0" />
          {(!collapsed || isMobile) && <span className="truncate">Manager Profile</span>}
        </Link>

        <Link
          href={`${base}/jobs`}
          aria-current={pathname?.includes('/jobs') ? 'page' : undefined}
          title={collapsed && !isMobile ? 'Job Centre' : undefined}
          className={`flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium transition-colors ${
            pathname?.includes('/jobs')
              ? 'bg-emerald-500/15 text-emerald-300'
              : 'text-slate-400 hover:text-white hover:bg-card-hover'
          }`}
        >
          <Briefcase className="w-4 h-4 shrink-0" />
          {(!collapsed || isMobile) && <span className="truncate">Job Centre</span>}
        </Link>

        <Link
          href={`${base}/settings`}
          aria-current={pathname?.includes('/settings') ? 'page' : undefined}
          title={collapsed && !isMobile ? 'Settings' : undefined}
          className={`flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium transition-colors ${
            pathname?.includes('/settings')
              ? 'bg-emerald-500/15 text-emerald-300'
              : 'text-slate-400 hover:text-white hover:bg-card-hover'
          }`}
        >
          <Settings className="w-4 h-4 shrink-0" />
          {(!collapsed || isMobile) && <span className="truncate">Settings</span>}
        </Link>

        <Link
          href="/"
          title={collapsed && !isMobile ? 'Career Saves' : undefined}
          className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-slate-400 hover:text-white hover:bg-card-hover transition-colors"
        >
          <ArrowLeft className="w-4 h-4 shrink-0" />
          {(!collapsed || isMobile) && <span className="truncate">Career Saves</span>}
        </Link>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-background text-slate-100 flex">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:flex flex-col shrink-0 border-r border-border bg-[#0b0f18] sticky top-0 h-screen transition-[width] duration-200 ${
          collapsed ? 'w-16' : 'w-60'
        }`}
      >
        {renderSidebarContent(false)}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setMobileOpen(false);
          }}
        >
          <div className="fixed inset-0 bg-black/70 backdrop-blur-sm" onClick={() => setMobileOpen(false)} />
          <aside className="relative z-10 w-64 max-w-[85vw] h-full bg-[#0b0f18] border-r border-border shadow-2xl">
            {renderSidebarContent(true)}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Slim Persistent Top Bar */}
        <header className="sticky top-0 z-30 h-14 border-b border-border bg-[#0a0d14]/95 backdrop-blur px-3 sm:px-5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              aria-expanded={mobileOpen}
              className="lg:hidden p-2 rounded-lg bg-card border border-border text-slate-300 hover:text-white shrink-0"
            >
              <Menu className="w-4 h-4" />
            </button>

            {club ? (
              <Link href={`${base}/club`} className="flex items-center gap-2.5 min-w-0 group">
                <ClubBadge
                  name={club.name}
                  shortName={club.shortName}
                  primaryColor={club.primaryColor}
                  secondaryColor={club.secondaryColor}
                  size="sm"
                />
                <div className="min-w-0">
                  <p className="text-xs sm:text-sm font-bold text-white truncate leading-tight group-hover:text-emerald-300 transition-colors">
                    {club.name}
                  </p>
                  {manager && (
                    <p className="text-[11px] text-slate-400 truncate hidden sm:block">
                      {manager.name}
                    </p>
                  )}
                </div>
              </Link>
            ) : (
              <div className="min-w-0">
                <p className="text-xs sm:text-sm font-bold text-white truncate">
                  {manager?.name ?? 'Career'}
                </p>
                <p className="text-[11px] text-slate-400 truncate hidden sm:block">
                  {manager?.employmentStatus === 'RETIRED' ? 'Retired' : 'Unemployed'}
                </p>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {calendar && (
              <Link
                href={`${base}/competitions?tab=calendar`}
                className="hidden md:flex items-center gap-2 px-3 py-1.5 rounded-lg bg-card border border-border hover:border-border-accent transition-colors"
                title="View calendar and fixtures"
              >
                <Calendar className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <div className="flex items-center gap-2 text-xs font-mono">
                  <span className="text-slate-200 font-semibold">{formatDate(calendar.currentDate)}</span>
                  <span className="text-slate-500">·</span>
                  <span className="text-slate-400">{calendar.currentSeason}</span>
                </div>
                {calendar.isTransferWindowOpen && (
                  <span
                    className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${
                      calendar.isDeadlineDay
                        ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                        : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                    }`}
                  >
                    {calendar.isDeadlineDay ? 'Deadline' : 'Window'}
                  </span>
                )}
              </Link>
            )}

            <Link
              href={`${base}/inbox`}
              aria-label={`Inbox${unreadInbox > 0 ? `, ${unreadInbox} unread` : ''}${mandatoryDecisions > 0 ? `, ${mandatoryDecisions} action required` : ''}`}
              className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                mandatoryDecisions > 0
                  ? 'bg-amber-500/15 border-amber-500/40 text-amber-200 hover:bg-amber-500/25'
                  : 'bg-card border-border text-slate-200 hover:text-white hover:bg-card-hover'
              }`}
            >
              <Mail className="w-3.5 h-3.5 text-emerald-400" />
              <span className="hidden sm:inline">Inbox</span>
              {(unreadInbox > 0 || mandatoryDecisions > 0) && (
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono font-bold ${
                    mandatoryDecisions > 0
                      ? 'bg-amber-500 text-slate-950'
                      : 'bg-emerald-500 text-slate-950'
                  }`}
                >
                  {mandatoryDecisions > 0 ? mandatoryDecisions : unreadInbox}
                </span>
              )}
            </Link>

            {!isLiveMatch && data && (
              <button
                type="button"
                disabled={advancing || manager?.employmentStatus === 'RETIRED'}
                onClick={handlePrimaryProgress}
                title={data.progression?.blockingReason ?? primaryButtonLabel}
                className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-1.5 transition-colors shadow-sm"
              >
                {advancing ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : data.progression?.activeFixtureId ? (
                  <Play className="w-3.5 h-3.5" />
                ) : (
                  <FastForward className="w-3.5 h-3.5" />
                )}
                <span className="hidden sm:inline max-w-[140px] truncate">{primaryButtonLabel}</span>
              </button>
            )}
          </div>
        </header>

        {/* Page Content */}
        <div className="flex-1 min-w-0">{children}</div>
      </div>
    </div>
  );
}
