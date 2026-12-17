import type {
  CareerAchievement,
  CareerHistoryEntry,
  ExitReason,
} from './career-types.js';

export class CareerHistoryTracker {
  public static openStint(params: {
    stintId: string;
    managerId: string;
    clubId: string;
    clubName: string;
    competitionId: string;
    startDate: string;
    contractId: string;
  }): CareerHistoryEntry {
    return {
      stintId: params.stintId,
      managerId: params.managerId,
      clubId: params.clubId,
      clubName: params.clubName,
      competitionId: params.competitionId,
      startDate: params.startDate,
      endDate: null,
      exitReason: null,
      contractId: params.contractId,
      matchesManaged: 0,
      wins: 0,
      draws: 0,
      losses: 0,
      goalsFor: 0,
      goalsAgainst: 0,
      trophiesWon: [],
      promotions: 0,
      relegations: 0,
      recordedMatchIds: [],
    };
  }

  public static closeActiveStint(
    history: CareerHistoryEntry[],
    stintId: string,
    endDate: string,
    exitReason: ExitReason
  ): CareerHistoryEntry | null {
    const stint = history.find((h) => h.stintId === stintId && h.endDate === null);
    if (!stint) return null;
    stint.endDate = endDate;
    stint.exitReason = exitReason;
    return stint;
  }

  /**
   * Attributes a completed match strictly to the stint that actively owned the club at the time.
   * Idempotent via `recordedMatchIds` (prevents double-counting after save/reload).
   */
  public static recordMatchForActiveStint(params: {
    history: CareerHistoryEntry[];
    activeStintId: string | null;
    fixtureId: string;
    managedClubId: string | null;
    homeClubId: string;
    awayClubId: string;
    homeScore: number;
    awayScore: number;
  }): boolean {
    const { history, activeStintId, fixtureId, managedClubId, homeClubId, awayClubId, homeScore, awayScore } = params;
    if (!activeStintId || !managedClubId) return false;
    if (homeClubId !== managedClubId && awayClubId !== managedClubId) return false;

    const stint = history.find((h) => h.stintId === activeStintId && h.endDate === null && h.clubId === managedClubId);
    if (!stint) return false;
    if (stint.recordedMatchIds.includes(fixtureId)) return false;

    const isHome = homeClubId === managedClubId;
    const gf = isHome ? homeScore : awayScore;
    const ga = isHome ? awayScore : homeScore;

    stint.matchesManaged += 1;
    stint.goalsFor += gf;
    stint.goalsAgainst += ga;
    if (gf > ga) stint.wins += 1;
    else if (gf === ga) stint.draws += 1;
    else stint.losses += 1;

    stint.recordedMatchIds.push(fixtureId);
    return true;
  }

  /**
   * Attributes a trophy/promotion/relegation strictly to the currently active stint (never to a departed club).
   */
  public static recordSeasonOutcome(params: {
    history: CareerHistoryEntry[];
    achievements: CareerAchievement[];
    activeStintId: string | null;
    managedClubId: string | null;
    season: string;
    date: string;
    competitionId: string;
    competitionName: string;
    isChampion: boolean;
    isPromoted: boolean;
    isRelegated: boolean;
  }): { reputationDelta: number; addedAchievements: CareerAchievement[] } {
    const {
      history,
      achievements,
      activeStintId,
      managedClubId,
      season,
      date,
      competitionId,
      competitionName,
      isChampion,
      isPromoted,
      isRelegated,
    } = params;

    if (!activeStintId || !managedClubId) return { reputationDelta: 0, addedAchievements: [] };
    const stint = history.find((h) => h.stintId === activeStintId && h.endDate === null && h.clubId === managedClubId);
    if (!stint) return { reputationDelta: 0, addedAchievements: [] };

    let reputationDelta = 0;
    const added: CareerAchievement[] = [];

    if (isChampion) {
      const achId = `ach_trophy_${stint.stintId}_${competitionId}_${season}`;
      if (!achievements.some((a) => a.id === achId)) {
        const ach: CareerAchievement = {
          id: achId,
          stintId: stint.stintId,
          clubId: managedClubId,
          season,
          date,
          type: 'TROPHY',
          title: `${competitionName} Champion (${season})`,
          competitionId,
        };
        achievements.push(ach);
        stint.trophiesWon.push(ach.title);
        added.push(ach);
        reputationDelta += 6;
      }
    }

    if (isPromoted) {
      const achId = `ach_promo_${stint.stintId}_${competitionId}_${season}`;
      if (!achievements.some((a) => a.id === achId)) {
        const ach: CareerAchievement = {
          id: achId,
          stintId: stint.stintId,
          clubId: managedClubId,
          season,
          date,
          type: 'PROMOTION',
          title: `Promoted from ${competitionName} (${season})`,
          competitionId,
        };
        achievements.push(ach);
        stint.promotions += 1;
        added.push(ach);
        reputationDelta += 4;
      }
    }

    if (isRelegated) {
      const achId = `ach_rel_${stint.stintId}_${competitionId}_${season}`;
      if (!achievements.some((a) => a.id === achId)) {
        const ach: CareerAchievement = {
          id: achId,
          stintId: stint.stintId,
          clubId: managedClubId,
          season,
          date,
          type: 'RELEGATION',
          title: `Relegated from ${competitionName} (${season})`,
          competitionId,
        };
        achievements.push(ach);
        stint.relegations += 1;
        added.push(ach);
        reputationDelta -= 5;
      }
    }

    return { reputationDelta, addedAchievements: added };
  }

  public static applyBoundedReputationChange(currentRep: number, delta: number): number {
    const boundedDelta = Math.max(-8, Math.min(8, delta));
    return Math.max(10, Math.min(99, Math.round(currentRep + boundedDelta)));
  }
}
