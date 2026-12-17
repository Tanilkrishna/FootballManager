import { SimPlayer, TeamLineup } from '../types/index.js';
import { DeterministicPRNG } from '../simulation/prng.js';
import { MatchPenaltyAttempt } from './match-types.js';

export interface PenaltyShootoutResult {
  homeScore: number;
  awayScore: number;
  winnerClubId: string;
  attempts: MatchPenaltyAttempt[];
}

export class PenaltyShootoutEngine {
  /**
   * Deterministically simulates a penalty shootout according to IFAB Laws of the Game.
   * Best of 5 kicks, early termination when mathematically decided, followed by sudden death.
   */
  public static simulate(
    home: TeamLineup,
    away: TeamLineup,
    prng: DeterministicPRNG
  ): PenaltyShootoutResult {
    const attempts: MatchPenaltyAttempt[] = [];
    let homeScore = 0;
    let awayScore = 0;

    // Pick top penalty takers from active/available players (sort by finishing + composure)
    const homeTakers = [...home.starters].sort((a, b) => {
      const scoreA = (a.attributes.finishing || 50) + (a.attributes.composure || 50);
      const scoreB = (b.attributes.finishing || 50) + (b.attributes.composure || 50);
      return scoreB - scoreA;
    });

    const awayTakers = [...away.starters].sort((a, b) => {
      const scoreA = (a.attributes.finishing || 50) + (a.attributes.composure || 50);
      const scoreB = (b.attributes.finishing || 50) + (b.attributes.composure || 50);
      return scoreB - scoreA;
    });

    const homeGK = home.starters.find(p => p.primaryPosition === 'GK') || home.starters[0];
    const awayGK = away.starters.find(p => p.primaryPosition === 'GK') || away.starters[0];

    let attemptCount = 0;
    let round = 1;
    let homeKicksRemaining = 5;
    let awayKicksRemaining = 5;

    // Round 1 - 5 (Standard Best of 5)
    while (round <= 5) {
      // Home attempt
      const homeShooter = homeTakers[(round - 1) % homeTakers.length];
      attemptCount++;
      const homeScored = this.evaluatePenalty(homeShooter, awayGK, prng);
      if (homeScored) homeScore++;
      homeKicksRemaining--;

      attempts.push({
        attemptNumber: attemptCount,
        round,
        teamId: home.clubId,
        teamName: home.clubName,
        shooterId: homeShooter.id,
        shooterName: homeShooter.name,
        gkId: awayGK.id,
        gkName: awayGK.name,
        isScored: homeScored,
        scoreHomeAfter: homeScore,
        scoreAwayAfter: awayScore,
      });

      // Check if away team mathematically cannot catch up
      if (homeScore > awayScore + awayKicksRemaining) {
        return {
          homeScore,
          awayScore,
          winnerClubId: home.clubId,
          attempts,
        };
      }
      // Check if home team mathematically cannot catch up even if away misses rest
      if (awayScore > homeScore + homeKicksRemaining) {
        return {
          homeScore,
          awayScore,
          winnerClubId: away.clubId,
          attempts,
        };
      }

      // Away attempt
      const awayShooter = awayTakers[(round - 1) % awayTakers.length];
      attemptCount++;
      const awayScored = this.evaluatePenalty(awayShooter, homeGK, prng);
      if (awayScored) awayScore++;
      awayKicksRemaining--;

      attempts.push({
        attemptNumber: attemptCount,
        round,
        teamId: away.clubId,
        teamName: away.clubName,
        shooterId: awayShooter.id,
        shooterName: awayShooter.name,
        gkId: homeGK.id,
        gkName: homeGK.name,
        isScored: awayScored,
        scoreHomeAfter: homeScore,
        scoreAwayAfter: awayScore,
      });

      // Check mathematical impossibility after away kick
      if (homeScore > awayScore + awayKicksRemaining) {
        return {
          homeScore,
          awayScore,
          winnerClubId: home.clubId,
          attempts,
        };
      }
      if (awayScore > homeScore + homeKicksRemaining) {
        return {
          homeScore,
          awayScore,
          winnerClubId: away.clubId,
          attempts,
        };
      }

      round++;
    }

    // If still level after 5 rounds, Sudden Death!
    while (homeScore === awayScore && round <= 25) {
      // Home kick
      const homeShooter = homeTakers[(round - 1) % homeTakers.length];
      attemptCount++;
      const homeScored = this.evaluatePenalty(homeShooter, awayGK, prng);
      if (homeScored) homeScore++;

      attempts.push({
        attemptNumber: attemptCount,
        round,
        teamId: home.clubId,
        teamName: home.clubName,
        shooterId: homeShooter.id,
        shooterName: homeShooter.name,
        gkId: awayGK.id,
        gkName: awayGK.name,
        isScored: homeScored,
        scoreHomeAfter: homeScore,
        scoreAwayAfter: awayScore,
      });

      // Away kick
      const awayShooter = awayTakers[(round - 1) % awayTakers.length];
      attemptCount++;
      const awayScored = this.evaluatePenalty(awayShooter, homeGK, prng);
      if (awayScored) awayScore++;

      attempts.push({
        attemptNumber: attemptCount,
        round,
        teamId: away.clubId,
        teamName: away.clubName,
        shooterId: awayShooter.id,
        shooterName: awayShooter.name,
        gkId: homeGK.id,
        gkName: homeGK.name,
        isScored: awayScored,
        scoreHomeAfter: homeScore,
        scoreAwayAfter: awayScore,
      });

      round++;
    }

    const winnerClubId = homeScore > awayScore ? home.clubId : away.clubId;

    return {
      homeScore,
      awayScore,
      winnerClubId,
      attempts,
    };
  }

  private static evaluatePenalty(shooter: SimPlayer, gk: SimPlayer, prng: DeterministicPRNG): boolean {
    const finish = shooter.attributes.finishing || 65;
    const comp = shooter.attributes.composure || 65;
    const power = shooter.attributes.shotPower || 65;
    const fatigueMod = Math.max(0.80, (shooter.condition || 100) / 100);

    const shooterRating = (finish * 0.42 + comp * 0.40 + power * 0.18) * fatigueMod;

    const reflexes = gk.attributes.gkReflexes || 70;
    const pos = gk.attributes.gkPositioning || 70;
    const diving = gk.attributes.gkDiving || 70;
    const gkFatigue = Math.max(0.85, (gk.condition || 100) / 100);

    const gkRating = (reflexes * 0.42 + pos * 0.33 + diving * 0.25) * gkFatigue;

    // Real-world conversion rate ~76%
    const diff = (shooterRating - gkRating) / 100;
    const scoreProb = Math.min(0.92, Math.max(0.55, 0.76 + diff * 0.15));

    return prng.chance(scoreProb);
  }
}
