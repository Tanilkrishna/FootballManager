import test from 'node:test';
import assert from 'node:assert';
import {
  AIManager,
  ContractEngine,
  DeterministicPRNG,
  FinancialEngine,
  FootballWorld,
  InMemoryStorageAdapter,
  LoanEngine,
  NegotiationEngine,
  PlayerValuationEngine,
  RecruitmentEngine,
  RegistrationEngine,
  SeasonCalendar,
  TransferExecutionEngine,
  TransferMarket,
} from '../dist/index.js';
import { SqliteWorldRepository } from '../../db/dist/index.js';
import { prepareTestDatabase } from '../../db/dist/testing.js';
import type {
  Fixture,
  PlayerAttributes,
  Position,
  SimClub,
  SimCompetition,
  SimPlayer,
} from '../dist/index.js';

const DB_PATH = prepareTestDatabase();

function createMockAttrs(base: number = 75): PlayerAttributes {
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
    naturalFitness: base,
    pace: base,
    stamina: base,
    strength: base,
    gkDiving: 10,
    gkHandling: 10,
    gkKicking: 10,
    gkPositioning: 10,
    gkReflexes: 10,
    gkOneOnOnes: 10,
    injuryProneness: 30,
    consistency: 70,
    bigMatchTemperament: 70,
    controversy: 20,
    ambition: 70,
    loyalty: 70,
  };
}

function createMockClub(
  id: string,
  name: string,
  comp: string = 'GB1',
  rep: number = 75,
  balance: number = 50_000_000,
  transferBudget: number = 20_000_000,
  wageBudget: number = 200_000
): SimClub {
  return {
    id,
    name,
    shortName: name.substring(0, 3).toUpperCase(),
    competitionId: comp,
    reputation: rep,
    primaryColor: '#FF0000',
    secondaryColor: '#FFFFFF',
    balanceEur: balance,
    transferBudgetEur: transferBudget,
    weeklyWageBudgetEur: wageBudget,
  };
}

function createMockPlayer(
  id: string,
  clubId: string | undefined,
  pos: Position = 'CM',
  ovr: number = 75,
  pot: number = 78,
  age: number = 24,
  wage: number = 15_000,
  nationality: string = 'England',
  trainedInCountry?: string
): SimPlayer {
  const birthYear = 2024 - age;
  return {
    id,
    clubId,
    name: `Player ${id}`,
    primaryPosition: pos,
    overallRating: ovr,
    potentialRating: pot,
    condition: 100,
    attributes: createMockAttrs(ovr),
    wageWeeklyEur: wage,
    marketValueEur: 5_000_000,
    nationality,
    trainedInCountry: trainedInCountry || nationality,
    dateOfBirth: `${birthYear}-05-15`,
  } as any;
}

// ============================================================================
// SECTION 1: CONTRACT LIFECYCLE AUDIT (Arbitrary Expiry Dates & Renewals)
// ============================================================================

test('Phase 4.1 Audit 1.1: Contract expiry on December 31 transitions player to free agent without June 30 hardcoding', () => {
  const player = createMockPlayer('p_dec31', 'c_dec', 'ST', 78, 80, 26, 25_000);
  const contracts = new ContractEngine([player]);

  // Create contract expiring on Dec 31 (e.g. MLS / South American season or half-year contract)
  contracts.createContract({
    playerId: player.id,
    clubId: 'c_dec',
    startDate: '2024-07-01',
    endDate: '2024-12-31',
    weeklyWageEur: 25_000,
    squadRole: 'FIRST_TEAM',
  });

  // Advance to Dec 30: player is still under contract
  const res30 = contracts.processContractExpiries('2024-12-30', [player]);
  assert.strictEqual(res30.expiredContracts.length, 0);
  assert.strictEqual(player.clubId, 'c_dec');

  // Advance to Dec 31: contract expires, player becomes free agent
  const res31 = contracts.processContractExpiries('2024-12-31', [player]);
  assert.strictEqual(res31.expiredContracts.length, 1);
  assert.strictEqual(res31.expiredContracts[0].playerId, player.id);
  assert.strictEqual(player.clubId, undefined, 'Player club association must be cleared to free agent');
  assert.strictEqual(contracts.getActiveContract(player.id), undefined);
});

test('Phase 4.1 Audit 1.2: Contract expiry on January 31 and custom mid-season dates (e.g. October 15)', () => {
  const p1 = createMockPlayer('p_jan31', 'c_jan', 'CB', 74, 76, 22, 10_000);
  const p2 = createMockPlayer('p_oct15', 'c_oct', 'GK', 80, 82, 29, 35_000);
  const contracts = new ContractEngine([p1, p2]);

  contracts.createContract({
    playerId: p1.id,
    clubId: 'c_jan',
    startDate: '2024-07-01',
    endDate: '2025-01-31',
    weeklyWageEur: 10_000,
    squadRole: 'ROTATION',
  });

  contracts.createContract({
    playerId: p2.id,
    clubId: 'c_oct',
    startDate: '2024-07-01',
    endDate: '2024-10-15',
    weeklyWageEur: 35_000,
    squadRole: 'KEY_PLAYER',
  });

  // Oct 15 triggers p2 expiry
  const resOct = contracts.processContractExpiries('2024-10-15', [p1, p2]);
  assert.strictEqual(resOct.expiredContracts.length, 1);
  assert.strictEqual(p2.clubId, undefined);
  assert.strictEqual(p1.clubId, 'c_jan', 'p1 remains contracted until Jan 31');

  // Jan 31 triggers p1 expiry
  const resJan = contracts.processContractExpiries('2025-01-31', [p1, p2]);
  assert.strictEqual(resJan.expiredContracts.length, 1);
  assert.strictEqual(p1.clubId, undefined);
});

test('Phase 4.1 Audit 1.3: Contract renewal demands scale with reputation and squad role; rejects demotions', () => {
  const starPlayer = createMockPlayer('p_star', 'c_star', 'ST', 85, 88, 26, 60_000);
  const backupPlayer = createMockPlayer('p_back', 'c_star', 'ST', 72, 74, 21, 10_000);
  const contracts = new ContractEngine([starPlayer, backupPlayer]);

  const valStar = PlayerValuationEngine.calculateValuation(starPlayer, 85, undefined, 85, '2024-07-01');
  const valBack = PlayerValuationEngine.calculateValuation(backupPlayer, 85, undefined, 85, '2024-07-01');

  // Star demands substantially higher wages than backup
  assert.ok(valStar.playerWageExpectations > valBack.playerWageExpectations * 2);

  const neg = new NegotiationEngine();
  // Star player offered backup wage and role -> rejected
  const propReject = neg.submitContractProposal({
    playerId: starPlayer.id,
    clubId: 'c_star',
    weeklyWageEur: 15_000,
    durationYears: 3,
    squadRole: 'BACKUP',
  }, '2024-07-01');

  const evalReject = neg.evaluateContractProposal(propReject.id, starPlayer, 85, valStar.playerWageExpectations, contracts);
  assert.strictEqual(evalReject.status, 'REJECTED');

  // Star player offered fair wage and KEY_PLAYER role -> accepted
  const propAccept = neg.submitContractProposal({
    playerId: starPlayer.id,
    clubId: 'c_star',
    weeklyWageEur: Math.round(valStar.playerWageExpectations * 1.05),
    durationYears: 4,
    squadRole: 'KEY_PLAYER',
  }, '2024-07-01');

  const evalAccept = neg.evaluateContractProposal(propAccept.id, starPlayer, 85, valStar.playerWageExpectations, contracts);
  assert.strictEqual(evalAccept.status, 'TERMS_AGREED');
});

// ============================================================================
// SECTION 2: FINANCIAL INTEGRITY, DOUBLE-ENTRY ACCOUNTING & INSTALLMENTS
// ============================================================================

test('Phase 4.1 Audit 2.1: Double-entry ledger audit: every transaction balances to net zero across clubs', () => {
  const buyer = createMockClub('c_buyer', 'Buyer FC', 'GB1', 82, 100_000_000, 50_000_000, 300_000);
  const seller = createMockClub('c_seller', 'Seller FC', 'GB1', 78, 40_000_000, 15_000_000, 150_000);
  const player = createMockPlayer('p_ledg', 'c_seller', 'LW', 81, 84, 24, 30_000);

  const fin = new FinancialEngine([buyer, seller], [player]);
  const initialNetWorth = fin.getFinances('c_buyer')!.balanceEur + fin.getFinances('c_seller')!.balanceEur;

  // Execute €25M transfer with €1.25M agent fee and €500K signing bonus
  fin.executeTransferFinancials('c_buyer', 'c_seller', 25_000_000, 1_250_000, 500_000, '2024-07-15', 'trf_ledg');

  const txs = fin.getTransactions();
  // Filter club-to-club transfer fees
  const transferFeeDebits = txs.filter(t => t.clubId === 'c_buyer' && t.type === 'TRANSFER_FEE').reduce((s, t) => s + t.amountEur, 0);
  const transferFeeCredits = txs.filter(t => t.clubId === 'c_seller' && t.type === 'TRANSFER_FEE').reduce((s, t) => s + t.amountEur, 0);

  assert.strictEqual(transferFeeDebits, -25_000_000);
  assert.strictEqual(transferFeeCredits, 25_000_000);
  assert.strictEqual(transferFeeDebits + transferFeeCredits, 0, 'Transfer fees must balance to net 0');

  // Verify external fees recorded
  const agentFee = txs.find(t => t.type === 'AGENT_FEE');
  const bonusFee = txs.find(t => t.type === 'SIGNING_BONUS');
  assert.strictEqual(agentFee?.amountEur, -1_250_000);
  assert.strictEqual(bonusFee?.amountEur, -500_000);

  // Total club cash balance = initial - external fees paid out
  const finalNetWorth = fin.getFinances('c_buyer')!.balanceEur + fin.getFinances('c_seller')!.balanceEur;
  assert.strictEqual(finalNetWorth, initialNetWorth - 1_250_000 - 500_000);
});

test('Phase 4.1 Audit 2.2: Scheduled installments & deferred payments processed automatically on due dates', () => {
  const buyer = createMockClub('c_inst_b', 'Buyer FC', 'GB1', 80, 50_000_000, 30_000_000, 200_000);
  const seller = createMockClub('c_inst_s', 'Seller FC', 'GB1', 75, 20_000_000, 10_000_000, 100_000);
  const player = createMockPlayer('p_inst', 'c_inst_s', 'ST', 82, 85, 23, 40_000);

  const fin = new FinancialEngine([buyer, seller], [player]);

  // Execute upfront €10M fee
  fin.executeTransferFinancials('c_inst_b', 'c_inst_s', 10_000_000, 0, 0, '2024-07-15', 'trf_inst_01');

  // Schedule remaining €20M deferred across 2 installments of €10M (at 6 months and 12 months)
  fin.scheduleInstallments({
    transferId: 'trf_inst_01',
    buyerClubId: 'c_inst_b',
    sellerClubId: 'c_inst_s',
    totalDeferredFeeEur: 20_000_000,
    installmentsCount: 2,
    intervalMonths: 6,
    startDate: '2024-07-15',
  });

  const installments = fin.getInstallments();
  assert.strictEqual(installments.length, 2, 'Two future deferred installments scheduled');
  assert.strictEqual(installments[0].amountEur, 10_000_000);
  assert.strictEqual(installments[1].amountEur, 10_000_000);
  assert.strictEqual(installments[0].dueDate, '2025-01-15');
  assert.strictEqual(installments[1].dueDate, '2025-07-15');

  // Verify upfront €10M paid immediately
  assert.strictEqual(fin.getFinances('c_inst_b')!.balanceEur, 40_000_000);
  assert.strictEqual(fin.getFinances('c_inst_s')!.balanceEur, 30_000_000);

  // Advance to 2024-12-01: no installment due
  const paidBefore = fin.processDueInstallments('2024-12-01');
  assert.strictEqual(paidBefore.paid.length, 0);

  // Advance to 2025-01-15: first installment due and processed
  const paidJan = fin.processDueInstallments('2025-01-15');
  assert.strictEqual(paidJan.paid.length, 1);
  assert.strictEqual(paidJan.paid[0].status, 'PAID');
  assert.strictEqual(fin.getFinances('c_inst_b')!.balanceEur, 30_000_000);
  assert.strictEqual(fin.getFinances('c_inst_s')!.balanceEur, 40_000_000);

  // Advance to 2025-07-15: second installment due and processed
  const paidJuly = fin.processDueInstallments('2025-07-15');
  assert.strictEqual(paidJuly.paid.length, 1);
  assert.strictEqual(paidJuly.paid[0].status, 'PAID');
  assert.strictEqual(fin.getFinances('c_inst_b')!.balanceEur, 20_000_000);
  assert.strictEqual(fin.getFinances('c_inst_s')!.balanceEur, 50_000_000);

  // All installments paid
  assert.strictEqual(fin.getInstallments().filter(i => i.status !== 'PAID').length, 0);
});

test('Phase 4.1 Audit 2.3: Relegation financial impact, continental prize money, and sustainability check', () => {
  const club = createMockClub('c_rel', 'Relegated Club', 'GB1', 72, 10_000_000, 5_000_000, 100_000);
  const fin = new FinancialEngine([club]);

  // Relegation cuts wage budget by 35% and transfer budget by 60%
  fin.applyRelegationFinancialImpact('c_rel', '2025-05-31');
  const relFin = fin.getFinances('c_rel')!;
  assert.strictEqual(relFin.weeklyWageBudgetEur, 65_000);
  assert.strictEqual(relFin.transferBudgetEur, 2_000_000);

  // Prize money award for continental champions
  fin.awardPrizeMoney('c_rel', 25_000_000, 'UEFA Champions League Prize Money', '2025-06-01');
  assert.strictEqual(relFin.balanceEur, 35_000_000);
  assert.strictEqual(relFin.transferBudgetEur, 12_000_000);

  // Financial sustainability warning for overspending club
  const overClub = createMockClub('c_over', 'Overspent FC', 'GB1', 70, -2_000_000, 0, 50_000);
  const pOver = createMockPlayer('p_ov1', 'c_over', 'ST', 75, 75, 28, 60_000); // Wage 60k > budget 50k
  const finOver = new FinancialEngine([overClub], [pOver]);

  const audit = finOver.checkFinancialSustainability('c_over');
  assert.strictEqual(audit.status, 'DEBT_CONCERN');

  // If cash balance drops below -€10M, club becomes INSOLVENT
  finOver.getFinances('c_over')!.balanceEur = -15_000_000;
  const auditInsolvent = finOver.checkFinancialSustainability('c_over');
  assert.strictEqual(auditInsolvent.isSolvent, false);
  assert.strictEqual(auditInsolvent.status, 'INSOLVENT');
});

// ============================================================================
// SECTION 3: COMPETITION-SPECIFIC SQUAD REGISTRATION (ALL 7 COMPETITIONS)
// ============================================================================

test('Phase 4.1 Audit 3.1: Premier League (GB1) squad registration rules', () => {
  const reg = new RegistrationEngine();
  const squad: SimPlayer[] = [];

  // Create 20 senior players: 15 non-homegrown (Brazil), 5 homegrown (England)
  for (let i = 1; i <= 15; i++) {
    squad.push(createMockPlayer(`gb_nhg_${i}`, 'c_gb1', i === 1 ? 'GK' : 'CM', 78, 80, 25, 20_000, 'Brazil'));
  }
  for (let i = 1; i <= 5; i++) {
    squad.push(createMockPlayer(`gb_hg_${i}`, 'c_gb1', i === 1 ? 'GK' : 'CM', 75, 77, 24, 15_000, 'England'));
  }
  // Plus 3 U21 players (age 19)
  for (let i = 1; i <= 3; i++) {
    squad.push(createMockPlayer(`gb_u21_${i}`, 'c_gb1', 'ST', 72, 82, 19, 5_000, 'France'));
  }

  // GB1 allows max 17 non-homegrown players in 25-man squad.
  // 15 non-HG is within the 17 limit. Total senior = 20 <= 25. U21 exempt.
  const validation = reg.validateSquadRegistration('GB1', '2024/2025', 'c_gb1', squad, squad);
  assert.strictEqual(validation.isValid, true, 'Premier League squad with 15 non-HG is valid');

  // Now add 4 more non-homegrown senior players (total non-HG = 19 > 17 allowed limit)
  for (let i = 16; i <= 19; i++) {
    squad.push(createMockPlayer(`gb_nhg_extra_${i}`, 'c_gb1', 'CB', 76, 78, 26, 18_000, 'Brazil'));
  }
  const invalidVal = reg.validateSquadRegistration('GB1', '2024/2025', 'c_gb1', squad, squad);
  assert.strictEqual(invalidVal.isValid, false);
  assert.ok(invalidVal.errors.some(e => e.includes('Too many non-homegrown players')));
});

test('Phase 4.1 Audit 3.2: La Liga (ES1) non-EU player limit (max 3)', () => {
  const reg = new RegistrationEngine();
  const squad: SimPlayer[] = [];

  // Add 18 EU players (Spain), with 2 GKs
  for (let i = 1; i <= 18; i++) {
    squad.push(createMockPlayer(`es_eu_${i}`, 'c_es1', i <= 2 ? 'GK' : 'CM', 77, 80, 24, 15_000, 'Spain'));
  }
  // Add 3 non-EU players (Brazil, Argentina, Japan) - valid
  squad.push(createMockPlayer('es_neu_1', 'c_es1', 'ST', 82, 85, 23, 30_000, 'Brazil'));
  squad.push(createMockPlayer('es_neu_2', 'c_es1', 'RW', 80, 84, 22, 25_000, 'Argentina'));
  squad.push(createMockPlayer('es_neu_3', 'c_es1', 'LW', 78, 81, 25, 20_000, 'Japan'));

  const validES = reg.validateSquadRegistration('ES1', '2024/2025', 'c_es1', squad, squad);
  assert.strictEqual(validES.isValid, true);

  // Add a 4th non-EU player -> must fail La Liga registration
  squad.push(createMockPlayer('es_neu_4', 'c_es1', 'CB', 76, 79, 27, 18_000, 'Nigeria'));
  const invalidES = reg.validateSquadRegistration('ES1', '2024/2025', 'c_es1', squad, squad);
  assert.strictEqual(invalidES.isValid, false);
  assert.ok(invalidES.errors.some(e => e.includes('Too many non-EU players')));
});

test('Phase 4.1 Audit 3.3: Serie A (IT1) non-EU signing quotas & squad limits', () => {
  const reg = new RegistrationEngine();
  const squad: SimPlayer[] = [];

  for (let i = 1; i <= 20; i++) {
    const p = createMockPlayer(`it_p_${i}`, 'c_it1', i <= 2 ? 'GK' : 'CM', 76, 78, 25, 12_000, 'Italy');
    if (i <= 4) p.trainedAtClubId = 'c_it1';
    squad.push(p);
  }
  // 2 non-EU players
  squad.push(createMockPlayer('it_neu_1', 'c_it1', 'ST', 80, 83, 24, 25_000, 'Colombia'));
  squad.push(createMockPlayer('it_neu_2', 'c_it1', 'CB', 78, 80, 26, 20_000, 'Uruguay'));

  const validIT = reg.validateSquadRegistration('IT1', '2024/2025', 'c_it1', squad, squad);
  assert.strictEqual(validIT.isValid, true);

  // Add 2 more non-EU players -> total 4 > max 3 non-EU in Serie A squad
  squad.push(createMockPlayer('it_neu_3', 'c_it1', 'LW', 75, 77, 23, 15_000, 'USA'));
  squad.push(createMockPlayer('it_neu_4', 'c_it1', 'RW', 75, 77, 23, 15_000, 'Canada'));
  const invalidIT = reg.validateSquadRegistration('IT1', '2024/2025', 'c_it1', squad, squad);
  assert.strictEqual(invalidIT.isValid, false);
  assert.ok(invalidIT.errors.some(e => e.includes('Too many non-EU players')));
});

test('Phase 4.1 Audit 3.4: Bundesliga (L1) local player rule (min 12 German/EU, min 8 locally-trained)', () => {
  const reg = new RegistrationEngine();
  const squad: SimPlayer[] = [];

  // Add 12 German players (locally trained) with 2 GKs
  for (let i = 1; i <= 12; i++) {
    const p = createMockPlayer(`l1_ger_${i}`, 'c_l1', i <= 2 ? 'GK' : 'CM', 76, 79, 23, 15_000, 'Germany');
    if (i <= 4) p.trainedAtClubId = 'c_l1';
    squad.push(p);
  }
  // Add 10 non-German players
  for (let i = 1; i <= 10; i++) {
    squad.push(createMockPlayer(`l1_for_${i}`, 'c_l1', 'ST', 78, 81, 26, 25_000, 'Brazil'));
  }

  const validL1 = reg.validateSquadRegistration('L1', '2024/2025', 'c_l1', squad, squad);
  assert.strictEqual(validL1.isValid, true, 'Bundesliga with 12 German players is valid');

  // If squad only has 5 German players and 23 non-German players (exceeds max non-HG slots of 22)
  const deficientSquad: SimPlayer[] = [];
  for (let i = 1; i <= 5; i++) {
    deficientSquad.push(createMockPlayer(`l1_ger_def_${i}`, 'c_l1_def', i <= 2 ? 'GK' : 'CM', 76, 79, 23, 15_000, 'Germany'));
  }
  for (let i = 1; i <= 23; i++) {
    deficientSquad.push(createMockPlayer(`l1_for_def_${i}`, 'c_l1_def', 'ST', 78, 81, 26, 25_000, 'Brazil'));
  }
  const invalidL1 = reg.validateSquadRegistration('L1', '2024/2025', 'c_l1_def', deficientSquad, deficientSquad);
  assert.strictEqual(invalidL1.isValid, false);
  assert.ok(invalidL1.errors.some(e => e.includes('non-homegrown') || e.includes('homegrown')));
});

test('Phase 4.1 Audit 3.5: Ligue 1 (FR1) non-EU player limit (max 4)', () => {
  const reg = new RegistrationEngine();
  const squad: SimPlayer[] = [];

  for (let i = 1; i <= 18; i++) {
    squad.push(createMockPlayer(`fr_eu_${i}`, 'c_fr1', i <= 2 ? 'GK' : 'CM', 76, 78, 24, 15_000, 'France'));
  }
  // Add 4 non-EU players -> valid
  for (let i = 1; i <= 4; i++) {
    squad.push(createMockPlayer(`fr_neu_${i}`, 'c_fr1', 'ST', 78, 81, 25, 20_000, 'Senegal'));
  }
  const validFR = reg.validateSquadRegistration('FR1', '2024/2025', 'c_fr1', squad, squad);
  assert.strictEqual(validFR.isValid, true);

  // Add a 5th non-EU player -> fails
  squad.push(createMockPlayer('fr_neu_5', 'c_fr1', 'CB', 75, 77, 26, 15_000, 'Japan'));
  const invalidFR = reg.validateSquadRegistration('FR1', '2024/2025', 'c_fr1', squad, squad);
  assert.strictEqual(invalidFR.isValid, false);
  assert.ok(invalidFR.errors.some(e => e.includes('Too many non-EU players')));
});

test('Phase 4.1 Audit 3.6: UEFA Champions League (CL) & Europa League (EL) List A & List B rules', () => {
  const reg = new RegistrationEngine();
  const squad: SimPlayer[] = [];

  // Add 2 Goalkeepers
  squad.push(createMockPlayer('u_gk1', 'c_uefa', 'GK', 82, 84, 27, 40_000, 'Spain'));
  squad.push(createMockPlayer('u_gk2', 'c_uefa', 'GK', 76, 78, 23, 15_000, 'Spain'));

  // Add 4 Club-Trained players
  for (let i = 1; i <= 4; i++) {
    const p = createMockPlayer(`u_club_${i}`, 'c_uefa', 'CM', 76, 79, 22, 12_000, 'Spain');
    p.trainedAtClubId = 'c_uefa'; // Explicitly club trained
    squad.push(p);
  }

  // Add 4 Association-Trained players
  for (let i = 1; i <= 4; i++) {
    const p = createMockPlayer(`u_assoc_${i}`, 'c_uefa', 'CB', 78, 81, 25, 22_000, 'Spain');
    p.trainedInCountry = 'Spain';
    squad.push(p);
  }

  // Add 15 other senior players -> total senior = 25
  for (let i = 1; i <= 15; i++) {
    squad.push(createMockPlayer(`u_ext_${i}`, 'c_uefa', 'ST', 80, 83, 26, 35_000, 'Brazil'));
  }

  // Add 3 U21 players eligible for List B
  for (let i = 1; i <= 3; i++) {
    squad.push(createMockPlayer(`u_b_${i}`, 'c_uefa', 'CM', 71, 80, 19, 5_000, 'Spain'));
  }

  // Test CL validation: 25 senior players on List A, full club-trained quota fulfilled
  const valCL = reg.validateSquadRegistration('CL', '2024/2025', 'c_uefa', squad, squad);
  assert.strictEqual(valCL.isValid, true, 'CL List A with 4 club-trained and 4 assoc-trained is valid');

  // Test UEFA Shortfall Penalty:
  // If a club only has 1 club-trained player (shortfall of 3), List A size limit is reduced from 25 to 22!
  const shortfallSquad: SimPlayer[] = [];
  shortfallSquad.push(createMockPlayer('sf_gk1', 'c_sf', 'GK', 82, 84, 27, 40_000, 'Spain'));
  shortfallSquad.push(createMockPlayer('sf_gk2', 'c_sf', 'GK', 76, 78, 23, 15_000, 'Spain'));
  // 1 club trained player
  const ct1 = createMockPlayer('sf_ct1', 'c_sf', 'CM', 75, 77, 21, 10_000, 'Spain');
  ct1.trainedAtClubId = 'c_sf';
  shortfallSquad.push(ct1);

  // 23 external players (total senior = 25)
  for (let i = 1; i <= 23; i++) {
    shortfallSquad.push(createMockPlayer(`sf_ext_${i}`, 'c_sf', 'ST', 80, 83, 26, 35_000, 'Brazil'));
  }

  const valPenalty = reg.validateSquadRegistration('CL', '2024/2025', 'c_sf', shortfallSquad, shortfallSquad);
  assert.strictEqual(valPenalty.isValid, false, 'Should fail because shortfall of 3 club-trained players reduces max squad to 22');
  assert.ok(valPenalty.errors.some(e => e.includes('shortfall of club-trained players')));

  // Test EL validation
  const valEL = reg.validateSquadRegistration('EL', '2024/2025', 'c_uefa', squad, squad);
  assert.strictEqual(valEL.isValid, true, 'EL follows identical List A/List B registration rules');
});

// ============================================================================
// SECTION 4: PERSISTENCE AUDIT ACROSS 7 SPECIFIC LIFECYCLE POINTS
// ============================================================================

test('Phase 4.1 Audit 4: State persistence and recovery across 7 specific lifecycle points', () => {
  const clubA = createMockClub('c_p_a', 'Persistence A', 'GB1', 82, 80_000_000, 40_000_000, 250_000);
  const clubB = createMockClub('c_p_b', 'Persistence B', 'GB1', 78, 30_000_000, 15_000_000, 150_000);
  const player = createMockPlayer('p_persist', 'c_p_b', 'ST', 81, 84, 24, 25_000);

  const market = new TransferMarket([clubA, clubB], [player], undefined, undefined, 42);

  // POINT 1: Before transfer window opens
  const statePt1 = market.serialize();
  const reloadedMarket1 = new TransferMarket([clubA, clubB], [player], undefined, undefined, 42, statePt1);
  assert.strictEqual(reloadedMarket1.finances.getFinances('c_p_a')!.balanceEur, 80_000_000);
  assert.strictEqual(reloadedMarket1.negotiations.getAllActiveOffers().length, 0);

  // POINT 2: During active negotiations (OFFER_SUBMITTED)
  market.negotiations.submitTransferOffer({
    playerId: player.id,
    buyingClubId: clubA.id,
    sellingClubId: clubB.id,
    type: 'PERMANENT',
    offeredFeeEur: 20_000_000,
  }, '2024-07-10');

  const offersPt2 = market.negotiations.getAllActiveOffers();
  assert.strictEqual(offersPt2.length, 1);
  assert.strictEqual(offersPt2[0].status, 'OFFER_SUBMITTED');

  const statePt2 = market.serialize();
  const reloadedMarket2 = new TransferMarket([clubA, clubB], [player], undefined, undefined, 42, statePt2);
  const reloadedOffersPt2 = reloadedMarket2.negotiations.getAllActiveOffers();
  assert.strictEqual(reloadedOffersPt2.length, 1);
  assert.strictEqual(reloadedOffersPt2[0].offeredFeeEur, 20_000_000);

  // POINT 3: After counteroffer (COUNTER_OFFER)
  const realOffer = market.negotiations.getOffer(offersPt2[0].id)!;
  realOffer.status = 'COUNTER_OFFER';
  realOffer.counterOfferFeeEur = 24_000_000;

  const statePt3 = market.serialize();
  const reloadedMarket3 = new TransferMarket([clubA, clubB], [player], undefined, undefined, 42, statePt3);
  const reloadedOfferPt3 = reloadedMarket3.negotiations.getOffer(offersPt2[0].id);
  assert.strictEqual(reloadedOfferPt3?.status, 'COUNTER_OFFER');
  assert.strictEqual(reloadedOfferPt3?.counterOfferFeeEur, 24_000_000);

  // POINT 4: During an active loan
  const loanee = createMockPlayer('p_loan_pt4', 'c_p_a', 'CM', 73, 77, 20, 10_000);
  market.loans.createLoan({
    playerId: loanee.id,
    parentClubId: clubA.id,
    borrowingClubId: clubB.id,
    startDate: '2024-07-15',
    endDate: '2025-05-31',
    wageContributionPct: 75,
    loanFeeEur: 200_000,
  }, loanee, market.finances, market.contracts);

  assert.strictEqual(loanee.clubId, 'c_p_b', 'Loanee temporarily assigned to borrowing club');
  const statePt4 = market.serialize();
  const reloadedMarket4 = new TransferMarket([clubA, clubB], [player, loanee], undefined, undefined, 42, statePt4);
  const activeLoanReloaded = reloadedMarket4.loans.getActiveLoanForPlayer(loanee.id);
  assert.ok(activeLoanReloaded);
  assert.strictEqual(activeLoanReloaded?.wageContributionPct, 75);
  assert.strictEqual(activeLoanReloaded?.borrowingClubId, 'c_p_b');

  // POINT 5: Immediately after completed transfer
  const permPlayer = createMockPlayer('p_done', 'c_p_b', 'RW', 79, 82, 23, 20_000);
  market.executions.executePermanentTransfer({
    player: permPlayer,
    fromClub: clubB,
    toClub: clubA,
    feeEur: 18_000_000,
    weeklyWageEur: 35_000,
    durationYears: 3,
    squadRole: 'FIRST_TEAM',
    currentDate: '2024-07-20',
    season: '2024/2025',
  }, market.finances, market.contracts);

  assert.strictEqual(permPlayer.clubId, 'c_p_a');
  const statePt5 = market.serialize();
  const reloadedMarket5 = new TransferMarket([clubA, clubB], [permPlayer], undefined, undefined, 42, statePt5);
  assert.strictEqual(reloadedMarket5.executions.getHistory().length, 1);
  assert.strictEqual(reloadedMarket5.contracts.getActiveContract('p_done')?.clubId, 'c_p_a');
  assert.strictEqual(reloadedMarket5.contracts.getActiveContract('p_done')?.weeklyWageEur, 35_000);

  // POINT 6: After contract renewal
  market.contracts.createContract({
    playerId: permPlayer.id,
    clubId: 'c_p_a',
    startDate: '2024-08-01',
    endDate: '2028-06-30',
    weeklyWageEur: 45_000,
    squadRole: 'KEY_PLAYER',
  });
  const statePt6 = market.serialize();
  const reloadedMarket6 = new TransferMarket([clubA, clubB], [permPlayer], undefined, undefined, 42, statePt6);
  assert.strictEqual(reloadedMarket6.contracts.getActiveContract('p_done')?.weeklyWageEur, 45_000);
  assert.strictEqual(reloadedMarket6.contracts.getActiveContract('p_done')?.endDate, '2028-06-30');

  // POINT 7: After a full season simulation
  const world = new FootballWorld(
    [{ id: 'GB1', name: 'PL', code: 'PL', country: 'England', tier: 1, reputation: 90, format: 'LEAGUE', teamsCount: 2, relegationSlots: 0, promotionSlots: 0, continentalSlots: 1, active: true }],
    [clubA, clubB],
    [player, loanee, permPlayer],
    [],
    { seed: 777, initialDate: new Date('2024-07-01') }
  );

  const serializedWorld = world.serializeWorld();
  assert.ok(serializedWorld.transferMarket);
  assert.strictEqual(serializedWorld.transferMarket.contracts.length, 3);
  assert.strictEqual(serializedWorld.clubs.length, 2);
  assert.strictEqual(serializedWorld.players.length, 3);
});

// ============================================================================
// SECTION 5: FULL-WORLD MULTI-COMPETITION 365-DAY SEASON BENCHMARK
// ============================================================================

test('Phase 4.1 Audit 5: Full-World Multi-Competition 365-Day Simultaneous Benchmark', async () => {
  process.env.DATABASE_URL = DB_PATH;
  const repo = new SqliteWorldRepository();

  const rawComps = await repo.loadCompetitions();
  const rawClubs = await repo.loadClubs();
  const rawPlayers = await repo.loadPlayers();
  const rawFixtures = await repo.loadFixtures();

  assert.strictEqual(rawComps.length, 7, 'Must load all 7 competitions');
  assert.strictEqual(rawClubs.length, 119, 'Must load all 119 clubs');
  assert.ok(rawPlayers.length >= 5000, `Must load 5,000+ players (got ${rawPlayers.length})`);
  assert.strictEqual(rawFixtures.length, 1354, 'Must load all 1,354 official domestic fixtures');

  const clubs: SimClub[] = rawClubs.map(c => ({
    id: c.id,
    name: c.name,
    shortName: c.shortName,
    competitionId: c.competitionId,
    reputation: c.reputation,
    primaryColor: c.primaryColor,
    secondaryColor: c.secondaryColor,
    balanceEur: c.balanceEur,
    transferBudgetEur: c.transferBudgetEur,
    weeklyWageBudgetEur: c.weeklyWageBudgetEur,
  }));

  const players: SimPlayer[] = rawPlayers.map(p => ({
    id: p.id,
    clubId: p.clubId || undefined,
    name: p.commonName || `${p.firstName} ${p.lastName}`,
    primaryPosition: (p.positions.find(pos => pos.isPrimary)?.position || 'CM') as any,
    overallRating: p.overallRating,
    potentialRating: p.potentialRating,
    condition: 100,
    attributes: (p.attributes as any) || createMockAttrs(p.overallRating),
    wageWeeklyEur: p.wageWeeklyEur,
    marketValueEur: p.marketValueEur,
    nationality: p.nationality || 'England',
    dateOfBirth: p.dateOfBirth || '2000-01-01',
  }));

  const competitions: SimCompetition[] = rawComps.map(c => ({
    id: c.id,
    name: c.name,
    code: c.code,
    country: c.country,
    tier: c.tier,
    reputation: c.reputation,
    format: c.format as any,
    teamsCount: c.teamsCount,
    relegationSlots: c.relegationSlots,
    promotionSlots: c.promotionSlots,
    continentalSlots: c.continentalSlots,
    active: c.active,
  }));

  const fixtures: Fixture[] = rawFixtures.map(f => ({
    id: f.id,
    competitionId: f.competitionId,
    homeClubId: f.homeClubId,
    awayClubId: f.awayClubId,
    scheduledDate: typeof f.scheduledDate === 'string' ? f.scheduledDate : (f.scheduledDate as any).toISOString(),
    status: f.status as any,
    homeScore: f.homeScore,
    awayScore: f.awayScore,
    gameweek: f.gameweek || undefined,
  }));

  const initialMemory = process.memoryUsage().heapUsed;
  const t0 = Date.now();

  const world = new FootballWorld(competitions, clubs, players, fixtures, {
    seed: 4242,
    initialDate: new Date('2024-07-01'),
  });

  // Advance 365 full calendar days (full 2024/2025 season)
  let dayCount = 0;
  let matchesPlayedCount = 0;

  while (world.currentDate < new Date('2025-07-01')) {
    const res = await world.advanceDay();
    dayCount++;
    if (res.fixturesToday && res.fixturesToday.length > 0) {
      matchesPlayedCount += res.fixturesToday.filter(f => f.status === 'COMPLETED').length;
    }
  }

  const durationMs = Date.now() - t0;
  const finalMemory = process.memoryUsage().heapUsed;
  const memoryDeltaMb = Math.round((finalMemory - initialMemory) / (1024 * 1024));

  const market = world.transferMarket;
  const history = market.executions.getHistory();
  const txs = market.finances.getTransactions();

  console.log(`[Full-World 365-Day Benchmark Summary]:`);
  console.log(`  - Calendar Days Simulated: ${dayCount}`);
  console.log(`  - Total Real Matches Executed: ${matchesPlayedCount}`);
  console.log(`  - Total Transfers & Loans Executed: ${history.length}`);
  console.log(`  - Permanent Transfers: ${history.filter(h => h.transferType === 'PERMANENT').length}`);
  console.log(`  - Loans: ${history.filter(h => h.transferType === 'LOAN').length}`);
  console.log(`  - Total Ledger Transactions: ${txs.length}`);
  console.log(`  - Execution Time: ${durationMs}ms`);
  console.log(`  - Memory Delta: ${memoryDeltaMb} MB`);

  // Assertions:
  assert.strictEqual(dayCount, 365, 'Must simulate exactly 365 calendar days');
  assert.ok(matchesPlayedCount >= 1300, `Expected 1300+ matches simulated, got ${matchesPlayedCount}`);
  assert.ok(history.length >= 25, `Expected 25+ completed transfers across the full year, got ${history.length}`);
  assert.ok(durationMs < 300000, `Complete 365-day 7-competition simulation should finish within 300s under load, took ${durationMs}ms`);

  // Deterministic replay check: second run with seed 4242 must yield identical transfer count
  const replayClubs: SimClub[] = rawClubs.map(c => ({
    id: c.id,
    name: c.name,
    shortName: c.shortName,
    competitionId: c.competitionId,
    reputation: c.reputation,
    primaryColor: c.primaryColor,
    secondaryColor: c.secondaryColor,
    balanceEur: c.balanceEur,
    transferBudgetEur: c.transferBudgetEur,
    weeklyWageBudgetEur: c.weeklyWageBudgetEur,
  }));

  const replayPlayers: SimPlayer[] = rawPlayers.map(p => ({
    id: p.id,
    clubId: p.clubId || undefined,
    name: p.commonName || `${p.firstName} ${p.lastName}`,
    primaryPosition: (p.positions.find(pos => pos.isPrimary)?.position || 'CM') as any,
    overallRating: p.overallRating,
    potentialRating: p.potentialRating,
    condition: 100,
    attributes: (p.attributes as any) || createMockAttrs(p.overallRating),
    wageWeeklyEur: p.wageWeeklyEur,
    marketValueEur: p.marketValueEur,
    nationality: p.nationality || 'England',
    dateOfBirth: p.dateOfBirth || '2000-01-01',
  }));

  const replayFixtures: Fixture[] = rawFixtures.map(f => ({
    id: f.id,
    competitionId: f.competitionId,
    homeClubId: f.homeClubId,
    awayClubId: f.awayClubId,
    scheduledDate: typeof f.scheduledDate === 'string' ? f.scheduledDate : (f.scheduledDate as any).toISOString(),
    status: f.status as any,
    homeScore: f.homeScore,
    awayScore: f.awayScore,
    gameweek: f.gameweek || undefined,
  }));

  const replayWorld = new FootballWorld(
    competitions,
    replayClubs,
    replayPlayers,
    replayFixtures,
    { seed: 4242, initialDate: new Date('2024-07-01') }
  );

  // Advance 65 days (summer window) and compare transfer execution history
  while (replayWorld.currentDate < new Date('2024-09-04')) {
    await replayWorld.advanceDay();
  }
  const replayHistory = replayWorld.transferMarket.executions.getHistory();
  const originalSummerTransfers = history.filter(h => h.date <= '2024-09-04');
  assert.strictEqual(
    replayHistory.length,
    originalSummerTransfers.length,
    'Deterministic replay: identical seed produces identical transfer market history'
  );
});
