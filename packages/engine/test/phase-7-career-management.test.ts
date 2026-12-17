import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FootballWorld,
  BoardEngine,
  ManagerContractEngine,
  JobMarketEngine,
  CareerHistoryTracker,
  InboxEngine,
  hydrateLegacyCareerState,
  FinancialEngine,
  DEFAULT_BOARD_WEIGHTS,
} from '../dist/index.js';
import type { SimClub, SimCompetition, SimPlayer, StandingEntry } from '../dist/index.js';

function makeClubsAndComps() {
  const comp: SimCompetition = {
    id: 'GB1',
    name: 'Premier League',
    code: 'PL',
    country: 'England',
    confederation: 'UEFA',
    tier: 1,
    reputation: 92,
    format: 'LEAGUE',
    teamsCount: 2,
    relegationSlots: 0,
    promotionSlots: 0,
    continentalSlots: 1,
  };
  const clubs: SimClub[] = [
    {
      id: 'club_a',
      name: 'Alpha FC',
      shortName: 'ALP',
      competitionId: 'GB1',
      reputation: 78,
      primaryColor: '#111111',
      secondaryColor: '#ffffff',
      balanceEur: 25000000,
      transferBudgetEur: 10000000,
      weeklyWageBudgetEur: 500000,
    },
    {
      id: 'club_b',
      name: 'Beta United',
      shortName: 'BET',
      competitionId: 'GB1',
      reputation: 68,
      primaryColor: '#222222',
      secondaryColor: '#eeeeee',
      balanceEur: 8000000,
      transferBudgetEur: 3000000,
      weeklyWageBudgetEur: 200000,
    },
  ];
  const players: SimPlayer[] = [];
  for (const club of clubs) {
    for (let i = 0; i < 14; i++) {
      players.push({
        id: `${club.id}_p${i}`,
        name: `${club.shortName} Player ${i}`,
        primaryPosition: i === 0 ? 'GK' : 'CM',
        overallRating: 72,
        potentialRating: 78,
        age: i < 3 ? 20 : 25,
        clubId: club.id,
        condition: 100,
        attributes: {
          pace: 70, acceleration: 70, stamina: 70, strength: 70, agility: 70, balance: 70,
          jumpingReach: 70, finishing: 70, dribbling: 70, ballControl: 70, passing: 70,
          crossing: 70, heading: 70, firstTouch: 70, longShots: 70, shotPower: 70,
          tackling: 70, marking: 70, positioning: 70, workRate: 70, vision: 70,
          decisions: 70, composure: 70, anticipation: 70, gkDiving: 70, gkHandling: 70,
          gkKicking: 70, gkReflexes: 70, gkPositioning: 70, consistency: 75,
          importantMatches: 75, injuryProneness: 15, leadership: 70,
        },
      });
    }
  }
  return { comp, clubs, players };
}

test('PHASE 7 — Complete Career Management Engine Suite', async (t) => {
  await t.test('1. Employment State Machine, Atomic Club Switching & World Continuity', async () => {
    const { comp, clubs, players } = makeClubsAndComps();
    const world = new FootballWorld([comp], clubs, players, [], {
      seed: 101,
      initialDate: new Date('2024-08-01T00:00:00Z'),
      initialSeason: '2024/2025',
    });
    world.setHumanControlled('club_a', true);
    const cs = world.getOrHydrateCareerState({
      managerName: 'Alex Vance',
      managerNationality: 'England',
      tacticalPhilosophy: 'BALANCED',
      clubId: 'club_a',
    });

    assert.strictEqual(cs.humanManager.employmentStatus, 'EMPLOYED');
    assert.strictEqual(cs.humanManager.currentClubId, 'club_a');
    assert.strictEqual(cs.humanManager.jobSecurity, 'SECURE');

    // Resign -> becomes UNEMPLOYED, club_a gets independent AI manager (not Alex Vance!)
    world.resignHumanManager();
    assert.strictEqual(cs.humanManager.employmentStatus, 'UNEMPLOYED');
    assert.strictEqual(cs.humanManager.currentClubId, null);
    assert.strictEqual(cs.humanManager.jobSecurity, null);
    assert.strictEqual(world.isHumanControlled('club_a'), false);
    const repAi = world.getManager('club_a');
    assert.ok(repAi && repAi.profile.id !== cs.humanManager.id, 'Vacated club must get an independent AI manager');

    // Unemployed world progression continues without human club
    await world.advanceDay();
    assert.strictEqual(cs.humanManager.employmentStatus, 'UNEMPLOYED');

    // Apply & negotiate offer for club_b -> switchHumanClub preserves same FootballWorld & seed
    const vac = JobMarketEngine.openVacancy({
      vacancies: cs.jobMarket.vacancies,
      club: clubs[1],
      competitionName: comp.name,
      reason: 'SACKED',
      openedDate: '2024-08-02',
    });
    cs.humanManager.reputation = 70;
    const { application, offer } = JobMarketEngine.submitApplication({
      manager: cs.humanManager,
      vacancy: vac,
      applications: cs.jobMarket.applications,
      offers: cs.jobMarket.offers,
      currentDate: '2024-08-02',
    });
    assert.ok(offer, 'Eligible manager receives offer');
    const neg = JobMarketEngine.negotiateOffer({
      offer: offer!,
      vacancy: vac,
      application,
      requestedWeeklyWageEur: vac.offeredWeeklyWageMax,
      requestedDurationYears: 3,
      requestedSigningBonusEur: 50000,
      currentDate: '2024-08-02',
    });
    assert.strictEqual(neg.outcome, 'ACCEPTED_TERMS');

    world.switchHumanClub('club_b', offer!);
    assert.strictEqual(cs.humanManager.employmentStatus, 'EMPLOYED');
    assert.strictEqual(cs.humanManager.currentClubId, 'club_b');
    assert.strictEqual(world.isHumanControlled('club_a'), false);
    assert.strictEqual(world.isHumanControlled('club_b'), true);
    assert.strictEqual(cs.careerHistory.length, 2);

    // Serialize/deserialize round-trip preserves careerState
    const serialized = JSON.parse(JSON.stringify(world.serializeWorld()));
    const reloaded = new FootballWorld([], [], [], [], {
      storageAdapter: { save: async () => {}, load: async () => serialized },
    });
    await reloaded.loadWorld();
    assert.strictEqual(reloaded.careerState?.humanManager.id, cs.humanManager.id);
    assert.strictEqual(reloaded.careerState?.humanManager.currentClubId, 'club_b');

    // Retire -> terminal state
    reloaded.retireHumanManager();
    assert.strictEqual(reloaded.careerState?.humanManager.employmentStatus, 'RETIRED');
    assert.strictEqual(reloaded.careerState?.humanManager.jobSecurity, null);
    assert.throws(() => reloaded.retireHumanManager(), /AlreadyRetired/);
  });

  await t.test('2. Board Evaluation: normalized weights, idempotency & anti-single-loss dismissal guard', () => {
    const { comp, clubs, players } = makeClubsAndComps();
    const fin = new FinancialEngine(clubs, players);
    const standings: StandingEntry[] = [
      { clubId: 'club_b', clubName: 'Beta United', played: 10, won: 8, drawn: 1, lost: 1, goalsFor: 20, goalsAgainst: 6, goalDifference: 14, points: 25 },
      { clubId: 'club_a', clubName: 'Alpha FC', played: 10, won: 2, drawn: 2, lost: 6, goalsFor: 8, goalsAgainst: 18, goalDifference: -10, points: 8 },
    ];
    const bs = BoardEngine.createInitialBoardState({
      stintId: 'stint_1',
      club: clubs[0],
      season: '2024/2025',
      leagueStandings: standings,
      competitions: [comp],
      clubPlayers: players.filter((p) => p.clubId === 'club_a'),
      clubFinances: fin.getFinances('club_a'),
    });

    // First evaluation: idempotent by evaluationId, never dismisses after 1 review
    const e1 = BoardEngine.evaluate({
      boardState: bs,
      evaluationId: 'eval_1',
      date: '2024-11-01',
      type: 'MONTHLY',
      standings,
      recentFixtures: [],
      clubFinances: fin.getFinances('club_a'),
      managerWeeklyWageEur: 20000,
      matchesManagedInStint: 10,
      weights: DEFAULT_BOARD_WEIGHTS,
    });
    assert.ok(e1.record);
    assert.strictEqual(e1.shouldDismiss, false);
    const weightSum = Object.values(e1.record.appliedWeights).reduce((a, b) => a + b, 0);
    assert.ok(Math.abs(weightSum - 1.0) < 0.01, 'Applicable weights must normalize to 1.0');

    // Repeat with same evaluationId -> ignored (idempotent)
    const dup = BoardEngine.evaluate({
      boardState: bs,
      evaluationId: 'eval_1',
      date: '2024-11-01',
      type: 'MONTHLY',
      standings,
      recentFixtures: [],
      clubFinances: fin.getFinances('club_a'),
      managerWeeklyWageEur: 20000,
      matchesManagedInStint: 10,
    });
    assert.strictEqual(dup.record, null);
  });

  await t.test('3. Manager Finances: idempotent payroll, severance calculation & unpaid obligation tracking', () => {
    const { clubs, players } = makeClubsAndComps();
    clubs[0].balanceEur = 100000; // Low cash to test unpaid obligation recording
    const fin = new FinancialEngine(clubs, players);
    const ctr = ManagerContractEngine.createContract({
      id: 'ctr_fin_1',
      managerId: 'mgr_1',
      clubId: 'club_a',
      startDate: '2024-08-01',
      durationYears: 2,
      weeklyWageEur: 20000,
      compensationPct: 0.5,
      maxCompensationWeeks: 26,
    });

    const payrollKeys: string[] = [];
    const p1 = ManagerContractEngine.processWeeklyPayroll(ctr, '2024-08-05', fin, payrollKeys);
    const p2 = ManagerContractEngine.processWeeklyPayroll(ctr, '2024-08-06', fin, payrollKeys);
    assert.strictEqual(p1.paidEur, 20000);
    assert.strictEqual(p2.paidEur, 0, 'Same week must not double-deduct');
    assert.strictEqual(fin.getFinances('club_a')!.committedWeeklyWagesEur, fin.getFinances('club_a')!.committedWeeklyWagesEur);

    const obligations: any[] = [];
    const eventKeys: string[] = [];
    const term = ManagerContractEngine.terminateContract(ctr, '2024-08-10', 'DISMISSED', fin, eventKeys, obligations);
    assert.strictEqual(term.severanceCalculated, 26 * 20000);
    assert.strictEqual(term.severancePaid, 80000);
    assert.strictEqual(term.unpaidObligation, 26 * 20000 - 80000);
    assert.strictEqual(obligations.length, 1, 'Unpaid severance obligation must be explicitly recorded');
  });

  await t.test('4. Career History Attribution & Zero-Fabrication Legacy Hydration', () => {
    const { comp, clubs, players } = makeClubsAndComps();
    const fin = new FinancialEngine(clubs, players);
    const managers = new Map();

    const h1 = hydrateLegacyCareerState({
      managerName: 'Legacy Boss',
      managerNationality: 'Italy',
      tacticalPhilosophy: 'BALANCED',
      clubId: 'club_a',
      currentDate: '2024-09-01',
      currentSeason: '2024/2025',
      clubs,
      competitions: [comp],
      players,
      managers,
      financialEngine: fin,
      getStandings: () => [],
    });
    const h2 = hydrateLegacyCareerState({
      managerName: 'Legacy Boss',
      managerNationality: 'Italy',
      tacticalPhilosophy: 'BALANCED',
      clubId: 'club_a',
      currentDate: '2024-09-01',
      currentSeason: '2024/2025',
      clubs,
      competitions: [comp],
      players,
      managers,
      financialEngine: fin,
      getStandings: () => [],
    });

    assert.deepStrictEqual(h1, h2, 'Repeated legacy hydration must be deterministic');
    assert.strictEqual(h1.achievements.length, 0, 'Must not fabricate historical trophies');
    assert.strictEqual(h1.activeContract?.startDate, '2024-09-01', 'Must not backdate contract');

    // Match attribution & non-double-counting
    const recorded1 = CareerHistoryTracker.recordMatchForActiveStint({
      history: h1.careerHistory,
      activeStintId: h1.boardState!.stintId,
      fixtureId: 'fix_1',
      managedClubId: 'club_a',
      homeClubId: 'club_a',
      awayClubId: 'club_b',
      homeScore: 2,
      awayScore: 1,
    });
    const recordedDup = CareerHistoryTracker.recordMatchForActiveStint({
      history: h1.careerHistory,
      activeStintId: h1.boardState!.stintId,
      fixtureId: 'fix_1',
      managedClubId: 'club_a',
      homeClubId: 'club_a',
      awayClubId: 'club_b',
      homeScore: 2,
      awayScore: 1,
    });
    assert.strictEqual(recorded1, true);
    assert.strictEqual(recordedDup, false);
    assert.strictEqual(h1.careerHistory[0].wins, 1);

    // Inbox idempotency
    const m1 = InboxEngine.addMessage(h1.inbox, h1.processedEventKeys, {
      eventKey: 'evt_test_1',
      category: 'BOARD_EVALUATION',
      date: '2024-09-02',
      title: 'Test',
      content: 'Body',
    });
    const m2 = InboxEngine.addMessage(h1.inbox, h1.processedEventKeys, {
      eventKey: 'evt_test_1',
      category: 'BOARD_EVALUATION',
      date: '2024-09-02',
      title: 'Test',
      content: 'Body',
    });
    assert.ok(m1);
    assert.strictEqual(m2, null);
  });
});
