import assert from 'node:assert/strict';
import test from 'node:test';
import {
  FootballWorld,
  ContractEngine,
  FinancialEngine,
  InMemoryStorageAdapter,
} from '../dist/index.js';
import type { PlayerAttributes, SimClub, SimCompetition, SimPlayer } from '../dist/index.js';

function makeAttrs(base: number = 70): PlayerAttributes {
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
    naturalFitness: 70,
    pace: base,
    stamina: base,
    strength: base,
    gkDiving: base,
    gkHandling: base,
    gkKicking: base,
    gkPositioning: base,
    gkReflexes: base,
    gkOneOnOnes: base,
    injuryProneness: 20,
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
      reputation: 76,
      primaryColor: '#FFF',
      secondaryColor: '#000',
      balanceEur: 7_500_000,
      transferBudgetEur: 4_000_000,
      weeklyWageBudgetEur: 175_000,
    },
    {
      id: 'c2',
      name: 'Club Two',
      shortName: 'C2',
      competitionId: 'L1',
      reputation: 76,
      primaryColor: '#FFF',
      secondaryColor: '#000',
      balanceEur: 7_500_000,
      transferBudgetEur: 4_000_000,
      weeklyWageBudgetEur: 175_000,
    },
  ];
}

function makeSquad(clubId: string, count: number, rawWage: number = 50_000): SimPlayer[] {
  const out: SimPlayer[] = [];
  for (let i = 0; i < count; i++) {
    out.push({
      id: `${clubId}_p${i}`,
      clubId,
      name: `${clubId} P${i}`,
      primaryPosition: i === 0 ? 'GK' : i <= 5 ? 'CB' : i <= 10 ? 'CM' : 'ST',
      overallRating: 74,
      potentialRating: 78,
      condition: 100,
      attributes: makeAttrs(72),
      wageWeeklyEur: rawWage,
      marketValueEur: 1_000_000,
      nationality: 'England',
      dateOfBirth: '1997-05-10',
    });
  }
  return out;
}

test('S5B-1: Autonomous/career worlds calibrate baseline contracts and coherent working capital', () => {
  const comps = makeComps();
  const clubs = makeClubs();
  const players = [...makeSquad('c1', 16, 100_000), ...makeSquad('c2', 16, 100_000)];

  const world = new FootballWorld(comps, clubs, players, [], {
    seed: 551,
    initializationProfile: 'autonomous',
  });

  const c1Fin = world.transferMarket.finances.getFinances('c1')!;
  const c1Contract = world.transferMarket.contracts.getActiveContract('c1_p0')!;
  assert.equal(c1Contract.weeklyWageEur, 38_000, 'Calibrated contract should be 38% of raw 100k wage');
  assert.equal(c1Fin.committedWeeklyWagesEur, 16 * 38_000);
  assert.ok(c1Fin.weeklyWageBudgetEur >= Math.round(c1Fin.committedWeeklyWagesEur * 1.15));
  assert.ok(c1Fin.balanceEur >= Math.round(c1Fin.committedWeeklyWagesEur * 18));
});

test('S5B-2: Legacy serialized contracts and finances are preserved without recalibration', async () => {
  const comps = makeComps();
  const clubs = makeClubs();
  const players = [...makeSquad('c1', 14, 40_000), ...makeSquad('c2', 14, 40_000)];

  const minimalWorld = new FootballWorld(comps, clubs, players, [], {
    seed: 552,
    initializationProfile: 'minimal',
  });
  const origWage = minimalWorld.transferMarket.contracts.getActiveContract('c1_p0')!.weeklyWageEur;
  assert.equal(origWage, 40_000);

  const adapter = new InMemoryStorageAdapter();
  await minimalWorld.saveWorld(adapter);
  const reloaded = new FootballWorld([], [], [], [], { seed: 552 });
  await reloaded.loadWorld(adapter);
  assert.equal(reloaded.transferMarket.contracts.getActiveContract('c1_p0')!.weeklyWageEur, 40_000);
});

test('S5B-3: Renewal negotiation uses affordable counteroffer when near wage cap', () => {
  const comps = makeComps();
  const clubs = makeClubs();
  const players = [...makeSquad('c1', 14, 20_000), ...makeSquad('c2', 14, 20_000)];
  const world = new FootballWorld(comps, clubs, players, [], {
    seed: 553,
    initializationProfile: 'autonomous',
  });

  const fin = world.transferMarket.finances.getFinances('c1')!;
  // Set budget to exact current committed wages (0 headroom -> raise would fail, flat/counteroffer succeeds)
  world.transferMarket.finances.updateClubBudgets('c1', fin.committedWeeklyWagesEur, fin.transferBudgetEur);

  const c0 = world.transferMarket.contracts.getActiveContract('c1_p0')!;
  c0.endDate = '2025-06-30';

  const report = world.transferMarket.processDay(new Date('2024-08-01T00:00:00Z'), '2024/2025', true, false);
  assert.ok(report.renewalsSucceeded >= 1, 'Club at 0 headroom should still renew at affordable current wage');
});

test('S5B-4: AI club with GK/squad shortage signs unattached free agent outside transfer window', () => {
  const comps = makeComps();
  const clubs = makeClubs();
  // c1 has only 13 players and 0 GKs; add an unattached free agent GK
  const sq1 = makeSquad('c1', 13, 10_000).map((p) => ({ ...p, primaryPosition: 'CM' as const }));
  const faGk: SimPlayer = {
    id: 'fa_gk',
    clubId: undefined,
    name: 'Free Agent GK',
    primaryPosition: 'GK',
    overallRating: 70,
    potentialRating: 72,
    condition: 100,
    attributes: makeAttrs(70),
    wageWeeklyEur: 5_000,
    marketValueEur: 200_000,
    nationality: 'England',
    dateOfBirth: '1998-03-15',
  };
  const world = new FootballWorld(comps, clubs, [...sq1, faGk, ...makeSquad('c2', 16, 10_000)], [], {
    seed: 554,
    initializationProfile: 'autonomous',
  });

  // 2024-10-01 is outside transfer window (dayOfMonth = 1 -> triggers shortage free-agent cycle)
  const report = world.transferMarket.processDay(new Date('2024-10-01T00:00:00Z'), '2024/2025', false, false);
  assert.ok((report.freeAgentSigningsCount ?? 0) >= 1, 'Shortage club must sign free agent GK outside window');
  assert.equal(faGk.clubId, 'c1');
});

test('S5B-5: Incomplete competition with POSTPONED fixture does not award placement prize money', () => {
  const comps = makeComps();
  const clubs = makeClubs();
  const players = [...makeSquad('c1', 14, 10_000), ...makeSquad('c2', 14, 10_000)];
  const fixtures = [
    {
      id: 'fix_postponed',
      competitionId: 'L1',
      season: '2024/2025',
      round: 1,
      homeClubId: 'c1',
      awayClubId: 'c2',
      scheduledDate: '2024-08-17',
      status: 'POSTPONED' as const,
      isVerified: true,
    },
  ];
  const world = new FootballWorld(comps, clubs, players, fixtures, {
    seed: 555,
    initializationProfile: 'autonomous',
  });

  world.transitionSeason('2024/2025', '2025/2026');
  const prizeTxs = world.transferMarket.finances
    .getTransactions()
    .filter((t) => t.type === 'PRIZE_MONEY' && t.description.includes('2024/2025'));
  assert.equal(prizeTxs.length, 0, 'Incomplete competition must not award final placement prize money');
});
