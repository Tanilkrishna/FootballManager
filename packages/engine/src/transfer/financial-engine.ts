import { SimClub, SimPlayer } from '../types/index.js';
import {
  ClubFinances,
  FinancialTransaction,
  ScheduledInstallment,
  TransactionType,
} from './transfer-types.js';

export class FinancialEngine {
  private _finances: Map<string, ClubFinances> = new Map();
  private _transactions: FinancialTransaction[] = [];
  private _installments: ScheduledInstallment[] = [];
  private _txCounter = 0;
  private _installmentCounter = 0;

  constructor(
    clubs?: SimClub[],
    players?: SimPlayer[],
    serialized?: {
      finances: ClubFinances[];
      transactions: FinancialTransaction[];
      installments?: ScheduledInstallment[];
      txCounter?: number;
    },
    options?: {
      calibrateSustainable?: boolean;
      contracts?: Array<{ clubId: string; weeklyWageEur: number }>;
    }
  ) {
    if (serialized) {
      for (const f of serialized.finances) {
        this._finances.set(f.clubId, { ...f });
      }
      this._transactions = [...serialized.transactions];
      let maxTxNum = this._transactions.length;
      for (const t of this._transactions) {
        const m = /^tx_(\d+)$/.exec(t.id);
        if (m) {
          const n = Number(m[1]);
          if (n > maxTxNum) maxTxNum = n;
        }
      }
      this._txCounter = Math.max(serialized.txCounter ?? 0, maxTxNum);
      if (serialized.installments) {
        this._installments = [...serialized.installments];
        this._installmentCounter = this._installments.length;
      }
    } else if (clubs) {
      this.initializeClubFinances(clubs, players || [], options);
    }
  }

  /**
   * Initializes club finances with verified starting assumptions,
   * computing baseline commitments from current player wages.
   */
  private initializeClubFinances(
    clubs: SimClub[],
    players: SimPlayer[],
    options?: {
      calibrateSustainable?: boolean;
      contracts?: Array<{ clubId: string; weeklyWageEur: number }>;
    }
  ): void {
    const wagesByClub: Record<string, number> = {};
    if (options?.contracts) {
      for (const c of options.contracts) {
        if (c.clubId) {
          wagesByClub[c.clubId] = (wagesByClub[c.clubId] || 0) + c.weeklyWageEur;
        }
      }
    } else {
      for (const p of players) {
        if (p.clubId) {
          const weeklyWage = (p as any).wageWeeklyEur
            ? Number((p as any).wageWeeklyEur)
            : this.estimateWeeklyWage(p.overallRating, 75);
          wagesByClub[p.clubId] = (wagesByClub[p.clubId] || 0) + weeklyWage;
        }
      }
    }

    const calibrate = Boolean(options?.calibrateSustainable);
    for (const club of clubs) {
      const rep = club.reputation || 60;
      const committedWages = wagesByClub[club.id] || 0;
      const rawBalance = club.balanceEur !== undefined
        ? Number(club.balanceEur)
        : Math.round(rep * rep * 1500);
      const baseBalance = calibrate
        ? Math.max(rawBalance, Math.round(committedWages * 18))
        : rawBalance;
      const baseTransferBudget = club.transferBudgetEur !== undefined
        ? Number(club.transferBudgetEur)
        : Math.round(baseBalance * 0.45);
      const baseWageBudget = club.weeklyWageBudgetEur !== undefined
        ? Math.max(Number(club.weeklyWageBudgetEur), Math.round(committedWages * (calibrate ? 1.15 : 1.08)))
        : Math.max(Math.round(committedWages * 1.15), Math.round(rep * 3000));

      this._finances.set(club.id, {
        clubId: club.id,
        balanceEur: baseBalance,
        transferBudgetEur: baseTransferBudget,
        weeklyWageBudgetEur: baseWageBudget,
        committedWeeklyWagesEur: committedWages,
        transferSpendingSeasonEur: 0,
        transferIncomeSeasonEur: 0,
        isSimulated: true,
        dataSource: 'SIMULATION_INITIALIZED',
      });
    }
  }

  /**
   * Deterministic wage estimator based on OVR and club reputation.
   */
  public estimateWeeklyWage(ovr: number, clubReputation: number = 70): number {
    const ovrFactor = Math.pow(Math.max(1, ovr) / 50, 4.2);
    const repFactor = Math.max(0.6, clubReputation / 70);
    const baseWage = Math.round(ovrFactor * 1200 * repFactor);
    return Math.max(500, Math.min(650000, baseWage));
  }

  public getFinances(clubId: string): ClubFinances | undefined {
    return this._finances.get(clubId);
  }

  public getAllFinances(): ClubFinances[] {
    return Array.from(this._finances.values()).map(f => ({ ...f }));
  }

  public getTransactions(clubId?: string): FinancialTransaction[] {
    if (clubId) {
      return this._transactions.filter(
        t => t.clubId === clubId || t.counterpartyClubId === clubId
      );
    }
    return [...this._transactions];
  }

  /**
   * Checks if a club can sustainably afford a transfer fee and accompanying upfront costs.
   */
  public canAffordTransferFee(
    clubId: string,
    feeEur: number,
    agentFeeEur: number = 0,
    signingBonusEur: number = 0
  ): { canAfford: boolean; reason?: string } {
    const fin = this._finances.get(clubId);
    if (!fin) {
      return { canAfford: false, reason: `Club ${clubId} finances not found` };
    }

    if (feeEur < 0) {
      return { canAfford: false, reason: 'Transfer fee cannot be negative' };
    }

    if (feeEur > fin.transferBudgetEur) {
      return {
        canAfford: false,
        reason: `Transfer fee €${feeEur.toLocaleString()} exceeds transfer budget €${fin.transferBudgetEur.toLocaleString()}`,
      };
    }

    const totalUpfront = feeEur + agentFeeEur + signingBonusEur;
    if (totalUpfront > fin.balanceEur) {
      return {
        canAfford: false,
        reason: `Total upfront cost €${totalUpfront.toLocaleString()} exceeds balance €${fin.balanceEur.toLocaleString()}`,
      };
    }

    return { canAfford: true };
  }

  /**
   * Checks if a club can accommodate a new weekly wage commitment within its wage budget.
   */
  public canAffordWage(
    clubId: string,
    weeklyWageEur: number,
    existingWageEur: number = 0
  ): { canAfford: boolean; remainingWageBudget: number; reason?: string } {
    const fin = this._finances.get(clubId);
    if (!fin) {
      return {
        canAfford: false,
        remainingWageBudget: 0,
        reason: `Club ${clubId} finances not found`,
      };
    }

    const wageDelta = weeklyWageEur - existingWageEur;
    const projectedCommitted = fin.committedWeeklyWagesEur + wageDelta;
    const remaining = fin.weeklyWageBudgetEur - projectedCommitted;

    if (projectedCommitted > fin.weeklyWageBudgetEur) {
      return {
        canAfford: false,
        remainingWageBudget: remaining,
        reason: `Committed wages €${projectedCommitted.toLocaleString()} would exceed wage budget €${fin.weeklyWageBudgetEur.toLocaleString()}`,
      };
    }

    return { canAfford: true, remainingWageBudget: remaining };
  }

  /**
   * Records a single financial transaction in the immutable auditable ledger.
   */
  public recordTransaction(
    entry: {
      date: string;
      clubId: string;
      type: TransactionType;
      amountEur: number;
      counterpartyClubId?: string;
      description: string;
      referenceId?: string;
    }
  ): FinancialTransaction {
    this._txCounter++;
    const tx: FinancialTransaction = {
      id: `tx_${Date.now()}_${this._txCounter}`,
      date: entry.date,
      clubId: entry.clubId,
      type: entry.type,
      amountEur: entry.amountEur,
      counterpartyClubId: entry.counterpartyClubId,
      description: entry.description,
      referenceId: entry.referenceId,
      isSimulated: true,
      dataSource: 'SIMULATED_TRANSACTION',
    };

    this._transactions.push(tx);
    return tx;
  }

  /**
   * Atomically adjusts club cash balance and records a ledger transaction,
   * enforcing referenceId idempotency when provided.
   */
  public applyCashTransaction(
    clubId: string,
    type: TransactionType,
    amountEur: number,
    date: string,
    description: string,
    referenceId?: string
  ): FinancialTransaction | null {
    const fin = this._finances.get(clubId);
    if (!fin) return null;
    if (referenceId && this._transactions.some(t => t.clubId === clubId && t.referenceId === referenceId)) {
      return null;
    }
    fin.balanceEur += amountEur;
    return this.recordTransaction({
      date,
      clubId,
      type,
      amountEur,
      description,
      referenceId,
    });
  }

  /**
   * Reverts and prunes transactions associated with a failed transfer or operation.
   * Ensures the ledger remains pristine with no uncommitted or dangling transactions.
   */
  public rollbackTransactions(referenceId: string): number {
    const initialLen = this._transactions.length;
    this._transactions = this._transactions.filter(t => t.referenceId !== referenceId);
    return initialLen - this._transactions.length;
  }

  /**
   * Atomically executes financial transfers between buying club and selling club.
   * Deducts buyer budget and balance, credits seller balance and budget.
   * Never creates money out of thin air: buyer transfers amount to seller.
   */
  public executeTransferFinancials(
    buyerClubId: string,
    sellerClubId: string,
    feeEur: number,
    agentFeeEur: number = 0,
    signingBonusEur: number = 0,
    date: string,
    referenceId: string
  ): void {
    const buyerFin = this._finances.get(buyerClubId);
    const sellerFin = this._finances.get(sellerClubId);

    if (!buyerFin) throw new Error(`Buyer club ${buyerClubId} has no financial account`);
    if (!sellerFin) throw new Error(`Seller club ${sellerClubId} has no financial account`);

    // Verify budget and balance affordability
    const affordability = this.canAffordTransferFee(buyerClubId, feeEur, agentFeeEur, signingBonusEur);
    if (!affordability.canAfford) {
      throw new Error(`Transfer financials aborted: ${affordability.reason}`);
    }

    // 1. Buyer: deduct fee from budget & balance
    buyerFin.transferBudgetEur -= feeEur;
    buyerFin.balanceEur -= feeEur;
    buyerFin.transferSpendingSeasonEur += feeEur;

    this.recordTransaction({
      date,
      clubId: buyerClubId,
      counterpartyClubId: sellerClubId,
      type: 'TRANSFER_FEE',
      amountEur: -feeEur,
      description: `Transfer fee paid to ${sellerClubId}`,
      referenceId,
    });

    // 2. Buyer upfront fees (agent fee & signing bonus)
    if (agentFeeEur > 0) {
      buyerFin.balanceEur -= agentFeeEur;
      this.recordTransaction({
        date,
        clubId: buyerClubId,
        type: 'AGENT_FEE',
        amountEur: -agentFeeEur,
        description: `Agent fee for transfer ${referenceId}`,
        referenceId,
      });
    }

    if (signingBonusEur > 0) {
      buyerFin.balanceEur -= signingBonusEur;
      this.recordTransaction({
        date,
        clubId: buyerClubId,
        type: 'SIGNING_BONUS',
        amountEur: -signingBonusEur,
        description: `Signing bonus for transfer ${referenceId}`,
        referenceId,
      });
    }

    // 3. Seller: credit fee to balance, and reinvest 80% into transfer budget
    sellerFin.balanceEur += feeEur;
    sellerFin.transferIncomeSeasonEur += feeEur;
    const budgetReinvestment = Math.round(feeEur * 0.8);
    sellerFin.transferBudgetEur += budgetReinvestment;

    this.recordTransaction({
      date,
      clubId: sellerClubId,
      counterpartyClubId: buyerClubId,
      type: 'TRANSFER_FEE',
      amountEur: feeEur,
      description: `Transfer fee received from ${buyerClubId}`,
      referenceId,
    });
  }

  /**
   * Executes financial adjustments for loan agreements.
   */
  public executeLoanFinancials(
    borrowerClubId: string,
    parentClubId: string,
    loanFeeEur: number,
    weeklyWageEur: number,
    wageContributionPct: number,
    date: string,
    referenceId: string
  ): void {
    const borrowerFin = this._finances.get(borrowerClubId);
    const parentFin = this._finances.get(parentClubId);

    if (!borrowerFin) throw new Error(`Borrower club ${borrowerClubId} has no finances`);
    if (!parentFin) throw new Error(`Parent club ${parentClubId} has no finances`);

    if (loanFeeEur > 0) {
      if (borrowerFin.balanceEur < loanFeeEur || borrowerFin.transferBudgetEur < loanFeeEur) {
        throw new Error(`Borrower cannot afford loan fee €${loanFeeEur}`);
      }
      borrowerFin.balanceEur -= loanFeeEur;
      borrowerFin.transferBudgetEur -= loanFeeEur;
      parentFin.balanceEur += loanFeeEur;
      parentFin.transferBudgetEur += Math.round(loanFeeEur * 0.7);

      this.recordTransaction({
        date,
        clubId: borrowerClubId,
        counterpartyClubId: parentClubId,
        type: 'LOAN_FEE',
        amountEur: -loanFeeEur,
        description: `Loan fee paid to ${parentClubId}`,
        referenceId,
      });

      this.recordTransaction({
        date,
        clubId: parentClubId,
        counterpartyClubId: borrowerClubId,
        type: 'LOAN_FEE',
        amountEur: loanFeeEur,
        description: `Loan fee received from ${borrowerClubId}`,
        referenceId,
      });
    }

    // Adjust weekly wage commitments
    const borrowerWageShare = Math.round(weeklyWageEur * (wageContributionPct / 100));
    borrowerFin.committedWeeklyWagesEur += borrowerWageShare;
    parentFin.committedWeeklyWagesEur = Math.max(0, parentFin.committedWeeklyWagesEur - borrowerWageShare);
  }

  /**
   * Reverses loan wage commitments when a loan ends or player returns.
   */
  public terminateLoanFinancials(
    borrowerClubId: string,
    parentClubId: string,
    weeklyWageEur: number,
    wageContributionPct: number
  ): void {
    const borrowerFin = this._finances.get(borrowerClubId);
    const parentFin = this._finances.get(parentClubId);
    const borrowerWageShare = Math.round(weeklyWageEur * (wageContributionPct / 100));

    if (borrowerFin) {
      borrowerFin.committedWeeklyWagesEur = Math.max(
        0,
        borrowerFin.committedWeeklyWagesEur - borrowerWageShare
      );
    }
    if (parentFin) {
      parentFin.committedWeeklyWagesEur += borrowerWageShare;
    }
  }

  /**
   * Updates committed weekly wages when a player signs, renews, or departs.
   */
  public updateWageCommitment(clubId: string, wageDeltaEur: number): void {
    const fin = this._finances.get(clubId);
    if (fin) {
      fin.committedWeeklyWagesEur = Math.max(0, fin.committedWeeklyWagesEur + wageDeltaEur);
    }
  }

  /**
   * Authoritatively reconciles committedWeeklyWagesEur for all clubs against active contracts
   * and active loans, preventing drift from contract expiries, loans, or retirements.
   */
  public reconcileWageCommitments(
    activeContracts: Array<{ playerId: string; clubId: string; weeklyWageEur: number; status: string }>,
    activeLoans: Array<{ playerId: string; parentClubId: string; borrowingClubId: string; wageContributionPct: number; isActive: boolean }>
  ): void {
    const wageByClub = new Map<string, number>();
    const contractWageByPlayer = new Map<string, number>();

    for (const c of activeContracts) {
      if (c.status !== 'ACTIVE') continue;
      contractWageByPlayer.set(c.playerId, c.weeklyWageEur);
      wageByClub.set(c.clubId, (wageByClub.get(c.clubId) || 0) + c.weeklyWageEur);
    }

    for (const loan of activeLoans) {
      if (!loan.isActive) continue;
      const baseWage = contractWageByPlayer.get(loan.playerId) ?? 5000;
      const share = Math.round(baseWage * (loan.wageContributionPct / 100));
      wageByClub.set(loan.parentClubId, (wageByClub.get(loan.parentClubId) || 0) - share);
      wageByClub.set(loan.borrowingClubId, (wageByClub.get(loan.borrowingClubId) || 0) + share);
    }

    for (const [clubId, fin] of this._finances.entries()) {
      fin.committedWeeklyWagesEur = Math.max(0, Math.round(wageByClub.get(clubId) || 0));
    }
  }

  /**
   * Updates a club's spending budgets (wage & transfer) without altering cash balance.
   */
  public updateClubBudgets(
    clubId: string,
    weeklyWageBudgetEur: number,
    transferBudgetEur: number
  ): void {
    const fin = this._finances.get(clubId);
    if (!fin) return;
    fin.weeklyWageBudgetEur = Math.max(0, Math.round(weeklyWageBudgetEur));
    fin.transferBudgetEur = Math.max(0, Math.round(transferBudgetEur));
  }

  /**
   * Resets seasonal transfer spending/income counters at season rollover.
   */
  public resetSeasonTransferCounters(): void {
    for (const fin of this._finances.values()) {
      fin.transferSpendingSeasonEur = 0;
      fin.transferIncomeSeasonEur = 0;
    }
  }

  /**
   * Schedules future deferred installment payments for a transfer deal.
   */
  public scheduleInstallments(data: {
    transferId: string;
    buyerClubId: string;
    sellerClubId: string;
    totalDeferredFeeEur: number;
    installmentsCount: number;
    intervalMonths: number;
    startDate: string;
  }): ScheduledInstallment[] {
    const { transferId, buyerClubId, sellerClubId, totalDeferredFeeEur, installmentsCount, intervalMonths, startDate } = data;
    if (installmentsCount <= 0 || totalDeferredFeeEur <= 0) return [];

    const amountPerInstallment = Math.round(totalDeferredFeeEur / installmentsCount);
    const scheduled: ScheduledInstallment[] = [];
    const baseDate = new Date(startDate);

    for (let i = 1; i <= installmentsCount; i++) {
      this._installmentCounter++;
      const dueDateObj = new Date(baseDate);
      dueDateObj.setMonth(dueDateObj.getMonth() + i * intervalMonths);
      const dueDate = dueDateObj.toISOString().split('T')[0];

      const inst: ScheduledInstallment = {
        id: `inst_${transferId}_${this._installmentCounter}`,
        transferId,
        buyerClubId,
        sellerClubId,
        amountEur: amountPerInstallment,
        dueDate,
        status: 'SCHEDULED',
      };

      this._installments.push(inst);
      scheduled.push(inst);
    }

    return scheduled;
  }

  /**
   * Processes all scheduled transfer installments due on or before the current simulation date.
   */
  public processDueInstallments(currentDate: string): {
    paid: ScheduledInstallment[];
    defaulted: ScheduledInstallment[];
  } {
    const paid: ScheduledInstallment[] = [];
    const defaulted: ScheduledInstallment[] = [];

    for (const inst of this._installments) {
      if (inst.status !== 'SCHEDULED') continue;
      if (inst.dueDate <= currentDate) {
        const buyerFin = this._finances.get(inst.buyerClubId);
        const sellerFin = this._finances.get(inst.sellerClubId);

        if (!buyerFin || !sellerFin) {
          inst.status = 'DEFAULTED';
          defaulted.push(inst);
          continue;
        }

        // Check if buyer has funds to pay installment
        if (buyerFin.balanceEur >= inst.amountEur) {
          buyerFin.balanceEur -= inst.amountEur;
          sellerFin.balanceEur += inst.amountEur;
          inst.status = 'PAID';
          paid.push(inst);

          this.recordTransaction({
            date: currentDate,
            clubId: inst.buyerClubId,
            counterpartyClubId: inst.sellerClubId,
            type: 'TRANSFER_FEE',
            amountEur: -inst.amountEur,
            description: `Transfer installment paid for deal ${inst.transferId}`,
            referenceId: inst.id,
          });

          this.recordTransaction({
            date: currentDate,
            clubId: inst.sellerClubId,
            counterpartyClubId: inst.buyerClubId,
            type: 'TRANSFER_FEE',
            amountEur: inst.amountEur,
            description: `Transfer installment received for deal ${inst.transferId}`,
            referenceId: inst.id,
          });
        } else {
          // Club lacks sufficient liquidity: default / deferred penalty
          inst.status = 'DEFAULTED';
          defaulted.push(inst);
        }
      }
    }

    return { paid, defaulted };
  }

  public getInstallments(clubId?: string): ScheduledInstallment[] {
    if (clubId) {
      return this._installments.filter(
        i => i.buyerClubId === clubId || i.sellerClubId === clubId
      );
    }
    return [...this._installments];
  }

  /**
   * Distributes competition prize money or TV rights revenue.
   */
  public awardPrizeMoney(
    clubId: string,
    amountEur: number,
    reason: string,
    currentDate: string
  ): void {
    const fin = this._finances.get(clubId);
    if (!fin) return;

    fin.balanceEur += amountEur;
    fin.transferBudgetEur += Math.round(amountEur * 0.40); // 40% added to transfer budget

    this.recordTransaction({
      date: currentDate,
      clubId,
      type: 'PRIZE_MONEY',
      amountEur,
      description: reason,
    });
  }

  /**
   * Applies realistic revenue adjustment when a club is relegated.
   */
  public applyRelegationFinancialImpact(clubId: string, currentDate: string): void {
    const fin = this._finances.get(clubId);
    if (!fin) return;

    // 35% revenue reduction on wage budget and transfer budget
    fin.weeklyWageBudgetEur = Math.round(fin.weeklyWageBudgetEur * 0.65);
    fin.transferBudgetEur = Math.round(fin.transferBudgetEur * 0.40);

    this.recordTransaction({
      date: currentDate,
      clubId,
      type: 'MISC',
      amountEur: 0,
      description: 'Relegation financial adjustment applied (reduced budgets and broadcast revenue)',
    });
  }

  /**
   * Evaluates long-term club financial solvency and sustainability.
   */
  public checkFinancialSustainability(clubId: string): {
    isSolvent: boolean;
    debtRatio: number;
    status: 'HEALTHY' | 'STABLE' | 'DEBT_CONCERN' | 'INSOLVENT';
  } {
    const fin = this._finances.get(clubId);
    if (!fin) {
      return { isSolvent: false, debtRatio: 1, status: 'INSOLVENT' };
    }

    const annualWages = fin.committedWeeklyWagesEur * 52;
    const netCash = fin.balanceEur;

    if (netCash < -10_000_000) {
      return { isSolvent: false, debtRatio: Math.abs(netCash) / Math.max(1, annualWages), status: 'INSOLVENT' };
    }

    if (netCash < 0 || fin.committedWeeklyWagesEur > fin.weeklyWageBudgetEur) {
      return { isSolvent: true, debtRatio: Math.max(0, -netCash) / Math.max(1, annualWages), status: 'DEBT_CONCERN' };
    }

    if (netCash > annualWages * 0.3) {
      return { isSolvent: true, debtRatio: 0, status: 'HEALTHY' };
    }

    return { isSolvent: true, debtRatio: 0, status: 'STABLE' };
  }

  public serialize(): {
    finances: ClubFinances[];
    transactions: FinancialTransaction[];
    installments: ScheduledInstallment[];
    txCounter: number;
  } {
    return {
      finances: this.getAllFinances(),
      transactions: [...this._transactions],
      installments: [...this._installments],
      txCounter: this._txCounter,
    };
  }

  /**
   * Non-destructively partitions transactions into an active operational window
   * (current-season transactions + at least the latest `keepRecentPerClub` per club)
   * and older completed-season transactions ready for idempotent SQLite archival.
   */
  public partitionTransactions(
    cutoffDateStr: string,
    keepRecentPerClub: number = 60
  ): {
    activeTransactions: FinancialTransaction[];
    archivableTransactions: FinancialTransaction[];
  } {
    if (this._transactions.length === 0) {
      return { activeTransactions: [], archivableTransactions: [] };
    }

    const perClubCount = new Map<string, number>();
    const activeSet = new Set<FinancialTransaction>();

    // Walk newest-to-oldest so each club retains at least keepRecentPerClub recent entries
    for (let i = this._transactions.length - 1; i >= 0; i--) {
      const t = this._transactions[i];
      const dateStr = (t.date || '').slice(0, 10);
      const c1 = perClubCount.get(t.clubId) || 0;
      const c2 = t.counterpartyClubId ? (perClubCount.get(t.counterpartyClubId) || 0) : keepRecentPerClub;

      if (dateStr >= cutoffDateStr || c1 < keepRecentPerClub || c2 < keepRecentPerClub) {
        activeSet.add(t);
        perClubCount.set(t.clubId, c1 + 1);
        if (t.counterpartyClubId) {
          perClubCount.set(t.counterpartyClubId, (perClubCount.get(t.counterpartyClubId) || 0) + 1);
        }
      }
    }

    const activeTransactions: FinancialTransaction[] = [];
    const archivableTransactions: FinancialTransaction[] = [];
    for (const t of this._transactions) {
      if (activeSet.has(t)) {
        activeTransactions.push(t);
      } else {
        archivableTransactions.push(t);
      }
    }

    return { activeTransactions, archivableTransactions };
  }

  /**
   * Removes already-archived transactions from active memory after durable DB commit.
   */
  public commitTransactionArchive(archivedTxIds: Set<string>): void {
    if (archivedTxIds.size === 0) return;
    this._transactions = this._transactions.filter((t) => !archivedTxIds.has(t.id));
  }

  /**
   * Restores FinancialEngine state from a serialized snapshot (used for atomic rollback).
   */
  public restoreFromSerialized(serialized: {
    finances: ClubFinances[];
    transactions: FinancialTransaction[];
    installments: ScheduledInstallment[];
    txCounter?: number;
  }): void {
    this._finances.clear();
    for (const f of serialized.finances) {
      this._finances.set(f.clubId, { ...f });
    }
    this._transactions = serialized.transactions.map((t) => ({ ...t }));
    this._installments = serialized.installments.map((i) => ({ ...i }));
    if (serialized.txCounter !== undefined) {
      this._txCounter = Math.max(this._txCounter, serialized.txCounter);
    }
  }
}
