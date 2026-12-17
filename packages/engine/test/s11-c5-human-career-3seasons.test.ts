import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FootballWorld,
  RoundRobinGenerator,
  SeasonCalendar,
  InMemoryStorageAdapter,
} from '../dist/index.js';
import type { SimCompetition, SimClub, SimPlayer } from '../dist/index.js';

function createHumanCareerWorld(seed: number): FootballWorld {
  const comp: SimCompetition = {
    id: 'GB1', name: 'Premier League', code: 'PL', country: 'England',
    tier: 1, reputation: 90, format: 'LEAGUE', teamsCount: 8,
    relegationSlots: 2, promotionSlots: 0, continentalSlots: 3, active: true,
  };
  const clubs: SimClub[] = Array.from({ length: 8 }, (_, i) => ({
    id: `c_${i + 1}`, name: `Club ${i + 1}`, shortName: `C${i + 1}`,
    competitionId: 'GB1', reputation: 70 + i * 2,
    balanceEur: 30_000_000, transferBudgetEur: 12_000_000, weeklyWageBudgetEur: 600_000,
  }));
  const posList = ['GK', 'GK', 'CB', 'CB', 'CB', 'LB', 'RB', 'CM', 'CM', 'CM', 'CAM', 'LW', 'RW', 'ST', 'ST', 'CB', 'CM', 'ST', 'LB', 'RB'] as const;
  const players: SimPlayer[] = [];
  for (const club of clubs) {
    for (let j = 0; j < posList.length; j++) {
      players.push({
        id: `${club.id}_p_${j + 1}`,
        name: `${club.shortName} P${j + 1}`,
        primaryPosition: posList[j],
        overallRating: 72 + (j % 10),
        potentialRating: 82,
        condition: 100,
        morale: 72,
        clubId: club.id,
        age: 20 + (j % 12),
        dateOfBirth: `${2004 - (j % 12)}-04-10`,
        wageWeeklyEur: 9000,
        attributes: {
          ballControl: 72, crossing: 70, curve: 70, dribbling: 72, finishing: 72,
          freeKickAccuracy: 70, headingAccuracy: 70, longPassing: 70, longShots: 70,
          marking: 70, penalties: 70, shortPassing: 72, shotPower: 72,
          slidingTackle: 70, standingTackle: 70, volleys: 70,
          aggression: 65, anticipation: 70, composure: 72, concentration: 70,
          decisions: 72, determination: 75, flair: 70, leadership: 68,
          offTheBall: 72, positioning: 70, teamwork: 74, vision: 72,
          workRateAttacking: 70, workRateDefending: 70,
          acceleration: 72, agility: 72, balance: 70, jumpingReach: 70,
          naturalFitness: 75, pace: 72, stamina: 75, strength: 70,
          gkDiving: posList[j] === 'GK' ? 75 : 10, gkHandling: posList[j] === 'GK' ? 75 : 10,
          gkKicking: posList[j] === 'GK' ? 70 : 10, gkPositioning: posList[j] === 'GK' ? 75 : 10,
          gkReflexes: posList[j] === 'GK' ? 75 : 10, gkOneOnOnes: posList[j] === 'GK' ? 73 : 10,
          injuryProneness: 18, consistency: 74, bigMatchTemperament: 70,
          controversy: 20, ambition: 70, loyalty: 72,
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
    managerName: 'Human Career Mgr',
    managerNationality: 'England',
    tacticalPhilosophy: 'BALANCED',
    clubId: 'c_1',
  });
  return world;
}

test('S11.C5: Genuine 3-season day-by-day human-controlled career (no advanceSeason shortcut)', async () => {
  const world = createHumanCareerWorld(7777);
  const adapter = new InMemoryStorageAdapter();

  // Configure human lineup explicitly
  const c1Squad = world.players.filter((p) => p.clubId === 'c_1');
  world.setHumanLineup('c_1', {
    clubId: 'c_1',
    clubName: 'Club 1',
    tactics: {
      formation: '4-3-3',
      mentality: 'BALANCED',
      tempo: 'NORMAL',
      passingStyle: 'MIXED',
      pressingIntensity: 'BALANCED',
      defensiveLine: 'MEDIUM',
      width: 'NORMAL',
    },
    starters: c1Squad.slice(0, 11),
    substitutes: c1Squad.slice(11, 18),
  });

  // Progress naturally day-by-day across 3 full seasons (2024/2025 -> 2027/2028)
  const seasonsSeen = new Set<string>([world.currentSeason]);
  let totalDays = 0;
  let midCareerReloaded = false;

  while (seasonsSeen.size < 4 && totalDays < 1200) {
    await world.advanceDay({ humanMatchPolicy: 'SIMULATE_ALL' });
    totalDays += 1;
    seasonsSeen.add(world.currentSeason);

    // Mid-career save/reload checkpoint after Season 2 starts
    if (!midCareerReloaded && world.currentSeason === '2025/2026') {
      await world.saveWorld(adapter);
      const reloaded = new FootballWorld([], [], [], [], { seed: 1 });
      await reloaded.loadWorld(adapter);
      assert.equal(reloaded.currentSeason, '2025/2026');
      assert.equal(reloaded.isHumanControlled('c_1'), true);
      midCareerReloaded = true;
    }
  }

  assert.equal(seasonsSeen.size, 4, `Expected 3 complete seasons (4 season labels), saw: ${Array.from(seasonsSeen).join(', ')}`);
  assert.equal(midCareerReloaded, true);

  const state = world.serializeWorld();
  const totalManaged = state.careerState!.careerHistory.reduce((s, h) => s + h.matchesManaged, 0);
  assert.ok(state.careerState!.careerHistory.length >= 1, 'Expected active careerHistory');
  assert.ok(totalManaged >= 14, `Expected >= 14 matches managed, got ${totalManaged}`);
  assert.ok(state.completedSeasonTransitions.length >= 3, 'Expected >= 3 completed season transitions');
  assert.equal(state.careerState!.humanManager.experienceYears >= 3, true);

  const econ = world.computeWorldEconomySnapshot();
  assert.equal(econ.ledgerIntegrityErrors, 0);
  assert.equal(world.blockedFixtures.length, 0);
});
