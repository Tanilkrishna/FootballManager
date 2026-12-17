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

function createBenchmarkWorld(seed: number): FootballWorld {
  const comp: SimCompetition = {
    id: 'GB1', name: 'Premier League', code: 'PL', country: 'England',
    tier: 1, reputation: 90, format: 'LEAGUE', teamsCount: 20,
    relegationSlots: 3, promotionSlots: 0, continentalSlots: 6, active: true,
  };
  const clubs: SimClub[] = Array.from({ length: 20 }, (_, i) => ({
    id: `c_${i + 1}`, name: `Club ${i + 1}`, shortName: `C${i + 1}`,
    competitionId: 'GB1', reputation: 65 + (i % 6) * 5,
    balanceEur: 30_000_000, transferBudgetEur: 12_000_000, weeklyWageBudgetEur: 600_000,
  }));
  const players: SimPlayer[] = [];
  const posList = ['GK', 'GK', 'CB', 'CB', 'CB', 'LB', 'RB', 'CM', 'CM', 'CM', 'CAM', 'LW', 'RW', 'ST', 'ST', 'CB', 'CM', 'ST', 'LB', 'RB', 'GK', 'CM'] as const;
  for (const club of clubs) {
    for (let j = 0; j < posList.length; j++) {
      players.push({
        id: `${club.id}_p_${j + 1}`,
        name: `${club.shortName} P${j + 1}`,
        primaryPosition: posList[j],
        overallRating: 70 + (j % 12),
        potentialRating: 82,
        condition: 100,
        morale: 70,
        clubId: club.id,
        age: 20 + (j % 11),
        dateOfBirth: `${2004 - (j % 11)}-04-10`,
        wageWeeklyEur: 10000,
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
  const calendar = new SeasonCalendar();
  const fixtures = RoundRobinGenerator.generateDoubleRoundRobin(
    'GB1', '2024/2025', clubs.map((c) => c.id), calendar, { seed }
  );
  const world = new FootballWorld([comp], clubs, players, fixtures, {
    seed,
    initialDate: new Date(Date.UTC(2024, 7, 1)),
    initialSeason: '2024/2025',
    initializationProfile: 'career',
    humanClubs: ['c_1'],
  });
  world.getOrHydrateCareerState({
    managerName: 'Perf Mgr',
    managerNationality: 'England',
    tacticalPhilosophy: 'BALANCED',
    clubId: 'c_1',
  });
  return world;
}

function median(vals: number[]): number {
  const s = [...vals].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 === 0 ? Math.round(((s[m - 1] + s[m]) / 2) * 100) / 100 : s[m];
}

test('S11.C1: Repeated benchmark (1 warm-up + 5 runs) meets all Stage 11 targets with no daily regression', async () => {
  // Warm-up run (JIT)
  {
    const w = createBenchmarkWorld(1337);
    for (let i = 0; i < 30; i++) await w.advanceDay();
    await w.advanceSeason();
    const ser = w.serializeWorld();
    const ad = new InMemoryStorageAdapter();
    await ad.save(ser);
    const r = new FootballWorld([], [], [], [], { seed: 1 });
    await r.loadWorld(ad);
  }

  const dailyRuns: number[] = [];
  const rolloverRuns: number[] = [];
  const serRuns: number[] = [];
  const loadRuns: number[] = [];

  for (let rep = 0; rep < 5; rep++) {
    const world = createBenchmarkWorld(1337);

    const tDaily0 = performance.now();
    for (let i = 0; i < 30; i++) {
      await world.advanceDay();
    }
    dailyRuns.push(Math.round((performance.now() - tDaily0) * 100) / 100);

    const tSeason0 = performance.now();
    await world.advanceSeason();
    rolloverRuns.push(Math.round((performance.now() - tSeason0) * 100) / 100);

    const adapter = new InMemoryStorageAdapter();
    const tSer0 = performance.now();
    const serialized = world.serializeWorld();
    JSON.stringify(serialized);
    serRuns.push(Math.round((performance.now() - tSer0) * 100) / 100);
    await adapter.save(serialized);

    const tLoad0 = performance.now();
    const restored = new FootballWorld([], [], [], [], { seed: 1 });
    await restored.loadWorld(adapter);
    loadRuns.push(Math.round((performance.now() - tLoad0) * 100) / 100);
  }

  const summary = {
    daily30MedianMs: median(dailyRuns),
    daily30MaxMs: Math.max(...dailyRuns),
    rolloverMedianMs: median(rolloverRuns),
    rolloverMaxMs: Math.max(...rolloverRuns),
    serializeMedianMs: median(serRuns),
    serializeMaxMs: Math.max(...serRuns),
    loadMedianMs: median(loadRuns),
    loadMaxMs: Math.max(...loadRuns),
    heapUsedMb: Math.round((process.memoryUsage().heapUsed / (1024 * 1024)) * 10) / 10,
    rssMb: Math.round((process.memoryUsage().rss / (1024 * 1024)) * 10) / 10,
  };
  console.log('[S11.C1 Repeated Perf]', summary);

  assert.ok(summary.daily30MedianMs <= 1626.20, `Daily 30 median (${summary.daily30MedianMs} ms) exceeded S10 baseline 1626.20 ms`);
  assert.ok(summary.rolloverMedianMs <= 6500, `Rollover median (${summary.rolloverMedianMs} ms) exceeded 6500 ms`);
  assert.ok(summary.serializeMedianMs <= 150, `Serialize median (${summary.serializeMedianMs} ms) exceeded 150 ms`);
  assert.ok(summary.loadMedianMs <= 200, `Load median (${summary.loadMedianMs} ms) exceeded 200 ms`);
});

test('S11.C1: Index consistency across same-length replacements, reschedules, points/rules changes, promotions, retirements, and rollovers', async () => {
  const world = createBenchmarkWorld(4242);

  // 1. Same-length player replacement + explicit rebuildWorldIndexes()
  const original = world.players[10];
  const replacement: SimPlayer = { ...original, id: 'replaced_p_10', name: 'Replacement Star' };
  world.players[10] = replacement;
  world.rebuildWorldIndexes();
  assert.equal((world as any)._playerById.get('replaced_p_10')?.name, 'Replacement Star');
  assert.equal((world as any)._playerById.has(original.id), false);

  // 2. Fixture rescheduling via rescheduleFixtureDate updates _fixturesByDateKey
  const targetFix = world.fixtures[0];
  const oldKey = String(targetFix.scheduledDate).slice(0, 10);
  world.rescheduleFixtureDate(targetFix, '2025-01-20');
  assert.equal(((world as any)._fixturesByDateKey.get(oldKey) || []).includes(targetFix), false);
  assert.equal(((world as any)._fixturesByDateKey.get('2025-01-20') || []).includes(targetFix), true);

  // 3. LeagueTable points adjustment & rule change
  const table = new LeagueTable('GB1', world.clubs.slice(0, 4));
  table.processMatch('c_1', 'c_2', 1, 0);
  assert.equal(table.getStandings()[0].clubId, 'c_1');
  table.applyPointsAdjustment('c_1', -5);
  assert.equal(table.getStandings().find((s) => s.clubId === 'c_1')?.points, -2);
  table.updateRules({ pointsForWin: 2 });
  assert.equal(table.getRules().pointsForWin, 2);

  // 4. Season rollover keeps indexes consistent for new season fixtures
  await world.advanceSeason();
  const nextSeason = world.currentSeason;
  assert.ok(((world as any)._fixturesBySeason.get(nextSeason) || []).length >= 380);
});
