import assert from 'node:assert/strict';
import test from 'node:test';
import {
  InMemoryStorageAdapter,
  FootballWorld,
  TransferMarket,
} from '../dist/index.js';
import type { Position, SimClub, SimCompetition, SimPlayer } from '../dist/index.js';

function makePlayer(
  id: string,
  clubId: string | undefined,
  pos: Position,
  ovr: number,
  pot: number,
  dob = '1998-05-01',
  ambition = 60
): SimPlayer {
  return {
    id,
    clubId,
    name: `Player ${id}`,
    primaryPosition: pos,
    overallRating: ovr,
    potentialRating: pot,
    condition: 100,
    attributes: { ambition } as any,
    wageWeeklyEur: 2000,
    marketValueEur: 200000,
    nationality: 'England',
    dateOfBirth: dob,
  };
}

function makeClub(id: string, rep: number, balance = 10_000_000, transferBudget = 5_000_000, wageBudget = 200_000): SimClub {
  return {
    id,
    name: `Club ${id}`,
    shortName: id.toUpperCase(),
    competitionId: 'L1',
    reputation: rep,
    primaryColor: '#FFFFFF',
    secondaryColor: '#000000',
    balanceEur: balance,
    transferBudgetEur: transferBudget,
    weeklyWageBudgetEur: wageBudget,
  };
}

test('S2-1: Club-relative renewal retains 62 OVR key starter at lower-tier club and allows aging 72 OVR surplus at elite club to expire', () => {
  const lowClub = makeClub('low', 55);
  const eliteClub = makeClub('elite', 90);

  const lowPlayers = [
    makePlayer('low_gk', 'low', 'GK', 58, 60),
    makePlayer('low_star', 'low', 'ST', 62, 65),
    ...Array.from({ length: 14 }, (_, i) => makePlayer(`low_d${i}`, 'low', 'CM', 57, 60)),
  ];
  const elitePlayers = [
    makePlayer('el_gk1', 'elite', 'GK', 86, 86),
    makePlayer('el_gk2', 'elite', 'GK', 82, 82),
    makePlayer('el_gk3', 'elite', 'GK', 80, 80),
    // 34yo 72 OVR surplus CM at 84-avg elite club -> should NOT be renewed
    makePlayer('el_surplus', 'elite', 'CM', 72, 72, '1990-01-01'),
    ...Array.from({ length: 16 }, (_, i) => makePlayer(`el_d${i}`, 'elite', 'CM', 85, 86)),
  ];

  const tm = new TransferMarket([lowClub, eliteClub], [...lowPlayers, ...elitePlayers], new Map(), new Set(), 1337, undefined, '2024-08-01');
  const rep = tm.processDay(new Date('2025-05-01T00:00:00Z'), '2024/2025', false, false);

  assert.ok((rep.renewalsSucceeded ?? 0) >= 1);
  const lowStarContract = tm.contracts.getActiveContract('low_star');
  assert.ok(lowStarContract && lowStarContract.endDate > '2025-06-30', 'Lower-tier 62 OVR key player should be renewed');

  const eliteSurplusContract = tm.contracts.getActiveContract('el_surplus');
  assert.equal(eliteSurplusContract?.endDate, '2025-06-30', 'Elite club aging 72 OVR surplus should be allowed to expire');
});

test('S2-2: Essential 59 OVR GK is renewed even below global threshold, while unaffordable or unwilling renewals are rejected', () => {
  const gkClub = makeClub('gk_club', 65, 5_000_000, 1_000_000, 100_000);
  const brokeClub = makeClub('broke', 65, 100_000, 0, 1_000);

  const players = [
    makePlayer('only_gk', 'gk_club', 'GK', 59, 60),
    // Ambitious 85 OVR star at 65-rep club -> declines renewal
    makePlayer('unwilling', 'gk_club', 'ST', 85, 88, '1999-01-01', 90),
    ...Array.from({ length: 14 }, (_, i) => makePlayer(`gk_d${i}`, 'gk_club', 'CM', 65, 68)),
    { ...makePlayer('broke_star', 'broke', 'ST', 75, 80), wageWeeklyEur: 50_000 },
  ];

  const tm = new TransferMarket([gkClub, brokeClub], players, new Map(), new Set(), 1337, undefined, '2024-08-01');
  tm.contracts.getActiveContract('broke_star')!.endDate = '2025-06-30';
  tm.finances.updateWageCommitment('broke', 500_000);
  const rep = tm.processDay(new Date('2025-05-01T00:00:00Z'), '2024/2025', false, false);

  assert.ok(tm.contracts.getActiveContract('only_gk')!.endDate > '2025-06-30', 'Only GK should be renewed');
  assert.equal(tm.contracts.getActiveContract('unwilling')?.endDate, '2025-06-30', 'Unwilling ambitious star should not renew');
  assert.equal(tm.contracts.getActiveContract('broke_star')?.endDate, '2025-06-30', 'Unaffordable contract should not be forced');
  assert.ok((rep.renewalsRejectedAffordability ?? 0) >= 1);
  assert.ok((rep.renewalsRejectedWillingness ?? 0) >= 1);
});

test('S2-3: AI club with 0 transfer budget can still sign an eligible free-agent GK', () => {
  const club = makeClub('need_gk', 70, 2_000_000, 0, 200_000);
  const squad = Array.from({ length: 14 }, (_, i) => makePlayer(`ng_${i}`, 'need_gk', 'CM', 68, 70));
  const freeGk = makePlayer('free_gk', undefined, 'GK', 67, 70);

  const tm = new TransferMarket([club], [...squad, freeGk], new Map(), new Set(), 1337, undefined, '2024-08-01');
  // Run on window-open scouting day (1st of month)
  const rep = tm.processDay(new Date('2024-08-01T00:00:00Z'), '2024/2025', true, false);
  assert.equal(rep.freeAgentSigningsCount, 1);
  assert.equal(freeGk.clubId, 'need_gk');
  assert.ok(tm.contracts.getActiveContract('free_gk'));
});

test('S2-4: Human-controlled club is protected from AI contract renewals and AI free-agent signings', () => {
  const humanClub = makeClub('human', 70, 5_000_000, 0, 200_000);
  const squad = Array.from({ length: 14 }, (_, i) => makePlayer(`hm_${i}`, 'human', 'CM', 68, 70));
  const freeGk = makePlayer('free_gk_h', undefined, 'GK', 67, 70);

  const tm = new TransferMarket([humanClub], [...squad, freeGk], new Map(), new Set(['human']), 1337, undefined, '2024-08-01');
  const rep1 = tm.processDay(new Date('2024-08-01T00:00:00Z'), '2024/2025', true, false);
  const rep2 = tm.processDay(new Date('2025-05-01T00:00:00Z'), '2024/2025', false, false);

  assert.equal(rep1.freeAgentSigningsCount, 0);
  assert.equal(freeGk.clubId, undefined);
  assert.equal(rep2.renewalsSucceeded, 0);
  assert.equal(tm.contracts.getActiveContract('hm_0')?.endDate, '2025-06-30');
});

test('S2-5: Renewed contracts survive FootballWorld serialization and reload deterministically', async () => {
  const club = makeClub('c1', 60);
  const players = [
    makePlayer('c1_gk', 'c1', 'GK', 61, 63),
    ...Array.from({ length: 13 }, (_, i) => makePlayer(`c1_p${i}`, 'c1', 'CM', 60, 62)),
  ];
  const comp: SimCompetition = {
    id: 'L1', name: 'L1', code: 'L1', country: 'Testland', tier: 1, reputation: 70,
    format: 'LEAGUE', teamsCount: 2, relegationSlots: 0, promotionSlots: 0, continentalSlots: 0, active: true,
    rules: { pointsForWin: 3, pointsForDraw: 1, pointsForLoss: 0, tieBreakers: ['GOAL_DIFFERENCE'], relegationSlots: 0, promotionSlots: 0 },
  };

  const w1 = new FootballWorld([comp], [club], players, [], { seed: 909 });
  while (w1.currentDate.toISOString().slice(0, 10) < '2025-05-02') {
    await w1.advanceDay();
  }
  const endBeforeSave = w1.transferMarket.contracts.getActiveContract('c1_gk')?.endDate;
  assert.ok(endBeforeSave && endBeforeSave > '2025-06-30');

  const adapter = new InMemoryStorageAdapter();
  await w1.saveWorld(adapter);
  const w2 = new FootballWorld([], [], [], [], { seed: 909 });
  await w2.loadWorld(adapter);
  assert.equal(w2.transferMarket.contracts.getActiveContract('c1_gk')?.endDate, endBeforeSave);
});
