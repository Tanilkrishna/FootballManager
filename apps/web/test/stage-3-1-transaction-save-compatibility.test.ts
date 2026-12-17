process.env.DATABASE_URL = process.env.DATABASE_URL || 'file:./data/fbm_test.db';

import test from 'node:test';
import assert from 'node:assert/strict';
import * as crypto from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
import {
  findRepoRoot,
  SqliteWorldRepository,
  StaleFencingTokenError,
  ConcurrencyConflictError,
  SaveNotFoundError,
} from '@fbm/db';
import { prepareTestDatabase } from '@fbm/db/testing';
import { worldRepository } from '../src/server/db/client.ts';
import { CareerService } from '../src/server/services/career.service.ts';
import { MatchdayService } from '../src/server/services/matchday.service.ts';
import { TacticsService } from '../src/server/services/tactics.service.ts';
import {
  FootballWorld,
  AIManager,
  ManagerProfileFactory,
  SquadSelector,
  FormationSelector,
  PreMatchValidator,
  SqliteStorageAdapter,
  WorldStateNormalizer,
  isIsoDateString,
  isPlayerSuspendedInCompetition,
  isPlayerAvailableForSelection,
} from '@fbm/engine';
import type {
  SimPlayer,
  SimClub,
  SimCompetition,
  Fixture,
  TacticalDecisionContext,
  SerializedWorldState,
} from '@fbm/engine';

const BASELINE_CORE_HASH = '23117384fd8f688d12a3e5b4ec25cdf7c9f7e2144df30aa6e4ab6bdedcbee73b';
const BASELINE_SAVE_COUNT = 219;

function getCoreDbDiagnostics() {
  const repoRoot = findRepoRoot();
  const coreDbPath = path.resolve(repoRoot, 'data/fbm_core.db');
  const buf = fs.readFileSync(coreDbPath);
  const hash = crypto.createHash('sha256').update(buf).digest('hex');

  const { DatabaseSync } = require('node:sqlite');
  const db = new DatabaseSync(coreDbPath, { readOnly: true });
  const saves = db.prepare('SELECT count(*) as count FROM save_games').get();
  const integrity = db.prepare('PRAGMA integrity_check').all();
  const fkCheck = db.prepare('PRAGMA foreign_key_check').all();
  db.close();

  return {
    hash,
    saveCount: Number(saves.count),
    integrity: integrity[0]?.integrity_check,
    fkViolations: fkCheck.length,
  };
}

function createBasePlayer(id: string, clubId: string, name: string, pos: any = 'CM'): SimPlayer {
  return {
    id,
    clubId,
    name,
    dateOfBirth: '1998-05-15',
    age: 26,
    primaryPosition: pos,
    overallRating: 80,
    potentialRating: 85,
    condition: 100,
    isInjured: false,
    isSuspended: false,
    attributes: {
      pace: 75,
      shooting: 70,
      passing: 82,
      dribbling: 78,
      defending: 72,
      physical: 76,
      leadership: 80,
    } as any,
  };
}

test('STAGE 3.1 — Transaction Integrity, Optimistic Concurrency & Normalization Suite', async (t) => {
  prepareTestDatabase();
  const createdSaveIds: string[] = [];

  const initialDiagnostics = getCoreDbDiagnostics();
  assert.strictEqual(initialDiagnostics.hash.toLowerCase(), BASELINE_CORE_HASH.toLowerCase(), 'Initial core DB hash must match baseline');
  assert.strictEqual(initialDiagnostics.saveCount, BASELINE_SAVE_COUNT, 'Initial core DB save count must be 219');
  assert.strictEqual(initialDiagnostics.integrity, 'ok', 'Initial core DB integrity must be ok');
  assert.strictEqual(initialDiagnostics.fkViolations, 0, 'Initial core DB FK violations must be 0');

  t.after(async () => {
    for (const sid of createdSaveIds) {
      await worldRepository.deletePostMatchProcessing(sid).catch(() => {});
      await worldRepository.deleteMatchSimulations(sid).catch(() => {});
      await worldRepository.deleteMatchPreparations(sid).catch(() => {});
      await worldRepository.deleteSaveGame(sid).catch(() => {});
    }

    const finalDiagnostics = getCoreDbDiagnostics();
    assert.strictEqual(finalDiagnostics.hash.toLowerCase(), BASELINE_CORE_HASH.toLowerCase(), 'Final core DB hash must match baseline');
    assert.strictEqual(finalDiagnostics.saveCount, BASELINE_SAVE_COUNT, 'Final core DB save count must be 219');
    assert.strictEqual(finalDiagnostics.integrity, 'ok', 'Final core DB integrity must be ok');
    assert.strictEqual(finalDiagnostics.fkViolations, 0, 'Final core DB FK violations must be 0');
  });

  // =========================================================================
  // SUITE 1: Normalizer Bounds, Clamping & Calendar Validation
  // =========================================================================
  await t.test('1. Normalizer: Gregorian calendar validation (isIsoDateString)', async () => {
    // Valid ISO dates
    assert.strictEqual(isIsoDateString('2024-02-29'), true, '2024 is a leap year; Feb 29 is valid');
    assert.strictEqual(isIsoDateString('2024-08-17'), true, 'Valid August date');
    assert.strictEqual(isIsoDateString('1999-12-31'), true, 'Valid year-end date');

    // Invalid calendar dates
    assert.strictEqual(isIsoDateString('2023-02-29'), false, '2023 is not a leap year; Feb 29 must be rejected');
    assert.strictEqual(isIsoDateString('2024-04-31'), false, 'April has 30 days; April 31 must be rejected');
    assert.strictEqual(isIsoDateString('2024-06-31'), false, 'June has 30 days; June 31 must be rejected');
    assert.strictEqual(isIsoDateString('2024-11-31'), false, 'November has 30 days; Nov 31 must be rejected');
    assert.strictEqual(isIsoDateString('2024-13-01'), false, 'Month 13 is invalid');
    assert.strictEqual(isIsoDateString('2024-00-10'), false, 'Month 00 is invalid');
    assert.strictEqual(isIsoDateString('2024-05-00'), false, 'Day 00 is invalid');
    assert.strictEqual(isIsoDateString('2024-05-32'), false, 'Day 32 is invalid');

    // Malformed / non-ISO formats
    assert.strictEqual(isIsoDateString('2024/08/17'), false, 'Slashes are not ISO format');
    assert.strictEqual(isIsoDateString('17-08-2024'), false, 'DD-MM-YYYY is not ISO format');
    assert.strictEqual(isIsoDateString('not-a-date'), false, 'Arbitrary string rejected');
    assert.strictEqual(isIsoDateString(''), false, 'Empty string rejected');
    assert.strictEqual(isIsoDateString(null as any), false, 'Null rejected');
    assert.strictEqual(isIsoDateString(undefined as any), false, 'Undefined rejected');
  });

  await t.test('2. Normalizer: Condition, fatigue, sharpness bounds clamping and in-place identity', async () => {
    const rawPlayer: any = {
      id: 'p_clamp_1',
      clubId: 'c1',
      name: 'Test Player',
      primaryPosition: 'CM',
      overallRating: 75,
      condition: 120, // out of bounds high
      cumulativeFatigue: -15, // out of bounds low
      matchSharpness: 110, // out of bounds high
    };

    const normalized = WorldStateNormalizer.normalizePlayer(rawPlayer);
    assert.strictEqual(normalized, rawPlayer, 'Normalizer must mutate in-place and return exact same object reference');
    assert.strictEqual(normalized.condition, 100, 'Condition must be clamped to 100');
    assert.strictEqual(normalized.cumulativeFatigue, 0, 'Fatigue must be clamped to 0');
    assert.strictEqual(normalized.matchSharpness, 100, 'Sharpness must be clamped to 100');

    // Test low bounds and null sharpness
    const rawPlayer2: any = {
      id: 'p_clamp_2',
      clubId: 'c1',
      name: 'Test Player 2',
      primaryPosition: 'ST',
      overallRating: 80,
      condition: -25,
      cumulativeFatigue: 130,
      matchSharpness: null, // explicit null should be preserved, NOT fabricated
    };

    const normalized2 = WorldStateNormalizer.normalizePlayer(rawPlayer2);
    assert.strictEqual(normalized2.condition, 0, 'Condition clamped to 0');
    assert.strictEqual(normalized2.cumulativeFatigue, 100, 'Fatigue clamped to 100');
    assert.strictEqual(normalized2.matchSharpness, null, 'Null sharpness must be retained without fabrication');
  });

  await t.test('3. Normalizer: Granular injury and suspension normalization without fabricated details', async () => {
    // 3a. Legacy unmigrated record: preserves legacy fields directly without fabricating canonical activeInjury
    const legacyInjured: any = {
      id: 'p_leg_inj',
      clubId: 'c1',
      name: 'Legacy Injured',
      isInjured: true,
      injuryDescription: 'Sprained Ankle',
      injuryDaysRemaining: 12,
    };
    WorldStateNormalizer.normalizePlayer(legacyInjured);
    assert.strictEqual(legacyInjured.isInjured, true, 'isInjured must remain true');
    assert.strictEqual(legacyInjured.injuryDaysRemaining, 12, 'injuryDaysRemaining preserved');
    assert.strictEqual(legacyInjured.injuryDescription, 'Sprained Ankle', 'injuryDescription preserved');
    assert.strictEqual(legacyInjured.activeInjury, undefined, 'Canonical activeInjury must remain undefined without fabricated details');

    // 3b. Structured legacy unclassified injury
    const structuredLegacyInj: any = {
      id: 'p_struct_leg_inj',
      clubId: 'c1',
      name: 'Structured Legacy Injured',
      activeInjury: {
        id: 'inj_struct_1',
        isLegacyUnclassified: true,
        originEventId: null,
        type: 'UNCLASSIFIED',
        severity: null,
        status: 'TREATMENT',
        daysRemaining: 10,
        totalDays: 14,
        description: 'Groin Strain',
        occurredDate: null,
      },
    };
    WorldStateNormalizer.normalizePlayer(structuredLegacyInj);
    assert.ok(structuredLegacyInj.activeInjury, 'Active injury state must be preserved');
    assert.strictEqual(structuredLegacyInj.activeInjury.status, 'TREATMENT');
    assert.strictEqual(structuredLegacyInj.activeInjury.isLegacyUnclassified, true);
    assert.strictEqual(structuredLegacyInj.activeInjury.daysRemaining, 10);

    // 3c. Granular active injury
    const granularInj: any = {
      id: 'p_gran_inj',
      clubId: 'c1',
      name: 'Granular Injured',
      activeInjury: {
        id: 'inj_gran_1',
        originEventId: 'evt_match_1',
        isLegacyUnclassified: false,
        type: 'HAMSTRING',
        severity: 'MODERATE',
        status: 'TREATMENT',
        daysRemaining: 14,
        totalDays: 21,
        description: 'Hamstring Tear Grade 2',
        occurredDate: '2024-08-10',
      },
    };
    WorldStateNormalizer.normalizePlayer(granularInj);
    assert.strictEqual(granularInj.activeInjury.type, 'HAMSTRING');
    assert.strictEqual(granularInj.activeInjury.daysRemaining, 14);
    assert.strictEqual(granularInj.activeInjury.occurredDate, '2024-08-10');

    // 3d. Corrupt / invalid injury quarantined
    const corruptInjured: any = {
      id: 'p_corrupt_inj',
      clubId: 'c1',
      name: 'Corrupt Injured',
      activeInjury: {
        status: 'ACTIVE',
        daysRemaining: -5, // Invalid negative
      },
    };
    WorldStateNormalizer.normalizePlayer(corruptInjured);
    assert.strictEqual(corruptInjured.activeInjury.isQuarantined, true);
    assert.ok(corruptInjured.activeInjury.quarantineReason.includes('runtime validation'));

    // 3e. Structured legacy unclassified suspension
    const structuredLegacySusp: any = {
      id: 'p_leg_susp',
      clubId: 'c1',
      name: 'Legacy Suspended',
      activeSuspensions: [
        {
          id: 'susp_leg_1',
          scopeType: 'UNKNOWN_SCOPE',
          isLegacyUnclassified: true,
          competitionId: null,
          matchesRemaining: 3,
          totalMatches: 3,
          reason: 'UNCLASSIFIED',
          startDate: null,
        },
      ],
    };
    WorldStateNormalizer.normalizePlayer(structuredLegacySusp);
    assert.strictEqual(structuredLegacySusp.activeSuspensions.length, 1);
    assert.strictEqual(structuredLegacySusp.activeSuspensions[0].isLegacyUnclassified, true);
    assert.strictEqual(structuredLegacySusp.activeSuspensions[0].scopeType, 'UNKNOWN_SCOPE');
    assert.strictEqual(structuredLegacySusp.isSuspended, true, 'Unknown scope ban sets isSuspended to true');

    // 3f. Granular known-competition suspension
    const granularSusp: any = {
      id: 'p_gran_susp',
      clubId: 'c1',
      name: 'Granular Suspended',
      activeSuspensions: [
        {
          id: 'susp_gran_1',
          scopeType: 'KNOWN_COMPETITION',
          isLegacyUnclassified: false,
          competitionId: 'GB_CUP',
          matchesRemaining: 1,
          totalMatches: 1,
          reason: 'RED_CARD',
          startDate: '2024-08-17',
        },
      ],
    };
    WorldStateNormalizer.normalizePlayer(granularSusp);
    assert.strictEqual(granularSusp.activeSuspensions.length, 1);
    assert.strictEqual(granularSusp.activeSuspensions[0].competitionId, 'GB_CUP');
    assert.strictEqual(granularSusp.isSuspended, false, 'Known competition ban does NOT globally disqualify player');

    // 3g. Corrupt suspension quarantined
    const corruptSusp: any = {
      id: 'p_corrupt_susp',
      clubId: 'c1',
      name: 'Corrupt Suspended',
      activeSuspensions: [
        {
          competitionScope: 'INVALID_SCOPE',
          matchesRemaining: 2,
        },
      ],
    };
    WorldStateNormalizer.normalizePlayer(corruptSusp);
    assert.strictEqual(corruptSusp.activeSuspensions[0].isQuarantined, true);
  });

  // =========================================================================
  // SUITE 2: Full Suspension Eligibility Matrix (All 8+ cases)
  // =========================================================================
  await t.test('4. Eligibility Matrix: Granular competition-scoped bans vs cross-competition immunity', async () => {
    // Case 1: Granular suspension scoped to 'KNOWN_COMPETITION', matching target competition
    const playerCompMatch: SimPlayer = {
      ...createBasePlayer('p_comp_match', 'c1', 'Comp Match'),
      activeSuspensions: [
        {
          id: 'susp_1',
          scopeType: 'KNOWN_COMPETITION',
          isLegacyUnclassified: false,
          competitionId: 'GB_CUP',
          matchesRemaining: 1,
          totalMatches: 1,
          reason: 'RED_CARD',
          startDate: '2024-08-17',
        },
      ],
    };
    const res1 = isPlayerSuspendedInCompetition(playerCompMatch, 'GB_CUP');
    assert.strictEqual(res1.suspended, true, 'Case 1: Must be suspended in matching competition');

    // Case 2: Granular suspension scoped to 'KNOWN_COMPETITION', non-matching target competition
    const res2 = isPlayerSuspendedInCompetition(playerCompMatch, 'GB1');
    assert.strictEqual(res2.suspended, false, 'Case 2: Must be ELIGIBLE in league when suspended in cup');

    // Case 3: Granular suspension scoped to 'KNOWN_COMPETITION', target is league
    const playerLeague: SimPlayer = {
      ...createBasePlayer('p_league', 'c1', 'League Ban'),
      activeSuspensions: [
        {
          id: 'susp_2',
          scopeType: 'KNOWN_COMPETITION',
          isLegacyUnclassified: false,
          competitionId: 'GB1',
          matchesRemaining: 2,
          totalMatches: 3,
          reason: 'RED_CARD',
          startDate: '2024-08-10',
        },
      ],
    };
    const res3 = isPlayerSuspendedInCompetition(playerLeague, 'GB1');
    assert.strictEqual(res3.suspended, true, 'Case 3: League ban applies to GB1');

    // Case 4: League ban does not apply to European CL
    const res4 = isPlayerSuspendedInCompetition(playerLeague, 'CL');
    assert.strictEqual(res4.suspended, false, 'Case 4: League ban does not apply to European CL');

    // Case 5: UNKNOWN_SCOPE suspension applies everywhere (fail-closed)
    const playerUnknownScope: SimPlayer = {
      ...createBasePlayer('p_unknown_scope', 'c1', 'Unknown Scope Ban'),
      activeSuspensions: [
        {
          id: 'susp_3',
          scopeType: 'UNKNOWN_SCOPE',
          isLegacyUnclassified: true,
          competitionId: null,
          matchesRemaining: 3,
          totalMatches: 3,
          reason: 'UNCLASSIFIED',
          startDate: null,
        },
      ],
    };
    assert.strictEqual(isPlayerSuspendedInCompetition(playerUnknownScope, 'GB1').suspended, true, 'Case 5a: UNKNOWN_SCOPE applies to GB1');
    assert.strictEqual(isPlayerSuspendedInCompetition(playerUnknownScope, 'CL').suspended, true, 'Case 5b: UNKNOWN_SCOPE applies to CL');

    // Case 6: Canonical activeSuspensions: [] (all served) with stale legacy isSuspended: true
    const playerServed: SimPlayer = {
      ...createBasePlayer('p_served', 'c1', 'Ban Served'),
      isSuspended: true, // stale flag
      activeSuspensions: [], // canonical record shows 0 active bans
    };
    const res6 = isPlayerSuspendedInCompetition(playerServed, 'GB1');
    assert.strictEqual(res6.suspended, false, 'Case 6: Canonical empty array takes precedence over stale boolean');

    // Case 7: Unmigrated legacy player (activeSuspensions: undefined, isSuspended: true)
    const playerLegacy: SimPlayer = {
      ...createBasePlayer('p_legacy', 'c1', 'Legacy Ban'),
      isSuspended: true,
      suspensionMatchesRemaining: 1,
      activeSuspensions: undefined,
    };
    const res7 = isPlayerSuspendedInCompetition(playerLegacy, 'GB1');
    assert.strictEqual(res7.suspended, true, 'Case 7: Legacy unmigrated player falls back to isSuspended');

    // Case 8: Missing targetCompetitionId fails closed
    const res8 = isPlayerSuspendedInCompetition(playerCompMatch, undefined);
    assert.strictEqual(res8.suspended, true, 'Case 8: Missing competition context fails closed');
    assert.ok(res8.reason?.includes('Target Competition Context Required'));

    // Case 9: Clean player (no bans)
    const playerClean = createBasePlayer('p_clean', 'c1', 'Clean Player');
    playerClean.activeSuspensions = [];
    playerClean.isSuspended = false;
    assert.strictEqual(isPlayerSuspendedInCompetition(playerClean, 'GB1').suspended, false, 'Case 9: Clean player is eligible');
  });

  await t.test('5. Eligibility Integration: PreMatchValidator, SquadSelector, and AIManager respect competition scope', async () => {
    const compCup: SimCompetition = {
      id: 'GB_CUP',
      name: 'FA Cup',
      code: 'FAC',
      country: 'England',
      tier: 1,
      reputation: 80,
      format: 'KNOCKOUT',
      teamsCount: 2,
      relegationSlots: 0,
      promotionSlots: 0,
      continentalSlots: 0,
      active: true,
    };
    const compLeague: SimCompetition = {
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
      continentalSlots: 0,
      active: true,
    };

    const club1: SimClub = { id: 'c1', name: 'Arsenal', shortName: 'ARS', competitionId: 'GB1', reputation: 85 };
    const club2: SimClub = { id: 'c2', name: 'Chelsea', shortName: 'CHE', competitionId: 'GB1', reputation: 82 };

    const cupBannedPlayer: SimPlayer = {
      ...createBasePlayer('p_cup_banned', 'c1', 'Cup Banned Star', 'ST'),
      overallRating: 95, // best striker
      activeSuspensions: [
        {
          id: 'susp_fac',
          scopeType: 'KNOWN_COMPETITION',
          isLegacyUnclassified: false,
          competitionId: 'GB_CUP',
          matchesRemaining: 1,
          totalMatches: 1,
          reason: 'RED_CARD',
          startDate: '2024-08-17',
        },
      ],
    };

    // Full 16-player squad to fill 4-3-3 formation
    const squad: SimPlayer[] = [
      cupBannedPlayer,
      createBasePlayer('p_gk', 'c1', 'Starting GK', 'GK'),
      createBasePlayer('p_rb', 'c1', 'Starting RB', 'RB'),
      createBasePlayer('p_cb1', 'c1', 'Starting CB1', 'CB'),
      createBasePlayer('p_cb2', 'c1', 'Starting CB2', 'CB'),
      createBasePlayer('p_lb', 'c1', 'Starting LB', 'LB'),
      createBasePlayer('p_cm1', 'c1', 'Starting CM1', 'CM'),
      createBasePlayer('p_cm2', 'c1', 'Starting CM2', 'CM'),
      createBasePlayer('p_cam', 'c1', 'Starting CAM', 'CAM'),
      createBasePlayer('p_rw', 'c1', 'Starting RW', 'RW'),
      createBasePlayer('p_lw', 'c1', 'Starting LW', 'LW'),
      createBasePlayer('p_alt_st', 'c1', 'Alternate ST', 'ST'),
      createBasePlayer('p_sub_gk', 'c1', 'Sub GK', 'GK'),
      createBasePlayer('p_sub_def', 'c1', 'Sub DEF', 'CB'),
      createBasePlayer('p_sub_mid', 'c1', 'Sub MID', 'CM'),
      createBasePlayer('p_sub_att', 'c1', 'Sub ATT', 'ST'),
    ];

    const profile = ManagerProfileFactory.createTikiTakaProfile('m1', 'Arteta', 'c1');

    // 5a. SquadSelector integration: in GB_CUP, cupBannedPlayer is skipped
    const cupSelection = SquadSelector.selectSquad(squad, '4-3-3', profile, [], 'GB_CUP');
    assert.ok(!cupSelection.starters.some(p => p.id === 'p_cup_banned'), 'SquadSelector must exclude cup-banned player from Cup match');

    // In GB1 league match, cupBannedPlayer is selected as starter
    const leagueSelection = SquadSelector.selectSquad(squad, '4-3-3', profile, [], 'GB1');
    assert.ok(leagueSelection.starters.some(p => p.id === 'p_cup_banned'), 'SquadSelector must include cup-banned player in League match');

    // 5b. PreMatchValidator integration: Check 10 evaluates competitionId from fixture
    const cupFixture: Fixture = {
      id: 'fix_cup_1',
      competitionId: 'GB_CUP',
      season: '2024/2025',
      round: 1,
      homeClubId: 'c1',
      awayClubId: 'c2',
      scheduledDate: new Date('2024-09-15'),
      status: 'SCHEDULED',
      isVerified: false,
    };

    const world = new FootballWorld([compCup, compLeague], [club1, club2], squad, [cupFixture], { seed: 42 });

    const cupPrep: any = {
      id: 'prep_cup_1',
      careerId: 'test_c',
      fixtureId: 'fix_cup_1',
      clubId: 'c1',
      opponentClubId: 'c2',
      formationId: '4-3-3',
      startingXI: [{ slotId: 'st', assignedPosition: 'ST', sector: 'ATT', playerId: 'p_cup_banned', role: 'Advanced Forward' }],
      substitutePlayerIds: [],
      captainId: 'p_cup_banned',
    };

    const valCup = PreMatchValidator.validate({
      saveId: 'test_c',
      world,
      fixtureId: 'fix_cup_1',
      clubId: 'c1',
      preparation: cupPrep,
    });

    const suspCheck = valCup.checks.find(c => c.id === 'NO_INJURED_OR_SUSPENDED');
    assert.strictEqual(suspCheck?.result, 'FAIL', 'PreMatchValidator must fail for cup-banned player in Cup fixture');
    assert.strictEqual(valCup.valid, false, 'Validation must be invalid due to suspended player');

    // 5c. AIManager integration: prepareMatchSelection passes context.competitionId
    const aiManager = new AIManager(ManagerProfileFactory.createTikiTakaProfile('m1', 'Arteta', 'c1'));
    const decisionContext: TacticalDecisionContext = {
      isHome: true,
      opponentClubId: 'c2',
      opponentReputation: 82,
      ownReputation: 85,
      fixtureImportance: 'HIGH',
      competitionId: 'GB_CUP',
    };
    const aiSelection = aiManager.prepareMatchSelection(squad, decisionContext);
    assert.ok(!aiSelection.lineup.starters.some(p => p.id === 'p_cup_banned'), 'AIManager must not select cup-banned player in cup match');

    // 5d. isPlayerAvailableForSelection: complete matrix verification
    // 5d-i. Clean player
    const cleanPlayer = createBasePlayer('p_avail_clean', 'c1', 'Clean Player');
    const cleanAvail = isPlayerAvailableForSelection(cleanPlayer, 'GB1');
    assert.strictEqual(cleanAvail.available, true);
    assert.strictEqual(cleanAvail.ineligibilityCategory, undefined);

    // 5d-ii. Quarantined injury record
    const quarantinedPlayer: SimPlayer = {
      ...createBasePlayer('p_avail_quarantined', 'c1', 'Quarantined Player'),
      activeInjury: {
        id: 'inj_q_1',
        isLegacyUnclassified: false,
        isQuarantined: true,
        quarantineReason: 'Corrupted injury payload detected during normalization',
        rawPayload: { bad: 'data' },
        status: 'TREATMENT',
        daysRemaining: null,
        totalDays: null,
      },
    };
    const quarantinedAvail = isPlayerAvailableForSelection(quarantinedPlayer, 'GB1');
    assert.strictEqual(quarantinedAvail.available, false);
    assert.strictEqual(quarantinedAvail.ineligibilityCategory, 'QUARANTINED');
    assert.ok(quarantinedAvail.reason?.includes('Quarantined Medical Condition'));

    // 5d-iii. Active medical injury
    const injuredPlayer: SimPlayer = {
      ...createBasePlayer('p_avail_injured', 'c1', 'Injured Player'),
      activeInjury: {
        id: 'inj_norm_1',
        originEventId: 'evt_1',
        isLegacyUnclassified: false,
        type: 'HAMSTRING',
        severity: 'MODERATE',
        status: 'TREATMENT',
        daysRemaining: 10,
        totalDays: 14,
        description: 'Hamstring Strain',
        occurredDate: '2024-08-10',
      },
    };
    const injuredAvail = isPlayerAvailableForSelection(injuredPlayer, 'GB1');
    assert.strictEqual(injuredAvail.available, false);
    assert.strictEqual(injuredAvail.ineligibilityCategory, 'INJURED');

    // 5d-iv. Granular competition suspension
    const cupSuspendedPlayer: SimPlayer = {
      ...createBasePlayer('p_avail_cup_susp', 'c1', 'Cup Suspended Player'),
      activeSuspensions: [
        {
          id: 'susp_avail_1',
          scopeType: 'KNOWN_COMPETITION',
          isLegacyUnclassified: false,
          competitionId: 'GB_CUP',
          matchesRemaining: 1,
          totalMatches: 1,
          reason: 'RED_CARD',
          startDate: '2024-08-17',
        },
      ],
    };
    const cupSuspInCup = isPlayerAvailableForSelection(cupSuspendedPlayer, 'GB_CUP');
    assert.strictEqual(cupSuspInCup.available, false);
    assert.strictEqual(cupSuspInCup.ineligibilityCategory, 'SUSPENDED');
    assert.ok(cupSuspInCup.reason?.includes('Suspended in GB_CUP'));

    const cupSuspInLeague = isPlayerAvailableForSelection(cupSuspendedPlayer, 'GB1');
    assert.strictEqual(cupSuspInLeague.available, true);
    assert.strictEqual(cupSuspInLeague.ineligibilityCategory, undefined);

    // 5e. FormationSelector integration: competition-specific suspensions influence formation selection
    const winger1 = createBasePlayer('p_winger_1', 'c1', 'Winger 1', 'LW');
    const winger2SuspendedCup: SimPlayer = {
      ...createBasePlayer('p_winger_2', 'c1', 'Winger 2', 'RW'),
      activeSuspensions: [
        {
          id: 'susp_winger_cup',
          scopeType: 'KNOWN_COMPETITION',
          isLegacyUnclassified: false,
          competitionId: 'GB_CUP',
          matchesRemaining: 1,
          totalMatches: 1,
          reason: 'RED_CARD',
          startDate: '2024-08-17',
        },
      ],
    };

    // Squad with 2 wingers, 4 central midfielders, 2 CBs, 2 fullbacks, 1 ST, 1 GK
    const tacticalSquad: SimPlayer[] = [
      createBasePlayer('p_gk_t', 'c1', 'GK', 'GK'),
      createBasePlayer('p_cb1_t', 'c1', 'CB1', 'CB'),
      createBasePlayer('p_cb2_t', 'c1', 'CB2', 'CB'),
      createBasePlayer('p_lb_t', 'c1', 'LB', 'LB'),
      createBasePlayer('p_rb_t', 'c1', 'RB', 'RB'),
      createBasePlayer('p_cm1_t', 'c1', 'CM1', 'CM'),
      createBasePlayer('p_cm2_t', 'c1', 'CM2', 'CM'),
      createBasePlayer('p_cam_t', 'c1', 'CAM', 'CAM'),
      createBasePlayer('p_dm_t', 'c1', 'DM', 'DM'),
      createBasePlayer('p_st_t', 'c1', 'ST', 'ST'),
      winger1,
      winger2SuspendedCup,
    ];

    const cupContext: TacticalDecisionContext = {
      isHome: true,
      opponentClubId: 'c2',
      opponentReputation: 82,
      ownReputation: 85,
      fixtureImportance: 'NORMAL',
      competitionId: 'GB_CUP',
    };

    const leagueContext: TacticalDecisionContext = {
      isHome: true,
      opponentClubId: 'c2',
      opponentReputation: 82,
      ownReputation: 85,
      fixtureImportance: 'NORMAL',
      competitionId: 'GB1',
    };

    const optCup = FormationSelector.selectOptimalFormation(tacticalSquad, profile, cupContext);
    const optLeague = FormationSelector.selectOptimalFormation(tacticalSquad, profile, leagueContext);

    // In GB_CUP, winger2 is suspended, so available wingers = 1 (< 2), causing 4-3-3 winger deficiency penalty
    // In GB1, winger2 is eligible, so available wingers = 2, giving 4-3-3 winger depth bonus
    assert.notStrictEqual(optCup.formation, '4-3-3', 'In Cup match with winger suspended, 4-3-3 must not be selected due to winger deficit');
    assert.strictEqual(optCup.formation, '4-2-3-1', 'In Cup match with winger suspended, 4-2-3-1 should be chosen due to rich central midfield depth');
    assert.strictEqual(optLeague.formation, '4-3-3', 'In League match with all wingers eligible, manager preferred 4-3-3 must be selected');
  });

  // =========================================================================
  // SUITE 3: SqliteStorageAdapter Version Tracking & Blind-Write Prohibition
  // =========================================================================
  await t.test('6. SqliteStorageAdapter: Explicit create(), tracked versioning, and CAS save', async () => {
    const saveId = `test_stage31_adapter_${Date.now()}`;
    createdSaveIds.push(saveId);

    const adapter = new SqliteStorageAdapter(worldRepository, saveId);
    assert.strictEqual(adapter.getCurrentVersion(), null, 'Fresh adapter version must be null');

    const dummyState: SerializedWorldState = {
      version: '1.0.0',
      seed: 1234,
      calendar: {
        currentDate: '2024-08-17',
        currentSeason: '2024/2025',
      },
      competitions: [],
      clubs: [],
      players: [],
      fixtures: [],
      standingsByCompetition: {},
      savedAt: new Date().toISOString(),
    };

    // 6a. Explicit create sets version to 1
    const createRes = await adapter.create(dummyState, 'Adapter Test Career');
    assert.strictEqual(createRes.version, 1, 'create() must set version 1');
    assert.strictEqual(adapter.getCurrentVersion(), 1, 'Adapter must track version 1');

    // 6b. Subsequent save advances version
    dummyState.calendar.currentDate = '2024-08-18';
    await adapter.save(dummyState);
    assert.strictEqual(adapter.getCurrentVersion(), 2, 'save() must advance version to 2');

    // 6c. Fresh adapter load() restores version tracking
    const adapter2 = new SqliteStorageAdapter(worldRepository, saveId);
    assert.strictEqual(adapter2.getCurrentVersion(), null);
    const loadedState = await adapter2.load();
    assert.ok(loadedState, 'State must load from DB');
    assert.strictEqual(adapter2.getCurrentVersion(), 2, 'load() must restore currentVersion to 2');

    // 6d. Explicit version mismatch throws ConcurrencyConflictError
    await assert.rejects(
      async () => {
        await adapter2.save(dummyState, 999);
      },
      /ConcurrencyConflict/,
      'save() with mismatched expectedVersion must throw ConcurrencyConflictError'
    );
  });

  // =========================================================================
  // SUITE 4: insertNewCareerWorld Duplicate Rejection
  // =========================================================================
  await t.test('7. insertNewCareerWorld: Rejects duplicate save ID without upsert', async () => {
    const saveId = `test_stage31_insert_${Date.now()}`;
    createdSaveIds.push(saveId);

    const initialInsert = await worldRepository.insertNewCareerWorld({
      id: saveId,
      name: 'Initial Insert',
      season: '2024/2025',
      currentDate: '2024-08-17',
      payloadJson: JSON.stringify({ state: 'initial' }),
    });
    assert.strictEqual(initialInsert.version, 1);

    // Attempt duplicate insert with same ID
    await assert.rejects(
      async () => {
        await worldRepository.insertNewCareerWorld({
          id: saveId,
          name: 'Duplicate Insert Overwrite Attempt',
          season: '2024/2025',
          currentDate: '2024-08-18',
          payloadJson: JSON.stringify({ state: 'overwritten' }),
        });
      },
      /(UNIQUE constraint failed|constraint)/i,
      'Duplicate insert must be rejected by UNIQUE constraint on id'
    );

    // Verify original save was NOT overwritten
    const loaded = await worldRepository.loadWorldSnapshot(saveId);
    assert.strictEqual(JSON.parse(loaded!).state, 'initial', 'Original save data must be completely preserved');
  });

  // =========================================================================
  // SUITE 5: CAS Optimistic Concurrency on Save Games
  // =========================================================================
  await t.test('8. CAS Optimistic Concurrency: Rejects stale version & non-existent saves', async () => {
    const saveId = `test_stage31_cas_${Date.now()}`;
    createdSaveIds.push(saveId);

    await worldRepository.insertNewCareerWorld({
      id: saveId,
      name: 'CAS Test',
      season: '2024/2025',
      currentDate: '2024-08-17',
      payloadJson: '{"v":1}',
    });

    // 8a. Successful CAS update from version 1 -> 2
    const res1 = await worldRepository.saveWorldSnapshot(
      saveId,
      'CAS Test Updated',
      '2024/2025',
      '2024-08-18',
      '{"v":2}',
      1
    );
    assert.strictEqual(res1.version, 2, 'Version must increment to 2');

    // 8b. Concurrency conflict: second update still expecting version 1
    await assert.rejects(
      async () => {
        await worldRepository.saveWorldSnapshot(
          saveId,
          'Stale CAS Update',
          '2024/2025',
          '2024-08-19',
          '{"v":stale}',
          1 // Stale expected version!
        );
      },
      /ConcurrencyConflict/,
      'Must throw ConcurrencyConflictError when expected version is stale'
    );

    // 8c. SaveNotFoundError on non-existent saveId
    await assert.rejects(
      async () => {
        await worldRepository.saveWorldSnapshot(
          'non_existent_save_999999',
          'Ghost Save',
          '2024/2025',
          '2024-08-17',
          '{}',
          1
        );
      },
      /SaveNotFound/,
      'Must throw SaveNotFoundError when save record does not exist'
    );
  });

  // =========================================================================
  // SUITE 6: Atomic Snapshot Persistence & Rollback on Fencing Expiration
  // =========================================================================
  await t.test('9. Atomic commitPostMatchProcessing: Snapshot persistence and rollback on expired lease', async () => {
    const saveId = `test_stage31_atomic_${Date.now()}`;
    const fixtureId = 'fix_atomic_31_1';
    createdSaveIds.push(saveId);

    await worldRepository.insertNewCareerWorld({
      id: saveId,
      name: 'Atomic Processing Test',
      season: '2024/2025',
      currentDate: '2024-08-17',
      payloadJson: '{"step":"initial"}',
    });

    // 9a. Assert CareerIdMismatch check
    await assert.rejects(
      async () => {
        await worldRepository.commitPostMatchProcessing({
          careerId: saveId,
          fixtureId,
          lockToken: 'token_mismatch',
          fencingVersion: 1,
          worldSnapshotParams: {
            saveId: 'DIFFERENT_SAVE_ID',
            name: 'Mismatch',
            season: '2024/2025',
            currentDate: '2024-08-17',
            payloadJson: '{}',
            expectedVersion: 1,
          },
        });
      },
      /CareerIdMismatch/,
      'commitPostMatchProcessing must reject mismatched careerId and snapshot saveId'
    );

    // 9b. Acquire valid lock for post-match processing
    const lock = await worldRepository.acquirePostMatchLock({
      careerId: saveId,
      fixtureId,
      lockTimeoutMs: 10000,
    });
    assert.strictEqual(lock.status, 'ACQUIRED');
    const { lockToken, fencingVersion } = lock.record;

    await worldRepository.startPostMatchProcessing({
      careerId: saveId,
      fixtureId,
      lockToken: lockToken!,
      fencingVersion,
    });

    // 9c. Atomic success: Snapshot updated AND record marked COMPLETED
    const committed = await worldRepository.commitPostMatchProcessing({
      careerId: saveId,
      fixtureId,
      lockToken: lockToken!,
      fencingVersion,
      payloadJson: '{"completed":true}',
      worldSnapshotParams: {
        saveId,
        name: 'Atomic Processing Test',
        season: '2024/2025',
        currentDate: '2024-08-18',
        payloadJson: '{"step":"completed_atomic"}',
        expectedVersion: 1,
      },
    });

    assert.strictEqual(committed.status, 'COMPLETED');
    const dbSave = await worldRepository.loadWorldSnapshotWithMeta(saveId);
    assert.strictEqual(dbSave?.version, 2, 'World snapshot must be updated to version 2');
    assert.strictEqual(JSON.parse(dbSave!.payload_json).step, 'completed_atomic');

    // 9d. Stale fencing token rollback:
    // Create new fixture and acquire lock, but artificially expire lease in DB
    const fixtureId2 = 'fix_atomic_31_2';
    const lock2 = await worldRepository.acquirePostMatchLock({
      careerId: saveId,
      fixtureId: fixtureId2,
      lockTimeoutMs: 10000,
    });
    assert.strictEqual(lock2.status, 'ACQUIRED');
    await worldRepository.startPostMatchProcessing({
      careerId: saveId,
      fixtureId: fixtureId2,
      lockToken: lock2.record.lockToken!,
      fencingVersion: lock2.record.fencingVersion,
    });

    // Artificially expire lease in DB
    await worldRepository.client.$executeRawUnsafe(
      `UPDATE post_match_processing SET lease_expires_at = datetime('now', '-5 seconds') WHERE career_id = ? AND fixture_id = ?`,
      saveId,
      fixtureId2
    );

    // Attempt to commit with snapshot update: must throw StaleFencingTokenError and rollback snapshot
    await assert.rejects(
      async () => {
        await worldRepository.commitPostMatchProcessing({
          careerId: saveId,
          fixtureId: fixtureId2,
          lockToken: lock2.record.lockToken!,
          fencingVersion: lock2.record.fencingVersion,
          worldSnapshotParams: {
            saveId,
            name: 'Expired Worker Write Attempt',
            season: '2024/2025',
            currentDate: '2024-08-19',
            payloadJson: '{"step":"corrupted_by_expired_worker"}',
            expectedVersion: 2, // Would have been valid if lock was active
          },
        });
      },
      /StaleFencingToken/,
      'Expired lease must throw StaleFencingTokenError'
    );

    // Verify snapshot was ROLLED BACK and remains at version 2 with 'completed_atomic'
    const snapshotAfterRollback = await worldRepository.loadWorldSnapshotWithMeta(saveId);
    assert.strictEqual(snapshotAfterRollback?.version, 2, 'Snapshot must not advance on rolled back transaction');
    assert.strictEqual(JSON.parse(snapshotAfterRollback!.payload_json).step, 'completed_atomic', 'Snapshot content must remain uncorrupted');
  });
});
