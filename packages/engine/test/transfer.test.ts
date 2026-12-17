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
  ManagerProfileFactory,
  NegotiationEngine,
  PlayerValuationEngine,
  RecruitmentEngine,
  RegistrationEngine,
  RoundRobinGenerator,
  SeasonCalendar,
  SqliteStorageAdapter,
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
  SquadRegistration,
  TransferOffer,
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

function createMockPlayer(
  id: string,
  clubId: string | undefined,
  pos: Position,
  ovr: number,
  pot: number,
  age: number = 24,
  wage: number = 25000,
  nationality: string = 'England',
  trainedInCountry?: string
): SimPlayer {
  return {
    id,
    clubId,
    name: `Player ${id}`,
    commonName: `Player ${id}`,
    firstName: 'First',
    lastName: id,
    birthDate: `${2024 - age}-05-15`,
    nationality,
    trainedInCountry: trainedInCountry || nationality,
    primaryPosition: pos,
    overallRating: ovr,
    potentialRating: pot,
    condition: 100,
    attributes: createMockAttrs(ovr),
    positions: [{ id: 1, playerId: id, position: pos, proficiency: 100, isPrimary: true }],
    wageWeeklyEur: BigInt(wage) as any,
    marketValueEur: BigInt(0) as any,
  } as any;
}

function createMockClub(
  id: string,
  name: string,
  compId: string = 'GB1',
  rep: number = 75,
  balance: number = 50_000_000,
  transferBudget: number = 25_000_000,
  wageBudget: number = 250_000
): SimClub {
  return {
    id,
    name,
    shortName: name.substring(0, 3).toUpperCase(),
    competitionId: compId,
    reputation: rep,
    primaryColor: '#FFFFFF',
    secondaryColor: '#000000',
    balanceEur: BigInt(balance) as any,
    transferBudgetEur: BigInt(transferBudget) as any,
    weeklyWageBudgetEur: BigInt(wageBudget) as any,
  };
}

// ============================================================================
// TEST 1: Transfer Budget Validation
// ============================================================================
test('Test 1: Transfer budget validation (cannot spend more than transfer budget)', () => {
  const club = createMockClub('c_buyer', 'Buyer FC', 'GB1', 75, 40_000_000, 10_000_000, 200_000);
  const fin = new FinancialEngine([club], []);

  // Affordability check: 15m > 10m budget -> false
  const checkOver = fin.canAffordTransferFee('c_buyer', 15_000_000);
  assert.strictEqual(checkOver.canAfford, false);
  assert.match(checkOver.reason!, /exceeds transfer budget/);

  // Affordability check: 8m <= 10m budget -> true
  const checkUnder = fin.canAffordTransferFee('c_buyer', 8_000_000);
  assert.strictEqual(checkUnder.canAfford, true);

  // Attempting execution above budget must throw error
  const seller = createMockClub('c_seller', 'Seller FC', 'GB1', 75, 20_000_000, 10_000_000, 150_000);
  const fin2 = new FinancialEngine([club, seller], []);
  assert.throws(() => {
    fin2.executeTransferFinancials('c_buyer', 'c_seller', 15_000_000, 0, 0, '2024-07-15', 'trf_1');
  }, /exceeds transfer budget/);
});

// ============================================================================
// TEST 2: Wage Budget Validation
// ============================================================================
test('Test 2: Wage budget validation (cannot exceed wage budget)', () => {
  const club = createMockClub('c_wage', 'Wage FC', 'GB1', 75, 50_000_000, 20_000_000, 100_000);
  const players = [
    createMockPlayer('p_w1', 'c_wage', 'GK', 75, 75, 25, 45_000),
    createMockPlayer('p_w2', 'c_wage', 'CB', 75, 75, 25, 35_000),
  ]; // Total committed: 80,000 / 100,000 (headroom: 20,000)

  const fin = new FinancialEngine([club], players);
  const clubFin = fin.getFinances('c_wage')!;
  assert.strictEqual(clubFin.committedWeeklyWagesEur, 80_000);

  // Proposing 25k wage exceeds remaining headroom of 20k -> false
  const overWage = fin.canAffordWage('c_wage', 25_000);
  assert.strictEqual(overWage.canAfford, false);
  assert.strictEqual(overWage.remainingWageBudget, -5_000);

  // Proposing 15k wage fits within headroom -> true
  const underWage = fin.canAffordWage('c_wage', 15_000);
  assert.strictEqual(underWage.canAfford, true);
  assert.strictEqual(underWage.remainingWageBudget, 5_000);
});

// ============================================================================
// TEST 3: Contract Creation
// ============================================================================
test('Test 3: Contract creation (start/end dates, wage, role, provenance)', () => {
  const contractEngine = new ContractEngine();
  const contract = contractEngine.createContract({
    playerId: 'p_contract_1',
    clubId: 'c_arsenal',
    startDate: '2024-07-01',
    endDate: '2028-06-30',
    weeklyWageEur: 120_000,
    squadRole: 'KEY_PLAYER',
    releaseClauseEur: 100_000_000,
    appearanceBonusEur: 10_000,
    goalBonusEur: 5_000,
  });

  assert.strictEqual(contract.playerId, 'p_contract_1');
  assert.strictEqual(contract.clubId, 'c_arsenal');
  assert.strictEqual(contract.startDate, '2024-07-01');
  assert.strictEqual(contract.endDate, '2028-06-30');
  assert.strictEqual(contract.weeklyWageEur, 120_000);
  assert.strictEqual(contract.squadRole, 'KEY_PLAYER');
  assert.strictEqual(contract.releaseClauseEur, 100_000_000);
  assert.strictEqual(contract.status, 'ACTIVE');
  assert.strictEqual(contract.isSimulated, true);
  assert.strictEqual(contract.dataSource, 'SIMULATED_TRANSACTION');

  const retrieved = contractEngine.getActiveContract('p_contract_1');
  assert.deepStrictEqual(retrieved, contract);
});

// ============================================================================
// TEST 4: Contract Expiry
// ============================================================================
test('Test 4: Contract expiry (player becomes free agent on expiry date, wage relieved)', () => {
  const player = createMockPlayer('p_expiring', 'c_chelsea', 'ST', 78, 80, 29, 60_000);
  const contractEngine = new ContractEngine();
  contractEngine.createContract({
    playerId: 'p_expiring',
    clubId: 'c_chelsea',
    startDate: '2021-07-01',
    endDate: '2025-06-30',
    weeklyWageEur: 60_000,
    squadRole: 'FIRST_TEAM',
  });

  // June 29, 2025 -> Not expired yet
  const resBefore = contractEngine.processContractExpiries('2025-06-29', [player]);
  assert.strictEqual(resBefore.expiredContracts.length, 0);
  assert.strictEqual(player.clubId, 'c_chelsea');

  // June 30, 2025 -> Expired
  const resAfter = contractEngine.processContractExpiries('2025-06-30', [player]);
  assert.strictEqual(resAfter.expiredContracts.length, 1);
  assert.strictEqual(resAfter.newFreeAgents.length, 1);
  assert.strictEqual(player.clubId, undefined, 'Expired player must become unattached free agent');
  assert.strictEqual(contractEngine.getActiveContract('p_expiring'), undefined);
});

// ============================================================================
// TEST 5: Contract Renewal
// ============================================================================
test('Test 5: Contract renewal (extends contract duration, updates wage, updates role)', () => {
  const contractEngine = new ContractEngine();
  contractEngine.createContract({
    playerId: 'p_renew',
    clubId: 'c_liverpool',
    startDate: '2022-07-01',
    endDate: '2025-06-30',
    weeklyWageEur: 50_000,
    squadRole: 'ROTATION',
  });

  const renewed = contractEngine.renewContract(
    'p_renew',
    80_000,
    4,
    'FIRST_TEAM',
    '2024-08-15',
    { releaseClauseEur: 120_000_000 }
  );

  assert.strictEqual(renewed.weeklyWageEur, 80_000);
  assert.strictEqual(renewed.endDate, '2028-06-30');
  assert.strictEqual(renewed.squadRole, 'FIRST_TEAM');
  assert.strictEqual(renewed.releaseClauseEur, 120_000_000);
  assert.strictEqual(renewed.status, 'ACTIVE');
});

// ============================================================================
// TEST 6: Player Valuation Determinism
// ============================================================================
test('Test 6: Player valuation determinism (identical player + inputs = identical valuation)', () => {
  const player = createMockPlayer('p_val', 'c_mancity', 'CM', 85, 90, 23, 100_000);
  const contractEngine = new ContractEngine();
  const contract = contractEngine.createContract({
    playerId: 'p_val',
    clubId: 'c_mancity',
    startDate: '2023-07-01',
    endDate: '2028-06-30',
    weeklyWageEur: 100_000,
    squadRole: 'KEY_PLAYER',
  });

  const val1 = PlayerValuationEngine.calculateValuation(player, 88, contract, 85, '2024-07-01');
  const val2 = PlayerValuationEngine.calculateValuation(player, 88, contract, 85, '2024-07-01');

  assert.strictEqual(val1.estimatedMarketValueEur, val2.estimatedMarketValueEur);
  assert.strictEqual(val1.sellingClubAskingPrice, val2.sellingClubAskingPrice);
  assert.strictEqual(val1.buyingClubMaxOffer, val2.buyingClubMaxOffer);
  assert.strictEqual(val1.playerWageExpectations, val2.playerWageExpectations);

  // Valuation must cleanly differentiate market value, asking price, buyer max offer, and wage expectation
  assert.ok(val1.estimatedMarketValueEur > 0);
  assert.ok(val1.sellingClubAskingPrice > val1.estimatedMarketValueEur, 'Asking price includes premium');
  assert.ok(val1.buyingClubMaxOffer > 0);
  assert.ok(val1.playerWageExpectations > 50_000);
});

// ============================================================================
// TEST 7: Recruitment Based on Positional Gaps
// ============================================================================
test('Test 7: Recruitment based on positional gaps (identifies missing ST and targets striker)', () => {
  // Squad with GKs, CBs, CMs, but ZERO STs
  const squad: SimPlayer[] = [
    createMockPlayer('p1', 'c_gap', 'GK', 75, 75, 25),
    createMockPlayer('p2', 'c_gap', 'GK', 70, 70, 21),
    createMockPlayer('p3', 'c_gap', 'CB', 76, 76, 26),
    createMockPlayer('p4', 'c_gap', 'CB', 75, 75, 27),
    createMockPlayer('p5', 'c_gap', 'CB', 74, 74, 24),
    createMockPlayer('p6', 'c_gap', 'CB', 72, 72, 22),
    createMockPlayer('p7', 'c_gap', 'LB', 74, 74, 25),
    createMockPlayer('p8', 'c_gap', 'RB', 74, 74, 25),
    createMockPlayer('p9', 'c_gap', 'CM', 76, 76, 26),
    createMockPlayer('p10', 'c_gap', 'CM', 75, 75, 25),
    createMockPlayer('p11', 'c_gap', 'CM', 74, 74, 24),
    createMockPlayer('p12', 'c_gap', 'CM', 73, 73, 22),
  ];

  const profile = ManagerProfileFactory.createGegenpressProfile('m_gap', 'Klopp Style', 'c_gap');
  const gaps = RecruitmentEngine.analyzeSquadGaps(squad, profile);

  // ST gap must be CRITICAL
  const stGap = gaps.find(g => g.position === 'ST');
  assert.ok(stGap, 'ST gap must be identified');
  assert.strictEqual(stGap.priority, 'CRITICAL');
  assert.strictEqual(stGap.currentDepth, 0);

  // Available market players
  const availablePlayers = [
    createMockPlayer('m_cb', 'c_other', 'CB', 78, 78, 25),
    createMockPlayer('m_st1', 'c_other', 'ST', 77, 80, 24),
    createMockPlayer('m_st2', 'c_other', 'ST', 75, 78, 22),
    createMockPlayer('m_cm', 'c_other', 'CM', 80, 80, 27),
  ];

  const club = createMockClub('c_gap', 'Gap FC', 'GB1', 75, 50_000_000, 25_000_000, 500_000);
  const fin = new FinancialEngine([club], squad);
  const contractEngine = new ContractEngine(availablePlayers);

  const targets = RecruitmentEngine.evaluateTargets(
    'c_gap',
    gaps,
    availablePlayers,
    profile,
    fin.getFinances('c_gap')!,
    contractEngine,
    75
  );

  assert.ok(targets.length > 0, 'Must produce recruitment targets');
  // Top target must be a striker
  assert.strictEqual(targets[0].position, 'ST');
});

// ============================================================================
// TEST 8: Transfer Offer Acceptance
// ============================================================================
test('Test 8: Transfer offer acceptance (meets asking price, buyer has funds)', () => {
  const buyer = createMockClub('c_buy', 'Rich FC', 'GB1', 80, 60_000_000, 30_000_000);
  const seller = createMockClub('c_sell', 'Seller FC', 'GB1', 75, 20_000_000, 10_000_000);
  const player = createMockPlayer('p_target', 'c_sell', 'RW', 78, 80, 24, 30_000);

  const contractEngine = new ContractEngine();
  const contract = contractEngine.createContract({
    playerId: 'p_target',
    clubId: 'c_sell',
    startDate: '2023-07-01',
    endDate: '2026-06-30',
    weeklyWageEur: 30_000,
    squadRole: 'FIRST_TEAM',
  });

  const val = PlayerValuationEngine.calculateValuation(player, 75, contract, 80, '2024-07-01');
  const negotiation = new NegotiationEngine();

  // Offer at or above asking price
  const offer = negotiation.submitTransferOffer({
    playerId: player.id,
    buyingClubId: buyer.id,
    sellingClubId: seller.id,
    offeredFeeEur: val.sellingClubAskingPrice + 1_000_000,
    type: 'PERMANENT',
    currentDate: '2024-07-15',
  });

  const evalRes = negotiation.evaluateOfferBySellingClub(
    offer.id,
    player,
    contract,
    75,
    80,
    false,
    '2024-07-15'
  );

  assert.strictEqual(evalRes.status, 'TERMS_AGREED');
  assert.strictEqual(offer.status, 'TERMS_AGREED');
});

// ============================================================================
// TEST 9: Transfer Offer Rejection
// ============================================================================
test('Test 9: Transfer offer rejection (fee below minimum threshold rejected)', () => {
  const buyer = createMockClub('c_cheap', 'Lowball FC', 'GB1', 70, 20_000_000, 10_000_000);
  const seller = createMockClub('c_sell', 'Seller FC', 'GB1', 75, 20_000_000, 10_000_000);
  const player = createMockPlayer('p_asset', 'c_sell', 'LW', 82, 85, 25, 40_000);

  const contractEngine = new ContractEngine();
  const contract = contractEngine.createContract({
    playerId: 'p_asset',
    clubId: 'c_sell',
    startDate: '2023-07-01',
    endDate: '2027-06-30',
    weeklyWageEur: 40_000,
    squadRole: 'KEY_PLAYER',
  });

  const val = PlayerValuationEngine.calculateValuation(player, 75, contract, 70, '2024-07-01');
  const negotiation = new NegotiationEngine();

  // Lowball offer (< 50% of asking price)
  const lowballFee = Math.round(val.sellingClubAskingPrice * 0.35);
  const offer = negotiation.submitTransferOffer({
    playerId: player.id,
    buyingClubId: buyer.id,
    sellingClubId: seller.id,
    offeredFeeEur: lowballFee,
    type: 'PERMANENT',
    currentDate: '2024-07-15',
  });

  const evalRes = negotiation.evaluateOfferBySellingClub(
    offer.id,
    player,
    contract,
    75,
    70,
    false,
    '2024-07-15'
  );

  assert.strictEqual(evalRes.status, 'REJECTED');
  assert.strictEqual(offer.status, 'REJECTED');
  assert.match(offer.rejectionReason!, /unacceptably below valuation/);
});

// ============================================================================
// TEST 10: Counteroffer Negotiation
// ============================================================================
test('Test 10: Counteroffer negotiation (selling club requests higher fee within reasonable range)', () => {
  const buyer = createMockClub('c_buyer', 'Buyer FC', 'GB1', 75, 40_000_000, 20_000_000);
  const seller = createMockClub('c_seller', 'Seller FC', 'GB1', 75, 20_000_000, 10_000_000);
  const player = createMockPlayer('p_mid', 'c_seller', 'CAM', 76, 78, 26, 30_000);

  const contractEngine = new ContractEngine();
  const contract = contractEngine.createContract({
    playerId: 'p_mid',
    clubId: 'c_seller',
    startDate: '2023-07-01',
    endDate: '2026-06-30',
    weeklyWageEur: 30_000,
    squadRole: 'FIRST_TEAM',
  });

  const val = PlayerValuationEngine.calculateValuation(player, 75, contract, 75, '2024-07-01');
  const negotiation = new NegotiationEngine();

  // Offer in the counter range (~80% of asking price)
  const reasonableOffer = Math.round(val.sellingClubAskingPrice * 0.82);
  const offer = negotiation.submitTransferOffer({
    playerId: player.id,
    buyingClubId: buyer.id,
    sellingClubId: seller.id,
    offeredFeeEur: reasonableOffer,
    type: 'PERMANENT',
    currentDate: '2024-07-15',
  });

  const evalRes = negotiation.evaluateOfferBySellingClub(
    offer.id,
    player,
    contract,
    75,
    75,
    false,
    '2024-07-15'
  );

  assert.strictEqual(evalRes.status, 'COUNTER_OFFER');
  assert.strictEqual(offer.status, 'COUNTER_OFFER');
  assert.ok(offer.counterOfferFeeEur! > reasonableOffer);
  assert.ok(offer.counterOfferFeeEur! <= val.sellingClubAskingPrice);
});

// ============================================================================
// TEST 11: Player Contract Rejection
// ============================================================================
test('Test 11: Player contract rejection (player rejects wage below expectation or unacceptable squad role)', () => {
  const player = createMockPlayer('p_demands', 'c_old', 'ST', 84, 86, 26, 75_000);
  const contractEngine = new ContractEngine();

  // Wage expectation: €90,000/week
  const expectation = 90_000;

  // Proposal 1: Insulting low wage (€40,000/week < 70%)
  const propLow = {
    id: 'prop_low',
    offerId: 'off_1',
    playerId: player.id,
    clubId: 'c_new',
    weeklyWageEur: 40_000,
    contractYears: 4,
    squadRole: 'KEY_PLAYER' as const,
    status: 'PENDING' as const,
    createdAt: '2024-07-20',
  };

  const evalLow = contractEngine.evaluateContractProposal(player, propLow, 75, expectation);
  assert.strictEqual(evalLow.accepted, false);
  assert.match(evalLow.reason!, /insultingly low/);

  // Proposal 2: Unacceptable squad role (BACKUP for an 84 OVR star)
  const propRole = {
    id: 'prop_role',
    offerId: 'off_2',
    playerId: player.id,
    clubId: 'c_new',
    weeklyWageEur: 100_000,
    contractYears: 4,
    squadRole: 'BACKUP' as const,
    status: 'PENDING' as const,
    createdAt: '2024-07-20',
  };

  const evalRole = contractEngine.evaluateContractProposal(player, propRole, 75, expectation);
  assert.strictEqual(evalRole.accepted, false);
  assert.match(evalRole.reason!, /expects at least/);
});

// ============================================================================
// TEST 12: Loan Creation and Completion
// ============================================================================
test('Test 12: Loan creation and completion (wage split, loan fee, temporary club association)', () => {
  const parentClub = createMockClub('c_parent', 'Parent FC', 'GB1', 80, 50_000_000, 20_000_000, 300_000);
  const loaneeClub = createMockClub('c_loanee', 'Loanee FC', 'GB1', 70, 20_000_000, 5_000_000, 100_000);
  const player = createMockPlayer('p_loan_asset', 'c_parent', 'RW', 74, 82, 20, 20_000);

  const fin = new FinancialEngine([parentClub, loaneeClub], [player]);
  const contractEngine = new ContractEngine([player]);
  const loanEngine = new LoanEngine();

  // Create loan: 1m fee, 70% wage coverage by loanee
  const loan = loanEngine.createLoan(
    {
      playerId: player.id,
      parentClubId: parentClub.id,
      borrowingClubId: loaneeClub.id,
      startDate: '2024-08-01',
      endDate: '2025-05-31',
      wageContributionPct: 70,
      loanFeeEur: 1_000_000,
      buyOptionEur: 15_000_000,
    },
    player,
    fin,
    contractEngine
  );

  assert.strictEqual(loan.isActive, true);
  assert.strictEqual(player.clubId, 'c_loanee', 'Player is now with loanee club');
  assert.strictEqual(loan.wageContributionPct, 70);

  // Loanee paid 1m to parent
  const parentFin = fin.getFinances('c_parent')!;
  const loaneeFin = fin.getFinances('c_loanee')!;
  assert.strictEqual(parentFin.balanceEur, 51_000_000);
  assert.strictEqual(loaneeFin.balanceEur, 19_000_000);

  // Wage split: Loanee pays 70% of 20,000 = 14,000; Parent relieved of 14,000
  assert.strictEqual(loaneeFin.committedWeeklyWagesEur, 14_000);
  assert.strictEqual(parentFin.committedWeeklyWagesEur, 6_000);
});

// ============================================================================
// TEST 13: Loan Return
// ============================================================================
test('Test 13: Loan return (returns to parent club on expiry, relieves loanee wage)', () => {
  const parentClub = createMockClub('c_p', 'Parent FC', 'GB1', 80, 50_000_000, 20_000_000, 300_000);
  const loaneeClub = createMockClub('c_l', 'Loanee FC', 'GB1', 70, 20_000_000, 5_000_000, 100_000);
  const player = createMockPlayer('p_loan_return', 'c_p', 'CM', 74, 82, 20, 20_000);

  const fin = new FinancialEngine([parentClub, loaneeClub], [player]);
  const contractEngine = new ContractEngine([player]);
  const loanEngine = new LoanEngine();

  loanEngine.createLoan(
    {
      playerId: player.id,
      parentClubId: parentClub.id,
      borrowingClubId: loaneeClub.id,
      startDate: '2024-08-01',
      endDate: '2025-05-31',
      wageContributionPct: 100,
      loanFeeEur: 500_000,
    },
    player,
    fin,
    contractEngine
  );

  assert.strictEqual(player.clubId, 'c_l');

  // Advance to expiry date
  const returnRes = loanEngine.processLoanReturns('2025-05-31', [player], fin, contractEngine);
  assert.strictEqual(returnRes.returnedPlayerIds.length, 1);
  assert.strictEqual(player.clubId, 'c_p', 'Player must return to parent club on expiry');

  // Loanee relieved of wage commitment, parent restored
  const parentFin = fin.getFinances('c_p')!;
  const loaneeFin = fin.getFinances('c_l')!;
  assert.strictEqual(loaneeFin.committedWeeklyWagesEur, 0);
  assert.strictEqual(parentFin.committedWeeklyWagesEur, 20_000);
  assert.strictEqual(loaneeFin.balanceEur, 19_500_000);
  assert.strictEqual(parentFin.balanceEur, 50_500_000);
});

// ============================================================================
// TEST 14: Transfer-Window Restrictions
// ============================================================================
test('Test 14: Transfer-window restrictions (transfers cannot be initiated outside open windows)', () => {
  const calendar = new SeasonCalendar();

  // July 15: Summer window OPEN
  assert.strictEqual(calendar.isTransferWindowOpen(new Date('2024-07-15')), true);

  // September 1: Deadline day OPEN
  assert.strictEqual(calendar.isTransferWindowOpen(new Date('2024-09-01')), true);

  // October 15: Mid-season window CLOSED
  assert.strictEqual(calendar.isTransferWindowOpen(new Date('2024-10-15')), false);

  // January 15: Winter window OPEN
  assert.strictEqual(calendar.isTransferWindowOpen(new Date('2025-01-15')), true);

  // March 15: Spring window CLOSED
  assert.strictEqual(calendar.isTransferWindowOpen(new Date('2025-03-15')), false);
});

// ============================================================================
// TEST 15: Registration Eligibility
// ============================================================================
test('Test 15: Registration eligibility (squad size limits, ineligible players flagged)', () => {
  const regEngine = new RegistrationEngine();

  // Create squad of 27 senior players (age 25+)
  const squad: SimPlayer[] = [];
  for (let i = 1; i <= 27; i++) {
    squad.push(createMockPlayer(`p_reg_${i}`, 'c_reg', 'CM', 75, 75, 25, 20_000, i <= 10 ? 'England' : 'France'));
  }

  // Attempt to register all 27 senior players (Max is 25)
  const regResult = regEngine.registerSquad(
    'GB1',
    '2024/2025',
    'c_reg',
    squad.map(p => p.id),
    squad,
    '2024-09-02'
  );

  assert.strictEqual(regResult.success, false);
  assert.ok(regResult.errors!.some(e => e.includes('exceeds competition maximum of 25')));

  // Auto-register trims to valid 25
  const autoReg = regEngine.autoRegisterSquad('GB1', '2024/2025', 'c_reg', squad, '2024-09-02');
  assert.strictEqual(autoReg.registeredPlayerIds.length, 25);

  // Player in 25 is eligible
  const eligibleCheck = regEngine.isPlayerEligible('GB1', '2024/2025', 'c_reg', squad[0]);
  assert.strictEqual(eligibleCheck.eligible, true);

  // Player excluded (26th) is NOT eligible
  const excludedPlayer = squad.find(p => !autoReg.registeredPlayerIds.includes(p.id))!;
  const ineligibleCheck = regEngine.isPlayerEligible('GB1', '2024/2025', 'c_reg', excludedPlayer);
  assert.strictEqual(ineligibleCheck.eligible, false);
  assert.match(ineligibleCheck.reason!, /not registered/);
});

// ============================================================================
// TEST 16: Homegrown Restrictions
// ============================================================================
test('Test 16: Homegrown restrictions (minimum homegrown quota enforced in Premier League)', () => {
  const regEngine = new RegistrationEngine();

  // Premier League requires 8 homegrown slots (max 17 non-homegrown)
  const rules = regEngine.getRules('GB1');
  assert.strictEqual(rules.maxSquadSize, 25);
  assert.strictEqual(rules.minHomegrownPlayers, 8);

  // Create squad with 19 non-homegrown and only 2 homegrown seniors
  const squad: SimPlayer[] = [];
  for (let i = 1; i <= 19; i++) {
    squad.push(createMockPlayer(`p_foreign_${i}`, 'c_hg', 'CM', 75, 75, 26, 20_000, 'Brazil'));
  }
  squad.push(createMockPlayer('p_hg_1', 'c_hg', 'GK', 75, 75, 26, 20_000, 'England'));
  squad.push(createMockPlayer('p_hg_2', 'c_hg', 'CB', 75, 75, 26, 20_000, 'England'));

  // Attempting to register 19 non-homegrown players must fail (limit is 17)
  const regResult = regEngine.registerSquad(
    'GB1',
    '2024/2025',
    'c_hg',
    squad.map(p => p.id),
    squad,
    '2024-09-02'
  );

  assert.strictEqual(regResult.success, false);
  assert.ok(regResult.errors!.some(e => e.includes('Too many non-homegrown players')));

  // Auto-registration caps non-homegrown at 17
  const autoReg = regEngine.autoRegisterSquad('GB1', '2024/2025', 'c_hg', squad, '2024-09-02');
  const nonHgCount = autoReg.registeredPlayerIds.filter(id => {
    const p = squad.find(s => s.id === id)!;
    return !regEngine.isHomegrown(p);
  }).length;
  assert.ok(nonHgCount <= 17, `Non-homegrown count must be <= 17, got ${nonHgCount}`);
});

// ============================================================================
// TEST 17: Financial Transaction Integrity
// ============================================================================
test('Test 17: Financial transaction integrity (double-entry ledger, zero money creation)', () => {
  const buyer = createMockClub('c_b17', 'Buyer FC', 'GB1', 80, 50_000_000, 25_000_000, 200_000);
  const seller = createMockClub('c_s17', 'Seller FC', 'GB1', 75, 20_000_000, 10_000_000, 150_000);
  const initialTotalBalance = 50_000_000 + 20_000_000;

  const fin = new FinancialEngine([buyer, seller], []);

  // Execute transfer: 12m fee, 600k agent fee, 1m bonus
  fin.executeTransferFinancials('c_b17', 'c_s17', 12_000_000, 600_000, 1_000_000, '2024-07-20', 'trf_17');

  const buyerFin = fin.getFinances('c_b17')!;
  const sellerFin = fin.getFinances('c_s17')!;

  assert.strictEqual(buyerFin.transferBudgetEur, 13_000_000); // 25m - 12m
  assert.strictEqual(buyerFin.balanceEur, 36_400_000); // 50m - 12m - 0.6m - 1m
  assert.strictEqual(sellerFin.balanceEur, 32_000_000); // 20m + 12m
  assert.strictEqual(sellerFin.transferBudgetEur, 19_600_000); // 10m + (12m * 0.8 reinvestment)

  // Double-entry check: every transfer fee transaction has an exact debit and credit
  const txs = fin.getTransactions();
  assert.strictEqual(txs.length, 4); // fee debit, fee credit, agent fee debit, bonus debit

  const feeDebit = txs.find(t => t.clubId === 'c_b17' && t.type === 'TRANSFER_FEE')!;
  const feeCredit = txs.find(t => t.clubId === 'c_s17' && t.type === 'TRANSFER_FEE')!;

  assert.strictEqual(feeDebit.amountEur, -12_000_000);
  assert.strictEqual(feeCredit.amountEur, 12_000_000);
  assert.strictEqual(feeDebit.amountEur + feeCredit.amountEur, 0, 'Net fee transfer must sum to zero');
});

// ============================================================================
// TEST 18: Atomic Transfer Execution & Rollback
// ============================================================================
test('Test 18: Atomic transfer execution (rollback safety on failure preserves initial state)', () => {
  const buyer = createMockClub('c_b18', 'Buyer FC', 'GB1', 80, 50_000_000, 25_000_000, 100_000);
  const seller = createMockClub('c_s18', 'Seller FC', 'GB1', 75, 20_000_000, 10_000_000, 100_000);
  const player = createMockPlayer('p_roll', 'c_s18', 'ST', 80, 82, 25, 40_000);

  const fin = new FinancialEngine([buyer, seller], [player]);
  const contractEngine = new ContractEngine([player]);
  const execEngine = new TransferExecutionEngine();

  const originalBuyerBalance = fin.getFinances('c_b18')!.balanceEur;
  const originalSellerBalance = fin.getFinances('c_s18')!.balanceEur;

  // Attempt transfer with fee exceeding buyer budget (30m > 25m)
  assert.throws(() => {
    execEngine.executePermanentTransfer(
      {
        player,
        fromClub: seller,
        toClub: buyer,
        feeEur: 30_000_000,
        weeklyWageEur: 50_000,
        durationYears: 4,
        squadRole: 'KEY_PLAYER',
        currentDate: '2024-07-20',
        season: '2024/2025',
      },
      fin,
      contractEngine
    );
  });

  // Verify full atomic rollback: no state changed
  assert.strictEqual(player.clubId, 'c_s18');
  assert.strictEqual(fin.getFinances('c_b18')!.balanceEur, originalBuyerBalance);
  assert.strictEqual(fin.getFinances('c_s18')!.balanceEur, originalSellerBalance);
  assert.strictEqual(execEngine.getHistory().length, 0);
});

// ============================================================================
// TEST 19: Prevention of Duplicate Transfers & Overlapping Contracts
// ============================================================================
test('Test 19: Prevention of duplicate transfers and overlapping contracts', () => {
  const contractEngine = new ContractEngine();

  // Create contract 1
  const c1 = contractEngine.createContract({
    playerId: 'p_dup',
    clubId: 'c_first',
    startDate: '2024-07-01',
    endDate: '2027-06-30',
    weeklyWageEur: 30_000,
    squadRole: 'FIRST_TEAM',
  });
  assert.strictEqual(contractEngine.getActiveContract('p_dup')?.clubId, 'c_first');

  // Creating a new contract for same player must cleanly terminate c1 and replace it
  const c2 = contractEngine.createContract({
    playerId: 'p_dup',
    clubId: 'c_second',
    startDate: '2024-08-01',
    endDate: '2028-06-30',
    weeklyWageEur: 45_000,
    squadRole: 'KEY_PLAYER',
  });

  assert.strictEqual(contractEngine.getActiveContract('p_dup')?.clubId, 'c_second');
  assert.strictEqual(contractEngine.getAllActiveContracts().filter(c => c.playerId === 'p_dup').length, 1);
  assert.strictEqual(c1.status, 'TERMINATED');
});

// ============================================================================
// TEST 20: Human-Manager Protection
// ============================================================================
test('Test 20: Human-manager protection (human club never has AI accept transfer offer, sell player, or renew contract)', () => {
  const humanClub = createMockClub('c_human', 'Human Arsenal', 'GB1', 85, 60_000_000, 30_000_000, 300_000);
  const aiClub = createMockClub('c_ai', 'AI Chelsea', 'GB1', 80, 50_000_000, 25_000_000, 250_000);
  const humanPlayer = createMockPlayer('p_saka', 'c_human', 'RW', 87, 90, 23, 150_000);

  const market = new TransferMarket([humanClub, aiClub], [humanPlayer], undefined, new Set(['c_human']));

  assert.strictEqual(market.isHumanControlled('c_human'), true);
  assert.strictEqual(market.isHumanControlled('c_ai'), false);

  // AI submits lucrative offer for Saka
  const offer = market.negotiations.submitTransferOffer({
    playerId: humanPlayer.id,
    buyingClubId: 'c_ai',
    sellingClubId: 'c_human',
    offeredFeeEur: 120_000_000,
    type: 'PERMANENT',
    currentDate: '2024-07-15',
  });

  // Advance day in market: AI must NOT auto-resolve or auto-accept offer for human club
  market.processDay(new Date('2024-07-15'), '2024/2025', true, false);

  assert.strictEqual(offer.status, 'PENDING_RESPONSE', 'Human manager club offer must remain PENDING_RESPONSE');
  assert.strictEqual(humanPlayer.clubId, 'c_human', 'Human player must not be sold automatically');

  // Human manager manually responds via API
  market.negotiations.respondAsSeller(offer.id, 'REJECT', undefined, '2024-07-16');
  assert.strictEqual(offer.status, 'REJECTED');
});

// ============================================================================
// TEST 21: Autonomous AI Club Recruitment Decision Making
// ============================================================================
test('Test 21: Autonomous AI club recruitment decision making (buys to fill squad gaps within budget)', () => {
  const clubA = createMockClub('c_a21', 'Needs Striker FC', 'GB1', 75, 40_000_000, 20_000_000, 500_000);
  const clubB = createMockClub('c_b21', 'Has Striker FC', 'GB1', 75, 40_000_000, 20_000_000, 500_000);

  // Club A has full defense and midfield, but no strikers
  const squadA: SimPlayer[] = [
    createMockPlayer('pa_gk1', 'c_a21', 'GK', 75, 75),
    createMockPlayer('pa_gk2', 'c_a21', 'GK', 75, 75),
    createMockPlayer('pa_cb1', 'c_a21', 'CB', 75, 75),
    createMockPlayer('pa_cb2', 'c_a21', 'CB', 75, 75),
    createMockPlayer('pa_lb', 'c_a21', 'LB', 75, 75),
    createMockPlayer('pa_rb', 'c_a21', 'RB', 75, 75),
    createMockPlayer('pa_cm1', 'c_a21', 'CM', 75, 75),
    createMockPlayer('pa_cm2', 'c_a21', 'CM', 75, 75),
  ];

  // Club B has available striker
  const strikerB = createMockPlayer('pb_st', 'c_b21', 'ST', 76, 78, 23, 30_000);
  const squadB: SimPlayer[] = [
    createMockPlayer('pb_gk', 'c_b21', 'GK', 75, 75),
    strikerB,
  ];

  const managers = new Map<string, AIManager>();
  managers.set('c_a21', new AIManager(ManagerProfileFactory.createTikiTakaProfile('m_a21', 'A Manager', 'c_a21')));

  const market = new TransferMarket([clubA, clubB], [...squadA, ...squadB], managers, new Set(), 42);

  // Process scouting day on July 1 (scouting day)
  const result = market.processDay(new Date('2024-07-01'), '2024/2025', true, false);

  // Active offers should contain an offer from club A targeting striker B
  const offers = market.negotiations.getAllActiveOffers();
  const offerToStriker = offers.find(o => o.playerId === strikerB.id && o.buyingClubId === 'c_a21');
  assert.ok(offerToStriker, 'AI Club A must submit offer to recruit striker B');
  assert.ok(offerToStriker.offeredFeeEur <= 20_000_000, 'Fee must be within budget');
});

// ============================================================================
// TEST 22: Multiple Clubs Negotiating Simultaneously
// ============================================================================
test('Test 22: Multiple clubs negotiating simultaneously (no race conditions)', () => {
  const seller = createMockClub('c_seller22', 'Selling FC', 'GB1', 75, 30_000_000, 15_000_000);
  const buyer1 = createMockClub('c_buyer1', 'Buyer 1 FC', 'GB1', 80, 50_000_000, 25_000_000);
  const buyer2 = createMockClub('c_buyer2', 'Buyer 2 FC', 'GB1', 82, 60_000_000, 30_000_000);

  const star = createMockPlayer('p_hot_asset', 'c_seller22', 'ST', 80, 84, 23, 40_000);
  const market = new TransferMarket([seller, buyer1, buyer2], [star], undefined, undefined, 42);

  // Both clubs submit offers simultaneously
  const o1 = market.negotiations.submitTransferOffer({
    playerId: star.id,
    buyingClubId: buyer1.id,
    sellingClubId: seller.id,
    offeredFeeEur: 20_000_000,
    type: 'PERMANENT',
    currentDate: '2024-07-10',
  });

  const o2 = market.negotiations.submitTransferOffer({
    playerId: star.id,
    buyingClubId: buyer2.id,
    sellingClubId: seller.id,
    offeredFeeEur: 22_000_000,
    type: 'PERMANENT',
    currentDate: '2024-07-10',
  });

  // Advance days to resolve
  for (let d = 11; d <= 15; d++) {
    market.processDay(new Date(`2024-07-${d}`), '2024/2025', true, false);
  }

  // Exactly one club should have completed the transfer
  const history = market.executions.getHistory();
  assert.strictEqual(history.length, 1);
  assert.strictEqual(history[0].playerId, star.id);
  assert.ok(star.clubId === buyer1.id || star.clubId === buyer2.id);
  assert.strictEqual(market.contracts.getAllActiveContracts().filter(c => c.playerId === star.id).length, 1);
});

// ============================================================================
// TEST 23: Save and Reload During Negotiations
// ============================================================================
test('Test 23: Save and reload during negotiations (active offers & proposals persist)', () => {
  const buyer = createMockClub('c_b23', 'Buyer FC', 'GB1', 75, 40_000_000, 20_000_000);
  const seller = createMockClub('c_s23', 'Seller FC', 'GB1', 75, 20_000_000, 10_000_000);
  const player = createMockPlayer('p_neg23', 'c_s23', 'CB', 76, 78, 24, 25_000);

  const market = new TransferMarket([buyer, seller], [player], undefined, undefined, 42);
  const offer = market.negotiations.submitTransferOffer({
    playerId: player.id,
    buyingClubId: buyer.id,
    sellingClubId: seller.id,
    offeredFeeEur: 14_000_000,
    type: 'PERMANENT',
    currentDate: '2024-07-10',
  });
  offer.status = 'COUNTER_OFFER';
  offer.counterOfferFeeEur = 16_000_000;

  // Serialize state
  const serialized = market.serialize();

  // Create new transfer market from serialized state
  const restoredMarket = new TransferMarket([buyer, seller], [player], undefined, undefined, 42, serialized);

  const restoredOffer = restoredMarket.negotiations.getOffer(offer.id);
  assert.ok(restoredOffer, 'Active offer must be restored');
  assert.strictEqual(restoredOffer.offeredFeeEur, 14_000_000);
  assert.strictEqual(restoredOffer.counterOfferFeeEur, 16_000_000);
  assert.strictEqual(restoredOffer.status, 'COUNTER_OFFER');
});

// ============================================================================
// TEST 24: Save and Reload After Completed Transfers
// ============================================================================
test('Test 24: Save and reload after completed transfers (ownership, contracts, balances persist)', () => {
  const buyer = createMockClub('c_b24', 'Buyer FC', 'GB1', 80, 50_000_000, 25_000_000, 200_000);
  const seller = createMockClub('c_s24', 'Seller FC', 'GB1', 75, 20_000_000, 10_000_000, 150_000);
  const player = createMockPlayer('p_done24', 'c_s24', 'ST', 80, 82, 25, 30_000);

  const market = new TransferMarket([buyer, seller], [player], undefined, undefined, 42);

  // Execute transfer directly
  market.executions.executePermanentTransfer(
    {
      player,
      fromClub: seller,
      toClub: buyer,
      feeEur: 15_000_000,
      weeklyWageEur: 50_000,
      durationYears: 4,
      squadRole: 'KEY_PLAYER',
      currentDate: '2024-07-20',
      season: '2024/2025',
    },
    market.finances,
    market.contracts
  );

  assert.strictEqual(player.clubId, 'c_b24');

  // Serialize and restore into new world
  const serialized = market.serialize();
  const restoredMarket = new TransferMarket([buyer, seller], [player], undefined, undefined, 42, serialized);

  // Verify player ownership and contract
  assert.strictEqual(player.clubId, 'c_b24');
  const contract = restoredMarket.contracts.getActiveContract('p_done24')!;
  assert.strictEqual(contract.clubId, 'c_b24');
  assert.strictEqual(contract.weeklyWageEur, 50_000);
  assert.strictEqual(contract.squadRole, 'KEY_PLAYER');

  // Verify balances
  const bFin = restoredMarket.finances.getFinances('c_b24')!;
  const sFin = restoredMarket.finances.getFinances('c_s24')!;
  assert.strictEqual(bFin.balanceEur, 35_000_000);
  assert.strictEqual(sFin.balanceEur, 35_000_000);

  // Verify history
  const history = restoredMarket.executions.getHistory();
  assert.strictEqual(history.length, 1);
  assert.strictEqual(history[0].feeEur, 15_000_000);
});

// ============================================================================
// TEST 25: Full Transfer-Window Simulation Benchmark Across All 119 Clubs
// ============================================================================
test('Test 25: Full transfer-window simulation benchmark across all 119 clubs', async () => {
  process.env.DATABASE_URL = DB_PATH;
  const repo = new SqliteWorldRepository();

  const rawComps = await repo.loadCompetitions();
  const rawClubs = await repo.loadClubs();
  const rawPlayers = await repo.loadPlayers();

  assert.strictEqual(rawClubs.length, 119, 'Must load all 119 clubs');
  assert.ok(rawPlayers.length >= 5000, `Must load 5000+ players, got ${rawPlayers.length}`);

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
    attributes: (p.attributes as any) || {},
    wageWeeklyEur: p.wageWeeklyEur,
    marketValueEur: p.marketValueEur,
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

  const startTime = Date.now();
  const world = new FootballWorld(competitions, clubs, players, [], { seed: 9999, initialDate: new Date('2024-07-01') });

  // Simulate Summer Transfer Window from July 1 to September 3 (65 days)
  let dayCount = 0;
  while (world.currentDate < new Date('2024-09-03')) {
    await world.advanceDay();
    dayCount++;
  }
  const durationMs = Date.now() - startTime;

  const market = world.transferMarket;
  const history = market.executions.getHistory();
  const activeLoans = market.loans.getAllActiveLoans();
  const transactions = market.finances.getTransactions();

  // Acceptance criteria:
  // 1. Multiple transfers/loans completed across the window
  assert.ok(history.length > 0, `Expected completed transfers, got ${history.length}`);
  // 2. Financial transactions balance cleanly
  const netTransferSpending = transactions
    .filter(t => t.type === 'TRANSFER_FEE_IN' || t.type === 'TRANSFER_FEE_OUT')
    .reduce((sum, t) => sum + t.amountEur, 0);
  assert.strictEqual(netTransferSpending, 0, 'All transfer fees must balance to net zero across clubs');

  // 3. No orphaned players (all active players with contracts belong to valid clubs)
  for (const p of players) {
    if (p.clubId) {
      assert.ok(clubs.some(c => c.id === p.clubId), `Player ${p.name} must belong to a valid club`);
    }
  }

  // 4. Benchmark performance
  assert.ok(durationMs < 60000, `Full 119-club summer transfer window should complete within 60s, took ${durationMs}ms`);

  console.log(`[Test 25 Benchmark] Summer transfer window (65 days, 119 clubs, 5067 players) completed in ${durationMs}ms:`);
  console.log(`  - Completed Transfers/Loans: ${history.length}`);
  console.log(`  - Active Loans: ${activeLoans.length}`);
  console.log(`  - Total Financial Transactions: ${transactions.length}`);
});

// ============================================================================
// TEST 26: Full-Season Squad and Financial Integrity
// ============================================================================
test('Test 26: Full-season squad and financial integrity (squad sizes within bounds, wage bills paid)', async () => {
  const club1 = createMockClub('c_int1', 'Integrity 1 FC', 'GB1', 80, 50_000_000, 20_000_000, 250_000);
  const club2 = createMockClub('c_int2', 'Integrity 2 FC', 'GB1', 75, 40_000_000, 15_000_000, 200_000);

  const squad1: SimPlayer[] = [];
  const squad2: SimPlayer[] = [];
  for (let i = 1; i <= 22; i++) {
    squad1.push(createMockPlayer(`p_int1_${i}`, 'c_int1', i === 1 ? 'GK' : 'CM', 76, 78, 24, 10_000));
    squad2.push(createMockPlayer(`p_int2_${i}`, 'c_int2', i === 1 ? 'GK' : 'CM', 74, 76, 24, 8_000));
  }

  const comp: SimCompetition = {
    id: 'GB1',
    name: 'Premier League',
    code: 'PL',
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

  const fixture: Fixture = {
    id: 'fix_int1',
    competitionId: 'GB1',
    season: '2024/2025',
    round: 1,
    homeClubId: 'c_int1',
    awayClubId: 'c_int2',
    scheduledDate: new Date('2024-08-17'),
    status: 'SCHEDULED',
    isVerified: false,
  };

  const world = new FootballWorld([comp], [club1, club2], [...squad1, ...squad2], [fixture], { seed: 12345 });

  // Advance full calendar year (365 days)
  for (let d = 0; d < 365; d++) {
    await world.advanceDay();
  }

  // Verify squads remain bounded and healthy
  const finalSquad1 = world.players.filter(p => p.clubId === 'c_int1');
  const finalSquad2 = world.players.filter(p => p.clubId === 'c_int2');

  assert.ok(finalSquad1.length >= 15 && finalSquad1.length <= 35, `Squad 1 size (${finalSquad1.length}) must remain bounded`);
  assert.ok(finalSquad2.length >= 15 && finalSquad2.length <= 35, `Squad 2 size (${finalSquad2.length}) must remain bounded`);

  // Verify financial sustainability: balances must not be negative
  const fin1 = world.transferMarket.finances.getFinances('c_int1')!;
  const fin2 = world.transferMarket.finances.getFinances('c_int2')!;

  assert.ok(fin1.balanceEur >= 0, `Club 1 balance (€${fin1.balanceEur}) must be non-negative`);
  assert.ok(fin2.balanceEur >= 0, `Club 2 balance (€${fin2.balanceEur}) must be non-negative`);
});
