import { SimPlayer } from '../types/index.js';
import { DetailedMatchEvent, ManOfTheMatch, PlayerMatchPerformance } from './match-types.js';

export interface PerformanceTracker {
  player: SimPlayer;
  clubId: string;
  isStarter: boolean;
  subbedInMinute?: number;
  subbedOutMinute?: number;
  conditionStart: number;
  conditionEnd: number;
  goals: number;
  assists: number;
  shots: number;
  shotsOnTarget: number;
  keyPasses: number;
  passesAttempted: number;
  passesCompleted: number;
  tackles: number;
  interceptions: number;
  clearances: number;
  saves: number;
  foulsCommitted: number;
  foulsSuffered: number;
  yellowCards: number;
  redCards: number;
  offsides: number;
}

export class PlayerPerformanceEngine {
  /**
   * Evaluates player performance and computes realistic 6.0 - 10.0 ratings based on match actions.
   */
  public static calculatePerformances(
    trackers: Map<string, PerformanceTracker>,
    _events: DetailedMatchEvent[],
    totalMinutes: number,
    homeScore: number,
    awayScore: number,
    homeClubId: string,
    _awayClubId: string
  ): PlayerMatchPerformance[] {
    const results: PlayerMatchPerformance[] = [];

    for (const [, t] of trackers.entries()) {
      // Calculate minutes played
      let minutes = 0;
      if (t.isStarter) {
        minutes = t.subbedOutMinute ? t.subbedOutMinute : totalMinutes;
      } else if (t.subbedInMinute) {
        minutes = totalMinutes - t.subbedInMinute;
      }

      // If didn't play any minutes, omit or mark 0
      if (minutes <= 0) continue;

      const isHome = t.clubId === homeClubId;
      const goalsConceded = isHome ? awayScore : homeScore;
      const cleanSheet = goalsConceded === 0;

      // Base rating
      let score = 6.6;

      // Position category
      const isGK = t.player.primaryPosition === 'GK';
      const isDEF = ['CB', 'LB', 'RB', 'LWB', 'RWB'].includes(t.player.primaryPosition);
      const isMID = ['CM', 'DM', 'LM', 'RM', 'CAM'].includes(t.player.primaryPosition);
      const isATT = ['ST', 'CF', 'LW', 'RW'].includes(t.player.primaryPosition);

      // Offensive actions
      score += t.goals * (isATT ? 0.8 : isMID ? 0.9 : 1.1);
      score += t.assists * 0.55;
      score += t.shotsOnTarget * 0.12;
      score += t.keyPasses * 0.15;

      // Passing quality
      if (t.passesAttempted >= 15) {
        const passPct = t.passesCompleted / t.passesAttempted;
        if (passPct >= 0.88) score += 0.25;
        else if (passPct < 0.70) score -= 0.25;
      }

      // Defensive actions
      score += t.tackles * 0.12;
      score += t.interceptions * 0.08;
      score += t.clearances * 0.05;

      // Goalkeeper saves & clean sheet
      if (isGK) {
        score += t.saves * 0.25;
        if (cleanSheet) score += 0.45;
        else score -= Math.min(1.2, goalsConceded * 0.25);
      } else if (isDEF) {
        if (cleanSheet && minutes >= 60) score += 0.35;
        else score -= Math.min(0.8, goalsConceded * 0.15);
      }

      // Disciplinary penalties
      score -= t.foulsCommitted * 0.05;
      score += t.foulsSuffered * 0.04;
      if (t.yellowCards > 0) score -= 0.35;
      if (t.redCards > 0) score -= 1.6;

      // Clamp rating between 5.0 and 10.0
      const finalRating = parseFloat(Math.min(10.0, Math.max(5.0, score)).toFixed(1));

      results.push({
        playerId: t.player.id,
        playerName: t.player.name,
        clubId: t.clubId,
        position: t.player.primaryPosition,
        isStarter: t.isStarter,
        subbedInMinute: t.subbedInMinute,
        subbedOutMinute: t.subbedOutMinute,
        minutesPlayed: minutes,
        rating: finalRating,
        goals: t.goals,
        assists: t.assists,
        shots: t.shots,
        shotsOnTarget: t.shotsOnTarget,
        keyPasses: t.keyPasses,
        passesAttempted: t.passesAttempted,
        passesCompleted: t.passesCompleted,
        tackles: t.tackles,
        interceptions: t.interceptions,
        clearances: t.clearances,
        saves: t.saves,
        foulsCommitted: t.foulsCommitted,
        foulsSuffered: t.foulsSuffered,
        yellowCards: t.yellowCards,
        redCards: t.redCards,
        offsides: t.offsides,
        conditionStart: t.conditionStart,
        conditionEnd: t.conditionEnd,
      });
    }

    return results;
  }

  public static determineManOfTheMatch(
    performances: PlayerMatchPerformance[],
    homeClubId: string,
    homeClubName: string,
    _awayClubId: string,
    awayClubName: string
  ): ManOfTheMatch | undefined {
    if (performances.length === 0) return undefined;

    // Filter to players with at least 45 minutes or notable goal contributions
    const candidates = performances.filter(p => p.minutesPlayed >= 45 || p.goals >= 1 || p.assists >= 1);
    const pool = candidates.length > 0 ? candidates : performances;

    // Sort by rating desc, then goals desc, then assists desc
    const sorted = [...pool].sort((a, b) => {
      if (b.rating !== a.rating) return b.rating - a.rating;
      if (b.goals !== a.goals) return b.goals - a.goals;
      return b.assists - a.assists;
    });

    const motm = sorted[0];
    const clubName = motm.clubId === homeClubId ? homeClubName : awayClubName;

    const summaryParts: string[] = [];
    if (motm.goals > 0) summaryParts.push(`${motm.goals} ${motm.goals === 1 ? 'goal' : 'goals'}`);
    if (motm.assists > 0) summaryParts.push(`${motm.assists} ${motm.assists === 1 ? 'assist' : 'assists'}`);
    if (motm.saves > 0) summaryParts.push(`${motm.saves} saves`);
    if (motm.tackles > 0) summaryParts.push(`${motm.tackles} tackles`);

    const summary = summaryParts.length > 0
      ? `Outstanding display with ${summaryParts.join(', ')} (${motm.rating} rating)`
      : `Influential performance controlling the game (${motm.rating} rating)`;

    return {
      playerId: motm.playerId,
      playerName: motm.playerName,
      clubId: motm.clubId,
      clubName,
      rating: motm.rating,
      summary,
    };
  }
}
