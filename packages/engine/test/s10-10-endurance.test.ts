import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FootballWorld,
  RoundRobinGenerator,
  SeasonCalendar,
  PersonalityEngine,
  DynamicsEngine,
  MoraleEngine,
  PromiseEngine,
  LegacyAchievementsEngine,
} from '../dist/index.js';
import type { SimCompetition, SimClub, SimPlayer } from '../dist/index.js';

function buildEnduranceWorld(seed: number) {
  const comp: SimCompetition = {
    id: 'GB1', name: 'Premier League', code: 'PL', country: 'England',
    tier: 1, reputation: 90, format: 'LEAGUE', teamsCount: 8,
    relegationSlots: 2, promotionSlots: 0, continentalSlots: 3, active: true,
  };
  const clubs: SimClub[] = Array.from({ length: 8 }, (_, i) => ({
    id: `c_${i + 1}`,
    name: `Club ${i + 1}`,
    shortName: `C${i + 1}`,
    competitionId: 'GB1',
    reputation: 68 + (i % 5) * 4,
    balanceEur: 25_000_000,
    transferBudgetEur: 10_000_000,
    weeklyWageBudgetEur: 500_000,
  }));

  const players: SimPlayer[] = [];
  const positions = ['GK', 'GK', 'CB', 'CB', 'CB', 'LB', 'RB', 'CM', 'CM', 'CM', 'CAM', 'LW', 'RW', 'ST', 'ST', 'CB', 'CM', 'ST'] as const;
  for (const club of clubs) {
    for (let j = 0; j < positions.length; j++) {
      const id = `${club.id}_p_${j + 1}`;
      players.push({
        id,
        name: `${club.shortName} Player ${j + 1}`,
        primaryPosition: positions[j],
        overallRating: 70 + ((j + club.reputation) % 12),
        potentialRating: 84,
        condition: 100,
        morale: 70,
        clubId: club.id,
        age: 19 + (j % 12),
        dateOfBirth: `${2005 - (j % 12)}-05-15`,
        wageWeeklyEur: 8000,
        attributes: {
          ballControl: 70, crossing: 70, curve: 70, dribbling: 70, finishing: 70,
          freeKickAccuracy: 70, headingAccuracy: 70, longPassing: 70, longShots: 70,
          marking: 70, penalties: 70, shortPassing: 70, shotPower: 70,
          slidingTackle: 70, standingTackle: 70, volleys: 70,
          aggression: 65, anticipation: 70, composure: 70, concentration: 70,
          decisions: 70, determination: 74, flair: 70, leadership: 55 + (j % 30),
          offTheBall: 70, positioning: 70, teamwork: 74, vision: 70,
          workRateAttacking: 70, workRateDefending: 70,
          acceleration: 70, agility: 70, balance: 70, jumpingReach: 70,
          naturalFitness: 74, pace: 70, stamina: 74, strength: 70,
          gkDiving: positions[j] === 'GK' ? 74 : 10,
          gkHandling: positions[j] === 'GK' ? 74 : 10,
          gkKicking: positions[j] === 'GK' ? 70 : 10,
          gkPositioning: positions[j] === 'GK' ? 74 : 10,
          gkReflexes: positions[j] === 'GK' ? 74 : 10,
          gkOneOnOnes: positions[j] === 'GK' ? 72 : 10,
          injuryProneness: 20, consistency: 72, bigMatchTemperament: 70,
          controversy: 20, ambition: 70, loyalty: 70,
        },
      });
    }
  }

  const startYear = 2024;
  const season = `${startYear}/${startYear + 1}`;
  const calendar = new SeasonCalendar(season);
  const fixtures = RoundRobinGenerator.generateDoubleRoundRobin(
    comp.id,
    season,
    clubs.map((c) => c.id),
    calendar,
    { seed }
  );

  const world = new FootballWorld([comp], clubs, players, fixtures, {
    seed,
    initialDate: new Date(Date.UTC(startYear, 7, 1)),
    initialSeason: `${startYear}/${startYear + 1}`,
    initializationProfile: 'autonomous',
  });

  world.getOrHydrateCareerState({
    managerName: `Endurance Mgr ${seed}`,
    managerNationality: 'England',
    tacticalPhilosophy: 'BALANCED',
    clubId: null,
  });

  return world;
}

async function runSeasons(seed: number, targetSeasons: number) {
  const t0 = Date.now();
  const world = buildEnduranceWorld(seed);

  for (let s = 0; s < targetSeasons; s++) {
    await world.advanceSeason();
  }

  const totalMatches = world.fixtures.filter((f) => f.status === 'COMPLETED').length;
  const elapsedMs = Date.now() - t0;
  // Verify Stage 10 invariants on final world state
  const morales = world.players.filter((p) => !p.isRetired).map((p) => p.morale ?? 70);
  const minMorale = Math.min(...morales);
  const maxMorale = Math.max(...morales);
  const avgMorale = Math.round((morales.reduce((a, b) => a + b, 0) / morales.length) * 10) / 10;

  assert.ok(minMorale >= 0 && maxMorale <= 100, 'Morale within 0..100');
  assert.ok(avgMorale >= 45 && avgMorale <= 85, `Plausible avg morale: ${avgMorale}`);
  assert.ok(world.players.every((p) => p.personality && p.personality.isSimulated === true));

  return { seed, seasonsCompleted: targetSeasons, totalMatches, elapsedMs, minMorale, maxMorale, avgMorale };
}

test('S10.10 Multi-Season Endurance Verification (Seeds 1337, 4242, 7777)', async (t) => {
  await t.test('Seed 1337 — 10 Seasons', async () => {
    const r = await runSeasons(1337, 10);
    console.log('[Endurance 1337]', r);
    assert.ok(r.totalMatches >= 500);
  });

  await t.test('Seed 4242 — 10 Seasons', async () => {
    const r = await runSeasons(4242, 10);
    console.log('[Endurance 4242]', r);
    assert.ok(r.totalMatches >= 500);
  });

  await t.test('Seed 7777 — 30 Seasons', async () => {
    const r = await runSeasons(7777, 30);
    console.log('[Endurance 7777]', r);
    assert.ok(r.totalMatches >= 1500);
  });
});
