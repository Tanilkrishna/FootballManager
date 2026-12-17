import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FootballWorld,
  OrganizationFinanceEngine,
  StaffEngine,
  TrainingEngine,
  YouthAcademyEngine,
  InfrastructureEngine,
  KnockoutResolutionEngine,
} from '../dist/index.js';
import type {
  SimClub,
  SimCompetition,
  SimPlayer,
  Fixture,
} from '../dist/index.js';

function makeTestAttributes(base = 65) {
  return {
    ballControl: base, crossing: base, curve: base, dribbling: base, finishing: base,
    freeKickAccuracy: base, headingAccuracy: base, longPassing: base, longShots: base,
    marking: base, penalties: base, shortPassing: base, shotPower: base,
    slidingTackle: base, standingTackle: base, volleys: base,
    aggression: base, anticipation: base, composure: base, concentration: base,
    decisions: base, determination: base, flair: base, leadership: base,
    offTheBall: base, positioning: base, teamwork: base, vision: base,
    workRateAttacking: base, workRateDefending: base,
    acceleration: base, agility: base, balance: base, jumpingReach: base,
    naturalFitness: base, pace: base, stamina: base, strength: base,
    gkDiving: 15, gkHandling: 15, gkKicking: 15, gkPositioning: 15, gkReflexes: 15, gkOneOnOnes: 15,
    injuryProneness: 20, consistency: 75, bigMatchTemperament: 75,
    controversy: 20, ambition: 75, loyalty: 75,
  };
}

function createTestWorld(seed = 2025): FootballWorld {
  const comps: SimCompetition[] = [
    {
      id: 'comp_league_1',
      name: 'Premier Test League',
      countryCode: 'ENG',
      tier: 1,
      format: 'LEAGUE',
      reputation: 88,
    },
    {
      id: 'comp_cup_1',
      name: 'National Test Cup',
      countryCode: 'ENG',
      tier: 1,
      format: 'KNOCKOUT',
      reputation: 82,
    },
  ];
  const clubs: SimClub[] = [
    {
      id: 'club_a',
      name: 'Alpha FC',
      shortName: 'ALP',
      competitionId: 'comp_league_1',
      reputation: 80,
      balanceEur: 25_000_000,
      transferBudgetEur: 10_000_000,
      weeklyWageBudgetEur: 500_000,
    },
    {
      id: 'club_b',
      name: 'Beta United',
      shortName: 'BET',
      competitionId: 'comp_league_1',
      reputation: 74,
      balanceEur: 18_000_000,
      transferBudgetEur: 6_000_000,
      weeklyWageBudgetEur: 350_000,
    },
  ];
  const players: SimPlayer[] = [];
  for (const club of clubs) {
    for (let i = 0; i < 16; i++) {
      const pos = i === 0 ? 'GK' : i < 6 ? 'CB' : i < 12 ? 'CM' : 'ST';
      players.push({
        id: `${club.id}_p_${i}`,
        clubId: club.id,
        name: `${club.shortName} Player ${i}`,
        primaryPosition: pos,
        overallRating: 68,
        potentialRating: 82,
        condition: 95,
        cumulativeFatigue: 5,
        matchSharpness: 75,
        dateOfBirth: '2004-05-10',
        attributes: makeTestAttributes(68),
      });
    }
  }
  return new FootballWorld(comps, clubs, players, [], {
    seed,
    initialDate: new Date('2024-08-01T00:00:00Z'),
    initialSeason: '2024/25',
    humanClubs: ['club_a'],
  });
}

test('PHASE 8 — Club Infrastructure, Financial Management & Release Readiness', async (t) => {
  await t.test('1. Finances: Season tickets & matchday gate receipts never double-count', () => {
    const world = createTestWorld();
    const org = world.ensureClubOrgInitialized('club_a', 30000);
    const clubA = world.clubs[0];
    const clubB = world.clubs[1];
    const stadiumOps = org.stadiumOpsByClub['club_a'];
    const finEngine = world.transferMarket.finances;
    const startBal = finEngine.getFinances('club_a')!.balanceEur;

    const stRev = OrganizationFinanceEngine.processSeasonTicketSales(
      'club_a',
      '2024/25',
      '2024-08-01',
      stadiumOps,
      finEngine,
      org.idempotency
    );
    assert.ok(stRev > 0);
    // Repeat call must be idempotent (0)
    const stRevDup = OrganizationFinanceEngine.processSeasonTicketSales(
      'club_a',
      '2024/25',
      '2024-08-02',
      stadiumOps,
      finEngine,
      org.idempotency
    );
    assert.equal(stRevDup, 0);

    const completedFixture: Fixture = {
      id: 'fix_gate_1',
      competitionId: 'comp_league_1',
      season: '2024/25',
      round: 1,
      homeClubId: 'club_a',
      awayClubId: 'club_b',
      scheduledDate: new Date('2024-08-10T00:00:00Z'),
      status: 'COMPLETED',
      homeScore: 2,
      awayScore: 1,
      isVerified: false,
    };

    const breakdown = OrganizationFinanceEngine.processMatchdayGateReceipts(
      completedFixture,
      clubA,
      clubB,
      world.competitions[0],
      stadiumOps,
      finEngine,
      org.idempotency,
      '2024-08-10'
    );
    assert.ok(breakdown);
    assert.ok(breakdown.totalAttendance <= breakdown.effectiveAvailableCapacity);
    // Only individualPayingSpectators generate gate ticket revenue
    assert.equal(
      breakdown.grossIndividualTicketRevenueEur,
      Math.round(breakdown.individualPayingSpectators * stadiumOps.ticketPriceEur)
    );
    assert.equal(
      finEngine.getFinances('club_a')!.balanceEur,
      startBal + stRev + breakdown.netMatchdayTicketRevenueEur
    );

    // Abandoned fixture must NOT generate gate receipts
    const abandonedFixture: Fixture = {
      ...completedFixture,
      id: 'fix_abandoned_gate',
      status: 'ABANDONED',
    };
    const abRes = OrganizationFinanceEngine.processMatchdayGateReceipts(
      abandonedFixture,
      clubA,
      clubB,
      world.competitions[0],
      stadiumOps,
      finEngine,
      org.idempotency,
      '2024-08-11'
    );
    assert.equal(abRes, null);

    // Cash-flow forecast must be pure (no balance mutation)
    const balBeforeForecast = finEngine.getFinances('club_a')!.balanceEur;
    const forecast = OrganizationFinanceEngine.generateCashFlowForecast({
      club: clubA,
      horizonDays: 90,
      financialEngine: finEngine,
      profile: org.financialProfilesByClub['club_a'],
      infra: org.infrastructureByClub['club_a'],
      stadiumOps,
      managerWeeklyWageEur: 15000,
      obligations: [],
      remainingHomeMatchesInHorizon: 5,
    });
    assert.equal(finEngine.getFinances('club_a')!.balanceEur, balBeforeForecast);
    assert.ok(forecast.contractuallyCommittedExpensesEur > 0);

    const policy = OrganizationFinanceEngine.assessFinancialPolicy({
      club: clubA,
      competitionId: 'comp_league_1',
      season: '2024/25',
      financialEngine: finEngine,
      profile: org.financialProfilesByClub['club_a'],
      stadiumOps,
      managerWeeklyWageEur: 15000,
    });
    assert.equal(policy.category, 'SIMULATION_FINANCIAL_POLICY');
  });

  await t.test('2. Staff: Hiring, capacity, severance & bounded gameplay effects', () => {
    const world = createTestWorld();
    const org = world.ensureClubOrgInitialized('club_a');
    const infra = org.infrastructureByClub['club_a'];
    const clubStaff = org.staffByClub['club_a'];
    const finEngine = world.transferMarket.finances;

    const assistant = clubStaff.find((s) => s.role === 'ASSISTANT_MANAGER')!;
    const relRes = StaffEngine.releaseStaff({
      clubId: 'club_a',
      staffId: assistant.id,
      currentDate: '2024-08-01',
      clubStaff,
      freeAgents: org.freeAgentStaff,
      financialEngine: finEngine,
    });
    assert.equal(relRes.success, true);
    assert.ok(relRes.severanceEur > 0);

    const faAssistant = org.freeAgentStaff.find((s) => s.role === 'ASSISTANT_MANAGER')!;
    const hireRes = StaffEngine.hireStaff({
      clubId: 'club_a',
      candidateId: faAssistant.id,
      offeredWeeklyWageEur: faAssistant.weeklyWageEur,
      contractYears: 2,
      currentDate: '2024-08-01',
      clubStaff,
      freeAgents: org.freeAgentStaff,
      infra,
      financialEngine: finEngine,
    });
    assert.equal(hireRes.success, true);

    const effects = StaffEngine.computeStaffEffects(clubStaff, infra);
    assert.ok(effects.trainingTechnicalBonusPct >= 0 && effects.trainingTechnicalBonusPct <= 20);
    assert.ok(effects.dailyRecoveryBonusPct >= 0 && effects.dailyRecoveryBonusPct <= 15);
    assert.ok(effects.injuryRecoveryReductionPct >= 0 && effects.injuryRecoveryReductionPct <= 15);
    assert.ok(effects.youthIntakeQualityBonusPct >= 0 && effects.youthIntakeQualityBonusPct <= 15);
  });

  await t.test('3. Youth Academy: Deterministic intake, identity-preserving promotion & homegrown rules', () => {
    const world = createTestWorld();
    const org = world.ensureClubOrgInitialized('club_a');
    const academy = org.academyByClub['club_a'];
    const infra = org.infrastructureByClub['club_a'];
    const effects = StaffEngine.computeStaffEffects(org.staffByClub['club_a'], infra);

    const intake = YouthAcademyEngine.runAnnualYouthIntake({
      academy,
      club: world.clubs[0],
      season: '2024/25',
      dateStr: '2024-08-01',
      infra,
      staffEffects: effects,
      seed: 2025,
      count: 4,
    });
    assert.equal(intake.length, 4);

    // Repeat intake for same season must not duplicate
    const dupIntake = YouthAcademyEngine.runAnnualYouthIntake({
      academy,
      club: world.clubs[0],
      season: '2024/25',
      dateStr: '2024-08-05',
      infra,
      staffEffects: effects,
      seed: 2025,
      count: 4,
    });
    assert.equal(dupIntake.length, 0);

    const prospect = intake[0];
    // Newly intaked player has 0 weeks trained -> NOT yet CLUB_TRAINED
    assert.equal(YouthAcademyEngine.isClubTrainedEligible(prospect, 'club_a'), false);

    const origId = prospect.id;
    const origDob = prospect.dateOfBirth;
    const origOvr = prospect.overallRating;
    const origPot = prospect.potentialRating;

    const promo = YouthAcademyEngine.promoteAcademyPlayer({
      academy,
      playerId: prospect.id,
      dateStr: '2024-08-02',
      existingPlayers: world.players,
    });
    assert.equal(promo.success, true);
    assert.equal(promo.promotedPlayer!.id, origId);
    assert.equal(promo.promotedPlayer!.dateOfBirth, origDob);
    assert.equal(promo.promotedPlayer!.overallRating, origOvr);
    assert.equal(promo.promotedPlayer!.potentialRating, origPot);
    assert.equal(prospect.status, 'PROMOTED');
    const prov = JSON.parse(promo.promotedPlayer!.provenanceJson!);
    assert.equal(prov.homeGrownStatus, 'NONE');
  });

  await t.test('4. Training: Fixture-aware schedule, idempotency & real PlayerProgressionEngine XP growth', () => {
    const world = createTestWorld();
    const org = world.ensureClubOrgInitialized('club_a');
    const training = org.trainingByClub['club_a'];
    const infra = org.infrastructureByClub['club_a'];
    const effects = StaffEngine.computeStaffEffects(org.staffByClub['club_a'], infra);
    const clubPlayers = world.players.filter((p) => p.clubId === 'club_a');

    const matchdayFixture: Fixture = {
      id: 'fix_train_md',
      competitionId: 'comp_league_1',
      season: '2024/25',
      round: 1,
      homeClubId: 'club_a',
      awayClubId: 'club_b',
      scheduledDate: new Date('2024-08-05T00:00:00Z'), // Monday
      status: 'SCHEDULED',
      isVerified: false,
    };

    const effective = TrainingEngine.getEffectiveSessionForDate(training, '2024-08-05', [matchdayFixture]);
    assert.equal(effective.session, 'REST');
    assert.equal(effective.autoAdjusted, true);

    // Non-matchday training advances progressionXp
    const beforeXp = clubPlayers[1].progressionXp ?? 0;
    const res1 = TrainingEngine.processClubDailyTraining({
      state: training,
      players: clubPlayers,
      clubFixtures: [matchdayFixture],
      dateStr: '2024-08-06', // Tuesday
      infra,
      staffEffects: effects,
      seed: 2025,
    });
    assert.equal(res1.processed, true);
    assert.ok((clubPlayers[1].progressionXp ?? 0) > beforeXp);

    // Same-day duplicate call must be skipped
    const resDup = TrainingEngine.processClubDailyTraining({
      state: training,
      players: clubPlayers,
      clubFixtures: [matchdayFixture],
      dateStr: '2024-08-06',
      infra,
      staffEffects: effects,
      seed: 2025,
    });
    assert.equal(resDup.processed, false);
  });

  await t.test('5. Infrastructure & Stadium: Effective capacity, board constraints & project completion', () => {
    const world = createTestWorld();
    const org = world.ensureClubOrgInitialized('club_a', 20000);
    const infra = org.infrastructureByClub['club_a'];
    const stadiumOps = org.stadiumOpsByClub['club_a'];
    const finEngine = world.transferMarket.finances;

    const req = InfrastructureEngine.submitBoardRequest({
      club: world.clubs[0],
      type: 'EXPAND_STADIUM',
      requestedSeats: 4000,
      currentDate: '2024-08-01',
      infra,
      stadiumOps,
      financialEngine: finEngine,
      boardState: {
        clubId: 'club_a',
        stintId: 'stint_1',
        confidence: 75,
        matchesEvaluatedInStint: 5,
        pendingRenewalOffer: null,
        objectives: [],
        evaluations: [],
        completedEvaluationIds: [],
      },
      obligations: [],
      existingRequests: org.boardRequests,
    });
    assert.equal(req.status, 'APPROVED');
    assert.ok(stadiumOps.constructionCapacityPenalty > 0);
    const duringConstructionCap = InfrastructureEngine.getEffectiveStadiumCapacity(stadiumOps);
    assert.ok(duringConstructionCap < 20000);

    // Complete after completionDate
    const proj = infra.activeProjects[0];
    const completed = InfrastructureEngine.processProjectCompletions({
      clubId: 'club_a',
      currentDate: proj.completionDate,
      infra,
      stadiumOps,
      idempotency: org.idempotency,
      isHumanClub: true,
    });
    assert.equal(completed.length, 1);
    assert.equal(stadiumOps.constructionCapacityPenalty, 0);
    assert.equal(InfrastructureEngine.getEffectiveStadiumCapacity(stadiumOps), 24000);
  });

  await t.test('6. Abandoned Knockout Resolution: Preserves abandoned fixture, replays once, then terminal decision', () => {
    const world = createTestWorld();
    const org = world.ensureClubOrgState();
    const abFix: Fixture = {
      id: 'cup_qf_1',
      competitionId: 'comp_cup_1',
      season: '2024/25',
      round: 1,
      homeClubId: 'club_a',
      awayClubId: 'club_b',
      scheduledDate: new Date('2024-09-01T00:00:00Z'),
      status: 'ABANDONED',
      homeScore: 1,
      awayScore: 1,
      isVerified: false,
    };
    world.fixtures.push(abFix);

    const res1 = KnockoutResolutionEngine.resolveAbandonedFixture({
      fixture: abFix,
      allFixtures: world.fixtures,
      existingResolutions: org.abandonedResolutions,
      clubs: world.clubs,
      currentDate: '2024-09-02',
    });
    assert.equal(res1.resolution.decision, 'REPLAY');
    assert.ok(res1.replacementFixture);
    assert.equal(abFix.status, 'ABANDONED'); // Original preserved

    // Simulate replay also abandoned -> terminal administrative decision
    res1.replacementFixture!.status = 'ABANDONED';
    const res2 = KnockoutResolutionEngine.resolveAbandonedFixture({
      fixture: res1.replacementFixture!,
      allFixtures: world.fixtures,
      existingResolutions: org.abandonedResolutions,
      clubs: world.clubs,
      currentDate: '2024-09-09',
    });
    assert.equal(res2.resolution.decision, 'ADMINISTRATIVE_DECISION');
    assert.ok(res2.resolution.winnerClubId);
  });

  await t.test('7. Multi-Season Simulation: 3 consecutive seasons with Phase 8 org state', async () => {
    const world = createTestWorld(9001);
    world.ensureClubOrgInitialized('club_a', 28000);
    world.ensureClubOrgInitialized('club_b', 22000);

    for (let s = 0; s < 3; s++) {
      const seasonRes = await world.advanceSeason();
      assert.ok(seasonRes.season);
    }

    const org = world.clubOrgState!;
    assert.equal(org.idempotency.processedSeasonTicketKeys.filter((k) => k.startsWith('club_a_')).length, 3);
    assert.equal(org.academyByClub['club_a'].intakeSeasons.length, 3);
    assert.ok(org.idempotency.processedStaffPayrollWeeks.length > 50);
  });
});
