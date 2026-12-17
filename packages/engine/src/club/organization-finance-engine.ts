import { Fixture, SimClub, SimCompetition } from '../types/index.js';
import { FinancialEngine } from '../transfer/financial-engine.js';
import { FinancialObligationRecord } from '../career/career-types.js';
import {
  CashFlowForecast,
  ClubFinancialProfile,
  ClubInfrastructureState,
  ClubStaffMember,
  FinancialPolicyAssessment,
  FinancialRiskLevel,
  OrgEventIdempotencyLedger,
  SeasonTicketAttendanceBreakdown,
  StadiumOperationsState,
} from './club-org-types.js';

export interface DurableIdempotencyGuard {
  hasKey(category: string, key: string): boolean;
  recordKey(category: string, key: string, clubId: string, txId: string | null, amountEur: number): void;
}

export class OrganizationFinanceEngine {
  private static pushBounded(arr: string[], key: string, maxLen: number): void {
    arr.push(key);
    if (arr.length > Math.floor(maxLen * 1.25)) {
      arr.splice(0, arr.length - maxLen);
    }
  }

  private static isAlreadyProcessed(
    arr: string[],
    category: string,
    key: string,
    financialEngine: FinancialEngine,
    refId: string,
    durableGuard?: DurableIdempotencyGuard
  ): boolean {
    if (arr.includes(key)) return true;
    if (durableGuard?.hasKey(category, key)) return true;
    if (financialEngine.getTransactions().some((t) => t.referenceId === refId)) return true;
    return false;
  }
  /**
   * Computes deterministic matchday attendance and separates season-ticket attendance
   * from individual ticket buyers so season-ticket seats are never double-charged.
   */
  public static calculateMatchdayAttendance(params: {
    fixtureId: string;
    homeClub: SimClub;
    awayClub?: SimClub;
    competition?: SimCompetition;
    stadiumOps: StadiumOperationsState;
    recentHomeFormPct?: number; // 0 - 1
    matchImportance?: number; // 0.8 - 1.3
  }): SeasonTicketAttendanceBreakdown {
    const {
      fixtureId,
      homeClub,
      awayClub,
      competition,
      stadiumOps,
      recentHomeFormPct = 0.55,
      matchImportance = 1.0,
    } = params;

    const effectiveAvailableCapacity = Math.max(
      0,
      stadiumOps.baseCapacity +
        stadiumOps.completedExpansionSeats -
        stadiumOps.constructionCapacityPenalty
    );

    if (effectiveAvailableCapacity === 0) {
      return {
        fixtureId,
        effectiveAvailableCapacity: 0,
        totalAttendance: 0,
        seasonTicketHoldersAttending: 0,
        individualPayingSpectators: 0,
        complimentaryAdmissions: 0,
        unusedCapacity: 0,
        grossIndividualTicketRevenueEur: 0,
        awayShareEur: 0,
        netMatchdayTicketRevenueEur: 0,
      };
    }

    const homeRep = homeClub.reputation || 60;
    const awayRep = awayClub?.reputation || 60;
    const compRep = competition?.reputation || 65;

    // Price elasticity around a €40 reference ticket price
    const priceRatio = Math.max(10, stadiumOps.ticketPriceEur) / 40;
    const priceElasticity = Math.max(0.55, Math.min(1.2, 1.15 - (priceRatio - 1) * 0.25));

    const demandFactor =
      (0.45 + (homeRep / 100) * 0.3 + (awayRep / 100) * 0.15 + (compRep / 100) * 0.1) *
      (0.85 + recentHomeFormPct * 0.25) *
      matchImportance *
      priceElasticity;

    const targetTotalAttendance = Math.min(
      effectiveAvailableCapacity,
      Math.max(0, Math.round(effectiveAvailableCapacity * Math.min(0.99, demandFactor)))
    );

    // Season ticket holders attend at ~90% show-up rate, capped by effective capacity
    const cappedSeasonHolders = Math.min(stadiumOps.seasonTicketHolders, effectiveAvailableCapacity);
    const seasonTicketHoldersAttending = Math.min(
      targetTotalAttendance,
      Math.round(cappedSeasonHolders * 0.9)
    );

    const remainingAfterSt = Math.max(0, targetTotalAttendance - seasonTicketHoldersAttending);
    const complimentaryAdmissions = Math.min(
      remainingAfterSt,
      Math.round(effectiveAvailableCapacity * stadiumOps.complimentaryPct * 0.5)
    );
    const individualPayingSpectators = Math.max(0, remainingAfterSt - complimentaryAdmissions);

    const grossIndividualTicketRevenueEur = Math.round(
      individualPayingSpectators * stadiumOps.ticketPriceEur
    );
    const awayShareEur = Math.round(
      grossIndividualTicketRevenueEur * Math.max(0, Math.min(0.45, stadiumOps.awaySharePct))
    );
    const netMatchdayTicketRevenueEur = Math.max(0, grossIndividualTicketRevenueEur - awayShareEur);

    return {
      fixtureId,
      effectiveAvailableCapacity,
      totalAttendance:
        seasonTicketHoldersAttending + individualPayingSpectators + complimentaryAdmissions,
      seasonTicketHoldersAttending,
      individualPayingSpectators,
      complimentaryAdmissions,
      unusedCapacity: Math.max(
        0,
        effectiveAvailableCapacity -
          (seasonTicketHoldersAttending + individualPayingSpectators + complimentaryAdmissions)
      ),
      grossIndividualTicketRevenueEur,
      awayShareEur,
      netMatchdayTicketRevenueEur,
    };
  }

  /**
   * Processes annual season-ticket receipts once per club per season.
   */
  public static processSeasonTicketSales(
    clubId: string,
    season: string,
    date: string,
    stadiumOps: StadiumOperationsState,
    financialEngine: FinancialEngine,
    idempotency: OrgEventIdempotencyLedger
  ): number {
    const key = `${clubId}_${season}`;
    if (idempotency.processedSeasonTicketKeys.includes(key)) {
      return 0;
    }

    const totalRevenue = Math.round(
      stadiumOps.seasonTicketHolders * stadiumOps.seasonTicketPriceEur
    );
    idempotency.processedSeasonTicketKeys.push(key);

    if (totalRevenue > 0) {
      financialEngine.applyCashTransaction(
        clubId,
        'MATCHDAY_INCOME',
        totalRevenue,
        date,
        `Season ticket receipts (${stadiumOps.seasonTicketHolders.toLocaleString()} holders) — ${season}`,
        `season_ticket_${key}`
      );
    }

    return totalRevenue;
  }

  /**
   * Credits matchday gate receipts for a completed home fixture (never for ABANDONED fixtures).
   */
  public static processMatchdayGateReceipts(
    fixture: Fixture,
    homeClub: SimClub,
    awayClub: SimClub | undefined,
    competition: SimCompetition | undefined,
    stadiumOps: StadiumOperationsState,
    financialEngine: FinancialEngine,
    idempotency: OrgEventIdempotencyLedger,
    date: string,
    durableGuard?: DurableIdempotencyGuard
  ): SeasonTicketAttendanceBreakdown | null {
    if (fixture.status !== 'COMPLETED') {
      return null;
    }
    const refId = `gate_${fixture.id}`;
    if (
      OrganizationFinanceEngine.isAlreadyProcessed(
        idempotency.processedGateFixtureIds,
        'GATE_REVENUE',
        fixture.id,
        financialEngine,
        refId,
        durableGuard
      )
    ) {
      return null;
    }

    const breakdown = this.calculateMatchdayAttendance({
      fixtureId: fixture.id,
      homeClub,
      awayClub,
      competition,
      stadiumOps,
    });

    OrganizationFinanceEngine.pushBounded(idempotency.processedGateFixtureIds, fixture.id, 1000);

    let txId: string | null = null;
    if (breakdown.netMatchdayTicketRevenueEur > 0) {
      const tx = financialEngine.applyCashTransaction(
        homeClub.id,
        'MATCHDAY_INCOME',
        breakdown.netMatchdayTicketRevenueEur,
        date,
        `Matchday gate receipts vs ${awayClub?.name ?? fixture.awayClubId} (${breakdown.individualPayingSpectators.toLocaleString()} paid, ${breakdown.seasonTicketHoldersAttending.toLocaleString()} season ticket)`,
        refId
      );
      txId = tx?.id ?? null;
    }
    durableGuard?.recordKey('GATE_REVENUE', fixture.id, homeClub.id, txId, breakdown.netMatchdayTicketRevenueEur);

    return breakdown;
  }

  /**
   * Processes monthly sponsorship & broadcasting distributions idempotently.
   */
  public static processMonthlyRevenues(
    clubId: string,
    monthKey: string,
    date: string,
    profile: ClubFinancialProfile,
    financialEngine: FinancialEngine,
    idempotency: OrgEventIdempotencyLedger,
    durableGuard?: DurableIdempotencyGuard
  ): { sponsorshipPaid: number; broadcastingPaid: number } {
    const key = `${clubId}_${monthKey}`;
    let sponsorshipPaid = 0;
    let broadcastingPaid = 0;

    const sponsorRef = `sponsor_${key}`;
    if (
      !OrganizationFinanceEngine.isAlreadyProcessed(
        idempotency.processedSponsorshipKeys,
        'SPONSORSHIP',
        key,
        financialEngine,
        sponsorRef,
        durableGuard
      )
    ) {
      OrganizationFinanceEngine.pushBounded(idempotency.processedSponsorshipKeys, key, 1000);
      sponsorshipPaid = Math.round(profile.sponsorshipAnnualEur / 12);
      let txId: string | null = null;
      if (sponsorshipPaid > 0) {
        const tx = financialEngine.applyCashTransaction(
          clubId,
          'SPONSORSHIP',
          sponsorshipPaid,
          date,
          `Monthly commercial & sponsorship installment (${monthKey})`,
          sponsorRef
        );
        txId = tx?.id ?? null;
      }
      durableGuard?.recordKey('SPONSORSHIP', key, clubId, txId, sponsorshipPaid);
    }

    const broadcastRef = `broadcast_${key}`;
    if (
      !OrganizationFinanceEngine.isAlreadyProcessed(
        idempotency.processedBroadcastKeys,
        'BROADCASTING',
        key,
        financialEngine,
        broadcastRef,
        durableGuard
      )
    ) {
      OrganizationFinanceEngine.pushBounded(idempotency.processedBroadcastKeys, key, 1000);
      broadcastingPaid = Math.round(profile.broadcastingAnnualEur / 12);
      let txId: string | null = null;
      if (broadcastingPaid > 0) {
        const tx = financialEngine.applyCashTransaction(
          clubId,
          'PRIZE_MONEY',
          broadcastingPaid,
          date,
          `Monthly broadcasting distribution (${monthKey})`,
          broadcastRef
        );
        txId = tx?.id ?? null;
      }
      durableGuard?.recordKey('BROADCASTING', key, clubId, txId, broadcastingPaid);
    }

    return { sponsorshipPaid, broadcastingPaid };
  }

  /**
   * Processes monthly stadium & facility maintenance expenses idempotently.
   */
  public static processMonthlyMaintenance(
    clubId: string,
    monthKey: string,
    date: string,
    infra: ClubInfrastructureState,
    stadiumOps: StadiumOperationsState,
    financialEngine: FinancialEngine,
    idempotency: OrgEventIdempotencyLedger,
    durableGuard?: DurableIdempotencyGuard
  ): number {
    const key = `${clubId}_${monthKey}`;
    const maintRef = `maintenance_${key}`;
    if (
      OrganizationFinanceEngine.isAlreadyProcessed(
        idempotency.processedMaintenanceKeys,
        'MAINTENANCE',
        key,
        financialEngine,
        maintRef,
        durableGuard
      )
    ) {
      return 0;
    }

    OrganizationFinanceEngine.pushBounded(idempotency.processedMaintenanceKeys, key, 1000);

    const effectiveCap = Math.max(
      0,
      stadiumOps.baseCapacity + stadiumOps.completedExpansionSeats - stadiumOps.constructionCapacityPenalty
    );
    const facilityScore =
      infra.trainingFacilities +
      infra.youthFacilities +
      infra.youthRecruitment +
      infra.medicalFacilities +
      infra.analysisFacilities +
      infra.scoutingNetworkLevel;

    const stadiumUpkeep = Math.round(effectiveCap * 5);
    const facilityUpkeep = Math.round(facilityScore * 700);
    const totalUpkeep = stadiumUpkeep + facilityUpkeep;

    let txId: string | null = null;
    if (totalUpkeep > 0) {
      const tx = financialEngine.applyCashTransaction(
        clubId,
        'MISC',
        -totalUpkeep,
        date,
        `Monthly stadium & facility maintenance (${monthKey})`,
        maintRef
      );
      txId = tx?.id ?? null;
    }
    durableGuard?.recordKey('MAINTENANCE', key, clubId, txId, -totalUpkeep);

    return totalUpkeep;
  }

  /**
   * Processes weekly non-player staff payroll and scheduled debt servicing idempotently.
   * Player wages and manager wages remain handled by FinancialEngine and ManagerContractEngine.
   */
  public static processWeeklyStaffAndDebt(
    clubId: string,
    weekBucketKey: string,
    date: string,
    staffList: ClubStaffMember[],
    profile: ClubFinancialProfile,
    financialEngine: FinancialEngine,
    idempotency: OrgEventIdempotencyLedger,
    durableGuard?: DurableIdempotencyGuard
  ): { staffPaid: number; debtPaid: number } {
    const key = `${clubId}_w${weekBucketKey}`;
    let staffPaid = 0;
    let debtPaid = 0;

    const totalStaffWeekly = staffList
      .filter((s) => s.status === 'ACTIVE')
      .reduce((sum, s) => sum + s.weeklyWageEur, 0);
    profile.managerAndStaffWeeklyWagesEur = totalStaffWeekly;

    const staffRef = `staff_pay_${key}`;
    if (
      !OrganizationFinanceEngine.isAlreadyProcessed(
        idempotency.processedStaffPayrollWeeks,
        'STAFF_PAYROLL',
        key,
        financialEngine,
        staffRef,
        durableGuard
      )
    ) {
      OrganizationFinanceEngine.pushBounded(idempotency.processedStaffPayrollWeeks, key, 1000);
      let txId: string | null = null;
      if (totalStaffWeekly > 0) {
        staffPaid = totalStaffWeekly;
        const tx = financialEngine.applyCashTransaction(
          clubId,
          'WAGE_PAYMENT',
          -staffPaid,
          date,
          `Weekly coaching, medical & analysis staff payroll (${weekBucketKey})`,
          staffRef
        );
        txId = tx?.id ?? null;
      }
      durableGuard?.recordKey('STAFF_PAYROLL', key, clubId, txId, -staffPaid);
    }

    const debtRef = `debt_${key}`;
    if (
      !OrganizationFinanceEngine.isAlreadyProcessed(
        idempotency.processedDebtWeeks,
        'DEBT_SERVICING',
        key,
        financialEngine,
        debtRef,
        durableGuard
      )
    ) {
      OrganizationFinanceEngine.pushBounded(idempotency.processedDebtWeeks, key, 1000);
      let txId: string | null = null;
      if (profile.debtBalanceEur > 0 && profile.debtWeeklyRepaymentEur > 0) {
        debtPaid = Math.min(profile.debtBalanceEur, profile.debtWeeklyRepaymentEur);
        profile.debtBalanceEur -= debtPaid;
        const tx = financialEngine.applyCashTransaction(
          clubId,
          'MISC',
          -debtPaid,
          date,
          `Scheduled club debt servicing (${weekBucketKey})`,
          debtRef
        );
        txId = tx?.id ?? null;
      }
      durableGuard?.recordKey('DEBT_SERVICING', key, clubId, txId, -debtPaid);
    }

    return { staffPaid, debtPaid };
  }

  /**
   * Processes weekly player squad payroll idempotently from committedWeeklyWagesEur.
   */
  public static processWeeklyPlayerPayroll(
    clubId: string,
    weekBucketKey: string,
    date: string,
    financialEngine: FinancialEngine,
    idempotency: OrgEventIdempotencyLedger,
    durableGuard?: DurableIdempotencyGuard
  ): number {
    if (!idempotency.processedPlayerPayrollWeeks) {
      idempotency.processedPlayerPayrollWeeks = [];
    }
    const key = `${clubId}_w${weekBucketKey}`;
    const refId = `player_pay_${key}`;
    if (
      OrganizationFinanceEngine.isAlreadyProcessed(
        idempotency.processedPlayerPayrollWeeks,
        'PLAYER_PAYROLL',
        key,
        financialEngine,
        refId,
        durableGuard
      )
    ) {
      return 0;
    }

    const fin = financialEngine.getFinances(clubId);
    OrganizationFinanceEngine.pushBounded(idempotency.processedPlayerPayrollWeeks, key, 1000);
    if (!fin || fin.committedWeeklyWagesEur <= 0) {
      durableGuard?.recordKey('PLAYER_PAYROLL', key, clubId, null, 0);
      return 0;
    }

    const paid = Math.round(fin.committedWeeklyWagesEur);
    const tx = financialEngine.applyCashTransaction(
      clubId,
      'WAGE_PAYMENT',
      -paid,
      date,
      `Weekly player squad payroll (${weekBucketKey})`,
      refId
    );
    durableGuard?.recordKey('PLAYER_PAYROLL', key, clubId, tx?.id ?? null, tx ? -paid : 0);
    return tx ? paid : 0;
  }

  /**
   * Updates commercial & broadcasting profile when a club's competition tier changes (promotion/relegation).
   */
  public static syncFinancialProfileForCompetition(
    club: SimClub,
    competition: SimCompetition | undefined,
    profile: ClubFinancialProfile
  ): void {
    const tier = competition?.tier ?? 1;
    const rep = Math.max(30, club.reputation || 60);
    const tierMult = tier === 1 ? 1.0 : tier === 2 ? 0.45 : 0.2;
    profile.sponsorshipAnnualEur = Math.round(rep * rep * 2200 * tierMult);
    profile.broadcastingAnnualEur = Math.round(rep * rep * 3600 * tierMult);
  }

  /**
   * Periodically reviews and updates club spending budgets (weeklyWageBudgetEur, transferBudgetEur)
   * based on actual cash reserves, recurring revenue, and fixed obligations without creating cash.
   */
  public static reviewClubBudgets(params: {
    club: SimClub;
    infra: ClubInfrastructureState;
    stadiumOps: StadiumOperationsState;
    profile: ClubFinancialProfile;
    financialEngine: FinancialEngine;
    idempotency: OrgEventIdempotencyLedger;
    monthKey: string;
    isHumanClub: boolean;
    managerWeeklyWageEur?: number;
    force?: boolean;
  }): { updated: boolean; weeklyWageBudgetEur: number; transferBudgetEur: number } {
    const {
      club,
      infra,
      stadiumOps,
      profile,
      financialEngine,
      idempotency,
      monthKey,
      isHumanClub,
      managerWeeklyWageEur = 0,
      force = false,
    } = params;

    const fin = financialEngine.getFinances(club.id);
    if (!fin) {
      return { updated: false, weeklyWageBudgetEur: 0, transferBudgetEur: 0 };
    }

    if (!idempotency.processedBudgetReviewMonths) {
      idempotency.processedBudgetReviewMonths = [];
    }
    const key = `${club.id}_${monthKey}`;
    if (!force && idempotency.processedBudgetReviewMonths.includes(key)) {
      return {
        updated: false,
        weeklyWageBudgetEur: fin.weeklyWageBudgetEur,
        transferBudgetEur: fin.transferBudgetEur,
      };
    }
    if (!force) {
      idempotency.processedBudgetReviewMonths.push(key);
    }

    const sampleGate = this.calculateMatchdayAttendance({
      fixtureId: `budget_review_${club.id}`,
      homeClub: club,
      stadiumOps,
    });
    const estSeasonTickets = Math.round(
      stadiumOps.seasonTicketHolders * stadiumOps.seasonTicketPriceEur
    );
    const estMatchdayAnnual = sampleGate.netMatchdayTicketRevenueEur * 19;
    const projectedAnnualRevenue = Math.max(
      1,
      profile.sponsorshipAnnualEur +
        profile.broadcastingAnnualEur +
        estSeasonTickets +
        estMatchdayAnnual
    );

    const effectiveCap = Math.max(
      0,
      stadiumOps.baseCapacity + stadiumOps.completedExpansionSeats - stadiumOps.constructionCapacityPenalty
    );
    const facilityScore =
      infra.trainingFacilities +
      infra.youthFacilities +
      infra.youthRecruitment +
      infra.medicalFacilities +
      infra.analysisFacilities +
      infra.scoutingNetworkLevel;
    const annualMaintenance = Math.round((effectiveCap * 5 + facilityScore * 700) * 12);
    const staffWeekly = profile.managerAndStaffWeeklyWagesEur ?? 0;
    const annualStaff = Math.round((staffWeekly + managerWeeklyWageEur) * 52);
    const annualDebt = Math.min(profile.debtBalanceEur, Math.round(profile.debtWeeklyRepaymentEur * 52));

    const netOperatingPool = Math.max(0, projectedAnnualRevenue - annualMaintenance - annualStaff - annualDebt);
    const sustainableAnnualWagePool = netOperatingPool * 0.72;
    const sustainableWeekly = Math.max(5000, Math.round(sustainableAnnualWagePool / 52));

    let targetWageBudget: number;
    let targetTransferBudget: number;

    if (fin.balanceEur < 0) {
      // Financial distress: freeze transfer spending and tighten wage budget
      targetWageBudget = Math.max(5000, Math.min(fin.weeklyWageBudgetEur, Math.round(sustainableWeekly * 0.85)));
      targetTransferBudget = 0;
    } else {
      const reserveWeeklyBoost = Math.round(
        Math.min(fin.balanceEur * 0.12, netOperatingPool * 0.2) / 52
      );
      targetWageBudget = sustainableWeekly + reserveWeeklyBoost;

      const weeklyBurn = fin.committedWeeklyWagesEur + staffWeekly + managerWeeklyWageEur;
      const disposableCash = Math.max(0, fin.balanceEur - weeklyBurn * 12);
      targetTransferBudget = Math.round(disposableCash * 0.45);
    }

    let nextWageBudget = fin.weeklyWageBudgetEur;
    let nextTransferBudget = fin.transferBudgetEur;

    if (isHumanClub) {
      if (fin.balanceEur < 0) {
        nextTransferBudget = 0;
        if (force) {
          nextWageBudget = targetWageBudget;
        }
      } else if (force) {
        nextWageBudget = Math.max(fin.weeklyWageBudgetEur, targetWageBudget);
        nextTransferBudget = Math.round(fin.transferBudgetEur * 0.5 + targetTransferBudget * 0.5);
      } else {
        return {
          updated: false,
          weeklyWageBudgetEur: fin.weeklyWageBudgetEur,
          transferBudgetEur: fin.transferBudgetEur,
        };
      }
    } else {
      nextWageBudget = Math.round(fin.weeklyWageBudgetEur * 0.5 + targetWageBudget * 0.5);
      nextTransferBudget =
        fin.balanceEur < 0
          ? 0
          : Math.round(fin.transferBudgetEur * 0.5 + targetTransferBudget * 0.5);
    }

    financialEngine.updateClubBudgets(club.id, nextWageBudget, nextTransferBudget);
    const updatedFin = financialEngine.getFinances(club.id)!;
    return {
      updated: true,
      weeklyWageBudgetEur: updatedFin.weeklyWageBudgetEur,
      transferBudgetEur: updatedFin.transferBudgetEur,
    };
  }

  /**
   * Pure deterministic cash-flow forecast (never mutates finances or creates ledger entries).
   */
  public static generateCashFlowForecast(params: {
    club: SimClub;
    horizonDays: number;
    financialEngine: FinancialEngine;
    profile: ClubFinancialProfile;
    infra: ClubInfrastructureState;
    stadiumOps: StadiumOperationsState;
    managerWeeklyWageEur: number;
    obligations: FinancialObligationRecord[];
    remainingHomeMatchesInHorizon: number;
  }): CashFlowForecast {
    const {
      club,
      horizonDays,
      financialEngine,
      profile,
      infra,
      stadiumOps,
      managerWeeklyWageEur,
      obligations,
      remainingHomeMatchesInHorizon,
    } = params;

    const fin = financialEngine.getFinances(club.id);
    const currentCashEur = fin?.balanceEur ?? 0;
    const weeks = horizonDays / 7;
    const months = horizonDays / 30;

    const playerWeekly = fin?.committedWeeklyWagesEur ?? 0;
    const staffWeekly = profile.managerAndStaffWeeklyWagesEur ?? 0;
    const committedWages = Math.round((playerWeekly + staffWeekly + managerWeeklyWageEur) * weeks);

    const pendingObligations = obligations
      .filter((o) => o.clubId === club.id && o.amountEur > 0)
      .reduce((sum, o) => sum + o.amountEur, 0);

    const debtInHorizon = Math.min(
      profile.debtBalanceEur,
      Math.round(profile.debtWeeklyRepaymentEur * weeks)
    );

    const effectiveCap = Math.max(
      0,
      stadiumOps.baseCapacity + stadiumOps.completedExpansionSeats - stadiumOps.constructionCapacityPenalty
    );
    const facilityScore =
      infra.trainingFacilities +
      infra.youthFacilities +
      infra.youthRecruitment +
      infra.medicalFacilities +
      infra.analysisFacilities +
      infra.scoutingNetworkLevel;
    const estMaintenance = Math.round((effectiveCap * 5 + facilityScore * 700) * months);

    const contractuallyCommittedExpensesEur = committedWages + pendingObligations + debtInHorizon;
    const contingentFutureExpensesEur = estMaintenance;

    const contractuallyCommittedIncomeEur = Math.round(
      ((profile.sponsorshipAnnualEur + profile.broadcastingAnnualEur) / 12) * months
    );

    const sampleGate = this.calculateMatchdayAttendance({
      fixtureId: 'forecast_sample',
      homeClub: club,
      stadiumOps,
    });
    const estimatedFutureIncomeEur = Math.round(
      sampleGate.netMatchdayTicketRevenueEur * Math.max(0, remainingHomeMatchesInHorizon)
    );

    const projectedEndCashEur =
      currentCashEur +
      contractuallyCommittedIncomeEur +
      estimatedFutureIncomeEur -
      contractuallyCommittedExpensesEur -
      contingentFutureExpensesEur;

    const warnings: string[] = [];
    let riskLevel: FinancialRiskLevel = 'HEALTHY';

    if (currentCashEur < 0 || projectedEndCashEur < -500000) {
      riskLevel = 'INSOLVENT';
      warnings.push('Projected cash balance indicates severe insolvency risk.');
    } else if (projectedEndCashEur < 0) {
      riskLevel = 'SUSTAINABILITY_WATCH';
      warnings.push('Projected outflows exceed cash reserves over this horizon.');
    } else if (projectedEndCashEur < currentCashEur * 0.4) {
      riskLevel = 'TIGHT_CASHFLOW';
      warnings.push('Cash reserves are projected to decline significantly.');
    } else if (fin && fin.committedWeeklyWagesEur + staffWeekly + managerWeeklyWageEur > fin.weeklyWageBudgetEur) {
      riskLevel = 'STABLE';
      warnings.push('Total personnel wages exceed weekly wage budget.');
    }

    if (pendingObligations > 0) {
      warnings.push(`€${pendingObligations.toLocaleString()} in pending contractual obligations.`);
    }

    return {
      clubId: club.id,
      horizonDays,
      currentCashEur,
      contractuallyCommittedIncomeEur,
      contractuallyCommittedExpensesEur,
      estimatedFutureIncomeEur,
      contingentFutureExpensesEur,
      projectedEndCashEur,
      riskLevel,
      warnings,
    };
  }

  /**
   * Evaluates club finances under an explicitly labeled simulation financial policy
   * (never misrepresented as full real-world UEFA/PL legal compliance).
   */
  public static assessFinancialPolicy(params: {
    club: SimClub;
    competitionId: string;
    season: string;
    financialEngine: FinancialEngine;
    profile: ClubFinancialProfile;
    stadiumOps: StadiumOperationsState;
    managerWeeklyWageEur: number;
  }): FinancialPolicyAssessment {
    const {
      club,
      competitionId,
      season,
      financialEngine,
      profile,
      stadiumOps,
      managerWeeklyWageEur,
    } = params;

    const fin = financialEngine.getFinances(club.id);
    const totalWeeklyPersonnel =
      (fin?.committedWeeklyWagesEur ?? 0) +
      (profile.managerAndStaffWeeklyWagesEur ?? 0) +
      managerWeeklyWageEur;
    const totalPersonnelAnnualEur = Math.round(totalWeeklyPersonnel * 52);

    const sampleGate = this.calculateMatchdayAttendance({
      fixtureId: 'policy_sample',
      homeClub: club,
      stadiumOps,
    });
    const estSeasonTickets = Math.round(
      stadiumOps.seasonTicketHolders * stadiumOps.seasonTicketPriceEur
    );
    const estMatchdayAnnual = sampleGate.netMatchdayTicketRevenueEur * 19;
    const projectedAnnualRevenueEur = Math.max(
      1,
      profile.sponsorshipAnnualEur +
        profile.broadcastingAnnualEur +
        estSeasonTickets +
        estMatchdayAnnual
    );

    const ratio = Math.round((totalPersonnelAnnualEur / projectedAnnualRevenueEur) * 100) / 100;
    const maxRecommendedRatio = 0.75;
    const compliant = ratio <= maxRecommendedRatio;

    return {
      clubId: club.id,
      competitionId,
      season,
      category: 'SIMULATION_FINANCIAL_POLICY',
      label: 'Club Board Financial Sustainability Policy',
      description:
        'Simulation-level personnel-to-revenue sustainability check. Does not represent official UEFA or domestic league legal accounting compliance.',
      totalPersonnelAnnualEur,
      projectedAnnualRevenueEur,
      personnelToRevenueRatio: ratio,
      maxRecommendedRatio,
      compliant,
      enforcementAction: compliant ? 'NONE' : ratio > 0.95 ? 'BUDGET_FREEZE' : 'BOARD_WARNING',
      unsupportedProvisionsNote:
        'Official governing-body legal tribunals, points deductions, and registration bans are outside Version 1.0 scope.',
    };
  }
}
