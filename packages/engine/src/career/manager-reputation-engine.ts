import type { SimClub, SimCompetition } from '../types/index.js';
import type {
  CareerHistoryEntry,
  HumanManagerIdentity,
  ManagerJobVacancy,
  ManagerReputationBreakdown,
} from './career-types.js';

const clamp = (val: number, min = 1, max = 99): number =>
  Math.max(min, Math.min(max, Math.round(val)));

export class ManagerReputationEngine {
  public static ensureBreakdown(
    manager: HumanManagerIdentity,
    currentDate: string = '2024-09-01'
  ): ManagerReputationBreakdown {
    if (!manager.reputationBreakdown) {
      const base = clamp(manager.reputation || 45);
      manager.reputationBreakdown = {
        clubStanding: base,
        domesticReputation: base,
        continentalReputation: Math.max(10, Math.round(base * 0.85)),
        lastUpdatedDate: currentDate,
      };
    }
    return manager.reputationBreakdown;
  }

  public static syncCompositeReputation(manager: HumanManagerIdentity): number {
    const b = this.ensureBreakdown(manager);
    const composite =
      b.clubStanding * 0.35 +
      b.domesticReputation * 0.45 +
      b.continentalReputation * 0.20;
    manager.reputation = clamp(composite, 1, 99);
    return manager.reputation;
  }

  /**
   * Bounded match-level reputation progression based on result, opponent stature,
   * and competition tier. Prevents lower-league farming to 99 reputation.
   */
  public static updateOnMatch(params: {
    manager: HumanManagerIdentity;
    ownClub: SimClub;
    opponentClub?: SimClub;
    competition?: SimCompetition;
    goalsFor: number;
    goalsAgainst: number;
    currentDate: string;
  }): number {
    const { manager, ownClub, opponentClub, competition, goalsFor, goalsAgainst, currentDate } = params;
    const b = this.ensureBreakdown(manager, currentDate);

    const tier = competition?.tier ?? 1;
    const isContinental = competition?.confederation === 'UEFA' || (competition?.name ?? '').toLowerCase().includes('champions') || (competition?.name ?? '').toLowerCase().includes('europa');
    const domesticCeiling = tier === 1 ? 99 : tier === 2 ? 78 : tier === 3 ? 65 : 55;
    const continentalCeiling = isContinental ? 99 : tier === 1 ? 82 : 55;

    const oppRep = opponentClub?.reputation ?? ownClub.reputation ?? 60;
    const ownRep = ownClub.reputation ?? 60;
    const upsetFactor = oppRep > ownRep + 8 ? 1.5 : oppRep < ownRep - 12 ? 0.6 : 1.0;

    let standingDelta = 0;
    let domesticDelta = 0;
    let continentalDelta = 0;

    if (goalsFor > goalsAgainst) {
      standingDelta = Math.round(1 * upsetFactor);
      domesticDelta = Math.round(0.75 * upsetFactor);
      continentalDelta = isContinental ? Math.round(1.5 * upsetFactor) : 0;
    } else if (goalsFor === goalsAgainst) {
      standingDelta = oppRep > ownRep + 10 ? 1 : 0;
    } else {
      standingDelta = oppRep < ownRep - 10 ? -2 : -1;
      domesticDelta = oppRep < ownRep - 10 ? -1 : 0;
    }

    b.clubStanding = clamp(b.clubStanding + standingDelta, 5, 99);
    b.domesticReputation = clamp(
      Math.min(domesticCeiling, b.domesticReputation + domesticDelta),
      5,
      99
    );
    b.continentalReputation = clamp(
      Math.min(continentalCeiling, b.continentalReputation + continentalDelta),
      5,
      99
    );
    b.lastUpdatedDate = currentDate;

    return this.syncCompositeReputation(manager);
  }

  /**
   * Bounded season-outcome reputation update (trophy, promotion, relegation).
   */
  public static updateOnSeasonOutcome(params: {
    manager: HumanManagerIdentity;
    competitionTier: number;
    isChampion: boolean;
    isPromoted: boolean;
    isRelegated: boolean;
    currentDate: string;
  }): number {
    const { manager, competitionTier, isChampion, isPromoted, isRelegated, currentDate } = params;
    const b = this.ensureBreakdown(manager, currentDate);
    const domesticCeiling = competitionTier === 1 ? 99 : competitionTier === 2 ? 80 : 68;

    let dDom = 0;
    let dCont = 0;
    let dClub = 0;

    if (isChampion) {
      dDom += competitionTier === 1 ? 7 : 4;
      dCont += competitionTier === 1 ? 5 : 2;
      dClub += 6;
    }
    if (isPromoted) {
      dDom += 4;
      dClub += 5;
    }
    if (isRelegated) {
      dDom -= 5;
      dClub -= 6;
    }

    b.clubStanding = clamp(b.clubStanding + dClub, 5, 99);
    b.domesticReputation = clamp(Math.min(domesticCeiling, b.domesticReputation + dDom), 5, 99);
    b.continentalReputation = clamp(b.continentalReputation + dCont, 5, 99);
    b.lastUpdatedDate = currentDate;
    return this.syncCompositeReputation(manager);
  }

  /**
   * Explains why a club in the job market is or is not interested in the manager.
   */
  public static explainClubInterest(
    manager: HumanManagerIdentity,
    vacancy: ManagerJobVacancy,
    history: CareerHistoryEntry[]
  ): string[] {
    const reasons: string[] = [];
    const totalWins = history.reduce((sum, h) => sum + h.wins, 0);
    const totalMatches = history.reduce((sum, h) => sum + h.matchesManaged, 0);
    const totalTrophies = history.reduce((sum, h) => sum + h.trophiesWon.length, 0);

    if (manager.reputation >= vacancy.clubReputation) {
      reasons.push('Reputation matches or exceeds club stature');
    } else if (manager.reputation >= vacancy.minReputation) {
      reasons.push('Meets minimum reputation threshold for interview');
    } else {
      reasons.push(`Needs higher reputation (${manager.reputation}/${vacancy.minReputation})`);
    }

    if (totalTrophies > 0) {
      reasons.push(`Proven winner (${totalTrophies} major honour${totalTrophies > 1 ? 's' : ''})`);
    }
    if (totalMatches >= 20 && totalWins / Math.max(1, totalMatches) >= 0.45) {
      reasons.push('Strong career win percentage');
    }
    if (manager.experienceYears >= 3) {
      reasons.push('Established managerial experience');
    }

    return reasons;
  }
}
