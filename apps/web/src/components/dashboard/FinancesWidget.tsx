import React from 'react';
import { Coins, TrendingUp, PiggyBank, Receipt } from 'lucide-react';
import { formatCurrency } from '@/lib/formatting';

interface FinancesWidgetProps {
  finances: {
    balanceEur: number;
    transferBudgetEur: number;
    weeklyWageBudgetEur: number;
    weeklyWageBillEur: number;
  };
}

export function FinancesWidget({ finances }: FinancesWidgetProps) {
  const { balanceEur, transferBudgetEur, weeklyWageBudgetEur, weeklyWageBillEur } = finances;

  // Wage budget consumption ratio
  const wageRatio =
    weeklyWageBudgetEur > 0 ? (weeklyWageBillEur / weeklyWageBudgetEur) * 100 : 0;
  const isWageOverBudget = weeklyWageBillEur > weeklyWageBudgetEur;

  return (
    <div className="rounded-xl bg-card border border-border p-5 shadow-md mb-6">
      <div className="flex items-center justify-between border-b border-border/60 pb-3 mb-4">
        <div className="flex items-center gap-2">
          <Coins className="w-4 h-4 text-emerald-400" />
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-300">
            Club Finances
          </h2>
        </div>
        <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 font-bold">
          Current Balance
        </span>
      </div>

      <div className="space-y-4">
        {/* Transfer Budget & Bank Balance */}
        <div className="grid grid-cols-2 gap-2">
          <div className="p-3 rounded-lg bg-card-hover border border-border">
            <span className="text-[10px] font-medium text-slate-400 uppercase tracking-wider block mb-1">
              Transfer Budget
            </span>
            <span className="text-lg font-black font-mono text-emerald-400">
              {formatCurrency(transferBudgetEur)}
            </span>
          </div>

          <div className="p-3 rounded-lg bg-card-hover border border-border">
            <span className="text-[10px] font-medium text-slate-400 uppercase tracking-wider block mb-1">
              Cash Balance
            </span>
            <span className="text-lg font-black font-mono text-cyan-400">
              {formatCurrency(balanceEur)}
            </span>
          </div>
        </div>

        {/* Weekly Wage Budget vs Actual Expenditure */}
        <div className="p-3 rounded-lg bg-card-hover border border-border">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[10px] font-medium text-slate-400 uppercase tracking-wider">
              Weekly Wage Bill
            </span>
            <span className="text-xs font-mono font-bold text-slate-200">
              {formatCurrency(weeklyWageBillEur)} / {formatCurrency(weeklyWageBudgetEur)} wk
            </span>
          </div>

          {/* Progress bar */}
          <div className="w-full bg-slate-800 rounded-full h-2 overflow-hidden">
            <div
              className={`h-2 rounded-full transition-all ${
                isWageOverBudget
                  ? 'bg-red-500'
                  : wageRatio > 90
                  ? 'bg-amber-400'
                  : 'bg-emerald-500'
              }`}
              style={{ width: `${Math.min(wageRatio, 100)}%` }}
            />
          </div>

          <div className="flex justify-between items-center mt-1.5 text-[10px] text-slate-400 font-mono">
            <span>Utilization: {wageRatio.toFixed(1)}%</span>
            <span className={isWageOverBudget ? 'text-red-400 font-bold' : 'text-emerald-400'}>
              {isWageOverBudget
                ? `Exceeded by ${formatCurrency(weeklyWageBillEur - weeklyWageBudgetEur)}/wk`
                : `${formatCurrency(weeklyWageBudgetEur - weeklyWageBillEur)}/wk headroom`}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
