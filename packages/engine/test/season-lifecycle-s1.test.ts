import assert from 'node:assert/strict';
import test from 'node:test';
import {
  FootballWorld,
  InMemoryStorageAdapter,
  RoundRobinGenerator,
  SeasonCalendar,
} from '../dist/index.js';
import type { SimClub, SimCompetition, SimPlayer } from '../dist/index.js';

function makeClub(id: string, competitionId: string, rep = 75): SimClub {
  return {
    id,
    name: `Club ${id}`,
    shortName: id.toUpperCase(),
    competitionId,
    reputation: rep,
    primaryColor: '#FFFFFF',
    secondaryColor: '#000000',
  };
}

function makeComps(): SimCompetition[] {
  return [
    {
      id: 'T1',
      name: 'Tier 1',
      code: 'T1',
      country: 'Testland',
      tier: 1,
      reputation: 90,
      format: 'LEAGUE',
      teamsCount: 4,
      relegationSlots: 1,
      promotionSlots: 0,
      continentalSlots: 0,
      active: true,
      rules: {
        pointsForWin: 3,
        pointsForDraw: 1,
        pointsForLoss: 0,
        tieBreakers: ['GOAL_DIFFERENCE', 'GOALS_SCORED'],
        relegationSlots: 1,
        promotionSlots: 0,
      },
    },
    {
      id: 'T2',
      name: 'Tier 2',
      code: 'T2',
      country: 'Testland',
      tier: 2,
      reputation: 70,
      format: 'LEAGUE',
      teamsCount: 4,
      relegationSlots: 0,
      promotionSlots: 1,
      continentalSlots: 0,
      active: true,
      rules: {
        pointsForWin: 3,
        pointsForDraw: 1,
        pointsForLoss: 0,
        tieBreakers: ['GOAL_DIFFERENCE', 'GOALS_SCORED'],
        relegationSlots: 0,
        promotionSlots: 1,
      },
    },
  ];
}

function makePlayers(clubs: SimClub[]): SimPlayer[] {
  const players: SimPlayer[] = [];
  for (const c of clubs) {
    for (let i = 0; i < 14; i++) {
      players.push({
        id: `${c.id}_p${i}`,
        clubId: c.id,
        name: `Player ${c.id} ${i}`,
        primaryPosition: i === 0 ? 'GK' : 'CM',
        overallRating: 70,
        potentialRating: 75,
        condition: 100,
        attributes: {} as any,
        wageWeeklyEur: 1000,
        marketValueEur: 100000,
        nationality: 'England',
      });
    }
  }
  return players;
}

function createTestWorld(seed = 1337) {
  const comps = makeComps();
  const clubs = [
    makeClub('a1', 'T1', 85),
    makeClub('a2', 'T1', 80),
    makeClub('a3', 'T1', 75),
    makeClub('a4', 'T1', 70),
    makeClub('b1', 'T2', 68),
    makeClub('b2', 'T2', 65),
    makeClub('b3', 'T2', 62),
    makeClub('b4', 'T2', 60),
  ];
  const players = makePlayers(clubs);
  const cal = new SeasonCalendar();
  const f1 = RoundRobinGenerator.generateDoubleRoundRobin('T1', '2024/2025', ['a1', 'a2', 'a3', 'a4'], cal, { seed });
  const f2 = RoundRobinGenerator.generateDoubleRoundRobin('T2', '2024/2025', ['b1', 'b2', 'b3', 'b4'], cal, { seed });
  return new FootballWorld(comps, clubs, players, [...f1, ...f2], { seed });
}

test('S1-1: Daily advancement across July 1 triggers transitionSeason, promotion/relegation, and Season 2 fixtures', async () => {
  const world = createTestWorld(101);
  let days = 0;
  while (world.currentSeason === '2024/2025' && days < 400) {
    await world.advanceDay();
    days++;
  }
  assert.equal(world.currentSeason, '2025/2026');
  const s1Fixtures = world.fixtures.filter(f => f.season === '2024/2025');
  const s2Fixtures = world.fixtures.filter(f => f.season === '2025/2026');
  assert.equal(s1Fixtures.length, 24);
  assert.ok(s1Fixtures.every(f => f.status === 'COMPLETED'));
  assert.equal(s2Fixtures.length, 24);
  assert.ok(s2Fixtures.every(f => f.status === 'SCHEDULED'));

  // Unique fixture IDs across seasons
  const allIds = new Set(world.fixtures.map(f => f.id));
  assert.equal(allIds.size, world.fixtures.length);

  // Promotion/relegation occurred
  assert.equal(world.completedTransitions.length, 1);
});

test('S1-2: Duplicate transition prevention across repeated calls and save/reload at boundary', async () => {
  const world = createTestWorld(202);
  while (world.currentSeason === '2024/2025') {
    await world.advanceDay();
  }
  const countAfterFirst = world.fixtures.length;
  const dup = world.transitionSeason('2024/2025', '2025/2026');
  assert.equal(dup.alreadyTransitioned, true);
  assert.equal(world.fixtures.length, countAfterFirst);
  assert.equal(world.completedTransitions.length, 1);

  // Save and reload after boundary -> advancing more days does not duplicate
  const adapter = new InMemoryStorageAdapter();
  await world.saveWorld(adapter);
  const reloaded = new FootballWorld([], [], [], [], { seed: 202 });
  await reloaded.loadWorld(adapter);
  await reloaded.advanceDay();
  assert.equal(reloaded.fixtures.length, countAfterFirst);
  assert.equal(reloaded.completedTransitions.length, 1);
});

test('S1-3: Legacy save compatibility without completedSeasonTransitions does not duplicate rollover', async () => {
  const world = createTestWorld(303);
  while (world.currentSeason === '2024/2025') {
    await world.advanceDay();
  }
  const state = world.serializeWorld();
  delete state.completedSeasonTransitions; // simulate legacy save

  const adapter = new InMemoryStorageAdapter();
  await adapter.save(state);
  const reloaded = new FootballWorld([], [], [], [], { seed: 303 });
  await reloaded.loadWorld(adapter);
  const res = reloaded.transitionSeason('2024/2025', '2025/2026');
  assert.equal(res.alreadyTransitioned, true);
  assert.equal(reloaded.completedTransitions.length, 1);
});

test('S1-4: Atomic failure recovery rolls back partial mutations on error and allows clean retry', () => {
  const world = createTestWorld(404);
  const origGenerate = RoundRobinGenerator.generateDoubleRoundRobin;
  let shouldThrow = true;
  (RoundRobinGenerator as any).generateDoubleRoundRobin = (...args: any[]) => {
    if (shouldThrow) throw new Error('Simulated fixture generation failure');
    return origGenerate.apply(RoundRobinGenerator, args as any);
  };

  try {
    assert.throws(() => world.transitionSeason('2024/2025', '2025/2026'), /Simulated fixture generation failure/);
    assert.equal(world.completedTransitions.length, 0);
    assert.equal(world.fixtures.filter(f => f.season === '2025/2026').length, 0);

    shouldThrow = false;
    const ok = world.transitionSeason('2024/2025', '2025/2026');
    assert.equal(ok.transitions.length, 1);
    assert.equal(world.fixtures.filter(f => f.season === '2025/2026').length, 24);
  } finally {
    (RoundRobinGenerator as any).generateDoubleRoundRobin = origGenerate;
  }
});

test('S1-5: Unfinished human-controlled fixture blocks transitionSeason cleanly', () => {
  const world = createTestWorld(505);
  world.setHumanControlled('a1', true);
  const res = world.transitionSeason('2024/2025', '2025/2026');
  assert.equal(res.skippedReason, 'UNFINISHED_HUMAN_FIXTURES');
  assert.equal(world.completedTransitions.length, 0);
});

test('S1-6: advanceSeason() compatibility uses canonical advanceDay() lifecycle', async () => {
  const world = createTestWorld(606);
  const res = await world.advanceSeason();
  assert.equal(res.season, '2024/2025');
  assert.equal(world.currentSeason, '2025/2026');
  assert.equal(res.transitions.length, 1);
  assert.equal(world.fixtures.filter(f => f.season === '2025/2026').length, 24);
});

test('S1-7: Deterministic replay across actual July 1 season boundary produces identical Season 2 state', async () => {
  const w1 = createTestWorld(707);
  const w2 = createTestWorld(707);
  while (w1.currentSeason === '2024/2025') {
    await w1.advanceDay();
    await w2.advanceDay();
  }
  assert.equal(w1.currentSeason, '2025/2026');
  assert.equal(w2.currentSeason, '2025/2026');
  assert.deepEqual(
    w1.fixtures.filter(f => f.season === '2025/2026'),
    w2.fixtures.filter(f => f.season === '2025/2026')
  );
  assert.deepEqual(w1.completedTransitions, w2.completedTransitions);
});
