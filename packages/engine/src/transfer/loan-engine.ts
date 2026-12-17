import { SimPlayer } from '../types/index.js';
import { LoanRecord } from './transfer-types.js';
import { FinancialEngine } from './financial-engine.js';
import { ContractEngine } from './contract-engine.js';

export class LoanEngine {
  private _loansById: Map<string, LoanRecord> = new Map();
  private _activeLoansByPlayer: Map<string, string> = new Map(); // playerId -> loanId
  private _loanCounter = 0;

  constructor(serialized?: { activeLoans: LoanRecord[] }) {
    if (serialized) {
      for (const l of serialized.activeLoans) {
        this._loansById.set(l.id, { ...l });
        if (l.isActive) {
          this._activeLoansByPlayer.set(l.playerId, l.id);
        }
      }
      this._loanCounter = serialized.activeLoans.length;
    }
  }

  public getLoan(loanId: string): LoanRecord | undefined {
    return this._loansById.get(loanId);
  }

  public getActiveLoanForPlayer(playerId: string): LoanRecord | undefined {
    const loanId = this._activeLoansByPlayer.get(playerId);
    return loanId ? this._loansById.get(loanId) : undefined;
  }

  public getAllActiveLoans(): LoanRecord[] {
    return Array.from(this._loansById.values()).filter(l => l.isActive);
  }

  public getLoansForClub(clubId: string): { loanedOut: LoanRecord[]; loanedIn: LoanRecord[] } {
    const loanedOut: LoanRecord[] = [];
    const loanedIn: LoanRecord[] = [];
    for (const l of this._loansById.values()) {
      if (l.isActive) {
        if (l.parentClubId === clubId) loanedOut.push({ ...l });
        if (l.borrowingClubId === clubId) loanedIn.push({ ...l });
      }
    }
    return { loanedOut, loanedIn };
  }

  /**
   * Registers a new loan agreement. Temporarily associates player with borrowing club
   * while recording parent club ownership and financial terms.
   */
  public createLoan(
    data: {
      playerId: string;
      parentClubId: string;
      borrowingClubId: string;
      startDate: string;
      endDate: string;
      wageContributionPct: number;
      loanFeeEur: number;
      buyOptionEur?: number;
      canBeRecalled?: boolean;
    },
    player: SimPlayer,
    financialEngine?: FinancialEngine,
    contractEngine?: ContractEngine
  ): LoanRecord {
    // Prevent overlapping loans or duplicate commitments
    if (this._activeLoansByPlayer.has(data.playerId)) {
      throw new Error(`Player ${data.playerId} is already on loan`);
    }

    this._loanCounter++;
    const loan: LoanRecord = {
      id: `loan_${data.playerId}_${this._loanCounter}`,
      playerId: data.playerId,
      parentClubId: data.parentClubId,
      borrowingClubId: data.borrowingClubId,
      startDate: data.startDate,
      endDate: data.endDate,
      wageContributionPct: Math.max(0, Math.min(100, data.wageContributionPct)),
      loanFeeEur: data.loanFeeEur,
      buyOptionEur: data.buyOptionEur,
      canBeRecalled: data.canBeRecalled ?? true,
      isActive: true,
      isSimulated: true,
      dataSource: 'SIMULATED_TRANSACTION',
    };

    // Execute financials if financial engine provided
    if (financialEngine) {
      const contract = contractEngine?.getActiveContract(data.playerId);
      const weeklyWage = contract ? contract.weeklyWageEur : 5000;
      financialEngine.executeLoanFinancials(
        data.borrowingClubId,
        data.parentClubId,
        data.loanFeeEur,
        weeklyWage,
        data.wageContributionPct,
        data.startDate,
        loan.id
      );
    }

    // Switch player active club association to borrowing club for match selection
    player.clubId = data.borrowingClubId;

    this._loansById.set(loan.id, loan);
    this._activeLoansByPlayer.set(data.playerId, loan.id);

    return loan;
  }

  /**
   * Recalls a loaned player back to their parent club before the loan expiry date.
   */
  public recallLoan(
    loanId: string,
    player: SimPlayer,
    financialEngine?: FinancialEngine,
    contractEngine?: ContractEngine
  ): LoanRecord {
    const loan = this._loansById.get(loanId);
    if (!loan || !loan.isActive) {
      throw new Error(`Active loan ${loanId} not found`);
    }

    if (!loan.canBeRecalled) {
      throw new Error(`Loan ${loanId} terms do not permit early recall`);
    }

    // Restore wage commitments
    if (financialEngine) {
      const contract = contractEngine?.getActiveContract(loan.playerId);
      const weeklyWage = contract ? contract.weeklyWageEur : 5000;
      financialEngine.terminateLoanFinancials(
        loan.borrowingClubId,
        loan.parentClubId,
        weeklyWage,
        loan.wageContributionPct
      );
    }

    // Return player to parent club
    player.clubId = loan.parentClubId;
    loan.isActive = false;
    this._activeLoansByPlayer.delete(loan.playerId);

    return loan;
  }

  /**
   * Checks calendar date and automatically returns expired loans to their parent clubs.
   */
  public processLoanReturns(
    currentDate: string,
    players: SimPlayer[],
    financialEngine?: FinancialEngine,
    contractEngine?: ContractEngine
  ): { completedLoans: LoanRecord[]; returnedPlayerIds: string[] } {
    if (this._activeLoansByPlayer.size === 0) {
      return { completedLoans: [], returnedPlayerIds: [] };
    }

    const currentTime = new Date(currentDate).getTime();
    const completedLoans: LoanRecord[] = [];
    const returnedPlayerIds: string[] = [];

    for (const loan of this.getAllActiveLoans()) {
      const endTime = new Date(loan.endDate).getTime();
      if (currentTime >= endTime) {
        loan.isActive = false;
        this._activeLoansByPlayer.delete(loan.playerId);

        // Revert player's club association
        const player = players.find(p => p.id === loan.playerId);
        if (player) {
          player.clubId = loan.parentClubId;
          returnedPlayerIds.push(player.id);
        }

        // Adjust finances
        if (financialEngine) {
          const contract = contractEngine?.getActiveContract(loan.playerId);
          const weeklyWage = contract ? contract.weeklyWageEur : 5000;
          financialEngine.terminateLoanFinancials(
            loan.borrowingClubId,
            loan.parentClubId,
            weeklyWage,
            loan.wageContributionPct
          );
        }

        completedLoans.push(loan);
      }
    }

    return { completedLoans, returnedPlayerIds };
  }

  public serialize(): { activeLoans: LoanRecord[] } {
    return {
      activeLoans: Array.from(this._loansById.values()).map(l => ({ ...l })),
    };
  }
}
