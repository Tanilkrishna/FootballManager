import type {
  CareerAchievement,
  CareerHistoryEntry,
  HumanManagerIdentity,
} from './career-types.js';

export type HallOfFameTier =
  | 'EMERGING'
  | 'ESTABLISHED'
  | 'CLUB_ICON'
  | 'NATIONAL_LEGEND'
  | 'HALL_OF_FAME_IMMORTAL';

export interface HallOfFameSummary {
  totalScore: number;
  tier: HallOfFameTier;
  tierLabel: string;
  careerTotals: {
    clubsManaged: number;
    matchesManaged: number;
    wins: number;
    draws: number;
    losses: number;
    winRatePct: number;
    goalsFor: number;
    goalsAgainst: number;
    trophies: number;
    promotions: number;
    relegations: number;
    achievementsUnlocked: number;
  };
  scoreBreakdown: {
    trophyPoints: number;
    promotionPoints: number;
    matchPoints: number;
    longevityPoints: number;
    achievementPoints: number;
  };
  methodology: string;
}

export class LegacyAchievementsEngine {
  /**
   * Idempotently evaluates and unlocks deterministic match/career milestones
   * without duplicating achievements across reloads or retries.
   */
  public static evaluateMatchMilestones(params: {
    history: CareerHistoryEntry[];
    achievements: CareerAchievement[];
    stintId: string | null;
    clubId: string | null;
    season: string;
    date: string;
    goalsFor: number;
    goalsAgainst: number;
  }): CareerAchievement[] {
    const { history, achievements, stintId, clubId, season, date, goalsFor, goalsAgainst } = params;
    if (!stintId || !clubId) return [];

    const totalMatches = history.reduce((sum, h) => sum + h.matchesManaged, 0);
    const totalWins = history.reduce((sum, h) => sum + h.wins, 0);

    const added: CareerAchievement[] = [];
    const unlock = (key: string, title: string) => {
      const id = `ach_${key}`;
      if (achievements.some((a) => a.id === id)) return;
      const ach: CareerAchievement = {
        id,
        stintId,
        clubId,
        season,
        date,
        type: 'MILESTONE',
        title,
      };
      achievements.push(ach);
      added.push(ach);
    };

    if (totalWins >= 1) unlock('first_win', 'First Managerial Victory');
    if (goalsAgainst === 0 && goalsFor >= 0) unlock('first_clean_sheet', 'First Clean Sheet');
    if (totalMatches >= 10) unlock('matches_10', '10 Matches Managed');
    if (totalMatches >= 50) unlock('matches_50', '50 Matches Managed');
    if (totalMatches >= 100) unlock('matches_100', 'Centurion: 100 Matches Managed');
    if (totalWins >= 25) unlock('wins_25', '25 Career Victories');

    return added;
  }

  public static unlockAcademyPromotionMilestone(params: {
    achievements: CareerAchievement[];
    stintId: string | null;
    clubId: string;
    season: string;
    date: string;
  }): CareerAchievement | null {
    if (!params.stintId) return null;
    const id = 'ach_first_youth_promotion';
    if (params.achievements.some((a) => a.id === id)) return null;
    const ach: CareerAchievement = {
      id,
      stintId: params.stintId,
      clubId: params.clubId,
      season: params.season,
      date: params.date,
      type: 'MILESTONE',
      title: 'Youth Pathway: Promoted First Academy Graduate',
    };
    params.achievements.push(ach);
    return ach;
  }

  /**
   * Computes career-local Hall of Fame ranking from authoritative career history & achievements.
   * Does not compare against fabricated real-world manager records.
   */
  public static computeHallOfFameSummary(
    history: CareerHistoryEntry[],
    achievements: CareerAchievement[],
    _manager: HumanManagerIdentity
  ): HallOfFameSummary {
    const clubsManaged = new Set(history.map((h) => h.clubId)).size;
    const matchesManaged = history.reduce((s, h) => s + h.matchesManaged, 0);
    const wins = history.reduce((s, h) => s + h.wins, 0);
    const draws = history.reduce((s, h) => s + h.draws, 0);
    const losses = history.reduce((s, h) => s + h.losses, 0);
    const goalsFor = history.reduce((s, h) => s + h.goalsFor, 0);
    const goalsAgainst = history.reduce((s, h) => s + h.goalsAgainst, 0);
    const trophies = history.reduce((s, h) => s + h.trophiesWon.length, 0);
    const promotions = history.reduce((s, h) => s + h.promotions, 0);
    const relegations = history.reduce((s, h) => s + h.relegations, 0);
    const achievementsUnlocked = achievements.length;

    const trophyPoints = trophies * 120;
    const promotionPoints = promotions * 60;
    const matchPoints = wins * 4 + draws;
    const longevityPoints = Math.round(matchesManaged * 1.5);
    const achievementPoints = achievementsUnlocked * 25;

    const totalScore = Math.max(
      0,
      trophyPoints + promotionPoints + matchPoints + longevityPoints + achievementPoints - relegations * 40
    );

    let tier: HallOfFameTier = 'EMERGING';
    let tierLabel = 'Emerging Tactician';
    if (totalScore >= 1200) {
      tier = 'HALL_OF_FAME_IMMORTAL';
      tierLabel = 'Hall of Fame Immortal';
    } else if (totalScore >= 700) {
      tier = 'NATIONAL_LEGEND';
      tierLabel = 'National Legend';
    } else if (totalScore >= 350) {
      tier = 'CLUB_ICON';
      tierLabel = 'Club Icon';
    } else if (totalScore >= 120) {
      tier = 'ESTABLISHED';
      tierLabel = 'Established Manager';
    }

    return {
      totalScore,
      tier,
      tierLabel,
      careerTotals: {
        clubsManaged,
        matchesManaged,
        wins,
        draws,
        losses,
        winRatePct: matchesManaged > 0 ? Math.round((wins / matchesManaged) * 1000) / 10 : 0,
        goalsFor,
        goalsAgainst,
        trophies,
        promotions,
        relegations,
        achievementsUnlocked,
      },
      scoreBreakdown: {
        trophyPoints,
        promotionPoints,
        matchPoints,
        longevityPoints,
        achievementPoints,
      },
      methodology:
        'Career-local Hall of Fame score: Trophies (120 pts), Promotions (60 pts), Wins (4 pts), Draws (1 pt), Longevity (1.5 pts/match), Achievements (25 pts), Relegations (-40 pts).',
    };
  }
}
