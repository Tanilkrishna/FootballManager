import assert from 'node:assert/strict';
import test from 'node:test';
import { FootballWorld, InMemoryStorageAdapter } from '../dist/index.js';
import type { SimClub, SimCompetition, SimPlayer } from '../dist/index.js';

function makeComps(): SimCompetition[] {
  return [
    {
      id: 'L1', name: 'League 1', code: 'L1', country: 'England', tier: 1, reputation: 80,
      format: 'LEAGUE', teamsCount: 2, relegationSlots: 0, promotionSlots: 0, continentalSlots: 0, active: true,
      rules: { pointsForWin: 3, pointsForDraw: 1, pointsForLoss: 0, tieBreakers: ['GOAL_DIFFERENCE'], relegationSlots: 0, promotionSlots: 0 },
    },
  ];
}

function makeClubs(): SimClub[] {
  return [
    { id: 'c1', name: 'Club One', shortName: 'C1', competitionId: 'L1', reputation: 80, primaryColor: '#FFF', secondaryColor: '#000', balanceEur: 10_000_000, transferBudgetEur: 2_000_000, weeklyWageBudgetEur: 100_000 },
    { id: 'c2', name: 'Club Two', shortName: 'C2', competitionId: 'L1', reputation: 65, primaryColor: '#FFF', secondaryColor: '#000', balanceEur: 5_000_000, transferBudgetEur: 1_000_000, weeklyWageBudgetEur: 50_000 },
  ];
}

function makePlayers(clubs: SimClub[]): SimPlayer[] {
  const out: SimPlayer[] = [];
  for (const c of clubs) {
    for (let i = 0; i < 12; i++) {
      out.push({
        id: `${c.id}_p${i}`, clubId: c.id, name: `${c.id} P${i}`, primaryPosition: i === 0 ? 'GK' : 'CM',
        overallRating: 65, potentialRating: 70, condition: 100, attributes: {} as any,
        wageWeeklyEur: 1000, marketValueEur: 100_000, nationality: 'England',
      });
    }
  }
  return out;
}

test('S3-1: Minimal profile preserves lightweight init while autonomous profile initializes all clubs without human manager', () => {
  const comps = makeComps();
  const clubs = makeClubs();
  const players = makePlayers(clubs);

  const minWorld = new FootballWorld(comps, clubs, players, [], { seed: 101, initializationProfile: 'minimal' });
  assert.equal(minWorld.clubOrgState, null);

  const autoWorld = new FootballWorld(comps, clubs, players, [], { seed: 101, initializationProfile: 'autonomous' });
  assert.ok(autoWorld.clubOrgState);
  assert.equal(Object.keys(autoWorld.clubOrgState.infrastructureByClub).length, 2);
  assert.equal(Object.keys(autoWorld.clubOrgState.staffByClub).length, 2);
  assert.equal(Object.keys(autoWorld.clubOrgState.trainingByClub).length, 2);
  assert.equal(Object.keys(autoWorld.clubOrgState.academyByClub).length, 2);
  assert.equal(Object.keys(autoWorld.clubOrgState.stadiumOpsByClub).length, 2);
  assert.equal(Object.keys(autoWorld.clubOrgState.financialProfilesByClub).length, 2);
  assert.equal(autoWorld.careerState, null);
});

test('S3-2: Repeated initializeAllClubsOrgState is idempotent and preserves existing values', () => {
  const comps = makeComps();
  const clubs = makeClubs();
  const players = makePlayers(clubs);
  const world = new FootballWorld(comps, clubs, players, [], { seed: 202, initializationProfile: 'autonomous' });

  world.clubOrgState!.infrastructureByClub['c1'].trainingFacilities = 99;
  const staffCountBefore = world.clubOrgState!.staffByClub['c1'].length;

  world.initializeAllClubsOrgState();
  assert.equal(world.clubOrgState!.infrastructureByClub['c1'].trainingFacilities, 99);
  assert.equal(world.clubOrgState!.staffByClub['c1'].length, staffCountBefore);
});

test('S3-3: Autonomous world executes processClubOrgDailyTick and persists via save/reload', async () => {
  const comps = makeComps();
  const clubs = makeClubs();
  const players = makePlayers(clubs);
  const world = new FootballWorld(comps, clubs, players, [], { seed: 303, initializationProfile: 'autonomous' });

  // Advance 15 days across month boundary (Aug -> Sep 1) to trigger monthly revenue/maintenance + weekly staff payroll
  for (let i = 0; i < 20; i++) {
    await world.advanceDay();
  }

  assert.ok(world.clubOrgState!.idempotency.processedStaffPayrollWeeks.length > 0);
  assert.ok(world.clubOrgState!.academyByClub['c1'].intakeSeasons.includes('2024/2025'));

  const adapter = new InMemoryStorageAdapter();
  await world.saveWorld(adapter);
  const reloaded = new FootballWorld([], [], [], [], { seed: 303 });
  await reloaded.loadWorld(adapter);
  assert.equal(Object.keys(reloaded.clubOrgState!.infrastructureByClub).length, 2);
  assert.ok(reloaded.clubOrgState!.idempotency.processedStaffPayrollWeeks.length > 0);
});

test('S3-4: Fallback matchday player synthesis is tracked via fallbackMatchesCount and fallbackPlayersSynthesized', async () => {
  const comps = makeComps();
  const clubs = makeClubs();
  // Give c1 only 5 players -> triggers synthetic fallback
  const players = makePlayers([clubs[1]]).concat(
    Array.from({ length: 5 }, (_, i) => ({
      id: `c1_p${i}`, clubId: 'c1', name: `C1 P${i}`, primaryPosition: (i === 0 ? 'GK' : 'CM') as any,
      overallRating: 65, potentialRating: 70, condition: 100, attributes: {} as any,
      wageWeeklyEur: 1000, marketValueEur: 100_000, nationality: 'England',
    }))
  );
  const fixtures = [
    { id: 'f_fb', competitionId: 'L1', season: '2024/2025', round: 1, homeClubId: 'c1', awayClubId: 'c2', scheduledDate: '2024-08-17', status: 'SCHEDULED' as const },
  ];
  const world = new FootballWorld(comps, clubs, players, fixtures, { seed: 404, initializationProfile: 'minimal', allowSyntheticMatchdayFallback: true });
  await world.advanceDay();
  assert.equal(world.fallbackMatchesCount, 1);
  assert.equal(world.fallbackPlayersSynthesized, 11);
});
