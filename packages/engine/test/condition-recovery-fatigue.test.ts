import test from 'node:test';
import assert from 'node:assert/strict';
import {
  RecoveryEngine,
} from '../dist/index.js';
import type {
  SimPlayer,
  PlayerAttributes,
  Fixture,
} from '../dist/index.js';

function createMockPlayer(
  id: string,
  condition: number = 100,
  cumulativeFatigue: number = 0,
  matchSharpness: number | null = 80,
  naturalFitness: number = 70,
  stamina: number = 70,
  age: number = 25
): SimPlayer {
  return {
    id,
    name: `Player ${id}`,
    primaryPosition: 'CM',
    overallRating: 80,
    potentialRating: 85,
    condition,
    cumulativeFatigue,
    matchSharpness,
    age,
    clubId: 'club_1',
    attributes: {
      pace: 75,
      acceleration: 75,
      stamina,
      naturalFitness,
      passing: 80,
      dribbling: 75,
    } as unknown as PlayerAttributes,
  };
}

test('CONDITION, FATIGUE & MATCH SHARPNESS — Stage 3.3 Engine Suite', async (t) => {
  // =========================================================================
  // 1. MATCH CONDITION DECAY
  // =========================================================================
  await t.test('1. Match Condition Decay: scaled by minutes, stamina, tempo, and pressing intensity', () => {
    const freshPlayer = createMockPlayer('p_stamina_high', 100, 0, 80, 70, 90);
    const lowStaminaPlayer = createMockPlayer('p_stamina_low', 100, 0, 80, 70, 50);

    // 1a. 0 minutes played gives 0 decay
    const decay0Min = RecoveryEngine.calculateMatchConditionDecay(freshPlayer, 0);
    assert.strictEqual(decay0Min, 0, '0 minutes played must produce 0 condition decay');

    // 1b. Higher stamina expends less condition than low stamina for same minutes
    const decayHighStamina = RecoveryEngine.calculateMatchConditionDecay(freshPlayer, 90);
    const decayLowStamina = RecoveryEngine.calculateMatchConditionDecay(lowStaminaPlayer, 90);
    assert.ok(
      decayLowStamina > decayHighStamina * 1.4,
      `Low stamina player decay (${decayLowStamina}) should be >40% higher than high stamina player (${decayHighStamina})`
    );

    // 1c. Tactical modifiers: FAST tempo & HIGH pressing increases decay
    const decayNormal = RecoveryEngine.calculateMatchConditionDecay(freshPlayer, 90, {
      tempo: 'NORMAL',
      pressingIntensity: 'BALANCED',
    });
    const decayIntense = RecoveryEngine.calculateMatchConditionDecay(freshPlayer, 90, {
      tempo: 'FAST',
      pressingIntensity: 'HIGH',
    });
    const decayCautious = RecoveryEngine.calculateMatchConditionDecay(freshPlayer, 90, {
      tempo: 'SLOW',
      pressingIntensity: 'LOW',
    });

    assert.ok(
      decayIntense > decayNormal * 1.2,
      `Intense tactics decay (${decayIntense}) should be >20% higher than normal tactics (${decayNormal})`
    );
    assert.ok(
      decayCautious < decayNormal * 0.85,
      `Cautious tactics decay (${decayCautious}) should be lower than normal tactics (${decayNormal})`
    );
  });

  // =========================================================================
  // 2. CHRONIC FATIGUE CONDITION CEILING
  // =========================================================================
  await t.test('2. Condition Ceilings: chronic cumulative fatigue restricts maximum recoverable condition', () => {
    // Exact ceiling verification across fatigue gradient
    assert.strictEqual(RecoveryEngine.getConditionCeiling(0), 100, '0 fatigue gives 100% ceiling');
    assert.strictEqual(RecoveryEngine.getConditionCeiling(25), 90, '25 fatigue gives 90% ceiling');
    assert.strictEqual(RecoveryEngine.getConditionCeiling(50), 80, '50 fatigue gives 80% ceiling');
    assert.strictEqual(RecoveryEngine.getConditionCeiling(75), 70, '75 fatigue gives 70% ceiling');
    assert.strictEqual(RecoveryEngine.getConditionCeiling(100), 60, '100 fatigue gives 60% ceiling (minimum floor)');

    // In-engine recovery: heavily fatigued player recovers up to ceiling and stops
    const fatiguedPlayer = createMockPlayer('p_fatigued', 50, 50, 80, 80);
    const results = RecoveryEngine.simulateDayRecovery([fatiguedPlayer], 3);

    // Even after 3 full days of rest, player's condition cannot exceed their fatigue ceiling
    assert.ok(fatiguedPlayer.condition <= results[0].conditionCeiling!, 'Recovered condition must be <= ceiling');
    assert.ok(fatiguedPlayer.condition > 50, 'Condition must increase');
  });

  // =========================================================================
  // 3. CUMULATIVE FATIGUE ACCUMULATION & FIXTURE CONGESTION
  // =========================================================================
  await t.test('3. Match Fatigue Accumulation: accounts for minutes, congestion, age, and natural fitness', () => {
    const youngPlayer = createMockPlayer('p_young', 100, 0, 80, 70, 70, 21);
    const primePlayer = createMockPlayer('p_prime', 100, 0, 80, 70, 70, 27);
    const veteranPlayer = createMockPlayer('p_vet', 100, 0, 80, 70, 70, 34);

    // 3a. 0 minutes played gives 0 fatigue
    assert.strictEqual(RecoveryEngine.calculateMatchFatigueAccumulation(youngPlayer, 0), 0);

    // 3b. Age effect: veteran accumulates chronic fatigue faster than young player
    const fatYoung = RecoveryEngine.calculateMatchFatigueAccumulation(youngPlayer, 90);
    const fatPrime = RecoveryEngine.calculateMatchFatigueAccumulation(primePlayer, 90);
    const fatVet = RecoveryEngine.calculateMatchFatigueAccumulation(veteranPlayer, 90);

    assert.ok(fatVet > fatPrime, 'Veteran accumulates fatigue faster than prime player');
    assert.ok(fatPrime > fatYoung, 'Prime player accumulates fatigue faster than young player');

    // 3c. Fixture Congestion: <48 hours rest incurs +50% fatigue accumulation
    const fixturesToday: Fixture = {
      id: 'fix_today',
      competitionId: 'GB1',
      season: '2024/2025',
      homeClubId: 'club_1',
      awayClubId: 'club_2',
      scheduledDate: new Date('2024-09-17T20:00:00Z'),
      status: 'SCHEDULED',
      isVerified: false,
    };

    const fixtureCongestedPast: Fixture = {
      id: 'fix_congested',
      competitionId: 'GB1',
      season: '2024/2025',
      homeClubId: 'club_1',
      awayClubId: 'club_3',
      scheduledDate: new Date('2024-09-16T15:00:00Z'), // ~29 hours ago (<48h)
      status: 'COMPLETED',
      isVerified: true,
    };

    const fixtureRestedPast: Fixture = {
      id: 'fix_rested',
      competitionId: 'GB1',
      season: '2024/2025',
      homeClubId: 'club_1',
      awayClubId: 'club_3',
      scheduledDate: new Date('2024-09-10T15:00:00Z'), // 7 days ago (>72h)
      status: 'COMPLETED',
      isVerified: true,
    };

    const fatCongested = RecoveryEngine.calculateMatchFatigueAccumulation(
      primePlayer,
      90,
      fixturesToday.scheduledDate,
      [fixtureCongestedPast]
    );

    const fatRested = RecoveryEngine.calculateMatchFatigueAccumulation(
      primePlayer,
      90,
      fixturesToday.scheduledDate,
      [fixtureRestedPast]
    );

    assert.ok(
      fatCongested > fatRested * 1.4,
      `Congested fixture fatigue (${fatCongested}) should be ~50% higher than rested fixture (${fatRested})`
    );
  });

  // =========================================================================
  // 4. CHRONIC FATIGUE DISSIPATION ON REST DAYS
  // =========================================================================
  await t.test('4. Fatigue Dissipation: dissipates on rest days and scales with naturalFitness', () => {
    const highFitness = createMockPlayer('p_hf', 100, 40, 80, 90);
    const lowFitness = createMockPlayer('p_lf', 100, 40, 80, 30);

    const results = RecoveryEngine.simulateDayRecovery([highFitness, lowFitness], 2);

    assert.strictEqual(results.length, 2);
    assert.ok(highFitness.cumulativeFatigue < 40, 'High fitness player fatigue must dissipate');
    assert.ok(lowFitness.cumulativeFatigue < 40, 'Low fitness player fatigue must dissipate');
    assert.ok(
      results[0].fatigueDissipated! > results[1].fatigueDissipated!,
      `High fitness player should dissipate more fatigue (${results[0].fatigueDissipated}) than low fitness (${results[1].fatigueDissipated})`
    );

    // After sufficient rest days, fatigue completely clears to 0
    RecoveryEngine.simulateDayRecovery([highFitness], 10);
    assert.strictEqual(highFitness.cumulativeFatigue, 0, 'Sufficient rest days must clear chronic fatigue to 0');
  });

  // =========================================================================
  // 5. MATCH SHARPNESS GAIN & INACTIVITY DECAY
  // =========================================================================
  await t.test('5. Match Sharpness: competitive minutes increase sharpness; inactivity slowly decays it', () => {
    // 5a. Match sharpness gain
    const benchPlayer = createMockPlayer('p_sharp_bench', 100, 0, 50);
    const gain90 = RecoveryEngine.calculateMatchSharpnessGain(benchPlayer, 90);
    const gain20 = RecoveryEngine.calculateMatchSharpnessGain(benchPlayer, 20);
    const gain0 = RecoveryEngine.calculateMatchSharpnessGain(benchPlayer, 0);

    assert.strictEqual(gain0, 0, '0 minutes awards 0 sharpness gain');
    assert.strictEqual(gain90, 15, '90 minutes awards +15 sharpness');
    assert.ok(gain90 > gain20, '90 minutes awards more sharpness than 20 minutes');

    // 5b. Inactivity decay on rest days
    const sharpPlayer = createMockPlayer('p_sharp', 100, 0, 90);
    RecoveryEngine.simulateDayRecovery([sharpPlayer], 5);
    assert.strictEqual(sharpPlayer.matchSharpness, 85, '5 rest days without a match should decay sharpness by 5 points');

    // 5c. Sharpness floor: never decays below 35
    const dullPlayer = createMockPlayer('p_dull', 100, 0, 38);
    RecoveryEngine.simulateDayRecovery([dullPlayer], 10);
    assert.strictEqual(dullPlayer.matchSharpness, 35, 'Inactivity decay must not drop sharpness below floor of 35');
  });

  // =========================================================================
  // 6. LEGACY-SAVE COMPATIBILITY & BOUNDS
  // =========================================================================
  await t.test('6. Legacy Saves & Bounds: unmigrated null sharpness is preserved; all variables stay in [0, 100]', () => {
    // Unmigrated legacy player (null matchSharpness, undefined fatigue)
    const legacyPlayer: SimPlayer = {
      id: 'p_legacy_save',
      name: 'Legacy Player',
      primaryPosition: 'ST',
      overallRating: 82,
      potentialRating: 85,
      condition: 70,
      cumulativeFatigue: undefined,
      matchSharpness: null, // explicit null
      attributes: {
        naturalFitness: 70,
        stamina: 75,
      } as unknown as PlayerAttributes,
    };

    const results = RecoveryEngine.simulateDayRecovery([legacyPlayer], 2);

    // Sharpness must remain null without fabrication!
    assert.strictEqual(legacyPlayer.matchSharpness, null, 'Unmigrated save null matchSharpness must be preserved');
    assert.strictEqual(results[0].newSharpness, null);
    assert.ok(legacyPlayer.condition > 70, 'Condition recovers cleanly');
    assert.strictEqual(legacyPlayer.cumulativeFatigue, 0, 'Undefined fatigue defaults to 0');

    // Bounds check across all variables
    assert.ok(legacyPlayer.condition >= 0 && legacyPlayer.condition <= 100);
    assert.ok(legacyPlayer.cumulativeFatigue >= 0 && legacyPlayer.cumulativeFatigue <= 100);
  });
});
