import { Position, SimPlayer } from '../types/index.js';
import { ManagerProfile } from '../manager/manager-types.js';
import {
  ClubFinances,
  RecruitmentPriority,
  RecruitmentTarget,
  SquadGap,
} from './transfer-types.js';
import { PlayerValuationEngine } from './player-valuation.js';
import { ContractEngine } from './contract-engine.js';

export class RecruitmentEngine {
  private static readonly TARGET_DEPTH: Record<Position, number> = {
    GK: 3,
    CB: 4,
    LB: 2,
    RB: 2,
    LWB: 1,
    RWB: 1,
    DM: 2,
    CM: 4,
    LM: 2,
    RM: 2,
    CAM: 2,
    LW: 2,
    RW: 2,
    ST: 3,
    CF: 2,
  };

  /**
   * Identifies positional gaps and recruitment priorities based on actual squad depth,
   * age profile, contract expiries, and tactical alignment.
   */
  public static analyzeSquadGaps(
    squad: SimPlayer[],
    managerProfile?: ManagerProfile,
    contractEngine?: ContractEngine,
    referenceDate: string = '2024-07-01'
  ): SquadGap[] {
    const gaps: SquadGap[] = [];
    const corePositions: Position[] = ['GK', 'CB', 'LB', 'RB', 'DM', 'CM', 'CAM', 'LW', 'RW', 'ST'];
    const totalSquadSize = squad.length;
    const gkCount = squad.filter((p) => p.primaryPosition === 'GK').length;

    // Hard squad-size guard: overcrowded squads (>= 38) only recruit if critically short of GKs (< 2)
    if (totalSquadSize >= 38 && gkCount >= 2) {
      return [];
    }

    // Group players by position
    const playersByPosition = new Map<Position, SimPlayer[]>();
    for (const pos of corePositions) {
      playersByPosition.set(pos, []);
    }

    for (const player of squad) {
      const pos = player.primaryPosition;
      if (playersByPosition.has(pos)) {
        playersByPosition.get(pos)!.push(player);
      }
      // Also account for secondary positions
      if (player.positions) {
        for (const sec of player.positions) {
          if (!sec.isPrimary && sec.proficiency >= 75 && playersByPosition.has(sec.position as Position)) {
            playersByPosition.get(sec.position as Position)!.push(player);
          }
        }
      }
    }

    for (const pos of corePositions) {
      if (totalSquadSize >= 38 && pos !== 'GK') continue;
      const candidates = playersByPosition.get(pos) || [];
      const targetDepth = this.TARGET_DEPTH[pos] || 2;
      const currentDepth = candidates.length;

      const averageOvr = candidates.length > 0
        ? Math.round(candidates.reduce((sum, p) => sum + p.overallRating, 0) / candidates.length)
        : 0;

      // Ageing analysis
      const ageingPlayers = candidates.filter(p => {
        const age = PlayerValuationEngine.calculatePlayerAge(p, referenceDate);
        return age !== null && age >= 32;
      });

      // Expiring contract analysis
      const refYear = parseInt(referenceDate.slice(0, 4), 10) || 2024;
      const expiringCount = contractEngine
        ? candidates.filter(p => {
            const c = contractEngine.getActiveContract(p.id);
            if (!c) return true;
            const expiryYear = parseInt(c.endDate.slice(0, 4), 10) || 2026;
            return expiryYear <= refYear + 1;
          }).length
        : 0;

      // Assign recruitment priority
      let priority: RecruitmentPriority | null = null;
      let reason = '';

      if (currentDepth === 0) {
        priority = 'CRITICAL';
        reason = `Zero players available for natural position ${pos}`;
      } else if (currentDepth < Math.ceil(targetDepth / 2)) {
        priority = 'CRITICAL';
        reason = `Severely deficient depth for ${pos} (${currentDepth}/${targetDepth})`;
      } else if (totalSquadSize < 34) {
        if (currentDepth < targetDepth) {
          priority = 'HIGH';
          reason = `Sub-optimal squad depth for ${pos} (${currentDepth}/${targetDepth})`;
        } else if (ageingPlayers.length >= Math.ceil(currentDepth / 2)) {
          priority = 'HIGH';
          reason = `Key players in ${pos} are ageing (${ageingPlayers.length} aged 32+)`;
        } else if (expiringCount > 0 && currentDepth <= targetDepth) {
          priority = 'MEDIUM';
          reason = `${expiringCount} player(s) in ${pos} have contracts expiring within 12 months`;
        } else if (averageOvr < 70 && managerProfile && managerProfile.clubId) {
          priority = 'LOW';
          reason = `Positional quality upgrade desirable for ${pos} (average OVR ${averageOvr})`;
        }
      }

      if (priority) {
        gaps.push({
          position: pos,
          priority,
          currentDepth,
          averageOvr,
          reason,
        });
      }
    }

    // Sort by priority (CRITICAL -> HIGH -> MEDIUM -> LOW)
    const priorityWeight: Record<RecruitmentPriority, number> = {
      CRITICAL: 4,
      HIGH: 3,
      MEDIUM: 2,
      LOW: 1,
    };
    gaps.sort((a, b) => priorityWeight[b.priority] - priorityWeight[a.priority]);

    return gaps;
  }

  /**
   * Scores tactical compatibility of a player with a manager's tactical philosophy (0 - 100).
   */
  public static calculateTacticalSuitability(
    player: SimPlayer,
    profile?: ManagerProfile
  ): number {
    if (!profile) return 75; // Neutral baseline

    const attrs = player.attributes;
    if (!attrs) return 70;

    let score = 70;

    switch (profile.tacticalPhilosophy) {
      case 'TIKI_TAKA':
      case 'POSSESSION_CONTROL': {
        const technicalAverage = (attrs.shortPassing + attrs.ballControl + attrs.composure + attrs.vision) / 4;
        score = Math.round(technicalAverage * 0.7 + attrs.decisions * 0.3);
        break;
      }
      case 'GEGENPRESS': {
        const physicalWork = (attrs.stamina + attrs.naturalFitness + attrs.workRateAttacking + attrs.workRateDefending) / 4;
        const pressingSkill = (attrs.aggression + attrs.standingTackle + attrs.pace) / 3;
        score = Math.round(physicalWork * 0.6 + pressingSkill * 0.4);
        break;
      }
      case 'DIRECT_COUNTER': {
        const counterSkill = (attrs.pace + attrs.acceleration + attrs.longPassing + attrs.offTheBall) / 4;
        score = Math.round(counterSkill);
        break;
      }
      case 'PARK_THE_BUS': {
        const defensiveSolid = (attrs.marking + attrs.positioning + attrs.strength + attrs.jumpingReach) / 4;
        score = Math.round(defensiveSolid);
        break;
      }
      case 'WING_PLAY': {
        const wingSkill = (attrs.crossing + attrs.pace + attrs.acceleration + attrs.dribbling) / 4;
        score = Math.round(wingSkill);
        break;
      }
      default:
        score = Math.round((player.overallRating + player.potentialRating) / 2);
    }

    return Math.max(1, Math.min(100, score));
  }

  /**
   * Scans available market players, evaluates suitability against club gaps and manager philosophy,
   * respects financial constraints, and returns ranked recruitment targets.
   */
  public static evaluateTargets(
    clubId: string,
    squadGaps: SquadGap[],
    availablePlayers: SimPlayer[],
    managerProfile: ManagerProfile | undefined,
    clubFinances: ClubFinances,
    contractEngine: ContractEngine,
    buyingClubReputation: number = 75,
    maxResults: number = 5,
    referenceDate: string = '2024-07-01',
    isEmergencyShortage: boolean = false
  ): RecruitmentTarget[] {
    if (squadGaps.length === 0 || availablePlayers.length === 0) return [];

    const gapPositions = new Set(squadGaps.map(g => g.position));
    const gapPriorityMap = new Map(squadGaps.map(g => [g.position, g.priority]));

    const targets: RecruitmentTarget[] = [];

    for (const player of availablePlayers) {
      // Exclude players already at the club
      if (player.clubId === clubId) continue;

      // Check if player plays in a needed gap position
      if (!gapPositions.has(player.primaryPosition)) continue;

      // Pre-filter: must meet reasonable threshold for buying club to avoid evaluating 5,000 players
      const minOvr = isEmergencyShortage ? 45 : Math.max(45, buyingClubReputation - 25);
      if (player.overallRating < minOvr && player.potentialRating < buyingClubReputation) continue;

      const priority = gapPriorityMap.get(player.primaryPosition) || 'LOW';
      const contract = contractEngine.getActiveContract(player.id);
      const val = PlayerValuationEngine.calculateValuation(
        player,
        70,
        contract,
        buyingClubReputation,
        referenceDate
      );

      const age = PlayerValuationEngine.calculatePlayerAge(player, referenceDate);

      // Financial feasibility check: permanent purchase or developmental loan
      const expectedFee = contract ? val.sellingClubAskingPrice : 0;
      let targetType: 'PERMANENT' | 'LOAN' = 'PERMANENT';

      if (expectedFee > clubFinances.transferBudgetEur) {
        // Can club target player on loan?
        // Permitted for young players (<= 23) with verified age or squad rotation/backup players
        const isLoanCandidate = (age !== null && age <= 23 && player.overallRating >= 65) || (contract?.squadRole === 'BACKUP' || contract?.squadRole === 'ROTATION');
        const estimatedLoanFee = Math.min(250_000, Math.round(expectedFee * 0.05));
        if (isLoanCandidate && clubFinances.transferBudgetEur >= estimatedLoanFee) {
          targetType = 'LOAN';
        } else {
          continue;
        }
      }

      // Wage feasibility check: must not exceed wage headroom
      const remainingWageBudget = clubFinances.weeklyWageBudgetEur - clubFinances.committedWeeklyWagesEur;
      const effectiveWageDemand = targetType === 'LOAN' ? Math.round(val.playerWageExpectations * 0.70) : val.playerWageExpectations;
      if (effectiveWageDemand > remainingWageBudget) continue;

      const tacticalSuitability = this.calculateTacticalSuitability(player, managerProfile);

      // Calculate holistic suitability score (0 - 100)
      let suitability = (player.overallRating * 0.45) + (tacticalSuitability * 0.35);

      // Youth development manager preference (only applies if age is verified)
      if (managerProfile && managerProfile.youthDevelopmentPreference >= 65 && age !== null) {
        if (age <= 22 && player.potentialRating >= player.overallRating + 5) {
          suitability += 15;
        } else if (age >= 30) {
          suitability -= 10;
        }
      }

      // Priority bonus
      if (priority === 'CRITICAL') suitability += 20;
      else if (priority === 'HIGH') suitability += 10;

      // Value-for-money bonus (e.g. expiring contract discount or free agent)
      if (!contract || val.sellingClubAskingPrice <= val.estimatedMarketValueEur * 0.85) {
        suitability += 8;
      }

      targets.push({
        playerId: player.id,
        position: player.primaryPosition,
        overallRating: player.overallRating,
        potentialRating: player.potentialRating,
        age,
        clubId: player.clubId,
        estimatedCostEur: targetType === 'LOAN' ? Math.min(250_000, Math.round(expectedFee * 0.05)) : expectedFee,
        wageExpectationsEur: effectiveWageDemand,
        tacticalSuitability,
        overallSuitabilityScore: Math.round(Math.min(100, Math.max(0, suitability))),
        priority,
        targetType,
      });
    }

    // Sort by overall suitability score descending
    targets.sort((a, b) => b.overallSuitabilityScore - a.overallSuitabilityScore);

    return targets.slice(0, maxResults);
  }
}
