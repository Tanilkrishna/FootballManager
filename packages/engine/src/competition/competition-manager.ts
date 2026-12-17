import {
  Fixture,
  MatchResult,
  SimClub,
  SimCompetition,
  SimPlayer,
  StandingEntry,
  TeamLineup,
} from '../types/index.js';
import { MatchSimulator, MatchSimulationOptions } from '../simulation/match-engine.js';
import { CupEngine } from './cup-engine.js';
import { LeagueTable } from './league-table.js';

export class CompetitionManager {
  private competitions: Map<string, SimCompetition> = new Map();
  private leagueTables: Map<string, LeagueTable> = new Map();
  private cupEngines: Map<string, CupEngine> = new Map();
  private activeSeasonByComp: Map<string, string> = new Map();
  private clubs: Map<string, SimClub> = new Map();
  private playersByClub: Map<string, SimPlayer[]> = new Map();

  constructor(
    competitions: SimCompetition[],
    clubs: SimClub[],
    players: SimPlayer[] = []
  ) {
    for (const comp of competitions) {
      this.competitions.set(comp.id, comp);
    }

    for (const club of clubs) {
      this.clubs.set(club.id, club);
    }

    for (const player of players) {
      // Default populate players if club mapping exists
      const clubId = (player as any).clubId;
      if (clubId) {
        this.registerPlayer(clubId, player);
      }
    }

    // Initialize league tables for LEAGUE format competitions
    for (const comp of competitions) {
      if (comp.format === 'LEAGUE') {
        const compClubs = clubs.filter(c => c.competitionId === comp.id);
        const table = new LeagueTable(comp.id, compClubs, comp.rules);
        this.leagueTables.set(comp.id, table);
      }
    }
  }

  public registerCup(competitionId: string, cupEngine: CupEngine): void {
    this.cupEngines.set(competitionId, cupEngine);
  }

  public getCupEngine(competitionId: string): CupEngine | undefined {
    return this.cupEngines.get(competitionId);
  }

  public registerPlayer(clubId: string, player: SimPlayer): void {
    if (player.isRetired) return;
    const list = this.playersByClub.get(clubId) || [];
    if (!list.some(p => p.id === player.id)) {
      list.push(player);
      this.playersByClub.set(clubId, list);
    }
  }

  public getPlayersForClub(clubId: string): SimPlayer[] {
    return this.playersByClub.get(clubId) || [];
  }

  public syncPlayerRosters(players: SimPlayer[]): void {
    this.playersByClub.clear();
    for (const p of players) {
      if (p.clubId && !p.isRetired) {
        this.registerPlayer(p.clubId, p);
      }
    }
  }

  public getCompetition(competitionId: string): SimCompetition | undefined {
    return this.competitions.get(competitionId);
  }

  public getLeagueTable(competitionId: string): LeagueTable | undefined {
    return this.leagueTables.get(competitionId);
  }

  public getStandings(competitionId: string): StandingEntry[] {
    const table = this.leagueTables.get(competitionId);
    return table ? table.getStandings() : [];
  }

  /**
   * Updates club memberships in CompetitionManager (e.g. after promotion/relegation)
   * without prematurely wiping the just-concluded season's standings before the next season's first match.
   */
  public resetLeagueTablesForNewSeason(clubs: SimClub[], resetImmediately: boolean = false): void {
    this.clubs.clear();
    for (const c of clubs) {
      this.clubs.set(c.id, c);
    }
    if (resetImmediately) {
      for (const comp of this.competitions.values()) {
        if (comp.format === 'LEAGUE') {
          const compClubs = clubs.filter(c => c.competitionId === comp.id);
          this.leagueTables.set(comp.id, new LeagueTable(comp.id, compClubs, comp.rules));
        }
      }
    }
  }

  /**
   * Records a completed match into the competition engine.
   * Updates league tables automatically.
   */
  public recordMatchResult(
    fixture: Fixture,
    homeScore: number,
    awayScore: number
  ): void {
    fixture.homeScore = homeScore;
    fixture.awayScore = awayScore;
    fixture.status = 'COMPLETED';

    if (fixture.season) {
      const currentTableSeason = this.activeSeasonByComp.get(fixture.competitionId);
      if (currentTableSeason && currentTableSeason !== fixture.season) {
        const comp = this.competitions.get(fixture.competitionId);
        if (comp && comp.format === 'LEAGUE') {
          const compClubs = Array.from(this.clubs.values()).filter(c => c.competitionId === comp.id);
          this.leagueTables.set(comp.id, new LeagueTable(comp.id, compClubs, comp.rules));
        }
      }
      this.activeSeasonByComp.set(fixture.competitionId, fixture.season);
    }

    const table = this.leagueTables.get(fixture.competitionId);
    if (table) {
      table.processMatch(fixture.homeClubId, fixture.awayClubId, homeScore, awayScore);
    }
  }

  /**
   * Simulates a fixture using provided custom team lineups and optional simulation options.
   */
  public simulateFixtureWithLineups(
    fixture: Fixture,
    homeLineup: TeamLineup,
    awayLineup: TeamLineup,
    seed: number,
    options?: MatchSimulationOptions
  ): MatchResult | null {
    if (fixture.isVerified && fixture.homeScore !== null && fixture.homeScore !== undefined) {
      this.recordMatchResult(fixture, fixture.homeScore, fixture.awayScore ?? 0);
      return null;
    }

    const result = MatchSimulator.simulate(homeLineup, awayLineup, seed, options);

    fixture.homeScore = result.stats.homeScore;
    fixture.awayScore = result.stats.awayScore;
    fixture.status = 'COMPLETED';
    fixture.matchEventsJson = JSON.stringify(result.events);

    this.recordMatchResult(fixture, result.stats.homeScore, result.stats.awayScore);

    return result;
  }

  /**
   * Simulates a single fixture deterministically.
   * If fixture is historical (already has verified scores), respects it without re-simulating.
   */
  public simulateFixture(
    fixture: Fixture,
    homePlayers: SimPlayer[],
    awayPlayers: SimPlayer[],
    seed: number
  ): MatchResult | null {
    // 1. Critical Rule: If already historical with score, don't overwrite
    if (fixture.isVerified && fixture.homeScore !== null && fixture.homeScore !== undefined) {
      this.recordMatchResult(fixture, fixture.homeScore, fixture.awayScore ?? 0);
      return null;
    }

    // 2. Prepare team lineups
    const homeClub = this.clubs.get(fixture.homeClubId);
    const awayClub = this.clubs.get(fixture.awayClubId);

    const homeLineup: TeamLineup = {
      clubId: fixture.homeClubId,
      clubName: homeClub ? homeClub.name : 'Home Team',
      tactics: {
        formation: '4-3-3',
        mentality: 'BALANCED',
        tempo: 'NORMAL',
        pressingIntensity: 'BALANCED',
      },
      starters: homePlayers.slice(0, 11),
      substitutes: homePlayers.slice(11, 16),
    };

    const awayLineup: TeamLineup = {
      clubId: fixture.awayClubId,
      clubName: awayClub ? awayClub.name : 'Away Team',
      tactics: {
        formation: '4-3-3',
        mentality: 'BALANCED',
        tempo: 'NORMAL',
        pressingIntensity: 'BALANCED',
      },
      starters: awayPlayers.slice(0, 11),
      substitutes: awayPlayers.slice(11, 16),
    };

    return this.simulateFixtureWithLineups(fixture, homeLineup, awayLineup, seed);
  }
}
