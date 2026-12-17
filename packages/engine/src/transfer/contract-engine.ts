import { SimPlayer } from '../types/index.js';
import {
  ContractProposal,
  PlayerContract,
  SquadRole,
} from './transfer-types.js';

export class ContractEngine {
  private _contractsByPlayer: Map<string, PlayerContract> = new Map();
  private _archivedContracts: PlayerContract[] = [];
  private _contractCounter = 0;

  constructor(
    players?: SimPlayer[],
    initialDate: string = '2024-07-01',
    serialized?: { contracts: PlayerContract[] },
    calibrateSustainable: boolean = false
  ) {
    if (serialized) {
      for (const c of serialized.contracts) {
        if (c.status === 'ACTIVE') {
          this._contractsByPlayer.set(c.playerId, { ...c });
        } else {
          this._archivedContracts.push({ ...c });
        }
      }
      this._contractCounter = serialized.contracts.length;
    } else if (players) {
      this.initializeBaselineContracts(players, initialDate, calibrateSustainable);
    }
  }

  /**
   * Initializes realistic baseline contracts for existing players.
   */
  private initializeBaselineContracts(
    players: SimPlayer[],
    initialDate: string,
    calibrateSustainable: boolean = false
  ): void {
    const currentYear = parseInt(initialDate.split('-')[0], 10) || 2024;

    for (let i = 0; i < players.length; i++) {
      const p = players[i];
      if (!p.clubId) continue;

      // Deterministic contract length between 1 and 4 years based on player ID hash
      const hash = this.hashString(`${p.id}_contract_${i}`);
      const durationRemaining = (hash % 4) + 1; // 1 to 4 years remaining
      const expiryYear = currentYear + durationRemaining;
      const expiryDate = `${expiryYear}-06-30`;
      const startDate = `${currentYear - 1}-07-01`;

      const rawWage = (p as any).wageWeeklyEur
        ? Number((p as any).wageWeeklyEur)
        : Math.max(500, Math.round(Math.pow(p.overallRating / 50, 4) * 1500));
      const weeklyWage = calibrateSustainable
        ? Math.max(500, Math.min(350_000, Math.round(rawWage * 0.38)))
        : rawWage;

      // Determine squad role based on OVR
      let squadRole: SquadRole = 'ROTATION';
      if (p.overallRating >= 84) squadRole = 'KEY_PLAYER';
      else if (p.overallRating >= 75) squadRole = 'FIRST_TEAM';
      else if (p.overallRating >= 68) squadRole = 'ROTATION';
      else if (p.overallRating < 60 && p.potentialRating > 75) squadRole = 'YOUTH_PROSPECT';
      else squadRole = 'BACKUP';

      // Release clause for ~10% of players
      let releaseClauseEur: number | null = null;
      if (hash % 10 === 0) {
        releaseClauseEur = Math.round(weeklyWage * 52 * 6);
      }

      this._contractCounter++;
      const contract: PlayerContract = {
        id: `cnt_${p.id}_${this._contractCounter}`,
        playerId: p.id,
        clubId: p.clubId,
        startDate,
        endDate: expiryDate,
        weeklyWageEur: weeklyWage,
        squadRole,
        releaseClauseEur,
        appearanceBonusEur: Math.round(weeklyWage * 0.1),
        goalBonusEur: p.primaryPosition === 'ST' || p.primaryPosition === 'CF' ? Math.round(weeklyWage * 0.08) : undefined,
        status: 'ACTIVE',
        isSimulated: true,
        dataSource: 'SIMULATION_INITIALIZED',
      };

      this._contractsByPlayer.set(p.id, contract);
    }
  }

  private hashString(str: string): number {
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      hash = (hash << 5) - hash + str.charCodeAt(i);
      hash |= 0;
    }
    return Math.abs(hash);
  }

  public getActiveContract(playerId: string): PlayerContract | undefined {
    return this._contractsByPlayer.get(playerId);
  }

  public getAllActiveContracts(): PlayerContract[] {
    return Array.from(this._contractsByPlayer.values()).map(c => ({ ...c }));
  }

  public getContractsForClub(clubId: string): PlayerContract[] {
    return Array.from(this._contractsByPlayer.values())
      .filter(c => c.clubId === clubId && c.status === 'ACTIVE')
      .map(c => ({ ...c }));
  }

  /**
   * Identifies contracts expiring within a given threshold date (e.g. within 6 or 12 months).
   */
  public getExpiringContracts(cutoffDate: string, clubId?: string): PlayerContract[] {
    return Array.from(this._contractsByPlayer.values()).filter(c => {
      if (c.status !== 'ACTIVE') return false;
      if (clubId && c.clubId !== clubId) return false;
      return c.endDate <= cutoffDate;
    });
  }

  /**
   * Registers a new player contract, cleanly terminating any existing active contract
   * to strictly prevent overlapping or contradictory commitments.
   */
  public createContract(
    data: {
      playerId: string;
      clubId: string;
      startDate: string;
      endDate: string;
      weeklyWageEur: number;
      squadRole: SquadRole;
      releaseClauseEur?: number | null;
      appearanceBonusEur?: number;
      goalBonusEur?: number;
      cleanSheetBonusEur?: number;
      notes?: string;
    }
  ): PlayerContract {
    const existing = this._contractsByPlayer.get(data.playerId);
    if (existing) {
      existing.status = 'TERMINATED';
      this._archivedContracts.push(existing);
      this._contractsByPlayer.delete(data.playerId);
    }

    this._contractCounter++;
    const contract: PlayerContract = {
      id: `cnt_${data.playerId}_${this._contractCounter}`,
      playerId: data.playerId,
      clubId: data.clubId,
      startDate: data.startDate,
      endDate: data.endDate,
      weeklyWageEur: data.weeklyWageEur,
      squadRole: data.squadRole,
      releaseClauseEur: data.releaseClauseEur ?? null,
      appearanceBonusEur: data.appearanceBonusEur,
      goalBonusEur: data.goalBonusEur,
      cleanSheetBonusEur: data.cleanSheetBonusEur,
      status: 'ACTIVE',
      isSimulated: true,
      dataSource: 'SIMULATED_TRANSACTION',
      notes: data.notes,
    };

    this._contractsByPlayer.set(data.playerId, contract);
    return contract;
  }

  /**
   * Renews an existing contract, extending duration and updating wages and clauses.
   */
  public renewContract(
    playerId: string,
    weeklyWageEur: number,
    durationYears: number,
    squadRole: SquadRole,
    currentDate: string,
    bonuses?: {
      releaseClauseEur?: number | null;
      appearanceBonusEur?: number;
      goalBonusEur?: number;
    }
  ): PlayerContract {
    const existing = this._contractsByPlayer.get(playerId);
    if (!existing) {
      throw new Error(`Cannot renew contract: player ${playerId} has no active contract`);
    }

    const currentYear = parseInt(currentDate.split('-')[0], 10) || 2024;
    const newEndYear = currentYear + durationYears;
    const newEndDate = `${newEndYear}-06-30`;

    existing.weeklyWageEur = weeklyWageEur;
    existing.endDate = newEndDate;
    existing.squadRole = squadRole;
    if (bonuses?.releaseClauseEur !== undefined) {
      existing.releaseClauseEur = bonuses.releaseClauseEur;
    }
    if (bonuses?.appearanceBonusEur !== undefined) {
      existing.appearanceBonusEur = bonuses.appearanceBonusEur;
    }
    if (bonuses?.goalBonusEur !== undefined) {
      existing.goalBonusEur = bonuses.goalBonusEur;
    }
    existing.notes = `Renewed on ${currentDate}`;

    return existing;
  }

  /**
   * Manually terminates a contract (e.g., mutual consent, player release).
   */
  public terminateContract(playerId: string): void {
    const existing = this._contractsByPlayer.get(playerId);
    if (existing) {
      existing.status = 'TERMINATED';
      this._archivedContracts.push(existing);
      this._contractsByPlayer.delete(playerId);
    }
  }

  /**
   * Scans all contracts against current simulation date and marks expired contracts.
   * Expired players transition to free-agent status.
   */
  public processContractExpiries(
    currentDate: string,
    players: SimPlayer[]
  ): { expiredContracts: PlayerContract[]; newFreeAgents: string[] } {
    const expired: PlayerContract[] = [];
    const freeAgents: string[] = [];

    for (const [playerId, contract] of this._contractsByPlayer.entries()) {
      if (contract.endDate <= currentDate) {
        contract.status = 'EXPIRED';
        this._archivedContracts.push(contract);
        this._contractsByPlayer.delete(playerId);
        expired.push(contract);

        // Update player model: player is now a free agent
        const player = players.find(p => p.id === playerId);
        if (player) {
          player.clubId = undefined;
          freeAgents.push(playerId);
        }
      }
    }

    return { expiredContracts: expired, newFreeAgents: freeAgents };
  }

  /**
   * Evaluates a contract proposal from the player's perspective.
   */
  public evaluateContractProposal(
    player: SimPlayer,
    proposal: ContractProposal,
    clubReputation: number,
    wageExpectationEur: number,
    negotiationFlexibility: number = 1.0
  ): { accepted: boolean; counterWage?: number; reason?: string } {
    // Personality & difficulty flexibility modulation (bounded)
    const loyalty = player.personality?.attributes.loyalty ?? 55;
    const ambition = player.personality?.attributes.ambition ?? 55;
    const personalityFactor = 1.0 + (ambition - loyalty) * 0.0015; // ~[0.90, 1.10]
    const difficultyFactor = Math.max(0.85, Math.min(1.18, 2.0 - negotiationFlexibility)); // Beginner 0.85, Standard 1.0, Expert 1.18
    const effectiveExpectation = Math.max(500, Math.round(wageExpectationEur * personalityFactor * difficultyFactor));

    // 1. Wage satisfaction
    const wageRatio = proposal.weeklyWageEur / Math.max(1, effectiveExpectation);

    if (wageRatio < 0.70) {
      return {
        accepted: false,
        reason: `Wage offer €${proposal.weeklyWageEur.toLocaleString()} is insultingly low compared to expectations (€${effectiveExpectation.toLocaleString()})`,
      };
    }

    if (wageRatio < 0.95) {
      // Counter-offer asking for expected wage
      return {
        accepted: false,
        counterWage: Math.round(effectiveExpectation),
        reason: `Player requests higher weekly wage (€${effectiveExpectation.toLocaleString()})`,
      };
    }

    // 2. Club reputation check for high-reputation players
    const playerRepEst = player.overallRating;
    if (playerRepEst >= 80 && clubReputation < 65) {
      // Star player reluctant to join lower club unless wage is significantly inflated
      if (wageRatio < 1.4) {
        return {
          accepted: false,
          reason: `Club reputation (${clubReputation}) does not match player ambition (OVR ${player.overallRating})`,
        };
      }
    }

    // 3. Squad role satisfaction
    const expectedRole: SquadRole = player.overallRating >= 80 ? 'KEY_PLAYER' : player.overallRating >= 72 ? 'FIRST_TEAM' : 'ROTATION';
    const roleRanks: Record<SquadRole, number> = {
      KEY_PLAYER: 5,
      FIRST_TEAM: 4,
      ROTATION: 3,
      BACKUP: 2,
      YOUTH_PROSPECT: 1,
    };

    if (roleRanks[proposal.squadRole] < roleRanks[expectedRole] - 1) {
      return {
        accepted: false,
        reason: `Player expects at least ${expectedRole} role, but was offered ${proposal.squadRole}`,
      };
    }

    return { accepted: true };
  }

  public serialize(): { contracts: PlayerContract[] } {
    return {
      contracts: [...Array.from(this._contractsByPlayer.values()), ...this._archivedContracts],
    };
  }
}
