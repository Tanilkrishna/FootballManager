import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FootballWorld,
  RoundRobinGenerator,
  SeasonCalendar,
  InMemoryStorageAdapter,
} from '../dist/index.js';
import type { SimCompetition, SimClub, SimPlayer } from '../dist/index.js';

function createBenchmarkWorld(seed: number) {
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
  const calendar = new SeasonCalendar('2024/2025');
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

test('S10.C9 Performance & Memory Benchmark (20-club league, 1 full season + serialize/load)', async () => {
  const world = createBenchmarkWorld(1337);

  const tDaily0 = performance.now();
  for (let i = 0; i < 30; i++) {
    await world.advanceDay({ simulateHumanMatches: true });
  }
  const daily30Ms = Math.round((performance.now() - tDaily0) * 100) / 100;

  const tSeason0 = performance.now();
  await world.advanceSeason();
  const seasonRolloverMs = Math.round((performance.now() - tSeason0) * 100) / 100;

  const adapter = new InMemoryStorageAdapter();
  const tSer0 = performance.now();
  const serialized = world.serializeWorld();
  const jsonStr = JSON.stringify(serialized);
  const serializeMs = Math.round((performance.now() - tSer0) * 100) / 100;
  await adapter.save(serialized);

  const tLoad0 = performance.now();
  const restored = new FootballWorld([], [], [], [], { seed: 1 });
  await restored.loadWorld(adapter);
  const loadMs = Math.round((performance.now() - tLoad0) * 100) / 100;

  const heapMb = Math.round((process.memoryUsage().heapUsed / (1024 * 1024)) * 10) / 10;
  const saveSizeKb = Math.round((Buffer.byteLength(jsonStr, 'utf8') / 1024) * 10) / 10;

  console.log('[S10.C9 Perf]', {
    daily30Ms,
    seasonRolloverMs,
    serializeMs,
    loadMs,
    saveSizeKb,
    heapMb,
    playersCount: world.players.length,
    completedMatches: world.fixtures.filter((f) => f.status === 'COMPLETED').length,
  });

  assert.ok(serializeMs < 2000);
  assert.ok(loadMs < 2000);
});
