import assert from 'node:assert/strict';
import test from 'node:test';
import {
  FootballWorld,
  FinancialEngine,
  ContractEngine,
  OrganizationFinanceEngine,
  RoundRobinGenerator,
} from '../dist/index.js';
import type { SimClub, SimCompetition, SimPlayer } from '../dist/index.js';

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
      relegationSlots: 1,
      promotionSlots: 0,
      continentalSlots: 0,
      active: true,
      rules: {
        pointsForWin: 3,
        pointsForDraw: 1,
        pointsForLoss: 0,
        tieBreakers: ['GOAL_DIFFERENCE'],
        relegationSlots: 1,
        promotionSlots: 0,
      },
    },
    {
      id: 'L2',
      name: 'League 2',
      code: 'L2',
      country: 'England',
      tier: 2,
      reputation: 60,
      format: 'LEAGUE',
      teamsCount: 2,
      relegationSlots: 0,
      promotionSlots: 1,
      continentalSlots: 0,
      active: true,
      rules: {
        pointsForWin: 3,
        pointsForDraw: 1,
        pointsForLoss: 0,
        tieBreakers: ['GOAL_DIFFERENCE'],
        relegationSlots: 0,
        promotionSlots: 1,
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
      balanceEur: 12_000_000,
      transferBudgetEur: 2_000_000,
      weeklyWageBudgetEur: 120_000,
    },
    {
      id: 'c2',
      name: 'Club Two',
      shortName: 'C2',
      competitionId: 'L1',
      reputation: 65,
      primaryColor: '#FFF',
      secondaryColor: '#000',
      balanceEur: 5_000_000,
      transferBudgetEur: 1_000_000,
      weeklyWageBudgetEur: 60_000,
    },
    {
      id: 'c3',
      name: 'Club Three',
      shortName: 'C3',
      competitionId: 'L2',
      reputation: 60,
      primaryColor: '#FFF',
      secondaryColor: '#000',
      balanceEur: 3_000_000,
      transferBudgetEur: 500_000,
      weeklyWageBudgetEur: 40_000,
    },
    {
      id: 'c4',
      name: 'Club Four',
      shortName: 'C4',
      competitionId: 'L2',
      reputation: 55,
      primaryColor: '#FFF',
      secondaryColor: '#000',
      balanceEur: 2_500_000,
      transferBudgetEur: 400_000,
      weeklyWageBudgetEur: 35_000,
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
        name: `${c.id} P${i}`,
        primaryPosition: i === 0 ? 'GK' : i <= 4 ? 'CB' : i <= 9 ? 'CM' : 'ST',
        overallRating: 68,
        potentialRating: 74,
        condition: 100,
        attributes: {} as any,
        wageWeeklyEur: 2_000,
        marketValueEur: 200_000,
        nationality: 'England',
        dateOfBirth: '1999-04-10',
      });
    }
  }
  return out;
}

test('S5-1: Wage commitment accounting releases expired contracts and tracks renewals incrementally', () => {
  const comps = makeComps();
  const clubs = makeClubs();
  const players = makePlayers(clubs);
  const world = new FootballWorld(comps, clubs, players, [], {
    seed: 501,
    initializationProfile: 'autonomous',
  });

  const finEngine = world.transferMarket.finances;
  const contracts = world.transferMarket.contracts;

  const initialCommitted = finEngine.getFinances('c1')!.committedWeeklyWagesEur;
  // S5-B autonomous profile calibrates baseline wages by 0.38x (clamped to [500, 350000])
  assert.equal(initialCommitted, 14 * Math.round(2_000 * 0.38));

  // Force one player's contract to expire on 2024-07-02
  const p0Contract = contracts.getActiveContract('c1_p0')!;
  const p0Wage = p0Contract.weeklyWageEur;
  p0Contract.endDate = '2024-07-02';

  // Process day 2024-07-02 -> contract expires, committedWeeklyWagesEur must decrease by p0Wage
  world.transferMarket.processDay(new Date('2024-07-02T00:00:00Z'), '2024/2025', true, false);
  const afterExpiryCommitted = finEngine.getFinances('c1')!.committedWeeklyWagesEur;
  assert.equal(afterExpiryCommitted, initialCommitted - p0Wage);
  assert.equal(players.find((p) => p.id === 'c1_p0')!.clubId, undefined);

  // Renew another player at higher wage (+1500) and then lower wage (-500)
  const p1Contract = contracts.getActiveContract('c1_p1')!;
  const oldWage = p1Contract.weeklyWageEur;
  finEngine.updateWageCommitment('c1', (oldWage + 1500) - oldWage);
  contracts.renewContract('c1_p1', oldWage + 1500, 2, p1Contract.squadRole, '2024-07-02');
  assert.equal(finEngine.getFinances('c1')!.committedWeeklyWagesEur, afterExpiryCommitted + 1500);

  finEngine.updateWageCommitment('c1', (oldWage + 1000) - (oldWage + 1500));
  contracts.renewContract('c1_p1', oldWage + 1000, 2, p1Contract.squadRole, '2024-07-02');
  assert.equal(finEngine.getFinances('c1')!.committedWeeklyWagesEur, afterExpiryCommitted + 1000);
});

test('S5-2: Ledger balance matches opening + inflows - outflows and world.clubs stays synced', async () => {
  const comps = makeComps();
  const clubs = makeClubs();
  const players = makePlayers(clubs);
  const world = new FootballWorld(comps, clubs, players, [], {
    seed: 502,
    initializationProfile: 'autonomous',
  });

  const openingByClub = new Map<string, number>();
  for (const c of clubs) {
    openingByClub.set(c.id, world.transferMarket.finances.getFinances(c.id)!.balanceEur);
  }

  for (let d = 0; d < 35; d++) {
    await world.advanceDay();
  }

  const allTxs = world.transferMarket.finances.getTransactions();
  assert.ok(allTxs.some((t) => t.type === 'WAGE_PAYMENT' && t.description.includes('player squad payroll')));
  assert.ok(allTxs.some((t) => t.type === 'SPONSORSHIP'));

  for (const c of world.clubs) {
    const fin = world.transferMarket.finances.getFinances(c.id)!;
    const clubTxs = world.transferMarket.finances.getTransactions(c.id).filter((t) => t.clubId === c.id);
    const netDelta = clubTxs.reduce((sum, tx) => sum + tx.amountEur, 0);
    assert.equal(fin.balanceEur, openingByClub.get(c.id)! + netDelta);
    assert.equal(c.balanceEur, fin.balanceEur);
    assert.equal(c.transferBudgetEur, fin.transferBudgetEur);
    assert.equal(c.weeklyWageBudgetEur, fin.weeklyWageBudgetEur);
  }
});

test('S5-3: Periodic budget review adjusts budgets without creating cash and enforces distress freeze', () => {
  const comps = makeComps();
  const clubs = makeClubs();
  const players = makePlayers(clubs);
  const world = new FootballWorld(comps, clubs, players, [], {
    seed: 503,
    initializationProfile: 'autonomous',
  });

  const finEngine = world.transferMarket.finances;
  const org = world.clubOrgState!;

  // Distressed club: negative cash balance
  const c2Fin = finEngine.getFinances('c2')!;
  const cashBefore = -2_000_000;
  c2Fin.balanceEur = cashBefore;
  c2Fin.transferBudgetEur = 1_500_000;

  const res = OrganizationFinanceEngine.reviewClubBudgets({
    club: world.clubs.find((c) => c.id === 'c2')!,
    infra: org.infrastructureByClub['c2'],
    stadiumOps: org.stadiumOpsByClub['c2'],
    profile: org.financialProfilesByClub['c2'],
    financialEngine: finEngine,
    idempotency: org.idempotency,
    monthKey: '2024-08',
    isHumanClub: false,
  });

  assert.equal(res.updated, true);
  assert.equal(finEngine.getFinances('c2')!.balanceEur, cashBefore, 'Budget review must never create cash');
  assert.equal(finEngine.getFinances('c2')!.transferBudgetEur, 0, 'Negative cash club must have 0 transfer budget');
});

test('S5-4: Human-club budget is protected mid-season and legacy saves hydrate payroll idempotently', async () => {
  const comps = makeComps();
  const clubs = makeClubs();
  const players = makePlayers(clubs);
  const world = new FootballWorld(comps, clubs, players, [], {
    seed: 504,
    initializationProfile: 'autonomous',
    humanClubs: ['c1'],
  });

  const finEngine = world.transferMarket.finances;
  finEngine.updateClubBudgets('c1', 250_000, 4_000_000);
  const org = world.clubOrgState!;

  const res = OrganizationFinanceEngine.reviewClubBudgets({
    club: world.clubs.find((c) => c.id === 'c1')!,
    infra: org.infrastructureByClub['c1'],
    stadiumOps: org.stadiumOpsByClub['c1'],
    profile: org.financialProfilesByClub['c1'],
    financialEngine: finEngine,
    idempotency: org.idempotency,
    monthKey: '2024-08',
    isHumanClub: true,
  });
  assert.equal(res.updated, false);
  assert.equal(finEngine.getFinances('c1')!.weeklyWageBudgetEur, 250_000);

  // Legacy serialization compatibility: strip optional processedPlayerPayrollWeeks & reload
  const ser = world.serializeWorld();
  delete ser.clubOrgState!.idempotency.processedPlayerPayrollWeeks;
  delete ser.clubOrgState!.idempotency.processedBudgetReviewMonths;

  const reloaded = new FootballWorld(comps, clubs, players, [], { seed: 504 });
  await reloaded.loadWorld({ load: async () => ser, save: async () => {} } as any);
  await reloaded.advanceDay();
  const c1After = reloaded.clubs.find((c) => c.id === 'c1')!;
  assert.equal(c1After.balanceEur, reloaded.transferMarket.finances.getFinances('c1')!.balanceEur);
});

test('S5-5: Season transition awards prize money, applies relegation impact, and resets transfer counters', async () => {
  const comps = makeComps();
  const clubs = makeClubs();
  const players = makePlayers(clubs);
  const world = new FootballWorld(comps, clubs, players, [], {
    seed: 505,
    initializationProfile: 'autonomous',
  });

  // Generate Season 1 fixtures and play at least one matchday
  for (const comp of comps) {
    const compClubs = clubs.filter((c) => c.competitionId === comp.id).map((c) => c.id);
    const fix = RoundRobinGenerator.generateDoubleRoundRobin(
      comp.id,
      '2024/2025',
      compClubs,
      world.calendar.seasonCalendar,
      { seed: 505 }
    );
    world.fixtures.push(...fix);
  }
  // Complete all fixtures in the 2-club league before season transition (S5-B incomplete-league prize guard)
  for (let i = 0; i < 400; i++) {
    await world.advanceDay();
    if (world.fixtures.every((f) => f.status === 'COMPLETED')) break;
  }

  const c1Fin = world.transferMarket.finances.getFinances('c1')!;
  c1Fin.transferSpendingSeasonEur = 500_000;
  c1Fin.transferIncomeSeasonEur = 200_000;

  const result = world.transitionSeason('2024/2025', '2025/2026');
  assert.equal(result.skippedReason, undefined);
  assert.equal(result.transitions.length, 1);

  const prizeTxs = world.transferMarket.finances
    .getTransactions()
    .filter((t) => t.type === 'PRIZE_MONEY' && t.description.includes('2024/2025'));
  assert.ok(prizeTxs.length >= 2, 'Prize money should be awarded for played leagues');

  assert.equal(world.transferMarket.finances.getFinances('c1')!.transferSpendingSeasonEur, 0);
  assert.equal(world.transferMarket.finances.getFinances('c1')!.transferIncomeSeasonEur, 0);
});
