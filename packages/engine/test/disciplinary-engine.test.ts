import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DisciplinaryEngine,
  DEFAULT_DOMESTIC_REGULATIONS,
  DEFAULT_CONTINENTAL_REGULATIONS,
  isPlayerSuspendedInCompetition,
  isPlayerAvailableForSelection,
  WorldStateNormalizer,
} from '../dist/index.js';
import type {
  SimPlayer,
  Fixture,
  GranularActiveSuspension,
  QuarantinedSuspensionRecord,
  DisciplinaryInputEvent,
} from '../dist/index.js';

function createMockPlayer(
  id: string,
  clubId: string = '11',
  name: string = 'Test Player'
): SimPlayer {
  return {
    id,
    clubId,
    name,
    primaryPosition: 'CM',
    overallRating: 75,
    potentialRating: 80,
    condition: 100,
    cumulativeFatigue: 0,
    matchSharpness: 80,
    progressionXp: 0,
    isInjured: false,
    isSuspended: false,
    activeSuspensions: [],
    attributes: {
      ballControl: 75,
      crossing: 75,
      curve: 75,
      dribbling: 75,
      finishing: 75,
      freeKickAccuracy: 75,
      headingAccuracy: 75,
      longPassing: 75,
      longShots: 75,
      marking: 75,
      penalties: 75,
      shortPassing: 75,
      shotPower: 75,
      slidingTackle: 75,
      standingTackle: 75,
      volleys: 75,
      aggression: 75,
      anticipation: 75,
      composure: 75,
      concentration: 75,
      decisions: 75,
      determination: 75,
      flair: 75,
      leadership: 75,
      offTheBall: 75,
      positioning: 75,
      teamwork: 75,
      vision: 75,
      workRate: 75,
      acceleration: 75,
      agility: 75,
      balance: 75,
      jumpingReach: 75,
      naturalFitness: 75,
      pace: 75,
      stamina: 75,
      strength: 75,
    },
  };
}

function createMockFixture(
  id: string = 'FIX_01',
  competitionId: string = 'GB1',
  scheduledDate: string = '2024-08-17T15:00:00.000Z'
): Fixture {
  return {
    id,
    competitionId,
    season: '2024/2025',
    round: 1,
    homeClubId: '11',
    awayClubId: '12',
    scheduledDate,
    status: 'SCHEDULED',
    homeScore: null,
    awayScore: null,
    isVerified: true,
  };
}

test('COMPETITION-SPECIFIC DISCIPLINARY ENGINE — Stage 3.5 Engine Suite', async (t) => {
  // =========================================================================
  // SUBTEST 1: Yellow Card Accumulation Thresholds
  // =========================================================================
  await t.test('1. Yellow Card Accumulation: 5 yellows trigger 1 match ban, 10 yellows trigger 2 match ban', () => {
    const player = createMockPlayer('P1', '11', 'Midfielder One');
    const fixture = createMockFixture('FIX_GB1', 'GB1');

    // Issue 4 yellow cards across 4 separate matches
    for (let match = 1; match <= 4; match++) {
      const matchFix = createMockFixture(`FIX_GB1_${match}`, 'GB1');
      const events: DisciplinaryInputEvent[] = [
        { minute: 30, second: 0, type: 'YELLOW_CARD', primaryPlayerId: 'P1' },
      ];
      const res = DisciplinaryEngine.recordMatchDisciplinaryEvents([player], matchFix, events);
      assert.strictEqual(res.length, 1);
      assert.strictEqual(player.competitionYellowCards?.['GB1'], match);
      assert.strictEqual(player.activeSuspensions?.length, 0, 'No ban before threshold');
      assert.strictEqual(player.isSuspended, false);
    }

    // 5th yellow card in 5th match: triggers threshold 5 -> 1 match ban
    const match5 = createMockFixture('FIX_GB1_5', 'GB1');
    const res5 = DisciplinaryEngine.recordMatchDisciplinaryEvents([player], match5, [
      { minute: 45, second: 10, type: 'YELLOW_CARD', primaryPlayerId: 'P1' },
    ]);

    assert.strictEqual(res5[0].newSuspension !== undefined, true);
    assert.strictEqual(player.activeSuspensions?.length, 1);
    const susp = player.activeSuspensions![0] as GranularActiveSuspension;
    assert.strictEqual(susp.reason, 'YELLOW_ACCUMULATION');
    assert.strictEqual(susp.competitionId, 'GB1');
    assert.strictEqual(susp.matchesRemaining, 1);
    assert.strictEqual(susp.totalMatches, 1);
    // Canonical projection rule: known competition ban leaves isSuspended = false globally
    assert.strictEqual(player.isSuspended, false);

    // Continue to 9 yellows: no extra ban
    for (let match = 6; match <= 9; match++) {
      const matchFix = createMockFixture(`FIX_GB1_${match}`, 'GB1');
      DisciplinaryEngine.recordMatchDisciplinaryEvents([player], matchFix, [
        { minute: 20, second: 0, type: 'YELLOW_CARD', primaryPlayerId: 'P1' },
      ]);
    }
    assert.strictEqual(player.competitionYellowCards?.['GB1'], 9);

    // 10th yellow card: triggers 2 match ban
    const match10 = createMockFixture('FIX_GB1_10', 'GB1');
    const res10 = DisciplinaryEngine.recordMatchDisciplinaryEvents([player], match10, [
      { minute: 88, second: 0, type: 'YELLOW_CARD', primaryPlayerId: 'P1' },
    ]);

    const newSusp10 = res10[0].newSuspension!;
    assert.strictEqual(newSusp10.reason, 'YELLOW_ACCUMULATION');
    assert.strictEqual(newSusp10.matchesRemaining, 2);
    assert.strictEqual(newSusp10.totalMatches, 2);
  });

  // =========================================================================
  // SUBTEST 2: Straight Red Card vs Second Yellow Card Bans
  // =========================================================================
  await t.test('2. Red Card Classification: Direct violent red = 3 matches, DOGSO = 1 match, Second Yellow = 1 match', () => {
    // A: Direct violent conduct red card -> 3 match ban
    const violentPlayer = createMockPlayer('P_RED_1', '11', 'Tough Defender');
    const fix1 = createMockFixture('FIX_RED_1', 'GB1');
    const redRes1 = DisciplinaryEngine.recordMatchDisciplinaryEvents([violentPlayer], fix1, [
      { minute: 55, second: 0, type: 'RED_CARD', primaryPlayerId: 'P_RED_1', detail: 'Red card: violent conduct' },
    ]);
    assert.strictEqual(redRes1[0].newSuspension?.matchesRemaining, 3);
    assert.strictEqual(redRes1[0].newSuspension?.reason, 'RED_CARD');
    assert.strictEqual(violentPlayer.redCardCount, 1);

    // B: DOGSO / Professional foul red card -> 1 match ban
    const dogsoPlayer = createMockPlayer('P_RED_2', '11', 'Last Man');
    const fix2 = createMockFixture('FIX_RED_2', 'GB1');
    const redRes2 = DisciplinaryEngine.recordMatchDisciplinaryEvents([dogsoPlayer], fix2, [
      { minute: 72, second: 0, type: 'RED_CARD', primaryPlayerId: 'P_RED_2', detail: 'Red card: DOGSO denying a clear goal scoring opportunity' },
    ]);
    assert.strictEqual(redRes2[0].newSuspension?.matchesRemaining, 1);
    assert.strictEqual(redRes2[0].newSuspension?.reason, 'RED_CARD');

    // C: Second Yellow card in same match -> 1 match ban
    const doubleYellowPlayer = createMockPlayer('P_RED_3', '11', 'Rash Midfielder');
    const fix3 = createMockFixture('FIX_RED_3', 'GB1');
    const doubleYellowRes = DisciplinaryEngine.recordMatchDisciplinaryEvents([doubleYellowPlayer], fix3, [
      { minute: 25, second: 12, type: 'YELLOW_CARD', primaryPlayerId: 'P_RED_3' },
      { minute: 68, second: 45, type: 'YELLOW_CARD', primaryPlayerId: 'P_RED_3' },
    ]);
    assert.strictEqual(doubleYellowRes.length, 2);
    assert.strictEqual(doubleYellowRes[1].isSecondYellow, true);
    assert.strictEqual(doubleYellowRes[1].cardType, 'RED_CARD');
    assert.strictEqual(doubleYellowRes[1].newSuspension?.matchesRemaining, 1);
    assert.strictEqual(doubleYellowPlayer.redCardCount, 1);
  });

  // =========================================================================
  // SUBTEST 3: Competition Isolation (PL bans cannot be served in Champions League)
  // =========================================================================
  await t.test('3. Competition Isolation: Premier League ban CANNOT be served in Champions League', () => {
    const player = createMockPlayer('P_ISO', '11', 'Isolated Player');
    const plFixture = createMockFixture('FIX_PL', 'GB1');

    // Give player a 2-match ban in GB1
    DisciplinaryEngine.recordMatchDisciplinaryEvents([player], plFixture, [
      { minute: 80, second: 0, type: 'RED_CARD', primaryPlayerId: 'P_ISO', detail: 'Serious foul play' },
    ]);
    const initialBan = player.activeSuspensions![0] as GranularActiveSuspension;
    const initialRemaining = initialBan.matchesRemaining;
    assert.ok(initialRemaining > 0);

    // 1. Check selection availability: Ineligible in GB1, but 100% Eligible in CL!
    const clearanceGB1 = isPlayerAvailableForSelection(player, 'GB1');
    assert.strictEqual(clearanceGB1.available, false, 'Must be ineligible for GB1');
    assert.strictEqual(clearanceGB1.ineligibilityCategory, 'SUSPENDED');

    const clearanceCL = isPlayerAvailableForSelection(player, 'CL');
    assert.strictEqual(clearanceCL.available, true, 'Must be eligible for Champions League');

    // 2. Club plays a Champions League match (CL); player sits out (not participating)
    const clFixture = createMockFixture('FIX_CL', 'CL');
    const servedCL = DisciplinaryEngine.serveSuspensionsForFixture(
      clFixture,
      new Set(), // player did not participate
      [player]
    );

    // Must NOT serve GB1 ban in CL!
    assert.strictEqual(servedCL.length, 0, 'No suspensions should be served in non-matching competition');
    assert.strictEqual(
      (player.activeSuspensions![0] as GranularActiveSuspension).matchesRemaining,
      initialRemaining,
      'GB1 ban matches remaining must be strictly unchanged after CL fixture'
    );

    // 3. Club plays a Premier League match (GB1); player sits out
    const servedGB1 = DisciplinaryEngine.serveSuspensionsForFixture(
      plFixture,
      new Set(), // player did not participate
      [player]
    );

    assert.strictEqual(servedGB1.length, 1, 'GB1 ban must be served in GB1 match');
    assert.strictEqual(servedGB1[0].matchesRemaining, initialRemaining - 1);
    assert.strictEqual(
      (player.activeSuspensions![0] as GranularActiveSuspension).matchesRemaining,
      initialRemaining - 1
    );
  });

  // =========================================================================
  // SUBTEST 4: Yellow Card Competition Segregation
  // =========================================================================
  await t.test('4. Card Segregation: Yellow cards in Champions League do NOT accumulate into Premier League count', () => {
    const player = createMockPlayer('P_CARD_SEG', '11', 'Dual Comp Player');

    // 3 yellow cards in GB1
    for (let i = 1; i <= 3; i++) {
      DisciplinaryEngine.recordMatchDisciplinaryEvents(
        [player],
        createMockFixture(`FIX_PL_${i}`, 'GB1'),
        [{ minute: 15, second: 0, type: 'YELLOW_CARD', primaryPlayerId: 'P_CARD_SEG' }]
      );
    }
    assert.strictEqual(player.competitionYellowCards?.['GB1'], 3);

    // 2 yellow cards in CL
    for (let i = 1; i <= 2; i++) {
      DisciplinaryEngine.recordMatchDisciplinaryEvents(
        [player],
        createMockFixture(`FIX_CL_${i}`, 'CL'),
        [{ minute: 40, second: 0, type: 'YELLOW_CARD', primaryPlayerId: 'P_CARD_SEG' }]
      );
    }

    assert.strictEqual(player.competitionYellowCards?.['GB1'], 3, 'GB1 yellow count must remain 3');
    assert.strictEqual(player.competitionYellowCards?.['CL'], 2, 'CL yellow count must be 2');
    assert.strictEqual(player.yellowCardCount, 5, 'Total aggregate yellow count is 5');

    // 3rd yellow card in CL triggers CL threshold (3 yellows in CL -> 1 match ban in CL)
    const clRes3 = DisciplinaryEngine.recordMatchDisciplinaryEvents(
      [player],
      createMockFixture('FIX_CL_3', 'CL'),
      [{ minute: 60, second: 0, type: 'YELLOW_CARD', primaryPlayerId: 'P_CARD_SEG' }]
    );

    assert.strictEqual(clRes3[0].newSuspension?.competitionId, 'CL');
    assert.strictEqual(clRes3[0].newSuspension?.reason, 'YELLOW_ACCUMULATION');

    // Verify player is suspended in CL, but remains fully eligible in GB1
    assert.strictEqual(isPlayerAvailableForSelection(player, 'CL').available, false);
    assert.strictEqual(isPlayerAvailableForSelection(player, 'GB1').available, true);
  });

  // =========================================================================
  // SUBTEST 5: Active Participation Invariance
  // =========================================================================
  await t.test('5. Participation Invariance: Player who participates does NOT serve suspension', () => {
    const player = createMockPlayer('P_PART', '11', 'Participating Player');
    const fixture = createMockFixture('FIX_PART', 'GB1');

    DisciplinaryEngine.recordMatchDisciplinaryEvents([player], fixture, [
      { minute: 10, second: 0, type: 'RED_CARD', primaryPlayerId: 'P_PART', detail: 'DOGSO' },
    ]);
    assert.strictEqual((player.activeSuspensions![0] as GranularActiveSuspension).matchesRemaining, 1);

    // If player is accidentally or intentionally in participatingIds, suspension is NOT served
    const served = DisciplinaryEngine.serveSuspensionsForFixture(
      fixture,
      new Set([player.id]), // Active participant!
      [player]
    );

    assert.strictEqual(served.length, 0);
    assert.strictEqual((player.activeSuspensions![0] as GranularActiveSuspension).matchesRemaining, 1);
  });

  // =========================================================================
  // SUBTEST 6: Selection Safeguard Contract & Fail-Closed Behavior
  // =========================================================================
  await t.test('6. Selection Safeguards: Missing competition context strictly fails closed', () => {
    const player = createMockPlayer('P_SAFE', '11', 'Safeguarded Player');
    const fixture = createMockFixture('FIX_SAFE', 'GB1');

    DisciplinaryEngine.recordMatchDisciplinaryEvents([player], fixture, [
      { minute: 50, second: 0, type: 'RED_CARD', primaryPlayerId: 'P_SAFE' },
    ]);

    // Omitted or whitespace targetCompetitionId fails closed
    const omittedCheck = isPlayerSuspendedInCompetition(player, undefined);
    assert.strictEqual(omittedCheck.suspended, true);
    assert.strictEqual(omittedCheck.requiresContextResolution, true);

    const blankCheck = isPlayerSuspendedInCompetition(player, '   ');
    assert.strictEqual(blankCheck.suspended, true);
    assert.strictEqual(blankCheck.requiresContextResolution, true);

    // Available for selection helper also fails closed
    const availOmitted = isPlayerAvailableForSelection(player, undefined);
    assert.strictEqual(availOmitted.available, false);
    assert.strictEqual(availOmitted.ineligibilityCategory, 'SUSPENDED');
  });

  // =========================================================================
  // SUBTEST 7: Legacy Saves & Quarantined Suspension Compatibility
  // =========================================================================
  await t.test('7. Compatibility: Unmigrated legacy suspensions serve cleanly; quarantined records block universally', () => {
    // A: Unmigrated legacy save
    const legacyRaw: Record<string, unknown> = {
      id: 'LEGACY_P1',
      name: 'Legacy Player',
      isSuspended: true,
      suspensionMatchesRemaining: 1,
      // activeSuspensions is undefined
    };
    const legacyPlayer = WorldStateNormalizer.normalizePlayer(legacyRaw);
    assert.strictEqual(legacyPlayer.activeSuspensions, undefined);
    assert.strictEqual(legacyPlayer.isSuspended, true);
    assert.strictEqual(legacyPlayer.suspensionMatchesRemaining, 1);

    // Legacy player sitting out fixture serves ban
    const servedLegacy = DisciplinaryEngine.serveSuspensionsForFixture(
      createMockFixture('FIX_LEGACY', 'GB1'),
      new Set(),
      [legacyPlayer]
    );
    assert.strictEqual(servedLegacy.length, 1);
    assert.strictEqual(servedLegacy[0].isFullyServed, true);
    assert.strictEqual(legacyPlayer.isSuspended, false);
    assert.strictEqual(legacyPlayer.suspensionMatchesRemaining, 0);

    // B: Quarantined malformed suspension record
    const quarantinedPlayer = createMockPlayer('P_QUAR', '11', 'Quarantined Player');
    const quarantinedRecord: QuarantinedSuspensionRecord = {
      id: 'quar_susp_01',
      scopeType: 'UNKNOWN_SCOPE',
      isLegacyUnclassified: false,
      isQuarantined: true,
      quarantineReason: 'Corrupted binary payload',
      rawPayload: { corrupted: true },
      competitionId: null,
      matchesRemaining: null,
      totalMatches: null,
    };
    quarantinedPlayer.activeSuspensions = [quarantinedRecord];

    // Quarantined blocks across all competitions
    assert.strictEqual(isPlayerAvailableForSelection(quarantinedPlayer, 'GB1').available, false);
    assert.strictEqual(isPlayerAvailableForSelection(quarantinedPlayer, 'CL').available, false);
    assert.strictEqual(isPlayerAvailableForSelection(quarantinedPlayer, undefined).available, false);
  });

  // =========================================================================
  // SUBTEST 8: Full Lifecycle: 3-Match Red Card Ban Served Match-by-Match Until Cleared
  // =========================================================================
  await t.test('8. Full Ban Lifecycle: 3-match straight red is served over 3 fixtures and cleared cleanly', () => {
    const player = createMockPlayer('P_LIFE', '11', 'Lifecycle Player');
    const fixOrigin = createMockFixture('FIX_ORIGIN', 'GB1');

    DisciplinaryEngine.recordMatchDisciplinaryEvents([player], fixOrigin, [
      { minute: 70, second: 0, type: 'RED_CARD', primaryPlayerId: 'P_LIFE', detail: 'Violent conduct' },
    ]);

    assert.strictEqual((player.activeSuspensions![0] as GranularActiveSuspension).matchesRemaining, 3);
    assert.strictEqual(isPlayerAvailableForSelection(player, 'GB1').available, false);

    // Match 1 served
    const s1 = DisciplinaryEngine.serveSuspensionsForFixture(createMockFixture('FIX_M1', 'GB1'), new Set(), [player]);
    assert.strictEqual(s1[0].matchesRemaining, 2);
    assert.strictEqual(s1[0].isFullyServed, false);
    assert.strictEqual(isPlayerAvailableForSelection(player, 'GB1').available, false);

    // Match 2 served
    const s2 = DisciplinaryEngine.serveSuspensionsForFixture(createMockFixture('FIX_M2', 'GB1'), new Set(), [player]);
    assert.strictEqual(s2[0].matchesRemaining, 1);
    assert.strictEqual(s2[0].isFullyServed, false);
    assert.strictEqual(isPlayerAvailableForSelection(player, 'GB1').available, false);

    // Match 3 served
    const s3 = DisciplinaryEngine.serveSuspensionsForFixture(createMockFixture('FIX_M3', 'GB1'), new Set(), [player]);
    assert.strictEqual(s3[0].matchesRemaining, 0);
    assert.strictEqual(s3[0].isFullyServed, true);

    // Player is now completely free of bans!
    assert.strictEqual(player.activeSuspensions?.length, 0);
    assert.strictEqual(player.isSuspended, false);
    assert.strictEqual(isPlayerAvailableForSelection(player, 'GB1').available, true);
  });
});
