import { FootballWorld, RoundRobinGenerator, SeasonCalendar } from '@fbm/engine';
import type {
  SimClub,
  SimCompetition,
  SimPlayer,
  Fixture,
  Position,
  PlayerAttributes,
} from '@fbm/engine';
import { worldRepository } from '../db/client.ts';

export interface LoadedEngineData {
  competitions: SimCompetition[];
  clubs: SimClub[];
  players: SimPlayer[];
  fixtures: Fixture[];
}

export class WorldDataLoader {
  /**
   * Loads pristine world data from SQLite database and maps to pure Engine types.
   */
  public static async loadPristineWorldData(): Promise<LoadedEngineData> {
    const rawComps = await worldRepository.loadCompetitions();
    const rawClubs = await worldRepository.loadClubs();
    const rawPlayers = await worldRepository.loadPlayers();
    const rawFixtures = await worldRepository.loadFixtures('2024/2025');

    const competitions: SimCompetition[] = rawComps.map((c) => {
      // Domestic leagues in fbm_core.db (e.g. ES1) must be treated as LEAGUE format
      // for both fresh world schedule generation and season transitions.
      const normalizedFormat =
        c.country !== 'Europe' && c.format === 'GROUP_KNOCKOUT' ? 'LEAGUE' : c.format;
      return {
        id: c.id,
        name: c.name,
        code: c.code,
        country: c.country,
        tier: c.tier,
        reputation: c.reputation,
        format: normalizedFormat as any,
        teamsCount: c.teamsCount,
        relegationSlots: c.relegationSlots,
        promotionSlots: c.promotionSlots,
        continentalSlots: c.continentalSlots,
        active: c.active,
        rules: {
          pointsForWin: 3,
          pointsForDraw: 1,
          pointsForLoss: 0,
          tieBreakers: ['GOAL_DIFFERENCE', 'GOALS_SCORED', 'HEAD_TO_HEAD'],
          relegationSlots: c.relegationSlots,
          promotionSlots: c.promotionSlots,
          continentalSlots: {
            championsLeague: [1, 2, 3, 4],
            europaLeague: [5],
            conferenceLeague: [6],
          },
        },
      };
    });

    const clubs: SimClub[] = rawClubs.map((c) => ({
      id: c.id,
      name: c.name,
      shortName: c.shortName,
      competitionId: c.competitionId,
      reputation: c.reputation,
      primaryColor: c.primaryColor,
      secondaryColor: c.secondaryColor,
      balanceEur: Number(c.balanceEur),
      transferBudgetEur: Number(c.transferBudgetEur),
      weeklyWageBudgetEur: Number(c.weeklyWageBudgetEur),
    }));

    const players: SimPlayer[] = rawPlayers.map((p) => {
      const primaryPos = (p.positions.find((pos: any) => pos.isPrimary)?.position ||
        (p.positions[0]?.position) ||
        'CM') as Position;

      // Default attributes fallback if raw attributes are absent
      const baseRep = p.overallRating;
      const attrs: PlayerAttributes = p.attributes
        ? {
            ballControl: p.attributes.ballControl,
            crossing: p.attributes.crossing,
            curve: p.attributes.curve,
            dribbling: p.attributes.dribbling,
            finishing: p.attributes.finishing,
            freeKickAccuracy: p.attributes.freeKickAccuracy,
            headingAccuracy: p.attributes.headingAccuracy,
            longPassing: p.attributes.longPassing,
            longShots: p.attributes.longShots,
            marking: p.attributes.marking,
            penalties: p.attributes.penalties,
            shortPassing: p.attributes.shortPassing,
            shotPower: p.attributes.shotPower,
            slidingTackle: p.attributes.slidingTackle,
            standingTackle: p.attributes.standingTackle,
            volleys: p.attributes.volleys,
            aggression: p.attributes.aggression,
            anticipation: p.attributes.anticipation,
            composure: p.attributes.composure,
            concentration: p.attributes.concentration,
            decisions: p.attributes.decisions,
            determination: p.attributes.determination,
            flair: p.attributes.flair,
            leadership: p.attributes.leadership,
            offTheBall: p.attributes.offTheBall,
            positioning: p.attributes.positioning,
            teamwork: p.attributes.teamwork,
            vision: p.attributes.vision,
            workRateAttacking: p.attributes.workRateAttacking,
            workRateDefending: p.attributes.workRateDefending,
            acceleration: p.attributes.acceleration,
            agility: p.attributes.agility,
            balance: p.attributes.balance,
            jumpingReach: p.attributes.jumpingReach,
            naturalFitness: p.attributes.naturalFitness,
            pace: p.attributes.pace,
            stamina: p.attributes.stamina,
            strength: p.attributes.strength,
            gkDiving: p.attributes.gkDiving,
            gkHandling: p.attributes.gkHandling,
            gkKicking: p.attributes.gkKicking,
            gkPositioning: p.attributes.gkPositioning,
            gkReflexes: p.attributes.gkReflexes,
            gkOneOnOnes: p.attributes.gkOneOnOnes,
            injuryProneness: p.attributes.injuryProneness,
            consistency: p.attributes.consistency,
            bigMatchTemperament: p.attributes.bigMatchTemperament,
            controversy: p.attributes.controversy,
            ambition: p.attributes.ambition,
            loyalty: p.attributes.loyalty,
          }
        : {
            ballControl: baseRep,
            crossing: baseRep,
            curve: baseRep,
            dribbling: baseRep,
            finishing: baseRep,
            freeKickAccuracy: baseRep,
            headingAccuracy: baseRep,
            longPassing: baseRep,
            longShots: baseRep,
            marking: baseRep,
            penalties: baseRep,
            shortPassing: baseRep,
            shotPower: baseRep,
            slidingTackle: baseRep,
            standingTackle: baseRep,
            volleys: baseRep,
            aggression: baseRep,
            anticipation: baseRep,
            composure: baseRep,
            concentration: baseRep,
            decisions: baseRep,
            determination: baseRep,
            flair: baseRep,
            leadership: baseRep,
            offTheBall: baseRep,
            positioning: baseRep,
            teamwork: baseRep,
            vision: baseRep,
            workRateAttacking: baseRep,
            workRateDefending: baseRep,
            acceleration: baseRep,
            agility: baseRep,
            balance: baseRep,
            jumpingReach: baseRep,
            naturalFitness: baseRep,
            pace: baseRep,
            stamina: baseRep,
            strength: baseRep,
            gkDiving: primaryPos === 'GK' ? baseRep : 10,
            gkHandling: primaryPos === 'GK' ? baseRep : 10,
            gkKicking: primaryPos === 'GK' ? baseRep : 10,
            gkPositioning: primaryPos === 'GK' ? baseRep : 10,
            gkReflexes: primaryPos === 'GK' ? baseRep : 10,
            gkOneOnOnes: primaryPos === 'GK' ? baseRep : 10,
            injuryProneness: 20,
            consistency: 75,
            bigMatchTemperament: 75,
            controversy: 20,
            ambition: 75,
            loyalty: 75,
          };

      return {
        id: p.id,
        clubId: p.clubId || undefined,
        name: p.commonName || `${p.firstName} ${p.lastName}`,
        primaryPosition: primaryPos,
        overallRating: p.overallRating,
        potentialRating: p.potentialRating,
        condition: 100,
        attributes: attrs,
        wageWeeklyEur: Number(p.wageWeeklyEur),
        marketValueEur: Number(p.marketValueEur),
        nationality: p.nationality || 'England',
        dateOfBirth: p.birthDate && p.birthDate !== 'UNKNOWN' ? p.birthDate : undefined,
        provenanceJson: p.provenanceJson,
      };
    });

    const fixtures: Fixture[] = rawFixtures.map((f) => ({
      id: f.id,
      competitionId: f.competitionId,
      season: f.season,
      round: f.round,
      homeClubId: f.homeClubId,
      awayClubId: f.awayClubId,
      scheduledDate: f.scheduledDate,
      status: f.status as any,
      homeScore: f.homeScore,
      awayScore: f.awayScore,
      isVerified: f.isVerified,
      isHistorical: f.isVerified,
    }));

    return { competitions, clubs, players, fixtures };
  }

  /**
   * Instantiates a new FootballWorld from pristine DB data.
   */
  public static async createFreshWorld(seed: number = 1337): Promise<FootballWorld> {
    const data = await this.loadPristineWorldData();
    const seasonCalendar = new SeasonCalendar();
    let fixtures = data.fixtures;

    // Ensure every active domestic LEAGUE starts with a clean, uncontaminated
    // SCHEDULED 2024/2025 simulated schedule (no historical COMPLETED fixtures).
    for (const comp of data.competitions) {
      if (comp.format !== 'LEAGUE' || !comp.active) continue;
      const compFixtures = fixtures.filter((f) => f.competitionId === comp.id);
      const hasScheduled = compFixtures.some((f) => f.status === 'SCHEDULED');
      const hasHistoricalCompleted = compFixtures.some(
        (f) => f.status === 'COMPLETED' || f.isVerified
      );
      if (!hasScheduled || hasHistoricalCompleted) {
        const compClubIds = data.clubs
          .filter((c) => c.competitionId === comp.id)
          .map((c) => c.id);
        if (compClubIds.length >= 2) {
          fixtures = fixtures.filter((f) => f.competitionId !== comp.id);
          const generated = RoundRobinGenerator.generateDoubleRoundRobin(
            comp.id,
            '2024/2025',
            compClubIds,
            seasonCalendar,
            { seed }
          );
          fixtures.push(...generated);
        }
      }
    }

    return new FootballWorld(
      data.competitions,
      data.clubs,
      data.players,
      fixtures,
      { seed }
    );
  }
}
