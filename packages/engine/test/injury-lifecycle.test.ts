import test from 'node:test';
import assert from 'node:assert/strict';
import {
  InjuryEngine,
  INJURY_CATALOG,
  RecoveryEngine,
  isPlayerAvailableForSelection,
  FootballWorld,
} from '../dist/index.js';
import type { SimPlayer, GranularActiveInjury, LegacyUnclassifiedInjury, QuarantinedInjuryRecord } from '../dist/index.js';

function createMockPlayer(
  id: string,
  pos: any = 'ST',
  ovr: number = 78,
  age: number = 25,
  proneness: number = 20,
  naturalFitness: number = 70
): SimPlayer {
  return {
    id,
    clubId: 'CLUB_1',
    name: `Player ${id}`,
    dateOfBirth: `${2024 - age}-05-15`,
    age,
    primaryPosition: pos,
    overallRating: ovr,
    potentialRating: ovr + 5,
    condition: 100,
    cumulativeFatigue: 0,
    matchSharpness: 80,
    progressionXp: 0,
    isInjured: false,
    isSuspended: false,
    attributes: {
      ballControl: ovr,
      crossing: ovr,
      curve: ovr,
      dribbling: ovr,
      finishing: ovr,
      freeKickAccuracy: ovr,
      headingAccuracy: ovr,
      longPassing: ovr,
      longShots: ovr,
      marking: ovr,
      penalties: ovr,
      shortPassing: ovr,
      shotPower: ovr,
      slidingTackle: ovr,
      standingTackle: ovr,
      volleys: ovr,
      aggression: ovr,
      anticipation: ovr,
      composure: ovr,
      concentration: ovr,
      decisions: ovr,
      determination: ovr,
      flair: ovr,
      leadership: ovr,
      offTheBall: ovr,
      positioning: ovr,
      teamwork: ovr,
      vision: ovr,
      workRateAttacking: ovr,
      workRateDefending: ovr,
      acceleration: ovr,
      agility: ovr,
      balance: ovr,
      jumpingReach: ovr,
      naturalFitness,
      pace: ovr,
      stamina: 75,
      strength: ovr,
      gkDiving: 10,
      gkHandling: 10,
      gkKicking: 10,
      gkPositioning: 10,
      gkReflexes: 10,
      gkOneOnOnes: 10,
      injuryProneness: proneness,
      consistency: 80,
      bigMatchTemperament: 75,
      controversy: 20,
      ambition: 80,
      loyalty: 80,
    },
  };
}

test('INJURY LIFECYCLE & RECOVERY — Stage 3.4 Engine Suite', async (t) => {
  // =========================================================================
  // SUBTEST 1: Deterministic Injury Generation
  // =========================================================================
  await t.test('1. Determinism: identical seed and inputs produce 100% identical injury properties', () => {
    const p1 = createMockPlayer('DET_1');
    const p2 = createMockPlayer('DET_1');

    const inj1 = InjuryEngine.generateMatchInjury(p1, {
      eventMinute: 34,
      matchDate: '2024-09-15',
      seed: 8888,
    });

    const inj2 = InjuryEngine.generateMatchInjury(p2, {
      eventMinute: 34,
      matchDate: '2024-09-15',
      seed: 8888,
    });

    assert.strictEqual(inj1.type, inj2.type);
    assert.strictEqual(inj1.severity, inj2.severity);
    assert.strictEqual(inj1.totalDays, inj2.totalDays);
    assert.strictEqual(inj1.daysRemaining, inj2.daysRemaining);
    assert.strictEqual(inj1.description, inj2.description);
    assert.strictEqual(inj1.occurredDate, '2024-09-15');
    assert.strictEqual(inj1.status, 'TREATMENT');
    assert.strictEqual(p1.isInjured, true);
    assert.strictEqual(p1.injuryDaysRemaining, inj1.daysRemaining);
    assert.strictEqual(p1.injuryWeeksRemaining, Math.ceil(inj1.daysRemaining / 7));
    assert.strictEqual(p1.condition, 45, 'Acute condition drop on injury');
  });

  // =========================================================================
  // SUBTEST 2: Severity and Risk Factors
  // =========================================================================
  await t.test('2. Proneness & Fatigue Risk: high proneness and fatigue elevate injury severity and risk factor', () => {
    const lowPronenessPlayer = createMockPlayer('RISK_LOW', 'ST', 78, 25, 10); // Proneness 10
    const highPronenessPlayer = createMockPlayer('RISK_HIGH', 'ST', 78, 25, 85); // Proneness 85

    highPronenessPlayer.condition = 60;
    highPronenessPlayer.cumulativeFatigue = 65;

    const lowRiskFactor = InjuryEngine.calculateRecurrenceRiskFactor(lowPronenessPlayer);
    const highRiskFactor = InjuryEngine.calculateRecurrenceRiskFactor(highPronenessPlayer);

    assert.ok(highRiskFactor > lowRiskFactor, `High risk factor (${highRiskFactor}) must exceed low risk factor (${lowRiskFactor})`);
    assert.ok(highRiskFactor >= 2.0, 'Severely fatigued and injury-prone player should have >= 2.0x risk multiplier');
  });

  // =========================================================================
  // SUBTEST 3: Natural Fitness and Age Modifiers
  // =========================================================================
  await t.test('3. Recovery Duration Modifiers: natural fitness and age scale injury recovery time', () => {
    // High Natural Fitness vs Low Natural Fitness with same seed & type
    const pFit = createMockPlayer('FIT_1', 'CM', 80, 24, 20, 90);
    const pUnfit = createMockPlayer('UNFIT_1', 'CM', 80, 24, 20, 35);

    const injFit = InjuryEngine.generateMatchInjury(pFit, {
      forcedType: 'HAMSTRING_STRAIN',
      forcedSeverity: 'MODERATE',
      seed: 4242,
    });

    const injUnfit = InjuryEngine.generateMatchInjury(pUnfit, {
      forcedType: 'HAMSTRING_STRAIN',
      forcedSeverity: 'MODERATE',
      seed: 4242,
    });

    assert.ok(
      injFit.totalDays <= injUnfit.totalDays,
      `High natural fitness player (${injFit.totalDays} days) should heal faster than low natural fitness player (${injUnfit.totalDays} days)`
    );

    // Young vs Veteran
    const pYoung = createMockPlayer('YOUNG_1', 'CM', 80, 19, 20, 70);
    const pVeteran = createMockPlayer('VET_1', 'CM', 80, 34, 20, 70);

    const injYoung = InjuryEngine.generateMatchInjury(pYoung, {
      forcedType: 'ANKLE_SPRAIN',
      forcedSeverity: 'MODERATE',
      seed: 5555,
    });

    const injVet = InjuryEngine.generateMatchInjury(pVeteran, {
      forcedType: 'ANKLE_SPRAIN',
      forcedSeverity: 'MODERATE',
      seed: 5555,
    });

    assert.ok(
      injYoung.totalDays <= injVet.totalDays,
      `Young player (${injYoung.totalDays} days) should heal faster than veteran (${injVet.totalDays} days)`
    );
  });

  // =========================================================================
  // SUBTEST 4: Day-by-Day Healing & State Transitions
  // =========================================================================
  await t.test('4. Healing Progression: advances day-by-day, transitions to LIGHT_TRAINING, and clears when healed', () => {
    const player = createMockPlayer('HEAL_1');
    const injury = InjuryEngine.generateMatchInjury(player, {
      forcedType: 'HAMSTRING_STRAIN',
      forcedSeverity: 'MODERATE',
      seed: 1234,
    });

    const totalDays = injury.totalDays;
    assert.strictEqual(player.activeInjury?.status, 'TREATMENT');
    assert.strictEqual(player.activeInjury?.daysRemaining, totalDays);

    // Advance by half the recovery duration
    const halfDays = Math.floor(totalDays / 2);
    const midResult = InjuryEngine.advanceDay(player, halfDays);

    assert.strictEqual(midResult.isHealed, false);
    assert.strictEqual(player.activeInjury?.daysRemaining, totalDays - halfDays);
    assert.strictEqual(player.injuryDaysRemaining, totalDays - halfDays);

    // Advance to final 2 days (LIGHT_TRAINING phase)
    const remainingBeforeLight = player.activeInjury!.daysRemaining - 2;
    if (remainingBeforeLight > 0) {
      InjuryEngine.advanceDay(player, remainingBeforeLight);
    }

    assert.strictEqual(player.activeInjury?.daysRemaining, 2);
    assert.strictEqual(player.activeInjury?.status, 'LIGHT_TRAINING', 'Should transition to LIGHT_TRAINING in final phase');

    // Advance the final 2 days
    const finalResult = InjuryEngine.advanceDay(player, 2);
    assert.strictEqual(finalResult.isHealed, true);
    assert.strictEqual(player.activeInjury, null, 'Active injury must be cleared to null');
    assert.strictEqual(player.isInjured, false, 'isInjured must be false');
    assert.strictEqual(player.injuryDaysRemaining, 0);
    assert.strictEqual(player.injuryWeeksRemaining, 0);
    assert.strictEqual(player.injuryDescription, undefined);
  });

  // =========================================================================
  // SUBTEST 5: Condition Ceilings & Sharpness during Treatment vs Light Training
  // =========================================================================
  await t.test('5. Condition Ceilings: limits recovery condition during treatment and light training; decays sharpness', () => {
    const player = createMockPlayer('CEIL_1');
    InjuryEngine.generateMatchInjury(player, {
      forcedType: 'KNEE_LIGAMENT_SPRAIN',
      forcedSeverity: 'MODERATE',
      seed: 9999,
    });

    player.condition = 40;
    player.cumulativeFatigue = 20;
    player.matchSharpness = 75;

    // In TREATMENT: condition ceiling is 50-55%
    const treatCeiling = InjuryEngine.getConditionCeiling(player);
    assert.strictEqual(treatCeiling, 50, 'Knee ligament treatment ceiling is 50%');

    // Simulate 3 days of rest during treatment
    const recoveryResults = RecoveryEngine.simulateDayRecovery([player], 3);
    assert.ok(player.condition <= 50, `Condition (${player.condition}) must be clamped to injury ceiling (50)`);
    assert.ok(player.cumulativeFatigue < 20, 'Chronic fatigue dissipates during bed rest');
    assert.strictEqual(player.matchSharpness, 72, 'Sharpness decays 1.0/day during injury inactivity');

    // Transition to LIGHT_TRAINING
    const granular = player.activeInjury as GranularActiveInjury;
    player.activeInjury = {
      ...granular,
      status: 'LIGHT_TRAINING',
      daysRemaining: 4,
    };

    const lightCeiling = InjuryEngine.getConditionCeiling(player);
    assert.strictEqual(lightCeiling, 75, 'Knee ligament light training ceiling is 75%');

    // Recover during light training
    RecoveryEngine.simulateDayRecovery([player], 3);
    assert.ok(player.condition > 50, 'Condition can rise beyond 50 during light training');
    assert.ok(player.condition <= 75, 'Condition is clamped to light training ceiling (75)');
  });

  // =========================================================================
  // SUBTEST 6: Selection Eligibility Enforcement
  // =========================================================================
  await t.test('6. Selection Eligibility: injured players are strictly ineligible for selection', () => {
    const player = createMockPlayer('ELIG_1');
    InjuryEngine.generateMatchInjury(player, {
      forcedType: 'HAMSTRING_STRAIN',
      forcedSeverity: 'MINOR',
      seed: 7777,
    });

    // In TREATMENT
    const checkTreatment = isPlayerAvailableForSelection(player, 'GB1');
    assert.strictEqual(checkTreatment.available, false);
    assert.strictEqual(checkTreatment.ineligibilityCategory, 'INJURED');
    assert.ok(checkTreatment.reason?.includes('Hamstring Strain'));

    // In LIGHT_TRAINING: STILL NOT eligible for full competitive match selection
    player.activeInjury = {
      ...(player.activeInjury as GranularActiveInjury),
      status: 'LIGHT_TRAINING',
      daysRemaining: 2,
    };
    const checkLight = isPlayerAvailableForSelection(player, 'GB1');
    assert.strictEqual(checkLight.available, false, 'Light training players must remain unavailable for match selection');

    // Fully healed
    InjuryEngine.advanceDay(player, 2);
    assert.strictEqual(player.activeInjury, null);
    const checkHealed = isPlayerAvailableForSelection(player, 'GB1');
    assert.strictEqual(checkHealed.available, true, 'Fully healed player must be available');
  });

  // =========================================================================
  // SUBTEST 7: Match Invariance Guard: Match Simulation Does NOT Heal Injuries
  // =========================================================================
  await t.test('7. Match Invariance: simulating matches never heals injuries; only calendar days advance healing', () => {
    const player = createMockPlayer('MATCH_INV_1');
    InjuryEngine.generateMatchInjury(player, {
      forcedType: 'ANKLE_SPRAIN',
      forcedSeverity: 'MODERATE',
      seed: 3333,
    });

    const initialDays = player.activeInjury!.daysRemaining;

    // Simulate match-related physical calculations (decay, fatigue accumulation, sharpness)
    RecoveryEngine.calculateMatchConditionDecay(player, 90);
    RecoveryEngine.calculateMatchFatigueAccumulation(player, 90);
    RecoveryEngine.calculateMatchSharpnessGain(player, 90);

    // Injury days must remain EXACTLY unchanged
    assert.strictEqual(player.activeInjury!.daysRemaining, initialDays, 'Match simulation must never advance injury healing');
    assert.strictEqual(player.isInjured, true);

    // Only elapsed calendar time advances healing
    InjuryEngine.advanceDay(player, 1);
    assert.strictEqual(player.activeInjury!.daysRemaining, initialDays - 1, 'Calendar day advance must decrement healing days');
  });

  // =========================================================================
  // SUBTEST 8: Legacy & Quarantined Save Compatibility
  // =========================================================================
  await t.test('8. Legacy & Quarantined Compatibility: unmigrated saves heal cleanly; quarantined records remain locked', () => {
    // Unmigrated legacy record
    const legacyPlayer = createMockPlayer('LEGACY_INJ_1');
    legacyPlayer.activeInjury = undefined;
    legacyPlayer.isInjured = true;
    legacyPlayer.injuryDaysRemaining = 5;
    legacyPlayer.injuryWeeksRemaining = 1;
    legacyPlayer.injuryDescription = 'Old bruised rib';

    const checkLegacyAvail = isPlayerAvailableForSelection(legacyPlayer, 'GB1');
    assert.strictEqual(checkLegacyAvail.available, false);
    assert.strictEqual(checkLegacyAvail.reason, 'Old bruised rib');

    // Advance 3 days
    InjuryEngine.advanceDay(legacyPlayer, 3);
    assert.strictEqual(legacyPlayer.isInjured, true);
    assert.strictEqual(legacyPlayer.injuryDaysRemaining, 2);
    assert.strictEqual(legacyPlayer.activeInjury, undefined, 'Unmigrated save must not fabricate activeInjury');

    // Advance remaining 2 days
    InjuryEngine.advanceDay(legacyPlayer, 2);
    assert.strictEqual(legacyPlayer.isInjured, false);
    assert.strictEqual(legacyPlayer.injuryDaysRemaining, 0);

    // Quarantined record
    const quarantinedPlayer = createMockPlayer('QUAR_INJ_1');
    const quarRecord: QuarantinedInjuryRecord = {
      id: 'quar_1',
      isLegacyUnclassified: false,
      isQuarantined: true,
      quarantineReason: 'Corrupted injury payload',
      rawPayload: { corrupted: true },
      status: 'TREATMENT',
      daysRemaining: null,
      totalDays: null,
    };
    quarantinedPlayer.activeInjury = quarRecord;
    quarantinedPlayer.isInjured = true;

    const checkQuar = isPlayerAvailableForSelection(quarantinedPlayer, 'GB1');
    assert.strictEqual(checkQuar.available, false);
    assert.strictEqual(checkQuar.ineligibilityCategory, 'QUARANTINED');

    // Quarantined record does not auto-heal
    InjuryEngine.advanceDay(quarantinedPlayer, 10);
    assert.strictEqual(quarantinedPlayer.activeInjury, quarRecord, 'Quarantined record must not auto-heal');
    assert.strictEqual(quarantinedPlayer.isInjured, true);
  });
});
