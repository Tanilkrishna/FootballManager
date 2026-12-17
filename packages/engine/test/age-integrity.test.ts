import test from 'node:test';
import assert from 'node:assert';
import {
  PlayerValuationEngine,
  RegistrationEngine,
  RecruitmentEngine,
  ContractEngine,
} from '../dist/index.js';
import { SqliteWorldRepository } from '../../db/dist/index.js';
import { prepareTestDatabase } from '../../db/dist/testing.js';
import type { SimPlayer, Position, SquadGap } from '../dist/index.js';

function createTestPlayer(overrides: Partial<SimPlayer> = {}): SimPlayer {
  const baseRating = 75;
  return {
    id: 'p_test_1',
    clubId: 'c_test_1',
    name: 'Test Player',
    commonName: 'Test Player',
    firstName: 'Test',
    lastName: 'Player',
    birthDate: '1998-06-04',
    nationality: 'England',
    primaryPosition: 'CM',
    secondaryPositions: [],
    overallRating: baseRating,
    potentialRating: baseRating,
    condition: 100,
    isInjured: false,
    isSuspended: false,
    attributes: {
      crossing: baseRating,
      finishing: baseRating,
      headingAccuracy: baseRating,
      shortPassing: baseRating,
      volleys: baseRating,
      dribbling: baseRating,
      curve: baseRating,
      freeKickAccuracy: baseRating,
      longPassing: baseRating,
      ballControl: baseRating,
      acceleration: baseRating,
      sprintSpeed: baseRating,
      agility: baseRating,
      reactions: baseRating,
      balance: baseRating,
      shotPower: baseRating,
      jumping: baseRating,
      stamina: baseRating,
      strength: baseRating,
      longShots: baseRating,
      aggression: baseRating,
      interceptions: baseRating,
      positioning: baseRating,
      vision: baseRating,
      penalties: baseRating,
      composure: baseRating,
      defensiveAwareness: baseRating,
      standingTackle: baseRating,
      slidingTackle: baseRating,
      gkDiving: 10,
      gkHandling: 10,
      gkKicking: 10,
      gkPositioning: 10,
      gkReflexes: 10,
      injuryProneness: 20,
    } as any,
    ...overrides,
  };
}

test('Age & Registration Integrity Suite', async (t) => {
  // ==========================================================================
  // 1. calculatePlayerAge: Unknown DOB produces explicit null
  // ==========================================================================
  await t.test('1. calculatePlayerAge: Unknown or missing DOB strictly returns null without fallback', () => {
    const pUnknown = createTestPlayer({ birthDate: 'UNKNOWN' });
    const pEmpty = createTestPlayer({ birthDate: '' });
    const pNull = createTestPlayer({ birthDate: null as any });
    const pUndefined = createTestPlayer({ birthDate: undefined as any });
    const pMalformed = createTestPlayer({ birthDate: 'not-a-date' });
    const pInvalidMonth = createTestPlayer({ birthDate: '2000-15-40' });

    assert.strictEqual(PlayerValuationEngine.calculatePlayerAge(pUnknown, '2024-07-01'), null);
    assert.strictEqual(PlayerValuationEngine.calculatePlayerAge(pEmpty, '2024-07-01'), null);
    assert.strictEqual(PlayerValuationEngine.calculatePlayerAge(pNull, '2024-07-01'), null);
    assert.strictEqual(PlayerValuationEngine.calculatePlayerAge(pUndefined, '2024-07-01'), null);
    assert.strictEqual(PlayerValuationEngine.calculatePlayerAge(pMalformed, '2024-07-01'), null);
    assert.strictEqual(PlayerValuationEngine.calculatePlayerAge(pInvalidMonth, '2024-07-01'), null);
  });

  // ==========================================================================
  // 2. calculatePlayerAge: Valid DOB calculates exact age & birthday boundaries
  // ==========================================================================
  await t.test('2. calculatePlayerAge: Calculates exact integer age respecting birthday boundaries', () => {
    const pJune15 = createTestPlayer({ birthDate: '2000-06-15' });

    // Day before 24th birthday -> age is 23
    assert.strictEqual(PlayerValuationEngine.calculatePlayerAge(pJune15, '2024-06-14'), 23);
    // On 24th birthday -> age is 24
    assert.strictEqual(PlayerValuationEngine.calculatePlayerAge(pJune15, '2024-06-15'), 24);
    // Day after 24th birthday -> age is 24
    assert.strictEqual(PlayerValuationEngine.calculatePlayerAge(pJune15, '2024-06-16'), 24);

    // Viktor Gyökeres: born 1998-06-04
    const pGyokeres = createTestPlayer({ birthDate: '1998-06-04' });
    assert.strictEqual(PlayerValuationEngine.calculatePlayerAge(pGyokeres, '2024-06-03'), 25);
    assert.strictEqual(PlayerValuationEngine.calculatePlayerAge(pGyokeres, '2024-06-04'), 26);
    assert.strictEqual(PlayerValuationEngine.calculatePlayerAge(pGyokeres, '2024-07-01'), 26);

    // Nicolas Kühn: born 2000-01-01
    const pKuhn = createTestPlayer({ birthDate: '2000-01-01' });
    assert.strictEqual(PlayerValuationEngine.calculatePlayerAge(pKuhn, '2023-12-31'), 23);
    assert.strictEqual(PlayerValuationEngine.calculatePlayerAge(pKuhn, '2024-01-01'), 24);
    assert.strictEqual(PlayerValuationEngine.calculatePlayerAge(pKuhn, '2024-07-01'), 24);
  });

  // ==========================================================================
  // 3. calculatePlayerAge: Leap-year handling
  // ==========================================================================
  await t.test('3. calculatePlayerAge: Handles leap-year birthdays correctly', () => {
    // Leap day birth: 2004-02-29
    const pLeap = createTestPlayer({ birthDate: '2004-02-29' });

    // In leap year 2024:
    assert.strictEqual(PlayerValuationEngine.calculatePlayerAge(pLeap, '2024-02-28'), 19);
    assert.strictEqual(PlayerValuationEngine.calculatePlayerAge(pLeap, '2024-02-29'), 20);
    assert.strictEqual(PlayerValuationEngine.calculatePlayerAge(pLeap, '2024-03-01'), 20);

    // In non-leap year 2025:
    assert.strictEqual(PlayerValuationEngine.calculatePlayerAge(pLeap, '2025-02-28'), 20);
    assert.strictEqual(PlayerValuationEngine.calculatePlayerAge(pLeap, '2025-03-01'), 21);
  });

  // ==========================================================================
  // 4. RegistrationEngine: 2024/25 Premier League season-specific cutoff
  // ==========================================================================
  await t.test('4. RegistrationEngine: Official 2024/25 Premier League U21 cutoff (born >= 2003-01-01)', () => {
    const regEngine = new RegistrationEngine();
    const rules = regEngine.getRules('GB1');

    // Confirm cutoff date derived for 2024/25 season is 2003-01-01
    const cutoff2024 = regEngine.getU21CutoffDate('2024/2025');
    assert.strictEqual(cutoff2024, '2003-01-01');

    // Player born 2003-01-01: exactly on cutoff -> U21 exempt
    const pCutoffExact = createTestPlayer({ id: 'p_u21_exact', birthDate: '2003-01-01' });
    const evalExact = regEngine.evaluateU21Exemption(pCutoffExact, '2024/2025', rules);
    assert.strictEqual(evalExact.isExempt, true);
    assert.strictEqual(evalExact.requiresAgeVerification, false);

    // Player born 2004-05-15: younger than cutoff -> U21 exempt
    const pYounger = createTestPlayer({ id: 'p_u21_young', birthDate: '2004-05-15' });
    const evalYoung = regEngine.evaluateU21Exemption(pYounger, '2024/2025', rules);
    assert.strictEqual(evalYoung.isExempt, true);

    // Player born 2002-12-31: 1 day before cutoff -> Senior player
    const pSeniorBorder = createTestPlayer({ id: 'p_snr_border', birthDate: '2002-12-31' });
    const evalSenior = regEngine.evaluateU21Exemption(pSeniorBorder, '2024/2025', rules);
    assert.strictEqual(evalSenior.isExempt, false);
    assert.strictEqual(evalSenior.requiresAgeVerification, false);

    // Player born 1998-06-04 (Gyökeres) -> Senior player
    const pGyokeres = createTestPlayer({ id: 'p_gyokeres', birthDate: '1998-06-04' });
    const evalGyokeres = regEngine.evaluateU21Exemption(pGyokeres, '2024/2025', rules);
    assert.strictEqual(evalGyokeres.isExempt, false);
  });

  // ==========================================================================
  // 5. RegistrationEngine: Next season cutoff dynamic progression
  // ==========================================================================
  await t.test('5. RegistrationEngine: Cutoff dynamically shifts by season year (2025/26 cutoff is 2004-01-01)', () => {
    const regEngine = new RegistrationEngine();
    const rules = regEngine.getRules('GB1');

    const cutoff2025 = regEngine.getU21CutoffDate('2025/2026');
    assert.strictEqual(cutoff2025, '2004-01-01');

    // In 2025/26, player born 2003-01-01 has turned senior
    const p2003 = createTestPlayer({ id: 'p_2003', birthDate: '2003-01-01' });
    const eval2025 = regEngine.evaluateU21Exemption(p2003, '2025/2026', rules);
    assert.strictEqual(eval2025.isExempt, false);

    // But player born 2004-01-01 is U21 exempt in 2025/26
    const p2004 = createTestPlayer({ id: 'p_2004', birthDate: '2004-01-01' });
    const eval2024in2025 = regEngine.evaluateU21Exemption(p2004, '2025/2026', rules);
    assert.strictEqual(eval2024in2025.isExempt, true);
  });

  // ==========================================================================
  // 6. RegistrationEngine: Unknown DOB cannot obtain U21 exemption
  // ==========================================================================
  await t.test('6. RegistrationEngine: Unknown DOB receives AGE_VERIFICATION_REQUIRED and no U21 exemption', () => {
    const regEngine = new RegistrationEngine();
    const rules = regEngine.getRules('GB1');

    const pUnknown = createTestPlayer({ id: 'p_unknown', name: 'Unknown Star', birthDate: 'UNKNOWN' });
    const evalUnknown = regEngine.evaluateU21Exemption(pUnknown, '2024/2025', rules);

    assert.strictEqual(evalUnknown.isExempt, false, 'Unknown DOB must never receive U21 exemption');
    assert.strictEqual(evalUnknown.requiresAgeVerification, true, 'Unknown DOB must flag requiresAgeVerification');

    // Check eligibility status
    const eligCheck = regEngine.isPlayerEligible('GB1', '2024/2025', 'c_test_1', pUnknown);
    assert.strictEqual(eligCheck.eligible, false);
    assert.strictEqual(eligCheck.status, 'AGE_VERIFICATION_REQUIRED');
    assert.match(eligCheck.reason!, /AGE_VERIFICATION_REQUIRED/);
  });

  // ==========================================================================
  // 7. RegistrationEngine: Unknown DOB rejection in registerSquad
  // ==========================================================================
  await t.test('7. RegistrationEngine: registerSquad rejects unknown DOB without authorized override', () => {
    const regEngine = new RegistrationEngine();
    const pValid = createTestPlayer({ id: 'p_valid_gk', primaryPosition: 'GK', birthDate: '1995-03-20', nationality: 'England' });
    const pUnknown = createTestPlayer({ id: 'p_unverified', name: 'Unverified Talent', birthDate: 'UNKNOWN', nationality: 'England' });

    const squad = [pValid, pUnknown];

    // Attempting to register without override fails
    const resultFail = regEngine.registerSquad('GB1', '2024/2025', 'c_test_1', squad.map(p => p.id), squad);
    assert.strictEqual(resultFail.success, false);
    assert.ok(resultFail.errors!.some(e => e.includes('AGE_VERIFICATION_REQUIRED')));

    // With explicit authorized override recorded, registration succeeds as senior
    (pUnknown as any).ageVerificationOverride = true;
    const resultSuccess = regEngine.registerSquad('GB1', '2024/2025', 'c_test_1', squad.map(p => p.id), squad);
    assert.strictEqual(resultSuccess.success, true);
    assert.ok(resultSuccess.registration!.registeredPlayerIds.includes(pUnknown.id));
  });

  // ==========================================================================
  // 8. PlayerValuationEngine: Unknown DOB uses neutral factor 1.0 without crash
  // ==========================================================================
  await t.test('8. PlayerValuationEngine: Unknown DOB produces neutral ageFactor (1.0) and valid valuation', () => {
    const pUnknown = createTestPlayer({ birthDate: 'UNKNOWN', overallRating: 80, potentialRating: 85 });
    const val = PlayerValuationEngine.calculateValuation(pUnknown, 70, undefined, 75, '2024-07-01');

    assert.ok(val.estimatedMarketValueEur > 0, 'Valuation must be positive');
    assert.strictEqual(val.factors.ageFactor, 1.0, 'Age factor must be exactly neutral 1.0 when age is unknown');
    assert.strictEqual(val.isSimulated, true);
  });

  // ==========================================================================
  // 9. RecruitmentEngine: Unknown DOB handled safely
  // ==========================================================================
  await t.test('9. RecruitmentEngine: Safely handles unknown DOB in squad gaps and recruitment targets', () => {
    const pUnknown = createTestPlayer({ id: 'p_rec_unk', clubId: 'c_seller', primaryPosition: 'CM', birthDate: 'UNKNOWN', overallRating: 78, potentialRating: 80 });
    const pKnown = createTestPlayer({ id: 'p_rec_knw', clubId: 'c_buyer', primaryPosition: 'CM', birthDate: '1990-01-01', overallRating: 75, potentialRating: 75 }); // age 34

    const gaps: SquadGap[] = [{ position: 'CM', priority: 'HIGH', currentDepth: 1, averageOvr: 75, reason: 'Need depth' }];
    const contractEngine = new ContractEngine();

    const targets = RecruitmentEngine.evaluateTargets(
      'c_buyer',
      gaps,
      [pUnknown],
      75,
      {
        clubId: 'c_buyer',
        balanceEur: 50_000_000,
        transferBudgetEur: 20_000_000,
        weeklyWageBudgetEur: 500_000,
        committedWeeklyWagesEur: 300_000,
        transferSpendingSeasonEur: 0,
        transferIncomeSeasonEur: 0,
        isSimulated: true,
        dataSource: 'SIMULATION_INITIALIZED',
      },
      contractEngine,
      undefined,
      '2024-07-01',
      10
    );

    assert.ok(Array.isArray(targets), 'Target generation must succeed');
    if (targets.length > 0) {
      assert.strictEqual(targets[0].age, null, 'RecruitmentTarget.age must be null for unknown DOB player');
    }
  });

  // ==========================================================================
  // 10. Database Verification: The 3 unknown-DOB records (Theuerkauf, Novodomsky, Wendt)
  // ==========================================================================
  await t.test('10. Database Verification: The 3 unknown-DOB records maintain UNKNOWN status & calculate null age', async () => {
    prepareTestDatabase();
    const repo = new SqliteWorldRepository();
    const players = await repo.loadPlayers();
    await repo.disconnect();

    const targetIds = ['31599', '810826', '849390'];
    const regEngine = new RegistrationEngine();
    const rules = regEngine.getRules('GB1');

    for (const targetId of targetIds) {
      const p = players.find(player => player.id === targetId);
      assert.ok(p, `Player ${targetId} must exist in database`);
      assert.strictEqual(p.birthDate, 'UNKNOWN', `Player ${p.name} must have birthDate 'UNKNOWN'`);

      // Age calculation must return null
      const age = PlayerValuationEngine.calculatePlayerAge(p, '2024-07-01');
      assert.strictEqual(age, null, `Player ${p.name} age must strictly calculate to null`);

      // U21 evaluation must flag requiresAgeVerification
      const evalRes = regEngine.evaluateU21Exemption(p, '2024/2025', rules);
      assert.strictEqual(evalRes.isExempt, false);
      assert.strictEqual(evalRes.requiresAgeVerification, true);

      // Eligibility check must return AGE_VERIFICATION_REQUIRED
      const elig = regEngine.isPlayerEligible('GB1', '2024/2025', p.clubId || 'c_default', p);
      assert.strictEqual(elig.eligible, false);
      assert.strictEqual(elig.status, 'AGE_VERIFICATION_REQUIRED');
    }
  });
});
