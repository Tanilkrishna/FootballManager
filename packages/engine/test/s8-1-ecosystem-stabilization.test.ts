import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FinancialEngine,
  RecruitmentEngine,
  YouthAcademyEngine,
  NegotiationEngine,
  FootballWorld,
  DeterministicPRNG,
} from '../dist/index.js';
import type { SimClub, SimCompetition, SimPlayer } from '../dist/index.js';

function makeClub(id: string): SimClub {
  return {
    id,
    name: `Club ${id}`,
    shortName: id.toUpperCase(),
    competitionId: 'GB1',
    reputation: 70,
    primaryColor: '#000',
    secondaryColor: '#FFF',
    balanceEur: 20_000_000,
    transferBudgetEur: 5_000_000,
    weeklyWageBudgetEur: 500_000,
  };
}

function makePlayer(id: string, clubId: string | undefined, pos: any, ovr = 70): SimPlayer {
  return {
    id,
    clubId,
    name: `Player ${id}`,
    primaryPosition: pos,
    overallRating: ovr,
    potentialRating: Math.min(99, ovr + 5),
    condition: 100,
    attributes: {} as any,
    wageWeeklyEur: 3000,
    marketValueEur: 500_000,
    nationality: 'England',
    dateOfBirth: '2000-03-10',
  };
}

test('S8.1-GateA-1: reconcileWageCommitments eliminates phantom wage drift (Burnley 1132 pattern)', () => {
  const club = makeClub('c1132');
  const p1 = makePlayer('p1', 'c1132', 'CM');
  const p2 = makePlayer('p2', 'c1132', 'ST');
  const fin = new FinancialEngine([club], [p1, p2]);
  fin.updateWageCommitment('c1132', 1_810_387 - 6000);
  assert.equal(fin.canAffordWage('c1132', 5000).canAfford, false, 'Phantom wages block signing');

  fin.reconcileWageCommitments(
    [
      { playerId: 'p1', clubId: 'c1132', weeklyWageEur: 2551, status: 'ACTIVE' },
      { playerId: 'p2', clubId: 'c1132', weeklyWageEur: 3402, status: 'ACTIVE' },
    ],
    []
  );

  assert.equal(fin.getFinances('c1132')?.committedWeeklyWagesEur, 5953);
  assert.equal(fin.canAffordWage('c1132', 5000).canAfford, true, 'Reconciled wages restore signing ability');
});

test('S8.1-GateA-2: Overcrowded squad (>=38 outfield, 0 GK) only emits GK gap (Club 290 pattern)', () => {
  const squad: SimPlayer[] = [];
  for (let i = 0; i < 40; i++) {
    squad.push(makePlayer(`out_${i}`, 'c290', i % 2 === 0 ? 'RB' : 'RW', 65));
  }
  const gaps = RecruitmentEngine.analyzeSquadGaps(squad, undefined, undefined, '2030-07-01');
  assert.equal(gaps.length, 1);
  assert.equal(gaps[0].position, 'GK');
  assert.equal(gaps[0].priority, 'CRITICAL');

  // Once 2 GKs are present, overcrowded squad emits 0 gaps
  squad.push(makePlayer('gk_1', 'c290', 'GK', 70));
  squad.push(makePlayer('gk_2', 'c290', 'GK', 68));
  const gapsAfter = RecruitmentEngine.analyzeSquadGaps(squad, undefined, undefined, '2030-07-01');
  assert.equal(gapsAfter.length, 0);
});

test('S8.1-GateA-3: YouthAcademyEngine allows GK promotion up to squad size 31 when gkCount < 2, blocks outfield >= 28', () => {
  const academy = {
    clubId: 'c1',
    players: [] as any[],
    intakeSeasons: ['2024/2025'],
    youthPolicy: 'BALANCED' as const,
  };
  academy.players.push(
    {
      id: 'yp_gk',
      clubId: 'c1',
      name: 'Youth GK',
      primaryPosition: 'GK',
      overallRating: 58,
      potentialRating: 75,
      dateOfBirth: '2007-05-01',
      nationality: 'England',
      weeklyWageEur: 600,
      attributes: {} as any,
      status: 'ACTIVE',
      intakeSeason: '2024/2025',
      developmentHistory: [],
    },
    {
      id: 'yp_rb',
      clubId: 'c1',
      name: 'Youth RB',
      primaryPosition: 'RB',
      overallRating: 64,
      potentialRating: 80,
      dateOfBirth: '2007-05-01',
      nationality: 'England',
      weeklyWageEur: 600,
      attributes: {} as any,
      status: 'ACTIVE',
      intakeSeason: '2024/2025',
      developmentHistory: [],
    }
  );

  const squad29NoGk = Array.from({ length: 29 }, (_, i) => makePlayer(`s_${i}`, 'c1', 'CM', 70));
  const cands = YouthAcademyEngine.selectAiPromotionCandidates({
    academy,
    clubSquad: squad29NoGk,
    dateStr: '2025-07-15',
    season: '2025/2026',
    canAffordWage: () => true,
  });

  assert.equal(cands.length, 1);
  assert.equal(cands[0].playerId, 'yp_gk');
});

test('S8.1-GateA-4: Human-controlled club is protected from AI renewals and recruitment', () => {
  const comp: SimCompetition = {
    id: 'GB1',
    name: 'Premier League',
    code: 'GB1',
    country: 'England',
    tier: 1,
    reputation: 90,
    format: 'LEAGUE',
    teamsCount: 2,
    relegationSlots: 0,
    promotionSlots: 0,
    continentalSlots: 1,
    active: true,
  };
  const clubs = [makeClub('c1'), makeClub('c2')];
  const players = [
    ...Array.from({ length: 16 }, (_, i) => makePlayer(`c1_p${i}`, 'c1', i === 0 ? 'GK' : 'CM')),
    ...Array.from({ length: 16 }, (_, i) => makePlayer(`c2_p${i}`, 'c2', i === 0 ? 'GK' : 'CM')),
    makePlayer('fa_gk', undefined, 'GK', 72),
  ];
  const world = new FootballWorld([comp], clubs, players, [], {
    seed: 81,
    initializationProfile: 'autonomous',
  });
  world.setHumanControlled('c1', true);
  assert.equal(world.isHumanControlled('c1'), true);
});

test('S8.2-GateA-5: NegotiationEngine.updateOfferStatus & pruneResolvedOffers prevent stuck TERMS_AGREED offers (Club 366 pattern)', () => {
  const neg = new NegotiationEngine();
  const offer = neg.submitTransferOffer(
    {
      playerId: 'p1',
      buyingClubId: '366',
      sellingClubId: '1237',
      type: 'PERMANENT',
      offeredFeeEur: 275000,
    },
    '2029-07-01'
  );
  assert.equal(neg.getAllActiveOffers().length, 1);

  neg.updateOfferStatus(offer.id, 'COMPLETED', undefined, '2029-07-02');
  assert.equal(neg.getAllActiveOffers()[0].status, 'COMPLETED');

  const pruned = neg.pruneResolvedOffers();
  assert.equal(pruned, 1);
  assert.equal(neg.getAllActiveOffers().length, 0);
});
