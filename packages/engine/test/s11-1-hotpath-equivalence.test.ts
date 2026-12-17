import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FootballWorld,
  RoundRobinGenerator,
  SeasonCalendar,
  LeagueTable,
  InMemoryStorageAdapter,
} from '../dist/index.js';
import type { SimCompetition, SimClub, SimPlayer } from '../dist/index.js';

function buildTestWorld(seed: number): FootballWorld {
  const comp: SimCompetition = {
    id: 'GB1', name: 'Premier League', code: 'PL', country: 'England',
    tier: 1, reputation: 90, format: 'LEAGUE', teamsCount: 6,
    relegationSlots: 1, promotionSlots: 0, continentalSlots: 2, active: true,
  };
  const clubs: SimClub[] = Array.from({ length: 6 }, (_, i) => ({
    id: `c_${i + 1}`, name: `Club ${i + 1}`, shortName: `C${i + 1}`,
    competitionId: 'GB1', reputation: 70 + i * 3,
    balanceEur: 20_000_000, transferBudgetEur: 8_000_000, weeklyWageBudgetEur: 400_000,
  }));
  const posList = ['GK', 'GK', 'CB', 'CB', 'LB', 'RB', 'CM', 'CM', 'CAM', 'LW', 'RW', 'ST', 'ST', 'CB', 'CM', 'ST'] as const;
  const players: SimPlayer[] = [];
  for (const club of clubs) {
    for (let j = 0; j < posList.length; j++) {
      players.push({
        id: `${club.id}_p_${j + 1}`,
        name: `${club.shortName} P${j + 1}`,
        primaryPosition: posList[j],
        overallRating: 72 + (j % 8),
        potentialRating: 80,
        condition: 100,
        morale: 70,
        clubId: club.id,
        age: 21 + (j % 9),
        dateOfBirth: `${2003 - (j % 9)}-05-12`,
        wageWeeklyEur: 8000,
        attributes: {
          ballControl: 70, crossing: 70, curve: 70, dribbling: 70, finishing: 70,
          freeKickAccuracy: 70, headingAccuracy: 70, longPassing: 70, longShots: 70,
          marking: 70, penalties: 70, shortPassing: 70, shotPower: 70,
          slidingTackle: 70, standingTackle: 70, volleys: 70,
          aggression: 65, anticipation: 70, composure: 70, concentration: 70,
          decisions: 70, determination: 74, flair: 70, leadership: 65,
          offTheBall: 70, positioning: 70, teamwork: 74, vision: 70,
          workRateAttacking: 70, workRateDefending: 70,
          acceleration: 70, agility: 70, balance: 70, jumpingReach: 70,
          naturalFitness: 74, pace: 70, stamina: 74, strength: 70,
          gkDiving: posList[j] === 'GK' ? 74 : 10, gkHandling: posList[j] === 'GK' ? 74 : 10,
          gkKicking: posList[j] === 'GK' ? 70 : 10, gkPositioning: posList[j] === 'GK' ? 74 : 10,
          gkReflexes: posList[j] === 'GK' ? 74 : 10, gkOneOnOnes: posList[j] === 'GK' ? 72 : 10,
          injuryProneness: 20, consistency: 72, bigMatchTemperament: 70,
          controversy: 20, ambition: 70, loyalty: 70,
        },
      });
    }
  }
  const calendar = new SeasonCalendar('2024/2025');
  const fixtures = RoundRobinGenerator.generateDoubleRoundRobin(
    'GB1', '2024/2025', clubs.map(c => c.id), calendar, { seed }
  );
  return new FootballWorld([comp], clubs, players, fixtures, {
    seed,
    initialDate: new Date(Date.UTC(2024, 7, 1)),
    initialSeason: '2024/2025',
    initializationProfile: 'autonomous',
  });
}

test('S11.1: LeagueTable cached standings invalidate on match, points adjustment, and rule updates', () => {
  const clubs: SimClub[] = [
    { id: 'A', name: 'Alpha', shortName: 'ALP', competitionId: 'L1', reputation: 70, balanceEur: 1e6, transferBudgetEur: 5e5, weeklyWageBudgetEur: 1e4 },
    { id: 'B', name: 'Beta', shortName: 'BET', competitionId: 'L1', reputation: 70, balanceEur: 1e6, transferBudgetEur: 5e5, weeklyWageBudgetEur: 1e4 },
  ];
  const table = new LeagueTable('L1', clubs);
  table.processMatch('A', 'B', 2, 0);
  assert.equal(table.getStandings()[0].clubId, 'A');
  assert.equal(table.getStandings()[0].points, 3);

  table.applyPointsAdjustment('A', -6);
  const afterDeduction = table.getStandings();
  assert.equal(afterDeduction[0].clubId, 'B');
  assert.equal(afterDeduction[1].clubId, 'A');
  assert.equal(afterDeduction[1].points, -3);

  table.updateRules({ pointsForWin: 2 });
  assert.equal(table.getRules().pointsForWin, 2);
});

test('S11.1: Indexed FootballWorld produces deterministic canonical output across daily ticks, reschedules, and save/load', async () => {
  const w1 = buildTestWorld(4242);
  const w2 = buildTestWorld(4242);

  // Reschedule first fixture on both worlds using rescheduleFixtureDate
  const f1 = w1.fixtures[0];
  const f2 = w2.fixtures[0];
  w1.rescheduleFixtureDate(f1, '2024-09-15');
  w2.rescheduleFixtureDate(f2, '2024-09-15');

  for (let d = 0; d < 60; d++) {
    await w1.advanceDay();
    await w2.advanceDay();
  }

  const normalize = (obj: unknown) =>
    JSON.parse(
      JSON.stringify(obj)
        .replace(/(prop|off|tx|tr|con|loan)_\d+_/g, '$1_TS_')
    );

  const s1 = w1.serializeWorld();
  const s2 = w2.serializeWorld();
  s1.savedAt = 'FIXED';
  s2.savedAt = 'FIXED';
  assert.deepEqual(normalize(s1), normalize(s2));

  // Save/load roundtrip preserves index consistency
  const adapter1 = new InMemoryStorageAdapter();
  const adapter2 = new InMemoryStorageAdapter();
  await w1.saveWorld(adapter1);
  await w2.saveWorld(adapter2);
  const restored1 = new FootballWorld([], [], [], [], { seed: 1 });
  const restored2 = new FootballWorld([], [], [], [], { seed: 1 });
  await restored1.loadWorld(adapter1);
  await restored2.loadWorld(adapter2);
  await restored1.advanceDay();
  await restored2.advanceDay();

  const s1After = restored1.serializeWorld();
  const s2After = restored2.serializeWorld();
  s1After.savedAt = 'FIXED';
  s2After.savedAt = 'FIXED';
  assert.deepEqual(normalize(s1After), normalize(s2After));
});
