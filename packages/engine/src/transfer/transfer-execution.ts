import { SimClub, SimPlayer } from '../types/index.js';
import {
  SquadRole,
  TransferRecord,
} from './transfer-types.js';
import { FinancialEngine } from './financial-engine.js';
import { ContractEngine } from './contract-engine.js';

export class TransferExecutionEngine {
  private _history: TransferRecord[] = [];
  private _transferCounter = 0;

  constructor(serialized?: { completedTransfers: TransferRecord[] }) {
    if (serialized) {
      this._history = [...serialized.completedTransfers];
      this._transferCounter = this._history.length;
    }
  }

  public getHistory(clubId?: string): TransferRecord[] {
    if (clubId) {
      return this._history.filter(
        t => t.fromClubId === clubId || t.toClubId === clubId
      );
    }
    return [...this._history];
  }

  public recordTransfer(record: TransferRecord): void {
    this._history.push(record);
  }

  /**
   * Atomically executes a permanent player transfer with full rollback safety.
   * If any step fails (e.g. financial insufficiency, contract collision),
   * all state changes are safely reverted.
   */
  public executePermanentTransfer(
    data: {
      player: SimPlayer;
      fromClub: SimClub;
      toClub: SimClub;
      feeEur: number;
      weeklyWageEur: number;
      durationYears: number;
      squadRole: SquadRole;
      currentDate: string;
      season: string;
      agentFeeEur?: number;
      signingBonusEur?: number;
      releaseClauseEur?: number | null;
    },
    financialEngine: FinancialEngine,
    contractEngine: ContractEngine
  ): TransferRecord {
    const { player, fromClub, toClub, feeEur, weeklyWageEur, durationYears, squadRole, currentDate, season } = data;
    const agentFeeEur = data.agentFeeEur || 0;
    const signingBonusEur = data.signingBonusEur || 0;

    // Snapshot state for atomic rollback
    const originalClubId = player.clubId;
    const originalContract = contractEngine.getActiveContract(player.id);
    const originalBuyerFinances = { ...financialEngine.getFinances(toClub.id)! };
    const originalSellerFinances = { ...financialEngine.getFinances(fromClub.id)! };

    this._transferCounter++;
    const transferId = `trf_${player.id}_${this._transferCounter}`;

    try {
      // 1. Financial Execution (buyer pays seller, agent fee, signing bonus)
      financialEngine.executeTransferFinancials(
        toClub.id,
        fromClub.id,
        feeEur,
        agentFeeEur,
        signingBonusEur,
        currentDate,
        transferId
      );

      // 2. Adjust weekly wage commitments
      if (originalContract) {
        financialEngine.updateWageCommitment(fromClub.id, -originalContract.weeklyWageEur);
      }
      financialEngine.updateWageCommitment(toClub.id, weeklyWageEur);

      // 3. Contract Execution (terminates old contract, creates new contract)
      const currentYear = parseInt(currentDate.split('-')[0], 10) || 2024;
      const expiryDate = `${currentYear + durationYears}-06-30`;

      contractEngine.createContract({
        playerId: player.id,
        clubId: toClub.id,
        startDate: currentDate,
        endDate: expiryDate,
        weeklyWageEur,
        squadRole,
        releaseClauseEur: data.releaseClauseEur,
        notes: `Transferred from ${fromClub.name} for €${feeEur.toLocaleString()}`,
      });

      // 4. Update Player's primary club association
      player.clubId = toClub.id;

      // 5. Create immutable Transfer Record
      const record: TransferRecord = {
        id: transferId,
        playerId: player.id,
        playerName: player.name,
        fromClubId: fromClub.id,
        fromClubName: fromClub.name,
        toClubId: toClub.id,
        toClubName: toClub.name,
        date: currentDate,
        season,
        transferType: 'PERMANENT',
        feeEur,
        weeklyWageEur,
        contractYears: durationYears,
        isSimulated: true,
        dataSource: 'SIMULATED_TRANSACTION',
      };

      this._history.push(record);
      return record;
    } catch (err) {
      // ATOMIC ROLLBACK on any failure
      player.clubId = originalClubId;

      // Restore finances
      const buyerFin = financialEngine.getFinances(toClub.id);
      if (buyerFin) Object.assign(buyerFin, originalBuyerFinances);

      const sellerFin = financialEngine.getFinances(fromClub.id);
      if (sellerFin) Object.assign(sellerFin, originalSellerFinances);

      // Rollback recorded transactions from ledger
      financialEngine.rollbackTransactions(transferId);

      // Restore contract
      if (originalContract) {
        contractEngine.createContract({
          playerId: originalContract.playerId,
          clubId: originalContract.clubId,
          startDate: originalContract.startDate,
          endDate: originalContract.endDate,
          weeklyWageEur: originalContract.weeklyWageEur,
          squadRole: originalContract.squadRole,
          releaseClauseEur: originalContract.releaseClauseEur,
          notes: 'Restored after failed transfer transaction',
        });
      }

      throw new Error(`Transfer execution failed and was atomically rolled back: ${(err as Error).message}`);
    }
  }

  /**
   * Atomically signs an unattached free agent.
   */
  public executeFreeAgentTransfer(
    data: {
      player: SimPlayer;
      toClub: SimClub;
      weeklyWageEur: number;
      durationYears: number;
      squadRole: SquadRole;
      currentDate: string;
      season: string;
      signingBonusEur?: number;
      agentFeeEur?: number;
    },
    financialEngine: FinancialEngine,
    contractEngine: ContractEngine
  ): TransferRecord {
    const { player, toClub, weeklyWageEur, durationYears, squadRole, currentDate, season } = data;
    if (player.isRetired) {
      throw new Error(`Cannot sign retired player ${player.id} as free agent`);
    }
    const signingBonusEur = data.signingBonusEur || 0;
    const agentFeeEur = data.agentFeeEur || 0;

    // Check affordability of wage and bonuses
    const wageCheck = financialEngine.canAffordWage(toClub.id, weeklyWageEur);
    if (!wageCheck.canAfford) {
      throw new Error(`Cannot sign free agent: ${wageCheck.reason}`);
    }

    const totalUpfront = signingBonusEur + agentFeeEur;
    const buyerFin = financialEngine.getFinances(toClub.id);
    if (buyerFin && totalUpfront > buyerFin.balanceEur) {
      throw new Error(`Cannot afford signing bonus/agent fee €${totalUpfront.toLocaleString()}`);
    }

    this._transferCounter++;
    const transferId = `free_${player.id}_${this._transferCounter}`;

    if (totalUpfront > 0 && buyerFin) {
      buyerFin.balanceEur -= totalUpfront;
      financialEngine.recordTransaction({
        date: currentDate,
        clubId: toClub.id,
        type: 'SIGNING_BONUS',
        amountEur: -totalUpfront,
        description: `Signing fees for free agent ${player.name}`,
        referenceId: transferId,
      });
    }

    financialEngine.updateWageCommitment(toClub.id, weeklyWageEur);

    const currentYear = parseInt(currentDate.split('-')[0], 10) || 2024;
    const expiryDate = `${currentYear + durationYears}-06-30`;

    contractEngine.createContract({
      playerId: player.id,
      clubId: toClub.id,
      startDate: currentDate,
      endDate: expiryDate,
      weeklyWageEur,
      squadRole,
      notes: 'Signed as free agent',
    });

    player.clubId = toClub.id;

    const record: TransferRecord = {
      id: transferId,
      playerId: player.id,
      playerName: player.name,
      fromClubId: 'FREE_AGENT',
      fromClubName: 'Unattached Free Agent',
      toClubId: toClub.id,
      toClubName: toClub.name,
      date: currentDate,
      season,
      transferType: 'FREE_TRANSFER',
      feeEur: 0,
      weeklyWageEur,
      contractYears: durationYears,
      isSimulated: true,
      dataSource: 'SIMULATED_TRANSACTION',
    };

    this._history.push(record);
    return record;
  }

  public serialize(): { completedTransfers: TransferRecord[] } {
    return {
      completedTransfers: [...this._history],
    };
  }
}
