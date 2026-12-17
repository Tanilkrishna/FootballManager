import test from 'node:test';
import assert from 'node:assert';
import { SqliteWorldRepository } from '../../db/dist/index.js';
import { prepareTestDatabase } from '../../db/dist/testing.js';
import { FootballWorld } from '../dist/index.js';
import type { SimCompetition, SimClub, SimPlayer, Fixture } from '../dist/index.js';

test('Database Integration: loads real competitions, clubs, players and historical fixtures from SQLite', async () => {
  // Ensure DATABASE_URL is set to isolated test database
  prepareTestDatabase();

  const repo = new SqliteWorldRepository();

  try {
    const rawComps = await repo.loadCompetitions();
    assert.ok(rawComps.length >= 5, `Expected at least 5 competitions, got ${rawComps.length}`);

    const rawClubs = await repo.loadClubs(['GB1']);
    assert.ok(rawClubs.length >= 20, `Expected at least 20 Premier League clubs, got ${rawClubs.length}`);

    // Map DB competitions to Engine SimCompetition
    const competitions: SimCompetition[] = rawComps.map(c => ({
      id: c.id,
      name: c.name,
      code: c.code,
      country: c.country,
      tier: c.tier,
      reputation: c.reputation,
      format: c.format as any,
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
    }));

    // Map DB clubs to Engine SimClub
    const clubs: SimClub[] = rawClubs.map(c => ({
      id: c.id,
      name: c.name,
      shortName: c.shortName,
      competitionId: c.competitionId,
      reputation: c.reputation,
      primaryColor: c.primaryColor,
      secondaryColor: c.secondaryColor,
    }));

    // Load real official fixtures from DB
    const rawFixtures = await repo.loadFixtures('2024/2025', ['GB1']);
    assert.ok(rawFixtures.length > 0, `Expected Premier League fixtures, got ${rawFixtures.length}`);

    const fixtures: Fixture[] = rawFixtures.map(f => ({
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

    // Instantiate FootballWorld with real SQLite data
    const world = new FootballWorld(competitions, clubs, [], fixtures, { seed: 1234 });

    // Standings should immediately reflect real completed historical matches
    const standings = world.getStandings('GB1');
    assert.ok(standings.length > 0, 'Standings must be populated for Premier League');

    const topTeam = standings[0];
    assert.ok(topTeam.played > 0, 'Top team in Premier League must have played games');
    assert.ok(topTeam.points > 0, 'Top team in Premier League must have points');

    // Mathematical verification of real DB data
    for (const entry of standings) {
      assert.strictEqual(entry.played, entry.won + entry.drawn + entry.lost);
      assert.strictEqual(entry.goalDifference, entry.goalsFor - entry.goalsAgainst);
      assert.strictEqual(entry.points, entry.won * 3 + entry.drawn * 1);
    }
  } finally {
    await repo.disconnect();
  }
});
