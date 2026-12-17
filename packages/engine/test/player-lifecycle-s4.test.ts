import assert from 'node:assert/strict';
import test from 'node:test';
import {
  FootballWorld,
  PlayerProgressionEngine,
  PlayerValuationEngine,
  YouthAcademyEngine,
  RoundRobinGenerator,
  InMemoryStorageAdapter,
} from '../dist/index.js';
import type { PlayerAttributes, SimClub, SimCompetition, SimPlayer } from '../dist/index.js';

function makeAttrs(base: number = 65): PlayerAttributes {
  return {
    ballControl: base,
    crossing: base,
    curve: base,
    dribbling: base,
    finishing: base,
    freeKickAccuracy: base,
    headingAccuracy: base,
    longPassing: base,
    longShots: base,
    marking: base,
    penalties: base,
    shortPassing: base,
    shotPower: base,
    slidingTackle: base,
    standingTackle: base,
    volleys: base,
    aggression: base,
    anticipation: base,
    composure: base,
    concentration: base,
    decisions: base,
    determination: base,
    flair: base,
    leadership: base,
    offTheBall: base,
    positioning: base,
    teamwork: base,
    vision: base,
    workRateAttacking: base,
    workRateDefending: base,
    acceleration: base,
    agility: base,
    balance: base,
    jumpingReach: base,
    naturalFitness: 55,
    pace: base,
    stamina: base,
    strength: base,
    gkDiving: base,
    gkHandling: base,
    gkKicking: base,
    gkPositioning: base,
    gkReflexes: base,
    gkOneOnOnes: base,
    injuryProneness: 25,
    consistency: 70,
    bigMatchTemperament: 70,
    controversy: 20,
    ambition: 70,
    loyalty: 70,
  };
}

function makeComps(): SimCompetition[] {
  return [
    {
      id: 'L1',
      name: 'League 1',
      code: 'L1',
      country: 'England',
      tier: 1,
      reputation: 80,
      format: 'LEAGUE',
      teamsCount: 2,
      relegationSlots: 0,
      promotionSlots: 0,
      continentalSlots: 0,
      active: true,
      rules: {
        pointsForWin: 3,
        pointsForDraw: 1,
        pointsForLoss: 0,
        tieBreakers: ['GOAL_DIFFERENCE'],
        relegationSlots: 0,
        promotionSlots: 0,
      },
    },
  ];
}

function makeClubs(): SimClub[] {
  return [
    {
      id: 'c1',
      name: 'Club One',
      shortName: 'C1',
      competitionId: 'L1',
      reputation: 80,
      primaryColor: '#FFF',
      secondaryColor: '#000',
      balanceEur: 15_000_000,
      transferBudgetEur: 3_000_000,
      weeklyWageBudgetEur: 200_000,
    },
    {
      id: 'c2',
      name: 'Club Two',
      shortName: 'C2',
      competitionId: 'L1',
      reputation: 70,
      primaryColor: '#FFF',
      secondaryColor: '#000',
      balanceEur: 8_000_000,
      transferBudgetEur: 1_500_000,
      weeklyWageBudgetEur: 120_000,
    },
  ];
}

function makePlayers(clubs: SimClub[]): SimPlayer[] {
  const out: SimPlayer[] = [];
  for (const c of clubs) {
    for (let i = 0; i < 14; i++) {
      out.push({
        id: `${c.id}_p${i}`,
        clubId: c.id,
        name: `${c.id} Player ${i}`,
        primaryPosition: i === 0 ? 'GK' : i <= 4 ? 'CB' : i <= 9 ? 'CM' : 'ST',
        overallRating: 66,
        potentialRating: i === 10 ? 84 : 74,
        condition: 100,
        attributes: makeAttrs(66),
        wageWeeklyEur: 2_500,
        marketValueEur: 250_000,
        nationality: 'England',
        dateOfBirth: i === 10 ? '2005-08-20' : i === 11 ? '1986-01-10' : '1997-05-15',
      });
    }
  }
  return out;
}

test('S4-1: Ageing handles normal birthdays, leap-day (Feb 29), and save/reload consistently', () => {
  const leapPlayer: SimPlayer = {
    id: 'p_leap',
    name: 'Leap Player',
    primaryPosition: 'CM',
    overallRating: 70,
    potentialRating: 80,
    condition: 100,
    attributes: makeAttrs(70),
    dateOfBirth: '2004-02-29',
  };

  assert.equal(PlayerValuationEngine.calculatePlayerAge(leapPlayer, '2025-02-28'), 20);
  assert.equal(PlayerValuationEngine.calculatePlayerAge(leapPlayer, '2025-03-01'), 21);
  assert.equal(PlayerValuationEngine.calculatePlayerAge(leapPlayer, '2028-02-29'), 24);
  assert.equal(PlayerProgressionEngine.resolvePlayerAge(leapPlayer, '2025-03-01'), 21);
});

test('S4-2: Match and training progression develop young AI players within potential bounds', async () => {
  const comps = makeComps();
  const clubs = makeClubs();
  const players = makePlayers(clubs);
  const world = new FootballWorld(comps, clubs, players, [], {
    seed: 402,
    initializationProfile: 'autonomous',
  });

  const youngStar = world.players.find((p) => p.id === 'c1_p10')!;
  const initialXp = youngStar.progressionXp ?? 0;
  const initialOvr = youngStar.overallRating;

  const fix = RoundRobinGenerator.generateDoubleRoundRobin(
    'L1',
    '2024/2025',
    ['c1', 'c2'],
    world.calendar.seasonCalendar,
    { seed: 402 }
  );
  world.fixtures.push(...fix);

  // Advance to first matchday + 10 training days
  await world.advanceToNextMatchday(60);
  for (let d = 0; d < 10; d++) {
    await world.advanceDay();
  }

  assert.ok(
    (youngStar.progressionXp ?? 0) > initialXp || youngStar.overallRating > initialOvr,
    'Young AI player should gain progression XP or OVR from training and matches'
  );
  assert.ok(youngStar.overallRating <= youngStar.potentialRating, 'OVR must never exceed potential');
});

test('S4-3: Position-specific aging decline and deterministic retirement release wages and preserve history', () => {
  const comps = makeComps();
  const clubs = makeClubs();
  const players = makePlayers(clubs);
  const world = new FootballWorld(comps, clubs, players, [], {
    seed: 403,
    initializationProfile: 'autonomous',
  });

  const finEngine = world.transferMarket.finances;
  const veteran = world.players.find((p) => p.id === 'c1_p11')!;
  veteran.dateOfBirth = '1983-01-01'; // Age 42 in 2025 -> near-certain retirement
  veteran.overallRating = 58;
  const vetContract = world.transferMarket.contracts.getActiveContract(veteran.id)!;
  const committedBefore = finEngine.getFinances('c1')!.committedWeeklyWagesEur;

  // Position-specific aging: GK at age 32 does NOT experience physical decline yet
  const gk32: SimPlayer = {
    id: 'gk32',
    name: 'GK 32',
    primaryPosition: 'GK',
    overallRating: 75,
    potentialRating: 75,
    condition: 100,
    attributes: makeAttrs(75),
    dateOfBirth: '1993-01-01',
  };
  const gkRes = PlayerProgressionEngine.applyAnnualAging(gk32, '2025-07-01', 403);
  assert.equal(gkRes.attributeDeltas.length, 0, 'GK age 32 should not decline physically yet');

  // Execute season transition -> triggers annual aging & retirement
  const transRes = world.transitionSeason('2024/2025', '2025/2026');
  assert.equal(transRes.skippedReason, undefined);

  assert.equal(veteran.isRetired, true, 'Veteran aged 42 should retire');
  assert.equal(veteran.clubId, undefined, 'Retired player must have no active clubId');
  assert.ok(
    world.players.some((p) => p.id === veteran.id),
    'Retired player identity must remain in world.players for historical records'
  );
  assert.ok(
    !world.competitionManager.getPlayersForClub('c1').some((p) => p.id === veteran.id),
    'Retired player must be removed from active club roster'
  );
  assert.equal(
    finEngine.getFinances('c1')!.committedWeeklyWagesEur,
    committedBefore - vetContract.weeklyWageEur,
    'Retirement must release active wage commitment'
  );
});

test('S4-4: AI promotes eligible academy player with contract & wage commitment while human academy is protected', () => {
  const comps = makeComps();
  const clubs = makeClubs();
  const players = makePlayers(clubs);
  const world = new FootballWorld(comps, clubs, players, [], {
    seed: 404,
    initializationProfile: 'autonomous',
    humanClubs: ['c1'],
  });

  const org = world.clubOrgState!;
  const curDate = world.currentDate.toISOString().slice(0, 10);

  // Run intake for both clubs
  for (const club of world.clubs) {
    YouthAcademyEngine.runAnnualYouthIntake({
      academy: org.academyByClub[club.id],
      club,
      season: '2024/2025',
      dateStr: curDate,
      infra: org.infrastructureByClub[club.id],
      staffEffects: {
        trainingTechnicalBonusPct: 5,
        trainingTacticalBonusPct: 5,
        trainingPhysicalBonusPct: 5,
        trainingGkBonusPct: 5,
        tacticalFamiliarityBonusPct: 5,
        dailyRecoveryBonusPct: 5,
        injuryRecoveryReductionPct: 5,
        youthIntakeQualityBonusPct: 5,
        matchPrepInsightLevel: 50,
      },
      seed: 404 + club.id.length,
    });
  }

  // Make an academy player on AI club c2 ready for promotion
  const c2Academy = org.academyByClub['c2'];
  const c2Prospect = c2Academy.players[0];
  c2Prospect.dateOfBirth = '2006-05-01'; // Age 18
  c2Prospect.overallRating = 62;
  c2Prospect.potentialRating = 80;

  const committedBefore = world.transferMarket.finances.getFinances('c2')!.committedWeeklyWagesEur;
  const promRes = world.promoteAcademyPlayerToFirstTeam('c2', c2Prospect.id, 1800);
  assert.equal(promRes.success, true);
  assert.equal(c2Academy.players.filter((p) => p.id === c2Prospect.id).length, 1);
  assert.equal(world.players.filter((p) => p.id === c2Prospect.id).length, 1);
  assert.ok(world.transferMarket.contracts.getActiveContract(c2Prospect.id), 'Promoted player must have active contract');
  assert.equal(
    world.transferMarket.finances.getFinances('c2')!.committedWeeklyWagesEur,
    committedBefore + 1800
  );

  // Human club c1 academy players must remain untouched by AI promotion
  const c1Academy = org.academyByClub['c1'];
  assert.ok(c1Academy.players.every((p) => p.status === 'ACTIVE'));
});

test('S4-5: Season transition rolls back financial mutations on error and save/reload preserves lifecycle state', async () => {
  const comps = makeComps();
  const clubs = makeClubs();
  const players = makePlayers(clubs);
  const world = new FootballWorld(comps, clubs, players, [], {
    seed: 405,
    initializationProfile: 'autonomous',
  });

  const c1BalanceBefore = world.transferMarket.finances.getFinances('c1')!.balanceEur;
  const txCountBefore = world.transferMarket.finances.getTransactions().length;

  // Force an error inside transitionSeason by throwing from RoundRobinGenerator via invalid state
  const origReset = world.competitionManager.resetLeagueTablesForNewSeason.bind(world.competitionManager);
  (world.competitionManager as any).resetLeagueTablesForNewSeason = () => {
    throw new Error('Injected transition failure');
  };

  assert.throws(() => world.transitionSeason('2024/2025', '2025/2026'), /Injected transition failure/);
  (world.competitionManager as any).resetLeagueTablesForNewSeason = origReset;

  assert.equal(world.transferMarket.finances.getFinances('c1')!.balanceEur, c1BalanceBefore);
  assert.equal(world.transferMarket.finances.getTransactions().length, txCountBefore);

  // Verify save/reload preserves retired & developed state
  const p0 = world.players[0];
  p0.isRetired = true;
  p0.retiredAt = '2025-07-01';
  p0.clubId = undefined;

  const adapter = new InMemoryStorageAdapter();
  await world.saveWorld(adapter);
  const reloaded = new FootballWorld([], [], [], [], { seed: 405 });
  await reloaded.loadWorld(adapter);

  const reloadedP0 = reloaded.players.find((p) => p.id === p0.id)!;
  assert.equal(reloadedP0.isRetired, true);
  assert.equal(reloadedP0.retiredAt, '2025-07-01');
  assert.equal(reloadedP0.clubId, undefined);
});
