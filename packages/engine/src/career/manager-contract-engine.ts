import type { FinancialEngine } from '../transfer/financial-engine.js';
import type {
  ExitReason,
  FinancialObligationRecord,
  ManagerContract,
} from './career-types.js';

export class ManagerContractEngine {
  public static addYearsToIsoDate(isoDate: string, years: number): string {
    const d = new Date(`${isoDate}T00:00:00.000Z`);
    d.setUTCFullYear(d.getUTCFullYear() + years);
    return d.toISOString().slice(0, 10);
  }

  public static weeksRemaining(currentDate: string, endDate: string): number {
    const cur = new Date(`${currentDate}T00:00:00.000Z`).getTime();
    const end = new Date(`${endDate}T00:00:00.000Z`).getTime();
    if (end <= cur) return 0;
    return Math.ceil((end - cur) / (7 * 24 * 60 * 60 * 1000));
  }

  /**
   * Computes a deterministic weekly manager salary scaled by club reputation and manager reputation.
   */
  public static estimateWeeklySalary(clubReputation: number, managerReputation: number): number {
    const base = Math.round(Math.pow(Math.max(30, clubReputation) / 40, 3.0) * 3500);
    const repMultiplier = 0.85 + Math.min(100, Math.max(0, managerReputation)) / 250;
    return Math.max(1500, Math.min(250000, Math.round((base * repMultiplier) / 100) * 100));
  }

  public static createContract(params: {
    id: string;
    managerId: string;
    clubId: string;
    startDate: string;
    durationYears: number;
    weeklyWageEur: number;
    signingBonusEur?: number;
    compensationPct?: number;
    maxCompensationWeeks?: number;
    renewalCount?: number;
    isSimulated?: boolean;
  }): ManagerContract {
    return {
      id: params.id,
      managerId: params.managerId,
      clubId: params.clubId,
      startDate: params.startDate,
      endDate: this.addYearsToIsoDate(params.startDate, Math.max(1, params.durationYears)),
      weeklyWageEur: Math.max(500, Math.round(params.weeklyWageEur)),
      signingBonusEur: Math.max(0, Math.round(params.signingBonusEur ?? 0)),
      compensationPct: params.compensationPct ?? 0.5,
      maxCompensationWeeks: params.maxCompensationWeeks ?? 26,
      status: 'ACTIVE',
      renewalCount: params.renewalCount ?? 0,
      isSimulated: params.isSimulated ?? true,
      dataSource: 'SIMULATION_INITIALIZED',
    };
  }

  /**
   * Pays signing bonus once upon contract activation using an idempotent reference key.
   */
  public static paySigningBonus(
    contract: ManagerContract,
    date: string,
    financialEngine: FinancialEngine,
    processedEventKeys: string[]
  ): number {
    if (contract.signingBonusEur <= 0) return 0;
    const key = `mgr_bonus_${contract.id}`;
    if (processedEventKeys.includes(key)) return 0;

    const fin = financialEngine.getFinances(contract.clubId);
    if (!fin) return 0;

    const paid = Math.min(contract.signingBonusEur, Math.max(0, fin.balanceEur));
    if (paid > 0) {
      fin.balanceEur -= paid;
      financialEngine.recordTransaction({
        date,
        clubId: contract.clubId,
        type: 'SIGNING_BONUS',
        amountEur: -paid,
        description: `Manager signing bonus (${contract.id})`,
        referenceId: key,
      });
    }
    processedEventKeys.push(key);
    return paid;
  }

  /**
   * Processes deterministic weekly manager payroll without mutating player committedWeeklyWagesEur.
   * Keyed by ISO week-bucket (`YYYY-MM-DD` / 7-day epoch bucket) so skipped/reloaded days never duplicate.
   */
  public static processWeeklyPayroll(
    contract: ManagerContract | null,
    currentDate: string,
    financialEngine: FinancialEngine,
    processedPayrollWeeks: string[]
  ): { paidEur: number; weekKey: string | null } {
    if (!contract || (contract.status !== 'ACTIVE' && contract.status !== 'EXPIRING')) {
      return { paidEur: 0, weekKey: null };
    }
    if (currentDate < contract.startDate || currentDate > contract.endDate) {
      return { paidEur: 0, weekKey: null };
    }

    const dayEpoch = Math.floor(new Date(`${currentDate}T00:00:00.000Z`).getTime() / (24 * 60 * 60 * 1000));
    const weekBucket = Math.floor(dayEpoch / 7);
    const weekKey = `${contract.id}_w${weekBucket}`;

    if (processedPayrollWeeks.includes(weekKey)) {
      return { paidEur: 0, weekKey };
    }

    const fin = financialEngine.getFinances(contract.clubId);
    if (fin) {
      fin.balanceEur -= contract.weeklyWageEur;
      financialEngine.recordTransaction({
        date: currentDate,
        clubId: contract.clubId,
        type: 'WAGE_PAYMENT',
        amountEur: -contract.weeklyWageEur,
        description: `Manager weekly salary (${contract.id})`,
        referenceId: weekKey,
      });
    }

    processedPayrollWeeks.push(weekKey);
    return { paidEur: contract.weeklyWageEur, weekKey };
  }

  /**
   * Calculates dismissal severance: default 50% of remaining contract, capped at 26 weeks.
   */
  public static calculateDismissalSeverance(contract: ManagerContract, currentDate: string): number {
    const remaining = this.weeksRemaining(currentDate, contract.endDate);
    const rawWeeks = remaining * contract.compensationPct;
    const cappedWeeks = Math.min(contract.maxCompensationWeeks, rawWeeks);
    return Math.max(0, Math.round(cappedWeeks * contract.weeklyWageEur));
  }

  /**
   * Terminates an active contract and settles severance cleanly:
   * pays what club cash supports and records any shortfall as an explicit FinancialObligationRecord
   * rather than silently erasing liabilities or blocking legitimate dismissal.
   */
  public static terminateContract(
    contract: ManagerContract,
    date: string,
    reason: ExitReason,
    financialEngine: FinancialEngine,
    processedEventKeys: string[],
    outstandingObligations: FinancialObligationRecord[]
  ): { severanceCalculated: number; severancePaid: number; unpaidObligation: number } {
    if (contract.status === 'TERMINATED' || contract.status === 'EXPIRED') {
      return { severanceCalculated: 0, severancePaid: 0, unpaidObligation: 0 };
    }

    contract.status = reason === 'CONTRACT_EXPIRED' ? 'EXPIRED' : 'TERMINATED';
    contract.terminationReason = reason;
    contract.terminatedAt = date;

    if (reason !== 'DISMISSED') {
      return { severanceCalculated: 0, severancePaid: 0, unpaidObligation: 0 };
    }

    const sevKey = `mgr_sev_${contract.id}_${date}`;
    if (processedEventKeys.includes(sevKey)) {
      return { severanceCalculated: 0, severancePaid: 0, unpaidObligation: 0 };
    }

    const severanceCalculated = this.calculateDismissalSeverance(contract, date);
    let severancePaid = 0;
    let unpaidObligation = 0;

    if (severanceCalculated > 0) {
      const fin = financialEngine.getFinances(contract.clubId);
      const available = fin ? Math.max(0, fin.balanceEur) : 0;
      severancePaid = Math.min(severanceCalculated, available);
      unpaidObligation = severanceCalculated - severancePaid;

      if (fin && severancePaid > 0) {
        fin.balanceEur -= severancePaid;
        financialEngine.recordTransaction({
          date,
          clubId: contract.clubId,
          type: 'MISC',
          amountEur: -severancePaid,
          description: `Manager dismissal severance (${contract.id})`,
          referenceId: sevKey,
        });
      }

      if (unpaidObligation > 0) {
        contract.unpaidSeveranceEur = unpaidObligation;
        outstandingObligations.push({
          id: `obl_${sevKey}`,
          clubId: contract.clubId,
          managerId: contract.managerId,
          amountEur: unpaidObligation,
          reason: `Unpaid dismissal severance for contract ${contract.id}`,
          date,
        });
      }
    }

    processedEventKeys.push(sevKey);
    return { severanceCalculated, severancePaid, unpaidObligation };
  }
}
