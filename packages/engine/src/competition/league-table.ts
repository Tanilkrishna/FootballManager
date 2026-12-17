import { SimClub, StandingEntry } from '../types/index.js';
import { LeagueRules } from './types.js';

interface H2HRecord {
  homeClubId: string;
  awayClubId: string;
  homeScore: number;
  awayScore: number;
}

export class LeagueTable {
  private competitionId: string;
  private rules: LeagueRules;
  private entries: Map<string, StandingEntry> = new Map();
  private h2hRecords: H2HRecord[] = [];
  private sortedStandings: StandingEntry[] = [];

  constructor(
    competitionId: string,
    clubs: SimClub[],
    rules?: Partial<LeagueRules>
  ) {
    this.competitionId = competitionId;
    this.rules = {
      pointsForWin: 3,
      pointsForDraw: 1,
      pointsForLoss: 0,
      tieBreakers: ['GOAL_DIFFERENCE', 'GOALS_SCORED', 'HEAD_TO_HEAD'],
      relegationSlots: 3,
      promotionSlots: 3,
      continentalSlots: {
        championsLeague: [1, 2, 3, 4],
        europaLeague: [5],
        conferenceLeague: [6],
      },
      ...rules,
    };

    for (const club of clubs) {
      this.entries.set(club.id, {
        position: 0,
        clubId: club.id,
        clubName: club.name,
        played: 0,
        won: 0,
        drawn: 0,
        lost: 0,
        goalsFor: 0,
        goalsAgainst: 0,
        goalDifference: 0,
        points: 0,
        form: [],
      });
    }

    this.recalculatePositions();
  }

  /**
   * Updates standings after a completed match.
   */
  public processMatch(
    homeClubId: string,
    awayClubId: string,
    homeScore: number,
    awayScore: number
  ): void {
    const home = this.entries.get(homeClubId);
    const away = this.entries.get(awayClubId);

    if (!home || !away) {
      return; // Not part of this league
    }

    // Update match stats
    home.played += 1;
    away.played += 1;

    home.goalsFor += homeScore;
    home.goalsAgainst += awayScore;
    home.goalDifference = home.goalsFor - home.goalsAgainst;

    away.goalsFor += awayScore;
    away.goalsAgainst += homeScore;
    away.goalDifference = away.goalsFor - away.goalsAgainst;

    if (homeScore > awayScore) {
      // Home Win
      home.won += 1;
      home.points += this.rules.pointsForWin;
      this.addForm(home, 'W');

      away.lost += 1;
      away.points += this.rules.pointsForLoss;
      this.addForm(away, 'L');
    } else if (homeScore < awayScore) {
      // Away Win
      away.won += 1;
      away.points += this.rules.pointsForWin;
      this.addForm(away, 'W');

      home.lost += 1;
      home.points += this.rules.pointsForLoss;
      this.addForm(home, 'L');
    } else {
      // Draw
      home.drawn += 1;
      home.points += this.rules.pointsForDraw;
      this.addForm(home, 'D');

      away.drawn += 1;
      away.points += this.rules.pointsForDraw;
      this.addForm(away, 'D');
    }

    // Save H2H record
    this.h2hRecords.push({ homeClubId, awayClubId, homeScore, awayScore });

    // Recalculate ranking order and qualifications
    this.recalculatePositions();
  }

  /**
   * Processes a batch of fixtures into the standings.
   */
  public processFixtures(fixtures: { status?: string; played?: boolean; homeClubId: string; awayClubId: string; homeScore?: number | null; awayScore?: number | null }[]): void {
    for (const f of fixtures) {
      if ((f.status === 'COMPLETED' || f.played) && f.homeScore !== null && f.homeScore !== undefined && f.awayScore !== null && f.awayScore !== undefined) {
        this.processMatch(f.homeClubId, f.awayClubId, f.homeScore, f.awayScore);
      }
    }
  }

  /**
   * Recalculates table rankings using configured tie-breaking rules.
   */
  public recalculatePositions(): void {
    const sorted = Array.from(this.entries.values()).sort((a, b) => {
      // 1. Points
      if (b.points !== a.points) {
        return b.points - a.points;
      }

      // 2. Iterate tie-breaker rules
      for (const rule of this.rules.tieBreakers) {
        if (rule === 'HEAD_TO_HEAD') {
          const h2h = this.compareHeadToHead(a.clubId, b.clubId);
          if (h2h !== 0) return h2h;
        } else if (rule === 'GOAL_DIFFERENCE') {
          if (b.goalDifference !== a.goalDifference) {
            return b.goalDifference - a.goalDifference;
          }
        } else if (rule === 'GOALS_SCORED') {
          if (b.goalsFor !== a.goalsFor) {
            return b.goalsFor - a.goalsFor;
          }
        } else if (rule === 'WINS') {
          if (b.won !== a.won) {
            return b.won - a.won;
          }
        }
      }

      // Secondary fallback: Goal difference then goals scored
      if (b.goalDifference !== a.goalDifference) {
        return b.goalDifference - a.goalDifference;
      }
      if (b.goalsFor !== a.goalsFor) {
        return b.goalsFor - a.goalsFor;
      }

      // Final deterministic fallback: club name
      return a.clubName.localeCompare(b.clubName);
    });

    const totalClubs = sorted.length;
    const relegationThreshold = totalClubs - this.rules.relegationSlots;

    sorted.forEach((entry, index) => {
      const pos = index + 1;
      entry.position = pos;

      // Assign qualification / relegation statuses
      if (pos === 1) {
        entry.status = 'CHAMPION';
      } else if (this.rules.continentalSlots.championsLeague.includes(pos)) {
        entry.status = 'CONTINENTAL_CL';
      } else if (this.rules.continentalSlots.europaLeague.includes(pos)) {
        entry.status = 'CONTINENTAL_EL';
      } else if (this.rules.continentalSlots.conferenceLeague.includes(pos)) {
        entry.status = 'CONTINENTAL_CONF';
      } else if (pos > relegationThreshold) {
        entry.status = 'RELEGATED';
      } else {
        entry.status = undefined;
      }
    });
    this.sortedStandings = sorted;
  }

  /**
   * Compares two teams in head-to-head matches played so far.
   * Returns < 0 if a should rank ahead of b, > 0 if b should rank ahead of a, 0 if tied.
   */
  private compareHeadToHead(clubAId: string, clubBId: string): number {
    const matches = this.h2hRecords.filter(
      r =>
        (r.homeClubId === clubAId && r.awayClubId === clubBId) ||
        (r.homeClubId === clubBId && r.awayClubId === clubAId)
    );

    if (matches.length === 0) return 0;

    let pointsA = 0;
    let pointsB = 0;
    let gdA = 0;
    let goalsA = 0;
    let goalsB = 0;

    for (const m of matches) {
      if (m.homeClubId === clubAId) {
        goalsA += m.homeScore;
        goalsB += m.awayScore;
        if (m.homeScore > m.awayScore) {
          pointsA += this.rules.pointsForWin;
        } else if (m.homeScore < m.awayScore) {
          pointsB += this.rules.pointsForWin;
        } else {
          pointsA += this.rules.pointsForDraw;
          pointsB += this.rules.pointsForDraw;
        }
      } else {
        goalsB += m.homeScore;
        goalsA += m.awayScore;
        if (m.homeScore > m.awayScore) {
          pointsB += this.rules.pointsForWin;
        } else if (m.homeScore < m.awayScore) {
          pointsA += this.rules.pointsForWin;
        } else {
          pointsA += this.rules.pointsForDraw;
          pointsB += this.rules.pointsForDraw;
        }
      }
    }

    gdA = goalsA - goalsB;

    // 1. H2H Points
    if (pointsB !== pointsA) {
      return pointsB - pointsA;
    }

    // 2. H2H Goal Difference
    if (gdA !== 0) {
      return -gdA;
    }

    // 3. H2H Goals Scored
    if (goalsB !== goalsA) {
      return goalsB - goalsA;
    }

    return 0;
  }

  private addForm(entry: StandingEntry, result: 'W' | 'D' | 'L'): void {
    entry.form.push(result);
    if (entry.form.length > 5) {
      entry.form.shift(); // Keep last 5
    }
  }

  /**
   * Returns current standings ordered by position (1st to last).
   */
  public getStandings(): StandingEntry[] {
    return this.sortedStandings.slice();
  }

  /**
   * Applies a points deduction or adjustment and immediately updates cached standings.
   */
  public applyPointsAdjustment(clubId: string, pointsDelta: number): void {
    const entry = this.entries.get(clubId);
    if (!entry) return;
    entry.points += pointsDelta;
    this.recalculatePositions();
  }

  /**
   * Updates competition rules and immediately recalculates cached standings.
   */
  public updateRules(rules: Partial<LeagueRules>): void {
    this.rules = { ...this.rules, ...rules };
    this.recalculatePositions();
  }

  public getEntry(clubId: string): StandingEntry | undefined {
    return this.entries.get(clubId);
  }

  public getCompetitionId(): string {
    return this.competitionId;
  }

  public getRules(): LeagueRules {
    return { ...this.rules };
  }
}
