import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PlayerProgressionEngine,
  calculateOvr,
} from '../dist/index.js';
import type {
  SimPlayer,
  PlayerAttributes,
  Position,
} from '../dist/index.js';
import type { PlayerMatchPerformance } from '../dist/match/match-types.js';

function createTestAttributes(overrides: Partial<PlayerAttributes> = {}): PlayerAttributes {
  return {
    ballControl: 70,
    crossing: 65,
    curve: 60,
    dribbling: 72,
    finishing: 75,
    freeKickAccuracy: 60,
    headingAccuracy: 68,
    longPassing: 65,
    longShots: 70,
    marking: 45,
    penalties: 70,
    shortPassing: 72,
    shotPower: 74,
    slidingTackle: 40,
    standingTackle: 45,
    volleys: 65,
    aggression: 55,
    anticipation: 70,
    composure: 72,
    concentration: 68,
    decisions: 70,
    determination: 75,
    flair: 70,
    leadership: 60,
    offTheBall: 75,
    positioning: 70,
    teamwork: 70,
    vision: 68,
    workRateAttacking: 75,
    workRateDefending: 50,
    acceleration: 78,
    agility: 75,
    balance: 72,
    jumpingReach: 70,
    naturalFitness: 75,
    pace: 80,
    stamina: 75,
    strength: 72,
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
    ambition: 75,
    loyalty: 70,
    ...overrides,
  };
}

function createTestPlayer(
  id: string,
  position: Position = 'ST',
  age: number = 19,
  potential: number = 88,
  attrOverrides: Partial<PlayerAttributes> = {}
): SimPlayer {
  const attributes = createTestAttributes(attrOverrides);
  const ovr = calculateOvr(attributes, position);
  return {
    id,
    name: `Test Player ${id}`,
    primaryPosition: position,
    overallRating: ovr,
    potentialRating: potential,
    condition: 100,
    cumulativeFatigue: 0,
    matchSharpness: 85,
    progressionXp: 0,
    dateOfBirth: `${2024 - age}-05-15`,
    age,
    attributes,
  };
}

function createPerformance(
  playerId: string,
  minutesPlayed: number = 90,
  rating: number = 7.5
): PlayerMatchPerformance {
  return {
    playerId,
    playerName: `Player ${playerId}`,
    clubId: 'c1',
    position: 'ST',
    isStarter: true,
    minutesPlayed,
    rating,
    goals: 1,
    assists: 0,
    shots: 4,
    shotsOnTarget: 2,
    keyPasses: 1,
    passesAttempted: 25,
    passesCompleted: 20,
    tackles: 1,
    interceptions: 0,
    clearances: 0,
    saves: 0,
    foulsCommitted: 1,
    foulsSuffered: 2,
    yellowCards: 0,
    redCards: 0,
    offsides: 1,
    conditionStart: 100,
    conditionEnd: 82,
  };
}

test('PLAYER PROGRESSION ENGINE — Stage 3.2 Unit Test Suite', async (t) => {
  // =========================================================================
  // 1. DETERMINISM & BIT-REPRODUCIBILITY
  // =========================================================================
  await t.test('1. Determinism: identical seed and inputs produce 100% identical progression results', () => {
    const playerA = createTestPlayer('p_det_a', 'ST', 19, 90);
    const playerB = createTestPlayer('p_det_b', 'ST', 19, 90);
    assert.deepStrictEqual(playerA.attributes, playerB.attributes);

    const perfA = createPerformance('p_det_a', 90, 8.0);
    const perfB = createPerformance('p_det_b', 90, 8.0);

    const resA = PlayerProgressionEngine.applyMatchProgression(playerA, perfA, { seed: 12345 });
    const resB = PlayerProgressionEngine.applyMatchProgression(playerB, perfB, { seed: 12345 });

    assert.strictEqual(resA.earnedXp, resB.earnedXp, 'Earned XP must be bit-identical');
    assert.strictEqual(playerA.progressionXp, playerB.progressionXp, 'XP bank must be identical');
    assert.strictEqual(playerA.overallRating, playerB.overallRating, 'Final OVR must be identical');
    assert.deepStrictEqual(playerA.attributes, playerB.attributes, 'All updated attributes must be identical');
    assert.deepStrictEqual(resA.attributeDeltas, resB.attributeDeltas, 'Attribute deltas must match exactly');
  });

  // =========================================================================
  // 2. POTENTIAL CEILING & ASYMPTOTIC DAMPING
  // =========================================================================
  await t.test('2. Potential Rating Ceiling: strictly prevents growth beyond potential', () => {
    // Player already at potential ceiling (OVR 82, POT 82)
    const cappedPlayer = createTestPlayer('p_capped', 'ST', 20, 75);
    cappedPlayer.potentialRating = cappedPlayer.overallRating; // Exactly at potential

    const perf = createPerformance('p_capped', 90, 9.5); // Masterclass rating
    const result = PlayerProgressionEngine.applyMatchProgression(cappedPlayer, perf, { seed: 99 });

    assert.strictEqual(result.earnedXp, 0, 'Player at potential ceiling must earn 0 match XP');
    assert.strictEqual(cappedPlayer.overallRating, cappedPlayer.potentialRating, 'OVR must remain strictly <= potential');
    assert.strictEqual(result.ovrDelta, 0, 'OVR delta must be 0');
    assert.strictEqual(result.attributeDeltas.length, 0, 'No attributes can advance when capped');
  });

  await t.test('2b. Potential Headroom Damping: progression dampens smoothly as headroom closes', () => {
    // Player 1: Large headroom (OVR 72, POT 88 -> headroom 16)
    const pLargeHeadroom = createTestPlayer('p_head_large', 'ST', 19, 88);
    // Player 2: Small headroom (OVR 72, POT 74 -> headroom 2)
    const pSmallHeadroom = createTestPlayer('p_head_small', 'ST', 19, 74);

    const xpLarge = PlayerProgressionEngine.calculateMatchXp(90, 7.5, 19, pLargeHeadroom.overallRating, 88);
    const xpSmall = PlayerProgressionEngine.calculateMatchXp(90, 7.5, 19, pSmallHeadroom.overallRating, 74);

    assert.ok(xpLarge > xpSmall * 3, `Large headroom XP (${xpLarge}) should be > 3x small headroom XP (${xpSmall})`);
  });

  // =========================================================================
  // 3. AGE CURVE SENSITIVITY
  // =========================================================================
  await t.test('3. Age Curve: young players develop significantly faster; older players taper to zero growth', () => {
    const ovr = 75;
    const pot = 90;

    const xp18 = PlayerProgressionEngine.calculateMatchXp(90, 7.5, 18, ovr, pot);
    const xp21 = PlayerProgressionEngine.calculateMatchXp(90, 7.5, 21, ovr, pot);
    const xp24 = PlayerProgressionEngine.calculateMatchXp(90, 7.5, 24, ovr, pot);
    const xp28 = PlayerProgressionEngine.calculateMatchXp(90, 7.5, 28, ovr, pot);
    const xp32 = PlayerProgressionEngine.calculateMatchXp(90, 7.5, 32, ovr, pot);
    const xp35 = PlayerProgressionEngine.calculateMatchXp(90, 7.5, 35, ovr, pot);

    assert.ok(xp18 > xp21, '18yo develops faster than 21yo');
    assert.ok(xp21 > xp24, '21yo develops faster than 24yo');
    assert.ok(xp24 > xp28, '24yo develops faster than 28yo');
    assert.ok(xp28 > xp32, '28yo develops faster than 32yo');
    assert.strictEqual(xp35, 0, '35yo player development multiplier must be strictly 0');
  });

  // =========================================================================
  // 4. MINUTES PLAYED & MATCH RATING SENSITIVITY
  // =========================================================================
  await t.test('4. Match Minutes & Rating: unplayed players earn zero XP; higher ratings award more XP', () => {
    const age = 19;
    const ovr = 72;
    const pot = 85;

    // 0 minutes
    const xp0Min = PlayerProgressionEngine.calculateMatchXp(0, 7.0, age, ovr, pot);
    assert.strictEqual(xp0Min, 0, '0 minutes played must yield strictly 0 match XP');

    // 30 mins vs 90 mins
    const xp30Min = PlayerProgressionEngine.calculateMatchXp(30, 7.5, age, ovr, pot);
    const xp90Min = PlayerProgressionEngine.calculateMatchXp(90, 7.5, age, ovr, pot);
    assert.ok(xp90Min > xp30Min * 2.5, '90 minutes must yield ~3x the XP of 30 minutes');

    // 5.5 rating vs 7.0 vs 9.0 rating
    const xpPoor = PlayerProgressionEngine.calculateMatchXp(90, 5.2, age, ovr, pot);
    const xpDecent = PlayerProgressionEngine.calculateMatchXp(90, 7.0, age, ovr, pot);
    const xpSuperb = PlayerProgressionEngine.calculateMatchXp(90, 9.2, age, ovr, pot);
    assert.ok(xpDecent > xpPoor * 1.5, 'Decent rating must yield substantially more XP than poor rating');
    assert.ok(xpSuperb > xpDecent * 1.5, 'Superb rating must yield substantially more XP than decent rating');
  });

  // =========================================================================
  // 5. POSITION-WEIGHTED ATTRIBUTE PROGRESSION
  // =========================================================================
  await t.test('5. Position Weighting: attribute advancements favor position-specific core skills', () => {
    // Test Striker: advancing attributes should target finishing, offTheBall, shotPower, pace, etc.
    const striker = createTestPlayer('p_st_prog', 'ST', 18, 95);
    // Pre-fund XP bank so attributes immediately advance
    striker.progressionXp = 450; // Enough for 4 attribute advancements

    const perf = createPerformance('p_st_prog', 90, 8.5);
    const result = PlayerProgressionEngine.applyMatchProgression(striker, perf, { seed: 101 });

    assert.ok(result.attributeDeltas.length >= 4, 'Should process multiple attribute increments');
    const advancedAttrs = result.attributeDeltas.map(d => d.attribute);

    // Strikers should advance in attacking attributes, not GK attributes or defensive sliding tackles
    const expectedStAttrs = ['finishing', 'offTheBall', 'composure', 'shotPower', 'acceleration', 'headingAccuracy', 'pace', 'dribbling'];
    const hasPositionRelevance = advancedAttrs.some(attr => expectedStAttrs.includes(attr));
    assert.ok(hasPositionRelevance, `Striker should advance relevant attributes, got: ${advancedAttrs.join(', ')}`);
    assert.ok(!advancedAttrs.includes('gkReflexes'), 'Striker must never advance GK attributes');
  });

  await t.test('5b. Goalkeeper Position Weighting: GKs advance goalkeeping attributes', () => {
    const gkAttrs = createTestAttributes({
      gkDiving: 70,
      gkHandling: 68,
      gkKicking: 65,
      gkPositioning: 70,
      gkReflexes: 72,
      gkOneOnOnes: 68,
    });
    const gk = createTestPlayer('p_gk_prog', 'GK', 18, 92);
    gk.attributes = gkAttrs;
    gk.overallRating = calculateOvr(gkAttrs, 'GK');
    gk.progressionXp = 350;

    const perf = createPerformance('p_gk_prog', 90, 8.0);
    const result = PlayerProgressionEngine.applyMatchProgression(gk, perf, { seed: 777 });

    assert.ok(result.attributeDeltas.length >= 3, 'GK should process attribute advancements');
    const advancedAttrs = result.attributeDeltas.map(d => d.attribute);
    const gkCoreAttrs = ['gkReflexes', 'gkDiving', 'gkPositioning', 'gkHandling', 'gkOneOnOnes', 'anticipation', 'composure'];

    for (const attr of advancedAttrs) {
      assert.ok(gkCoreAttrs.includes(attr), `GK attribute ${attr} must be in GK core set`);
    }
  });

  // =========================================================================
  // 6. XP BANKING & GRADUAL DEVELOPMENT
  // =========================================================================
  await t.test('6. XP Banking: accumulates fractional XP across fixtures and deducts on milestone', () => {
    const youngPlayer = createTestPlayer('p_bank', 'ST', 19, 88);
    youngPlayer.progressionXp = 80; // 80 XP already in bank

    const perf = createPerformance('p_bank', 90, 7.5); // Will earn ~35 XP
    const result = PlayerProgressionEngine.applyMatchProgression(youngPlayer, perf, { seed: 42 });

    assert.ok(result.earnedXp > 0, 'Player earns positive XP');
    // Total XP was 80 + earnedXp (~115), so 1 attribute should advance and bank should have ~15 XP left
    assert.strictEqual(result.attributeDeltas.length, 1, 'Exactly 1 attribute point gained upon crossing 100 XP');
    assert.ok(youngPlayer.progressionXp >= 0 && youngPlayer.progressionXp < 100, `Remaining bank must be in [0, 100), got ${youngPlayer.progressionXp}`);
  });

  // =========================================================================
  // 7. VETERAN AGING & PHYSICAL DECLINE
  // =========================================================================
  await t.test('7. Annual Aging: veterans (30+) experience physical decline while mental attributes are protected', () => {
    // 34-year-old veteran with average natural fitness (60)
    const veteran = createTestPlayer('p_vet', 'ST', 34, 82, {
      pace: 78,
      acceleration: 76,
      stamina: 74,
      agility: 72,
      naturalFitness: 60,
      composure: 85,
      decisions: 84,
      leadership: 88,
    });

    const agingResult = PlayerProgressionEngine.applyAnnualAging(veteran, '2024-07-01', 9999);

    // Aging should impact physical attributes
    const declinedAttrs = agingResult.attributeDeltas.filter(d => d.delta < 0).map(d => d.attribute);
    const physicalSet = ['pace', 'acceleration', 'agility', 'stamina', 'jumpingReach'];

    for (const attr of declinedAttrs) {
      assert.ok(physicalSet.includes(attr), `Declined attribute ${attr} must be physical`);
    }

    // Mental attributes must never decline
    assert.ok((veteran.attributes.composure ?? 0) >= 85, 'Composure must not decrease');
    assert.ok((veteran.attributes.decisions ?? 0) >= 84, 'Decisions must not decrease');
    assert.ok((veteran.attributes.leadership ?? 0) >= 88, 'Leadership must not decrease');
  });

  await t.test('7b. Natural Fitness Buffering: high natural fitness mitigates physical decline', () => {
    // Run aging across 20 trials for High NF (90) vs Low NF (40)
    let highNfDrops = 0;
    let lowNfDrops = 0;

    for (let i = 0; i < 20; i++) {
      const vHigh = createTestPlayer(`v_h_${i}`, 'CM', 33, 80, { naturalFitness: 90, pace: 75, acceleration: 75 });
      const vLow = createTestPlayer(`v_l_${i}`, 'CM', 33, 80, { naturalFitness: 40, pace: 75, acceleration: 75 });

      const resH = PlayerProgressionEngine.applyAnnualAging(vHigh, '2024-07-01', 1000 + i);
      const resL = PlayerProgressionEngine.applyAnnualAging(vLow, '2024-07-01', 1000 + i);

      highNfDrops += resH.attributeDeltas.filter(d => d.delta < 0).length;
      lowNfDrops += resL.attributeDeltas.filter(d => d.delta < 0).length;
    }

    assert.ok(
      lowNfDrops > highNfDrops,
      `Low natural fitness players should experience more physical drops (${lowNfDrops}) than high natural fitness (${highNfDrops})`
    );
  });

  // =========================================================================
  // 8. ATTRIBUTE & OVR BOUNDS INTEGRITY
  // =========================================================================
  await t.test('8. Bounds: all attributes stay bounded in [1, 99], and OVR reflects calculateOvr', () => {
    const player = createTestPlayer('p_bounds', 'CB', 18, 99, {
      standingTackle: 98,
      headingAccuracy: 98,
      marking: 98,
    });
    player.progressionXp = 500; // Large XP injection

    const perf = createPerformance('p_bounds', 90, 9.0);
    PlayerProgressionEngine.applyMatchProgression(player, perf, { seed: 42 });

    for (const [key, val] of Object.entries(player.attributes)) {
      if (typeof val === 'number') {
        assert.ok(val >= 1 && val <= 99, `Attribute ${key} must remain in [1, 99], got ${val}`);
      }
    }

    const calculatedOvr = calculateOvr(player.attributes, player.primaryPosition);
    assert.strictEqual(player.overallRating, calculatedOvr, 'player.overallRating must match calculateOvr');
    assert.ok(player.overallRating <= player.potentialRating, 'player.overallRating must not exceed potential');
  });
});
