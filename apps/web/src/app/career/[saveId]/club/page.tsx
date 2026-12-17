'use client';

import React from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { Wallet, ShieldCheck, Users, Building2, ArrowRight, Briefcase } from 'lucide-react';
import { useCareerShell } from '@/components/layout/CareerContext';
import { ClubBadge } from '@/components/shared/ClubBadge';

export default function ClubHubPage() {
  const params = useParams();
  const saveId = params.saveId as string;
  const shell = useCareerShell();
  const club = shell?.data?.club;
  const base = `/career/${saveId}`;

  const sections = [
    {
      title: 'Finances',
      description: 'Cash balance, budgets, wage bill, ticket pricing, cash-flow forecasts, and financial ledger.',
      href: `${base}/finances`,
      icon: Wallet,
      color: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20',
    },
    {
      title: 'Board & Objectives',
      description: 'Board and supporter confidence, season targets, contract status, and evaluations.',
      href: `${base}/board`,
      icon: ShieldCheck,
      color: 'text-cyan-400 bg-cyan-500/10 border-cyan-500/20',
    },
    {
      title: 'Backroom Staff',
      description: 'Coaches, medical team, scouts, active modifiers, and hiring or contract renewals.',
      href: `${base}/staff`,
      icon: Users,
      color: 'text-amber-400 bg-amber-500/10 border-amber-500/20',
    },
    {
      title: 'Facilities & Stadium',
      description: 'Training, youth, medical, analysis, scouting network, and board upgrade requests.',
      href: `${base}/infrastructure`,
      icon: Building2,
      color: 'text-indigo-400 bg-indigo-500/10 border-indigo-500/20',
    },
  ];

  return (
    <main className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          {club && (
            <ClubBadge
              name={club.name}
              shortName={club.shortName}
              primaryColor={club.primaryColor}
              secondaryColor={club.secondaryColor}
              size="lg"
            />
          )}
          <div>
            <h1 className="text-2xl font-black text-white tracking-tight">
              {club ? club.name : 'Club Office'}
            </h1>
            <p className="text-xs text-slate-400 mt-0.5">
              Club finances, board expectations, backroom staff, and facilities
            </p>
          </div>
        </div>

        <Link
          href={`${base}/jobs`}
          className="px-4 py-2 rounded-xl bg-card hover:bg-card-hover border border-border text-xs font-semibold text-slate-200 inline-flex items-center gap-2 w-fit"
        >
          <Briefcase className="w-4 h-4 text-emerald-400" />
          <span>Job Centre</span>
        </Link>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {sections.map((section) => {
          const Icon = section.icon;
          return (
            <Link
              key={section.href}
              href={section.href}
              className="group p-5 rounded-2xl bg-card border border-border hover:border-emerald-500/40 hover:bg-card-hover transition-all flex items-start justify-between gap-4"
            >
              <div className="space-y-2">
                <div className={`w-10 h-10 rounded-xl border flex items-center justify-center ${section.color}`}>
                  <Icon className="w-5 h-5" />
                </div>
                <h2 className="text-base font-bold text-white group-hover:text-emerald-300 transition-colors">
                  {section.title}
                </h2>
                <p className="text-xs text-slate-400 leading-relaxed">{section.description}</p>
              </div>
              <ArrowRight className="w-4 h-4 text-slate-500 group-hover:text-emerald-400 group-hover:translate-x-0.5 transition-all shrink-0 mt-1" />
            </Link>
          );
        })}
      </div>
    </main>
  );
}
