process.env.DATABASE_URL = process.env.DATABASE_URL || 'file:./data/fbm_test.db';

import test from 'node:test';
import assert from 'node:assert/strict';
import * as crypto from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
import { findRepoRoot } from '@fbm/db';
import { prepareTestDatabase } from '@fbm/db/testing';
import { worldRepository } from '../src/server/db/client.ts';
import { CareerService } from '../src/server/services/career.service.ts';
import { MatchdayService } from '../src/server/services/matchday.service.ts';
import { MatchSimulationService } from '../src/server/services/match-simulation.service.ts';
import { PostMatchProcessingService } from '../src/server/services/post-match-processing.service.ts';
import {
  StaleFencingTokenError,
  ConcurrencyConflictError,
} from '../src/server/db/client.ts';
import {
  FootballWorld,
  AIManager,
  ManagerProfileFactory,
} from '@fbm/engine';
import type {
  SimPlayer,
  SimClub,
  SimCompetition,
  Fixture,
} from '@fbm/engine';

// ============================================================================
// BASELINE CONSTANTS
// ============================================================================

const BASELINE_CORE_HASH = '23117384fd8f688d12a3e5b4ec25cdf7c9f7e2144df30aa6e4ab6bdedcbee73b';
const BASELINE_SAVE_COUNT = 219;

// ============================================================================
// HELPERS — identical scaffold to stage-3-6-simulation-purity.test.ts
// ============================================================================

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

function createMockPlayer(
  id: string,
  clubId: string,
  name: string,
  pos: any,
  ovr: number = 78,
  age: number = 24
): SimPlayer {
  return {
    id,
    clubId,
    name,
    dateOfBirth: `${2024 - age}-05-15`,
    age,
    primaryPosition: pos,
    overallRating: ovr,
    potentialRating: ovr + 8,
    condition: 100,
    cumulativeFatigue: 0,
    matchSharpness: 85,
    progressionXp: 10,
    isInjured: false,
    isSuspended: false,
    activeSuspensions: [],
    yellowCardCount: 0,
    redCardCount: 0,
    suspensionMatchesRemaining: 0,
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
      naturalFitness: 75,
      pace: ovr,
      stamina: 80,
      strength: ovr,
      gkDiving: 10,
      gkHandling: 10,
      gkKicking: 10,
      gkPositioning: 10,
      gkReflexes: 10,
      gkOneOnOnes: 10,
      injuryProneness: 20,
      consistency: 80,
      bigMatchTemperament: 75,
      controversy: 20,
      ambition: 80,
      loyalty: 80,
    },
  };
}

function buildMockSquad(clubId: string, prefix: string): SimPlayer[] {
  const positions: Array<{ pos: any; count: number }> = [
    { pos: 'GK', count: 3 },
    { pos: 'CB', count: 4 },
    { pos: 'LB', count: 2 },
    { pos: 'RB', count: 2 },
    { pos: 'CM', count: 4 },
    { pos: 'CAM', count: 2 },
    { pos: 'LW', count: 2 },
    { pos: 'RW', count: 2 },
    { pos: 'ST', count: 3 },
  ];

  const squad: SimPlayer[] = [];
  let idx = 1;
  for (const { pos, count } of positions) {
    for (let c = 0; c < count; c++) {
      squad.push(createMockPlayer(`${prefix}_${idx}`, clubId, `${prefix} Player ${idx}`, pos, 78, 22 + (idx % 6)));
      idx++;
    }
  }
  return squad;
}

function createTestCareerWorld(
  humanClubId: string = '11',
  aiClubId: string = '12',
  fixtureId: string = 'STAGE3_6_3_FIX_01',
  scheduledDate: string = '2024-08-17T15:00:00.000Z',
  competitionId: string = 'GB1',
  seed: number = 8888
): FootballWorld {
  const plCompetition: SimCompetition = {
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
    rules: {
      pointsForWin: 3,
      pointsForDraw: 1,
      pointsForLoss: 0,
      tieBreakers: ['GOAL_DIFFERENCE', 'GOALS_SCORED', 'HEAD_TO_HEAD'],
      relegationSlots: 0,
      promotionSlots: 0,
      continentalSlots: {
        championsLeague: [1],
        europaLeague: [],
        conferenceLeague: [],
      },
    },
  };

  const humanClub: SimClub = {
    id: humanClubId,
    name: 'Manchester City',
    shortName: 'MCI',
    competitionId: 'GB1',
    reputation: 92,
    primaryColor: '#6CABDD',
    secondaryColor: '#FFFFFF',
    balanceEur: 200_000_000,
    transferBudgetEur: 100_000_000,
    weeklyWageBudgetEur: 3_000_000,
  };

  const aiClub: SimClub = {
    id: aiClubId,
    name: 'Liverpool FC',
    shortName: 'LIV',
    competitionId: 'GB1',
    reputation: 90,
    primaryColor: '#C8102E',
    secondaryColor: '#FFFFFF',
    balanceEur: 150_000_000,
    transferBudgetEur: 70_000_000,
    weeklyWageBudgetEur: 2_500_000,
  };

  const humanPlayers = buildMockSquad(humanClubId, 'MCI');
  const aiPlayers = buildMockSquad(aiClubId, 'LIV');

  const fixture: Fixture = {
    id: fixtureId,
    competitionId,
    season: '2024/2025',
    round: 1,
    matchday: 1,
    homeClubId: humanClubId,
    awayClubId: aiClubId,
    scheduledDate,
    status: 'SCHEDULED',
    homeScore: null,
    awayScore: null,
    isVerified: true,
  };

  const world = new FootballWorld(
    [plCompetition],
    [humanClub, aiClub],
    [...humanPlayers, ...aiPlayers],
    [fixture],
    {
      seed,
      initialDate: new Date('2024-08-17T09:00:00.000Z'),
      initialSeason: '2024/2025',
      humanClubs: [humanClubId],
    }
  );

  const aiProfile = ManagerProfileFactory.generateProfileForClub(aiClubId, aiClub.name, aiClub.reputation, seed + 99);
  world.registerManager(new AIManager(aiProfile));

  return world;
}

function createMockMetadata(managerName: string, clubId: string = '11') {
  return {
    managerName,
    managerNationality: 'GBR',
    tacticalPhilosophy: 'ATTACKING',
    clubId,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

async function ensureSquadRegistered(saveId: string, fixtureId: string) {
  const { world, metadata } = await CareerService.loadCareerWorld(saveId);
  const prep = await MatchdayService.getPreparation(saveId, fixtureId);
  const fix = world.fixtures.find(f => f.id === fixtureId)!;
  const squadPlayers = world.players.filter(p => p.clubId === prep.clubId);
  const reg = world.transferMarket.registrations.autoRegisterSquad(
    fix.competitionId,
    world.currentSeason,
    prep.clubId,
    squadPlayers
  );

  for (const s of prep.startingXI) {
    if (!reg.registeredPlayerIds.includes(s.playerId) && !reg.under21PlayerIds.includes(s.playerId)) {
      reg.registeredPlayerIds.push(s.playerId);
    }
  }
  for (const subId of prep.substitutePlayerIds) {
    if (!reg.registeredPlayerIds.includes(subId) && !reg.under21PlayerIds.includes(subId)) {
      reg.registeredPlayerIds.push(subId);
    }
  }
  await CareerService.saveCareerWorld(saveId, world, metadata);
}

// ============================================================================
// STAGE 3.6.3 TEST SUITE: Post-Match Snapshot Loading Ordering & Lock Boundaries
// ============================================================================

test('STAGE 3.6.3: Post-Match Snapshot Loading Ordering & Lock Boundaries', async (t) => {
  prepareTestDatabase();
  const createdSaveIds: string[] = [];

  const initialDiagnostics = getCoreDbDiagnostics();
  assert.strictEqual(initialDiagnostics.hash, BASELINE_CORE_HASH, 'Initial core DB hash must match baseline');
  assert.strictEqual(initialDiagnostics.saveCount, BASELINE_SAVE_COUNT, 'Initial core DB save count must be 219');
  assert.strictEqual(initialDiagnostics.integrity, 'ok', 'Initial core DB PRAGMA integrity_check must be ok');
  assert.strictEqual(initialDiagnostics.fkViolations, 0, 'Initial core DB foreign keys must have 0 violations');

  t.after(async () => {
    for (const sid of createdSaveIds) {
      await worldRepository.deletePostMatchProcessing(sid).catch(() => {});
      await worldRepository.deleteMatchSimulations(sid).catch(() => {});
      await worldRepository.deleteMatchPreparations(sid).catch(() => {});
      await worldRepository.deleteSaveGame(sid).catch(() => {});
    }

    const finalDiagnostics = getCoreDbDiagnostics();
    assert.strictEqual(finalDiagnostics.hash, BASELINE_CORE_HASH, 'Final core DB hash must match baseline');
    assert.strictEqual(finalDiagnostics.saveCount, BASELINE_SAVE_COUNT, 'Final core DB save count must be 219');
  });

  // ==========================================================================
  // SUBTEST 1: Lock-Then-Load ordering contract
  // The world must be loaded AFTER the lock is acquired.
  // The snapshot version committed must be the one obtained inside the lease.
  // ==========================================================================
  await t.test('1. processPostMatch() loads world snapshot inside the lock boundary and commits it atomically', async () => {
    const saveId = `test_363_lock_load_${Date.now()}`;
    createdSaveIds.push(saveId);

    // Create world and persist
    const world = createTestCareerWorld('11', '12', 'STAGE3_6_3_FIX_01', '2024-08-17T15:00:00.000Z', 'GB1', 8888);
    await CareerService.saveCareerWorld(saveId, world, createMockMetadata('Lock-Load Manager', '11'));

    // Prepare and simulate
    await ensureSquadRegistered(saveId, 'STAGE3_6_3_FIX_01');
    const prep = await MatchdayService.getPreparation(saveId, 'STAGE3_6_3_FIX_01');
    await MatchdayService.markPreparationReady(saveId, 'STAGE3_6_3_FIX_01', prep.version);
    await MatchSimulationService.simulateMatch(saveId, 'STAGE3_6_3_FIX_01');

    // Capture world version BEFORE processPostMatch (this is the version the pipeline will load inside the lock)
    const { version: versionBeforeProcessing } = await CareerService.loadCareerWorld(saveId);

    // Execute the pipeline
    const result = await PostMatchProcessingService.processPostMatch(saveId, 'STAGE3_6_3_FIX_01');

    // Pipeline must complete successfully
    assert.strictEqual(result.record.status, 'COMPLETED', 'Post-match processing record must be COMPLETED');
    assert.ok(!result.alreadyCompleted, 'Must not short-circuit as already-completed on first run');

    // Reload world and verify version incremented exactly once (the commit via saveWorldSnapshotInTx)
    const { version: versionAfterProcessing } = await CareerService.loadCareerWorld(saveId);
    assert.ok(
      versionAfterProcessing > versionBeforeProcessing,
      `World version must have incremented after pipeline commit (before=${versionBeforeProcessing}, after=${versionAfterProcessing})`
    );

    // Exactly one increment: the pipeline's atomic commit is the only world-modifying step
    // between versionBeforeProcessing and versionAfterProcessing in this single-threaded test.
    assert.strictEqual(
      versionAfterProcessing,
      versionBeforeProcessing + 1,
      `World version must increment by exactly 1 (before=${versionBeforeProcessing}, after=${versionAfterProcessing})`
    );

    // Starters must have experienced lifecycle mutations (condition decay proves pipeline ran)
    const { world: worldAfter } = await CareerService.loadCareerWorld(saveId);
    const starterAfter = worldAfter.players.find(p => p.id === 'MCI_1');
    assert.ok(
      starterAfter,
      'MCI_1 must exist in reloaded world'
    );
    // Condition must have decayed below 100 — proves pipeline applied mutations to the loaded snapshot
    assert.ok(
      starterAfter!.condition < 100,
      `Starter condition must have decayed below 100 (got ${starterAfter!.condition}), confirming pipeline mutated the snapshot loaded inside the lock`
    );
  });

  // ==========================================================================
  // SUBTEST 2: Idempotency — second processPostMatch() call returns alreadyCompleted
  // ==========================================================================
  await t.test('2. processPostMatch() is idempotent: second call returns alreadyCompleted without side effects', async () => {
    const saveId = `test_363_idempotency_${Date.now()}`;
    createdSaveIds.push(saveId);

    const world = createTestCareerWorld('11', '12', 'STAGE3_6_3_FIX_02', '2024-08-17T15:00:00.000Z', 'GB1', 9001);
    await CareerService.saveCareerWorld(saveId, world, createMockMetadata('Idempotency Manager', '11'));

    await ensureSquadRegistered(saveId, 'STAGE3_6_3_FIX_02');
    const prep = await MatchdayService.getPreparation(saveId, 'STAGE3_6_3_FIX_02');
    await MatchdayService.markPreparationReady(saveId, 'STAGE3_6_3_FIX_02', prep.version);
    await MatchSimulationService.simulateMatch(saveId, 'STAGE3_6_3_FIX_02');

    // First call: completes normally
    const result1 = await PostMatchProcessingService.processPostMatch(saveId, 'STAGE3_6_3_FIX_02');
    assert.strictEqual(result1.record.status, 'COMPLETED', 'First call must complete');

    // Capture world version after first call
    const { version: versionAfterFirst } = await CareerService.loadCareerWorld(saveId);

    // Second call: must short-circuit at idempotency check (pre-lock)
    const result2 = await PostMatchProcessingService.processPostMatch(saveId, 'STAGE3_6_3_FIX_02');
    assert.strictEqual(result2.alreadyCompleted, true, 'Second call must return alreadyCompleted: true');
    assert.strictEqual(result2.record.status, 'COMPLETED', 'Second call record status must still be COMPLETED');

    // World version must be unchanged — no extra world-write occurred
    const { version: versionAfterSecond } = await CareerService.loadCareerWorld(saveId);
    assert.strictEqual(
      versionAfterSecond,
      versionAfterFirst,
      `World version must not change after idempotent second call (expected ${versionAfterFirst}, got ${versionAfterSecond})`
    );
  });

  // ==========================================================================
  // SUBTEST 3: Stale fencing token — startPostMatchProcessing() rejects expired leases
  // ==========================================================================
  await t.test('3. startPostMatchProcessing() throws StaleFencingTokenError for an expired lease', async () => {
    const saveId = `test_363_stale_token_${Date.now()}`;
    createdSaveIds.push(saveId);

    const world = createTestCareerWorld('11', '12', 'STAGE3_6_3_FIX_03', '2024-08-17T15:00:00.000Z', 'GB1', 9100);
    await CareerService.saveCareerWorld(saveId, world, createMockMetadata('Stale Token Manager', '11'));

    // Acquire a lock with a 1ms timeout — it expires essentially immediately
    const lockResult = await worldRepository.acquirePostMatchLock({
      careerId: saveId,
      fixtureId: 'STAGE3_6_3_FIX_03',
      lockTimeoutMs: 1,
    });

    assert.ok(
      lockResult.status === 'ACQUIRED' || lockResult.status === 'RECLAIMED',
      `Lock acquisition must succeed (got: ${lockResult.status})`
    );

    const { lockToken, fencingVersion } = lockResult.record;
    assert.ok(lockToken, 'Lock token must be non-null after acquisition');

    // Wait enough for the 1ms lease to expire according to SQLite's clock
    await new Promise(resolve => setTimeout(resolve, 50));

    // Now try to transition to PROCESSING with the expired token — must throw StaleFencingTokenError
    await assert.rejects(
      () => worldRepository.startPostMatchProcessing({
        careerId: saveId,
        fixtureId: 'STAGE3_6_3_FIX_03',
        lockToken: lockToken!,
        fencingVersion: fencingVersion,
      }),
      (err: unknown) => {
        assert.ok(err instanceof StaleFencingTokenError, `Expected StaleFencingTokenError, got: ${(err as Error)?.constructor?.name}`);
        return true;
      },
      'startPostMatchProcessing must throw StaleFencingTokenError for expired lease'
    );
  });

  // ==========================================================================
  // SUBTEST 4: Sim-record precheck runs before lock
  // If no completed simulation exists, throws MatchSimulationNotCompleted before acquiring lock
  // ==========================================================================
  await t.test('4. processPostMatch() throws MatchSimulationNotCompleted before acquiring lock when no simulation exists', async () => {
    const saveId = `test_363_no_sim_${Date.now()}`;
    createdSaveIds.push(saveId);

    const world = createTestCareerWorld('11', '12', 'STAGE3_6_3_FIX_04', '2024-08-17T15:00:00.000Z', 'GB1', 9200);
    await CareerService.saveCareerWorld(saveId, world, createMockMetadata('No-Sim Manager', '11'));

    // Do NOT simulate the match — the fixture is SCHEDULED with no simulation record

    // processPostMatch must reject at the pre-lock sim precheck (Step 2)
    await assert.rejects(
      () => PostMatchProcessingService.processPostMatch(saveId, 'STAGE3_6_3_FIX_04'),
      (err: unknown) => {
        const msg = (err as Error)?.message ?? '';
        assert.ok(
          msg.includes('MatchSimulationNotCompleted'),
          `Expected error message to contain 'MatchSimulationNotCompleted', got: "${msg}"`
        );
        return true;
      },
      'processPostMatch must throw MatchSimulationNotCompleted when no simulation exists'
    );

    // Verify no lock record was created — confirms rejection happened before lock acquisition
    const lockRecord = await worldRepository.loadPostMatchProcessing(saveId, 'STAGE3_6_3_FIX_04');
    assert.strictEqual(
      lockRecord,
      null,
      'No post_match_processing record must exist when rejection is pre-lock'
    );
  });

  // ==========================================================================
  // SUBTEST 5: Fixture-not-completed guard runs inside the lease
  // The fixture must be COMPLETED inside the world loaded within the lock
  // ==========================================================================
  await t.test('5. processPostMatch() throws FixtureNotCompleted (inside lease) when fixture status is not COMPLETED in world snapshot', async () => {
    const saveId = `test_363_fix_not_complete_${Date.now()}`;
    createdSaveIds.push(saveId);

    const world = createTestCareerWorld('11', '12', 'STAGE3_6_3_FIX_05', '2024-08-17T15:00:00.000Z', 'GB1', 9300);
    await CareerService.saveCareerWorld(saveId, world, createMockMetadata('Fix-Status Manager', '11'));

    // Inject a simulation record directly with COMPLETED status, but leave world fixture as SCHEDULED.
    // This exercises the path where Step 2 (sim precheck) passes but Step 5 (fixture guard inside lease) fails.
    // We do this by inserting a sim record manually via the repository, bypassing simulateMatch.
    await ensureSquadRegistered(saveId, 'STAGE3_6_3_FIX_05');

    // Use customSteps to verify the FixtureNotCompleted path: simulate the match (which also marks
    // fixture COMPLETED in the world snapshot), then revert the fixture status in the saved world.
    const prep = await MatchdayService.getPreparation(saveId, 'STAGE3_6_3_FIX_05');
    await MatchdayService.markPreparationReady(saveId, 'STAGE3_6_3_FIX_05', prep.version);
    await MatchSimulationService.simulateMatch(saveId, 'STAGE3_6_3_FIX_05');

    // Now manually revert the fixture status back to SCHEDULED in the saved world snapshot
    // to simulate a scenario where the world snapshot doesn't reflect the fixture completion
    const { world: postSimWorld, metadata: postSimMeta } = await CareerService.loadCareerWorld(saveId);
    const fix = postSimWorld.fixtures.find(f => f.id === 'STAGE3_6_3_FIX_05')!;
    assert.strictEqual(fix.status, 'COMPLETED', 'Fixture must be COMPLETED after simulation');

    // Revert status to SCHEDULED to trigger FixtureNotCompleted guard
    (fix as any).status = 'SCHEDULED';
    (fix as any).homeScore = null;
    (fix as any).awayScore = null;
    await CareerService.saveCareerWorld(saveId, postSimWorld, postSimMeta);

    // Confirm revert persisted
    const { world: revertedWorld } = await CareerService.loadCareerWorld(saveId);
    const revertedFix = revertedWorld.fixtures.find(f => f.id === 'STAGE3_6_3_FIX_05')!;
    assert.strictEqual(revertedFix.status, 'SCHEDULED', 'Fixture status must be SCHEDULED after manual revert');

    // Now processPostMatch must throw FixtureNotCompleted (Step 5, inside lease)
    await assert.rejects(
      () => PostMatchProcessingService.processPostMatch(saveId, 'STAGE3_6_3_FIX_05'),
      (err: unknown) => {
        const msg = (err as Error)?.message ?? '';
        assert.ok(
          msg.includes('FixtureNotCompleted') || msg.includes('FixtureNotFound'),
          `Expected error message to contain 'FixtureNotCompleted' or 'FixtureNotFound', got: "${msg}"`
        );
        return true;
      },
      'processPostMatch must throw FixtureNotCompleted when world snapshot shows fixture as SCHEDULED'
    );

    // Verify fenced cleanup ran: status = 'FAILED', lock cleared, error recorded
    const failedRec = await worldRepository.loadPostMatchProcessing(saveId, 'STAGE3_6_3_FIX_05');
    assert.ok(failedRec, 'post_match_processing record must exist');
    assert.strictEqual(failedRec!.status, 'FAILED', 'Status must be FAILED after FixtureNotCompleted');
    assert.strictEqual(failedRec!.lockToken, null, 'lockToken must be cleared on FAILED');
    assert.strictEqual(failedRec!.leaseExpiresAt, null, 'leaseExpiresAt must be cleared on FAILED');
    assert.ok(failedRec!.lastError?.includes('FixtureNotCompleted'), 'lastError must record FixtureNotCompleted');

    // Immediate retry after fixing fixture status (no 30s lease wait needed)
    const { world: restoreWorld, metadata: restoreMeta } = await CareerService.loadCareerWorld(saveId);
    const restoreFix = restoreWorld.fixtures.find(f => f.id === 'STAGE3_6_3_FIX_05')!;
    (restoreFix as any).status = 'COMPLETED';
    (restoreFix as any).homeScore = 1;
    (restoreFix as any).awayScore = 0;
    await CareerService.saveCareerWorld(saveId, restoreWorld, restoreMeta);

    const retryResult = await PostMatchProcessingService.processPostMatch(saveId, 'STAGE3_6_3_FIX_05');
    assert.strictEqual(retryResult.record.status, 'COMPLETED', 'Immediate retry must succeed after FAILED cleanup');
    assert.strictEqual(retryResult.record.attemptCount, 2, 'Retry attemptCount must be 2');
    assert.strictEqual(retryResult.record.fencingVersion, 2, 'Retry fencingVersion must be 2');
  });

  // ==========================================================================
  // SUBTEST 6: loadCareerWorld() failure after lock acquisition -> FAILED + immediate retry
  // ==========================================================================
  await t.test('6. loadCareerWorld() failure after lock acquisition marks FAILED, clears lock, and allows immediate retry', async () => {
    const saveId = `test_363_load_fail_${Date.now()}`;
    createdSaveIds.push(saveId);

    const world = createTestCareerWorld('11', '12', 'STAGE3_6_3_FIX_06', '2024-08-17T15:00:00.000Z', 'GB1', 9400);
    await CareerService.saveCareerWorld(saveId, world, createMockMetadata('Load-Fail Manager', '11'));
    await ensureSquadRegistered(saveId, 'STAGE3_6_3_FIX_06');
    const prep = await MatchdayService.getPreparation(saveId, 'STAGE3_6_3_FIX_06');
    await MatchdayService.markPreparationReady(saveId, 'STAGE3_6_3_FIX_06', prep.version);
    await MatchSimulationService.simulateMatch(saveId, 'STAGE3_6_3_FIX_06');

    const originalLoadCareerWorld = CareerService.loadCareerWorld;
    (CareerService as any).loadCareerWorld = async () => {
      throw new Error('InjectedLoadCareerWorldFailure');
    };

    try {
      await assert.rejects(
        () => PostMatchProcessingService.processPostMatch(saveId, 'STAGE3_6_3_FIX_06', { lockTimeoutMs: 30000 }),
        (err: unknown) => {
          assert.ok((err as Error)?.message?.includes('InjectedLoadCareerWorldFailure'));
          return true;
        },
        'Original loadCareerWorld error must be preserved and rethrown'
      );
    } finally {
      (CareerService as any).loadCareerWorld = originalLoadCareerWorld;
    }

    const failedRec = await worldRepository.loadPostMatchProcessing(saveId, 'STAGE3_6_3_FIX_06');
    assert.ok(failedRec);
    assert.strictEqual(failedRec!.status, 'FAILED', 'Status must be FAILED after loadCareerWorld error');
    assert.strictEqual(failedRec!.lockToken, null, 'lockToken must be cleared');
    assert.strictEqual(failedRec!.leaseExpiresAt, null, 'leaseExpiresAt must be cleared');
    assert.ok(failedRec!.lastError?.includes('InjectedLoadCareerWorldFailure'));

    // Immediate retry succeeds without waiting 30s
    const retryRes = await PostMatchProcessingService.processPostMatch(saveId, 'STAGE3_6_3_FIX_06', { lockTimeoutMs: 30000 });
    assert.strictEqual(retryRes.record.status, 'COMPLETED');
    assert.strictEqual(retryRes.record.attemptCount, 2);
    assert.strictEqual(retryRes.record.fencingVersion, 2);
  });

  // ==========================================================================
  // SUBTEST 7: Missing fixture (FixtureNotFound) after lock acquisition -> FAILED + cleared lock
  // ==========================================================================
  await t.test('7. Missing fixture after lock acquisition marks FAILED and clears lock', async () => {
    const saveId = `test_363_missing_fix_${Date.now()}`;
    createdSaveIds.push(saveId);

    const world = createTestCareerWorld('11', '12', 'STAGE3_6_3_FIX_07', '2024-08-17T15:00:00.000Z', 'GB1', 9500);
    await CareerService.saveCareerWorld(saveId, world, createMockMetadata('Missing-Fix Manager', '11'));
    await ensureSquadRegistered(saveId, 'STAGE3_6_3_FIX_07');
    const prep = await MatchdayService.getPreparation(saveId, 'STAGE3_6_3_FIX_07');
    await MatchdayService.markPreparationReady(saveId, 'STAGE3_6_3_FIX_07', prep.version);
    await MatchSimulationService.simulateMatch(saveId, 'STAGE3_6_3_FIX_07');

    // Remove the fixture from the saved world snapshot while leaving the COMPLETED simulation record
    const { world: postSimWorld, metadata: postSimMeta } = await CareerService.loadCareerWorld(saveId);
    postSimWorld.fixtures = postSimWorld.fixtures.filter(f => f.id !== 'STAGE3_6_3_FIX_07');
    await CareerService.saveCareerWorld(saveId, postSimWorld, postSimMeta);

    await assert.rejects(
      () => PostMatchProcessingService.processPostMatch(saveId, 'STAGE3_6_3_FIX_07', { lockTimeoutMs: 30000 }),
      (err: unknown) => {
        assert.ok((err as Error)?.message?.includes('FixtureNotFound'));
        return true;
      },
      'processPostMatch must throw FixtureNotFound'
    );

    const failedRec = await worldRepository.loadPostMatchProcessing(saveId, 'STAGE3_6_3_FIX_07');
    assert.ok(failedRec);
    assert.strictEqual(failedRec!.status, 'FAILED', 'Status must be FAILED after FixtureNotFound');
    assert.strictEqual(failedRec!.lockToken, null, 'lockToken must be cleared');
    assert.strictEqual(failedRec!.leaseExpiresAt, null, 'leaseExpiresAt must be cleared');
    assert.ok(failedRec!.lastError?.includes('FixtureNotFound'));
  });

  // ==========================================================================
  // SUBTEST 8: Default-step resolution failure after lock acquisition -> FAILED + immediate retry
  // ==========================================================================
  await t.test('8. Default-step resolution failure after lock acquisition marks FAILED, clears lock, and allows immediate retry', async () => {
    const saveId = `test_363_steps_fail_${Date.now()}`;
    createdSaveIds.push(saveId);

    const world = createTestCareerWorld('11', '12', 'STAGE3_6_3_FIX_08', '2024-08-17T15:00:00.000Z', 'GB1', 9600);
    await CareerService.saveCareerWorld(saveId, world, createMockMetadata('Steps-Fail Manager', '11'));
    await ensureSquadRegistered(saveId, 'STAGE3_6_3_FIX_08');
    const prep = await MatchdayService.getPreparation(saveId, 'STAGE3_6_3_FIX_08');
    await MatchdayService.markPreparationReady(saveId, 'STAGE3_6_3_FIX_08', prep.version);
    await MatchSimulationService.simulateMatch(saveId, 'STAGE3_6_3_FIX_08');

    const originalGetDefaultSteps = PostMatchProcessingService.getDefaultSteps;
    (PostMatchProcessingService as any).getDefaultSteps = () => {
      throw new Error('InjectedGetDefaultStepsFailure');
    };

    try {
      await assert.rejects(
        () => PostMatchProcessingService.processPostMatch(saveId, 'STAGE3_6_3_FIX_08', { lockTimeoutMs: 30000 }),
        (err: unknown) => {
          assert.ok((err as Error)?.message?.includes('InjectedGetDefaultStepsFailure'));
          return true;
        }
      );
    } finally {
      (PostMatchProcessingService as any).getDefaultSteps = originalGetDefaultSteps;
    }

    const failedRec = await worldRepository.loadPostMatchProcessing(saveId, 'STAGE3_6_3_FIX_08');
    assert.ok(failedRec);
    assert.strictEqual(failedRec!.status, 'FAILED');
    assert.strictEqual(failedRec!.lockToken, null);
    assert.strictEqual(failedRec!.leaseExpiresAt, null);

    // Immediate retry succeeds
    const retryRes = await PostMatchProcessingService.processPostMatch(saveId, 'STAGE3_6_3_FIX_08', { lockTimeoutMs: 30000 });
    assert.strictEqual(retryRes.record.status, 'COMPLETED');
    assert.strictEqual(retryRes.record.attemptCount, 2);
  });

  // ==========================================================================
  // SUBTEST 9: Pipeline-step failure cleanup -> FAILED + immediate retry
  // ==========================================================================
  await t.test('9. Pipeline-step failure marks FAILED, clears lock, preserves original error, and allows immediate retry', async () => {
    const saveId = `test_363_pipe_fail_${Date.now()}`;
    createdSaveIds.push(saveId);

    const world = createTestCareerWorld('11', '12', 'STAGE3_6_3_FIX_09', '2024-08-17T15:00:00.000Z', 'GB1', 9700);
    await CareerService.saveCareerWorld(saveId, world, createMockMetadata('Pipe-Fail Manager', '11'));
    await ensureSquadRegistered(saveId, 'STAGE3_6_3_FIX_09');
    const prep = await MatchdayService.getPreparation(saveId, 'STAGE3_6_3_FIX_09');
    await MatchdayService.markPreparationReady(saveId, 'STAGE3_6_3_FIX_09', prep.version);
    await MatchSimulationService.simulateMatch(saveId, 'STAGE3_6_3_FIX_09');

    await assert.rejects(
      () =>
        PostMatchProcessingService.processPostMatch(saveId, 'STAGE3_6_3_FIX_09', {
          lockTimeoutMs: 30000,
          customSteps: [
            async () => {
              throw new Error('InjectedPipelineStepError');
            },
          ],
        }),
      (err: unknown) => {
        assert.ok((err as Error)?.message?.includes('InjectedPipelineStepError'));
        return true;
      }
    );

    const failedRec = await worldRepository.loadPostMatchProcessing(saveId, 'STAGE3_6_3_FIX_09');
    assert.ok(failedRec);
    assert.strictEqual(failedRec!.status, 'FAILED');
    assert.strictEqual(failedRec!.lockToken, null);
    assert.strictEqual(failedRec!.leaseExpiresAt, null);
    assert.ok(failedRec!.lastError?.includes('InjectedPipelineStepError'));

    const retryRes = await PostMatchProcessingService.processPostMatch(saveId, 'STAGE3_6_3_FIX_09', { lockTimeoutMs: 30000 });
    assert.strictEqual(retryRes.record.status, 'COMPLETED');
    assert.strictEqual(retryRes.record.attemptCount, 2);
  });

  // ==========================================================================
  // SUBTEST 10: Cleanup failure preserves the original processing error
  // ==========================================================================
  await t.test('10. Failure during failPostMatchProcessing() cleanup does not hide the original processing error', async () => {
    const saveId = `test_363_cleanup_fail_${Date.now()}`;
    createdSaveIds.push(saveId);

    const world = createTestCareerWorld('11', '12', 'STAGE3_6_3_FIX_10', '2024-08-17T15:00:00.000Z', 'GB1', 9800);
    await CareerService.saveCareerWorld(saveId, world, createMockMetadata('Cleanup-Fail Manager', '11'));
    await ensureSquadRegistered(saveId, 'STAGE3_6_3_FIX_10');
    const prep = await MatchdayService.getPreparation(saveId, 'STAGE3_6_3_FIX_10');
    await MatchdayService.markPreparationReady(saveId, 'STAGE3_6_3_FIX_10', prep.version);
    await MatchSimulationService.simulateMatch(saveId, 'STAGE3_6_3_FIX_10');

    const originalFail = worldRepository.failPostMatchProcessing.bind(worldRepository);
    (worldRepository as any).failPostMatchProcessing = async () => {
      throw new Error('InjectedCleanupFailure');
    };

    try {
      await assert.rejects(
        () =>
          PostMatchProcessingService.processPostMatch(saveId, 'STAGE3_6_3_FIX_10', {
            lockTimeoutMs: 30000,
            customSteps: [
              async () => {
                throw new Error('OriginalProcessingFailure');
              },
            ],
          }),
        (err: unknown) => {
          const msg = (err as Error)?.message ?? '';
          assert.ok(
            msg.includes('OriginalProcessingFailure'),
            `Expected original error, got: "${msg}"`
          );
          assert.ok(
            !msg.includes('InjectedCleanupFailure'),
            'Cleanup error must not replace original error'
          );
          return true;
        }
      );
    } finally {
      (worldRepository as any).failPostMatchProcessing = originalFail;
    }
  });

  // ==========================================================================
  // SUBTEST 11: Stale worker's cleanup cannot alter a newer fencing generation
  // ==========================================================================
  await t.test('11. Stale worker cleanup cannot overwrite or release a newer worker fencing generation', async () => {
    const saveId = `test_363_stale_cleanup_${Date.now()}`;
    createdSaveIds.push(saveId);

    const world = createTestCareerWorld('11', '12', 'STAGE3_6_3_FIX_11', '2024-08-17T15:00:00.000Z', 'GB1', 9900);
    await CareerService.saveCareerWorld(saveId, world, createMockMetadata('Stale-Cleanup Manager', '11'));

    // Worker 1 acquires lease with 1ms timeout
    const lock1 = await worldRepository.acquirePostMatchLock({
      careerId: saveId,
      fixtureId: 'STAGE3_6_3_FIX_11',
      lockTimeoutMs: 1,
    });
    assert.strictEqual(lock1.status, 'ACQUIRED');
    const token1 = lock1.record.lockToken!;
    const version1 = lock1.record.fencingVersion;

    // Wait for Worker 1's lease to expire
    await new Promise(resolve => setTimeout(resolve, 50));

    // Worker 2 reclaims the expired lease (fencingVersion = 2)
    const lock2 = await worldRepository.acquirePostMatchLock({
      careerId: saveId,
      fixtureId: 'STAGE3_6_3_FIX_11',
      lockTimeoutMs: 30000,
    });
    assert.strictEqual(lock2.status, 'RECLAIMED');
    const token2 = lock2.record.lockToken!;
    const version2 = lock2.record.fencingVersion;
    assert.strictEqual(version2, version1 + 1);
    assert.notStrictEqual(token2, token1);

    // Worker 1 attempts cleanup with its stale token1 & version1 — must throw StaleFencingTokenError
    await assert.rejects(
      () =>
        worldRepository.failPostMatchProcessing({
          careerId: saveId,
          fixtureId: 'STAGE3_6_3_FIX_11',
          lockToken: token1,
          fencingVersion: version1,
          error: 'StaleWorkerError',
        }),
      (err: unknown) => {
        assert.ok(err instanceof StaleFencingTokenError);
        return true;
      }
    );

    // Verify Worker 2's active lease is completely untouched
    const current = await worldRepository.loadPostMatchProcessing(saveId, 'STAGE3_6_3_FIX_11');
    assert.ok(current);
    assert.strictEqual(current!.status, 'ACQUIRED');
    assert.strictEqual(current!.lockToken, token2);
    assert.strictEqual(current!.fencingVersion, version2);
    assert.strictEqual(current!.lastError, null);
  });

  // ==========================================================================
  // SUBTEST 12: Concurrent processPostMatch() calls — exactly one processes, other gets conflict or alreadyCompleted
  // ==========================================================================
  await t.test('12. Concurrent processPostMatch() calls serialize via lease: exactly one commits, zero duplicate mutations', async () => {
    const saveId = `test_363_concurrent_${Date.now()}`;
    createdSaveIds.push(saveId);

    const world = createTestCareerWorld('11', '12', 'STAGE3_6_3_FIX_12', '2024-08-17T15:00:00.000Z', 'GB1', 9950);
    await CareerService.saveCareerWorld(saveId, world, createMockMetadata('Concurrent Manager', '11'));
    await ensureSquadRegistered(saveId, 'STAGE3_6_3_FIX_12');
    const prep = await MatchdayService.getPreparation(saveId, 'STAGE3_6_3_FIX_12');
    await MatchdayService.markPreparationReady(saveId, 'STAGE3_6_3_FIX_12', prep.version);
    await MatchSimulationService.simulateMatch(saveId, 'STAGE3_6_3_FIX_12');

    const { version: versionBefore } = await CareerService.loadCareerWorld(saveId);

    const settled = await Promise.allSettled([
      PostMatchProcessingService.processPostMatch(saveId, 'STAGE3_6_3_FIX_12', { lockTimeoutMs: 30000 }),
      PostMatchProcessingService.processPostMatch(saveId, 'STAGE3_6_3_FIX_12', { lockTimeoutMs: 30000 }),
    ]);

    const fulfilled = settled.filter((r): r is PromiseFulfilledResult<any> => r.status === 'fulfilled');
    const rejected = settled.filter((r): r is PromiseRejectedResult => r.status === 'rejected');

    // At least one must succeed; the other either gets ConcurrencyConflictError or ALREADY_COMPLETED
    assert.ok(fulfilled.length >= 1, 'At least one concurrent call must succeed');
    if (fulfilled.length === 2) {
      const alreadyCompletedCount = fulfilled.filter(r => r.value.alreadyCompleted === true).length;
      assert.strictEqual(alreadyCompletedCount, 1, 'If both fulfilled, exactly one must be alreadyCompleted');
    } else {
      assert.strictEqual(rejected.length, 1);
      assert.ok(
        rejected[0].reason instanceof ConcurrencyConflictError ||
          String(rejected[0].reason?.message).includes('ConcurrentProcessingConflict'),
        `Expected ConcurrencyConflictError, got: ${rejected[0].reason}`
      );
    }

    // World version must have incremented by exactly 1 (single authoritative commit)
    const { version: versionAfter } = await CareerService.loadCareerWorld(saveId);
    assert.strictEqual(versionAfter, versionBefore + 1, 'Concurrent calls must produce exactly one snapshot commit');
  });

  // ==========================================================================
  // SUBTEST 13: Snapshot CAS conflict during commit rolls back, cleans up lock, and allows retry
  // ==========================================================================
  await t.test('13. External world mutation during pipeline triggers CAS ConcurrencyConflictError, rolls back, and allows retry', async () => {
    const saveId = `test_363_cas_conflict_${Date.now()}`;
    createdSaveIds.push(saveId);

    const world = createTestCareerWorld('11', '12', 'STAGE3_6_3_FIX_13', '2024-08-17T15:00:00.000Z', 'GB1', 9960);
    await CareerService.saveCareerWorld(saveId, world, createMockMetadata('CAS-Conflict Manager', '11'));
    await ensureSquadRegistered(saveId, 'STAGE3_6_3_FIX_13');
    const prep = await MatchdayService.getPreparation(saveId, 'STAGE3_6_3_FIX_13');
    await MatchdayService.markPreparationReady(saveId, 'STAGE3_6_3_FIX_13', prep.version);
    await MatchSimulationService.simulateMatch(saveId, 'STAGE3_6_3_FIX_13');

    // Simulate an external save write occurring after loadCareerWorld() inside the lease but before commit
    await assert.rejects(
      () =>
        PostMatchProcessingService.processPostMatch(saveId, 'STAGE3_6_3_FIX_13', {
          lockTimeoutMs: 30000,
          customSteps: [
            async () => {
              const { world: extWorld, metadata: extMeta } = await CareerService.loadCareerWorld(saveId);
              await CareerService.saveCareerWorld(saveId, extWorld, extMeta);
            },
          ],
        }),
      (err: unknown) => {
        assert.ok(
          err instanceof ConcurrencyConflictError || String((err as Error)?.message).includes('ConcurrencyConflict'),
          `Expected ConcurrencyConflictError, got: ${(err as Error)?.message}`
        );
        return true;
      }
    );

    // Transaction rolled back and cleanup marked FAILED with cleared lock
    const failedRec = await worldRepository.loadPostMatchProcessing(saveId, 'STAGE3_6_3_FIX_13');
    assert.ok(failedRec);
    assert.strictEqual(failedRec!.status, 'FAILED');
    assert.strictEqual(failedRec!.lockToken, null);

    // Immediate retry loads the new authoritative snapshot version and succeeds
    const retryRes = await PostMatchProcessingService.processPostMatch(saveId, 'STAGE3_6_3_FIX_13', { lockTimeoutMs: 30000 });
    assert.strictEqual(retryRes.record.status, 'COMPLETED');
    assert.strictEqual(retryRes.record.attemptCount, 2);
    assert.strictEqual(retryRes.record.fencingVersion, 2);
  });

  // ==========================================================================
  // SUBTEST 14: Stale worker commit rejected after lease expiry and worker 2 reacquisition
  // ==========================================================================
  await t.test('14. Stale worker commit is rejected with StaleFencingTokenError after Worker 2 reclaims and completes', async () => {
    const saveId = `test_363_stale_commit_${Date.now()}`;
    createdSaveIds.push(saveId);

    const world = createTestCareerWorld('11', '12', 'STAGE3_6_3_FIX_14', '2024-08-17T15:00:00.000Z', 'GB1', 9970);
    await CareerService.saveCareerWorld(saveId, world, createMockMetadata('Stale-Commit Manager', '11'));
    await ensureSquadRegistered(saveId, 'STAGE3_6_3_FIX_14');
    const prep = await MatchdayService.getPreparation(saveId, 'STAGE3_6_3_FIX_14');
    await MatchdayService.markPreparationReady(saveId, 'STAGE3_6_3_FIX_14', prep.version);
    await MatchSimulationService.simulateMatch(saveId, 'STAGE3_6_3_FIX_14');

    let worker2Result: any = null;

    // Worker 1 acquires with 150ms lease (enough to load world & enter PROCESSING),
    // then pauses 250ms inside pipeline while lease expires and Worker 2 reclaims & completes
    await assert.rejects(
      () =>
        PostMatchProcessingService.processPostMatch(saveId, 'STAGE3_6_3_FIX_14', {
          lockTimeoutMs: 150,
          customSteps: [
            async () => {
              await new Promise(resolve => setTimeout(resolve, 250));
              worker2Result = await PostMatchProcessingService.processPostMatch(saveId, 'STAGE3_6_3_FIX_14', {
                lockTimeoutMs: 30000,
              });
            },
          ],
        }),
      (err: unknown) => {
        assert.ok(
          err instanceof StaleFencingTokenError || err instanceof ConcurrencyConflictError,
          `Expected StaleFencingTokenError or ConcurrencyConflictError for stale Worker 1, got: ${(err as Error)?.constructor?.name}`
        );
        return true;
      }
    );

    assert.ok(worker2Result, 'Worker 2 must have completed');
    assert.strictEqual(worker2Result.record.status, 'COMPLETED');
    assert.strictEqual(worker2Result.reclaimed, true, 'Worker 2 must have reclaimed the expired lease');

    // Final DB state must remain Worker 2's COMPLETED record
    const finalRec = await worldRepository.loadPostMatchProcessing(saveId, 'STAGE3_6_3_FIX_14');
    assert.ok(finalRec);
    assert.strictEqual(finalRec!.status, 'COMPLETED');
    assert.strictEqual(finalRec!.fencingVersion, worker2Result.record.fencingVersion);
  });
});
