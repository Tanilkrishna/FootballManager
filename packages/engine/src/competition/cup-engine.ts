import { Fixture } from '../types/index.js';
import { DeterministicPRNG } from '../simulation/prng.js';
import { CupRound, CupRules, CupTie } from './types.js';

export class CupEngine {
  private competitionId: string;
  private season: string;
  private rules: CupRules;
  private ties: CupTie[] = [];

  constructor(
    competitionId: string,
    season: string,
    rules?: Partial<CupRules>
  ) {
    this.competitionId = competitionId;
    this.season = season;
    this.rules = {
      format: 'KNOCKOUT',
      twoLeggedRounds: ['SEMI_FINAL'],
      extraTime: true,
      penalties: true,
      awayGoalsRule: false,
      ...rules,
    };
  }

  /**
   * Generates a seeded knockout draw for a round.
   */
  public generateRoundDraw(
    round: CupRound,
    participatingClubIds: string[],
    prng: DeterministicPRNG,
    kickoffDate: Date
  ): { ties: CupTie[]; fixtures: Fixture[] } {
    const shuffled = prng.shuffle([...participatingClubIds]);
    const isTwoLegged = this.rules.twoLeggedRounds.includes(round);

    const roundTies: CupTie[] = [];
    const fixtures: Fixture[] = [];

    for (let i = 0; i < shuffled.length; i += 2) {
      if (i + 1 >= shuffled.length) break;

      const teamA = shuffled[i];
      const teamB = shuffled[i + 1];
      const tieId = `tie_${this.competitionId}_${round}_${i / 2 + 1}`;
      const leg1Id = `fix_${this.competitionId}_${round}_${i / 2 + 1}_leg1`;

      const leg1Fixture: Fixture = {
        id: leg1Id,
        competitionId: this.competitionId,
        season: this.season,
        round: this.getRoundNumber(round),
        homeClubId: teamA,
        awayClubId: teamB,
        scheduledDate: new Date(kickoffDate),
        status: 'SCHEDULED',
        isVerified: false,
        leg: 1,
      };

      fixtures.push(leg1Fixture);

      let leg2Id: string | undefined;
      if (isTwoLegged) {
        leg2Id = `fix_${this.competitionId}_${round}_${i / 2 + 1}_leg2`;
        const leg2Date = new Date(kickoffDate.getTime() + 14 * 24 * 3600 * 1000); // 2 weeks later
        const leg2Fixture: Fixture = {
          id: leg2Id,
          competitionId: this.competitionId,
          season: this.season,
          round: this.getRoundNumber(round),
          homeClubId: teamB,
          awayClubId: teamA,
          scheduledDate: leg2Date,
          status: 'SCHEDULED',
          isVerified: false,
          leg: 2,
        };
        fixtures.push(leg2Fixture);
      }

      const tie: CupTie = {
        id: tieId,
        round,
        teamAId: teamA,
        teamBId: teamB,
        isTwoLegged,
        leg1FixtureId: leg1Id,
        leg2FixtureId: leg2Id,
        isCompleted: false,
      };

      roundTies.push(tie);
      this.ties.push(tie);
    }

    return { ties: roundTies, fixtures };
  }

  /**
   * Resolves a single-leg or two-leg match result and determines the tie winner.
   */
  public processTieResult(
    tieId: string,
    fixtureId: string,
    homeScore: number,
    awayScore: number,
    prng: DeterministicPRNG
  ): { tie: CupTie; isDecided: boolean; winnerClubId?: string } {
    const tie = this.ties.find(t => t.id === tieId);
    if (!tie) {
      throw new Error(`Cup tie not found: ${tieId}`);
    }

    if (!tie.isTwoLegged) {
      // Single leg format
      tie.leg1HomeScore = homeScore;
      tie.leg1AwayScore = awayScore;

      if (homeScore > awayScore) {
        tie.winnerClubId = tie.teamAId;
        tie.isCompleted = true;
      } else if (awayScore > homeScore) {
        tie.winnerClubId = tie.teamBId;
        tie.isCompleted = true;
      } else {
        // Draw in knockout: Extra time and penalties
        const extraTimeA = prng.chance(0.3) ? 1 : 0;
        const extraTimeB = prng.chance(0.3) ? 1 : 0;
        const finalScoreA = homeScore + extraTimeA;
        const finalScoreB = awayScore + extraTimeB;

        tie.leg1HomeScore = finalScoreA;
        tie.leg1AwayScore = finalScoreB;

        if (finalScoreA !== finalScoreB) {
          tie.winnerClubId = finalScoreA > finalScoreB ? tie.teamAId : tie.teamBId;
          tie.isCompleted = true;
        } else {
          // Penalty Shootout
          const pensA = prng.between(3, 5);
          const pensB = pensA === 5 ? (prng.chance(0.5) ? 4 : 3) : pensA + (prng.chance(0.5) ? 1 : -1);
          tie.penaltyScoreA = pensA;
          tie.penaltyScoreB = pensB;
          tie.winnerClubId = pensA > pensB ? tie.teamAId : tie.teamBId;
          tie.isCompleted = true;
        }
      }

      return { tie, isDecided: true, winnerClubId: tie.winnerClubId };
    } else {
      // Two-legged format
      if (fixtureId === tie.leg1FixtureId) {
        tie.leg1HomeScore = homeScore;
        tie.leg1AwayScore = awayScore;
        return { tie, isDecided: false };
      } else {
        // Leg 2: Team B is Home, Team A is Away
        tie.leg2HomeScore = homeScore;
        tie.leg2AwayScore = awayScore;

        const aggA = (tie.leg1HomeScore ?? 0) + awayScore;
        const aggB = (tie.leg1AwayScore ?? 0) + homeScore;
        tie.aggregateScoreA = aggA;
        tie.aggregateScoreB = aggB;

        if (aggA > aggB) {
          tie.winnerClubId = tie.teamAId;
          tie.isCompleted = true;
        } else if (aggB > aggA) {
          tie.winnerClubId = tie.teamBId;
          tie.isCompleted = true;
        } else {
          // Aggregate tied: Penalties
          const pensA = prng.between(3, 5);
          const pensB = pensA === 5 ? 4 : pensA + (prng.chance(0.5) ? 1 : -1);
          tie.penaltyScoreA = pensA;
          tie.penaltyScoreB = pensB;
          tie.winnerClubId = pensA > pensB ? tie.teamAId : tie.teamBId;
          tie.isCompleted = true;
        }

        return { tie, isDecided: true, winnerClubId: tie.winnerClubId };
      }
    }
  }

  public getRoundNumber(round: CupRound): number {
    switch (round) {
      case 'ROUND_OF_64':
        return 1;
      case 'ROUND_OF_32':
        return 2;
      case 'ROUND_OF_16':
        return 3;
      case 'QUARTER_FINAL':
        return 4;
      case 'SEMI_FINAL':
        return 5;
      case 'FINAL':
        return 6;
    }
  }

  public getTies(): CupTie[] {
    return [...this.ties];
  }
}
