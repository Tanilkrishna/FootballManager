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
  StaleFencingTokenError,
  ConcurrencyConflictError,
} from '@fbm/db';
import { prepareTestDatabase } from '@fbm/db/testing';
import { worldRepository } from '../src/server/db/client.ts';
import { CareerService } from '../src/server/services/career.service.ts';
import { MatchdayService } from '../src/server/services/matchday.service.ts';
import { MatchSimulationService } from '../src/server/services/match-simulation.service.ts';
import { PostMatchProcessingService } from '../src/server/services/post-match-processing.service.ts';
import {
  FootballWorld,
  AIManager,
  ManagerProfileFactory,
} from '@fbm/engine';
import type { SimPlayer, SimClub, SimCompetition, Fixture } from '@fbm/engine';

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

function createMockPlayer(
  id: string,
  clubId: string,
  name: string,
  pos: any,
  ovr: number = 78
): SimPlayer {
  return {
    id,
    clubId,
    name,
    dateOfBirth: '1998-05-15',
    age: 26,
    primaryPosition: pos,
    overallRating: ovr,
    potentialRating: ovr + 5,
    condition: 100,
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
      naturalFitness: ovr,
      pace: ovr,
      stamina: ovr,
      strength: ovr,
      gkDiving: 10,
      gkHandling: 10,
      gkKicking: 10,
      gkPositioning: 10,
      gkReflexes: 10,
      gkOneOnOnes: 10,
      injuryProneness: 10,
      consistency: 80,
      bigMatchTemperament: 75,
      controversy: 20,
      ambition: 80,
      loyalty: 80,
    },
  };
}

function buildMockSquad(clubId: string, prefix: string): SimPlayer[] {
  const positions: Array<{ pos: string; count: number }> = [
    { pos: 'GK', count: 2 },
    { pos: 'CB', count: 4 },
    { pos: 'LB', count: 2 },
    { pos: 'RB', count: 2 },
    { pos: 'CM', count: 4 },
    { pos: 'LW', count: 2 },
    { pos: 'RW', count: 2 },
    { pos: 'ST', count: 2 },
  ];

  const squad: SimPlayer[] = [];
  let idx = 1;
  for (const { pos, count } of positions) {
    for (let c = 0; c < count; c++) {
      squad.push(createMockPlayer(`${prefix}_${idx}`, clubId, `${prefix} Player ${idx}`, pos, 78));
      idx++;
    }
  }
  return squad;
}

function createTestCareerWorld(
  humanClubId: string = '11',
  aiClubId: string = '12',
  fixtureId: string = 'STAGE2_FIX_01',
  seed: number = 4242
): FootballWorld {
  const competition: SimCompetition = {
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

  const humanClub: SimClub = {
    id: humanClubId,
    name: 'Arsenal FC',
    shortName: 'ARS',
    competitionId: 'GB1',
    reputation: 85,
    primaryColor: '#EF0107',
    secondaryColor: '#063672',
    balanceEur: 100_000_000,
    transferBudgetEur: 50_000_000,
    weeklyWageBudgetEur: 2_000_000,
  };

  const aiClub: SimClub = {
    id: aiClubId,
    name: 'Chelsea FC',
    shortName: 'CHE',
    competitionId: 'GB1',
    reputation: 83,
    primaryColor: '#034694',
    secondaryColor: '#FFFFFF',
    balanceEur: 80_000_000,
    transferBudgetEur: 40_000_000,
    weeklyWageBudgetEur: 1_800_000,
  };

  const humanPlayers = buildMockSquad(humanClubId, 'ARS');
  const aiPlayers = buildMockSquad(aiClubId, 'CHE');

  const fixture: Fixture = {
    id: fixtureId,
    competitionId: 'GB1',
    season: '2024/2025',
    round: 1,
    homeClubId: humanClubId,
    awayClubId: aiClubId,
    scheduledDate: '2024-08-17T15:00:00.000Z',
    status: 'SCHEDULED',
    homeScore: null,
    awayScore: null,
    isVerified: true,
  };

  const world = new FootballWorld(
    [competition],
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
  const fixture = world.fixtures.find(f => f.id === fixtureId)!;
  const squadPlayers = world.players.filter(p => p.clubId === prep.clubId);
  for (const p of squadPlayers) {
    if (!p.dateOfBirth || p.dateOfBirth === 'UNKNOWN') {
      p.dateOfBirth = '1997-01-01';
    }
  }
  const reg = world.transferMarket.registrations.autoRegisterSquad(
    fixture.competitionId,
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

async function prepareAndSimulateFixture(saveId: string, fixtureId: string) {
  await ensureSquadRegistered(saveId, fixtureId);
  const prep = await MatchdayService.getPreparation(saveId, fixtureId);
  await MatchdayService.markPreparationReady(saveId, fixtureId, prep.version);
  return await MatchSimulationService.simulateMatch(saveId, fixtureId);
}

test('STAGE 2 — Post-Match Processing Foundation & Fencing Tokens Suite', async (t) => {
  prepareTestDatabase();
  const createdSaveIds: string[] = [];

  const initialDiagnostics = getCoreDbDiagnostics();
  assert.strictEqual(initialDiagnostics.hash, BASELINE_CORE_HASH, 'Initial core DB hash must match baseline');
  assert.strictEqual(initialDiagnostics.saveCount, BASELINE_SAVE_COUNT, 'Initial core DB save count must be 219');
  assert.strictEqual(initialDiagnostics.integrity, 'ok', 'Initial core DB PRAGMA integrity_check must be ok');
  assert.strictEqual(initialDiagnostics.fkViolations, 0, 'Initial core DB foreign keys must have 0 violations');

  t.after(async () => {
    // Teardown test saves and clean processing records
    for (const sid of createdSaveIds) {
      await worldRepository.deletePostMatchProcessing(sid).catch(() => {});
      await worldRepository.deleteMatchSimulations(sid).catch(() => {});
      await worldRepository.deleteMatchPreparations(sid).catch(() => {});
      await worldRepository.deleteSaveGame(sid).catch(() => {});
    }

    const finalDiagnostics = getCoreDbDiagnostics();
    assert.strictEqual(finalDiagnostics.hash, BASELINE_CORE_HASH, 'Final core DB hash must match baseline');
    assert.strictEqual(finalDiagnostics.saveCount, BASELINE_SAVE_COUNT, 'Final core DB save count must be 219');
    assert.strictEqual(finalDiagnostics.integrity, 'ok', 'Final core DB integrity must be ok');
    assert.strictEqual(finalDiagnostics.fkViolations, 0, 'Final core DB foreign keys must have 0 violations');
  });

  // =========================================================================
  // SUBTEST 1: Pre-requisite validation (fixture must be COMPLETED)
  // =========================================================================
  await t.test('1. Validation: Rejects uncompleted fixtures and missing simulations', async () => {
    const saveId = `test_stage2_val_${Date.now()}`;
    createdSaveIds.push(saveId);

    const world = createTestCareerWorld('11', '12', 'VAL_FIX_1');
    await CareerService.saveCareerWorld(saveId, world, createMockMetadata('Validation Manager', '11'));

    // 1a. Attempt to process post-match on SCHEDULED fixture (without simulation -> pre-lock MatchSimulationNotCompleted)
    await assert.rejects(
      async () => {
        await PostMatchProcessingService.processPostMatch(saveId, 'VAL_FIX_1');
      },
      /MatchSimulationNotCompleted/,
      'Must reject post-match processing when no completed simulation exists'
    );

    // 1b. Attempt to process non-existent fixture (without simulation -> pre-lock MatchSimulationNotCompleted)
    await assert.rejects(
      async () => {
        await PostMatchProcessingService.processPostMatch(saveId, 'NON_EXISTENT_FIXTURE');
      },
      /MatchSimulationNotCompleted/,
      'Must reject non-existent fixture when no completed simulation exists'
    );
  });

  // =========================================================================
  // SUBTEST 2: Initial Processing Execution & Fencing State
  // =========================================================================
  await t.test('2. Initial Processing: Acquires lock, executes pipeline, and commits with fencing version 1', async () => {
    const saveId = `test_stage2_init_${Date.now()}`;
    createdSaveIds.push(saveId);

    const world = createTestCareerWorld('11', '12', 'INIT_FIX_1');
    await CareerService.saveCareerWorld(saveId, world, createMockMetadata('Init Manager', '11'));

    // Simulate match first so fixture becomes COMPLETED
    await prepareAndSimulateFixture(saveId, 'INIT_FIX_1');

    // Execute post-match processing
    const result = await PostMatchProcessingService.processPostMatch(saveId, 'INIT_FIX_1');

    assert.strictEqual(result.alreadyCompleted, false, 'Initial run must not be marked already completed');
    assert.strictEqual(result.reclaimed, false, 'Initial run was not reclaimed');
    assert.strictEqual(result.record.status, 'COMPLETED', 'Processing status must be COMPLETED');
    assert.strictEqual(result.record.fencingVersion, 1, 'Initial fencing version must be 1');
    assert.strictEqual(result.record.attemptCount, 1, 'Initial attempt count must be 1');
    assert.strictEqual(result.record.lockToken, null, 'Lock token must be cleared on completion');
    assert.ok(result.record.completedAt, 'completedAt must be populated');

    // Verify DB direct read
    const persisted = await worldRepository.loadPostMatchProcessing(saveId, 'INIT_FIX_1');
    assert.ok(persisted, 'Persisted record must exist');
    assert.strictEqual(persisted.status, 'COMPLETED');
    assert.strictEqual(persisted.fencingVersion, 1);
  });

  // =========================================================================
  // SUBTEST 3: Strict Idempotency
  // =========================================================================
  await t.test('3. Strict Idempotency: Repeated processing returns existing record without side effects', async () => {
    const saveId = `test_stage2_idemp_${Date.now()}`;
    createdSaveIds.push(saveId);

    const world = createTestCareerWorld('11', '12', 'IDEMP_FIX_1');
    await CareerService.saveCareerWorld(saveId, world, createMockMetadata('Idempotent Manager', '11'));

    await prepareAndSimulateFixture(saveId, 'IDEMP_FIX_1');

    // Run 1
    const run1 = await PostMatchProcessingService.processPostMatch(saveId, 'IDEMP_FIX_1');
    assert.strictEqual(run1.alreadyCompleted, false);

    // Run 2 (Repeated request)
    const run2 = await PostMatchProcessingService.processPostMatch(saveId, 'IDEMP_FIX_1');
    assert.strictEqual(run2.alreadyCompleted, true, 'Second call must return alreadyCompleted: true');
    assert.strictEqual(run2.record.id, run1.record.id, 'Record ID must match');
    assert.strictEqual(run2.record.fencingVersion, 1, 'Fencing version must remain 1');
    assert.strictEqual(run2.record.attemptCount, 1, 'Attempt count must remain 1');

    // Run 3 (Third request)
    const run3 = await PostMatchProcessingService.processPostMatch(saveId, 'IDEMP_FIX_1');
    assert.strictEqual(run3.alreadyCompleted, true);
    assert.strictEqual(run3.record.fencingVersion, 1);
  });

  // =========================================================================
  // SUBTEST 4: Concurrent Lock Acquisition & Mutual Exclusion
  // =========================================================================
  await t.test('4. Concurrent Locks: Active lease blocks concurrent worker with ConcurrencyConflictError', async () => {
    const saveId = `test_stage2_conc_${Date.now()}`;
    createdSaveIds.push(saveId);

    const world = createTestCareerWorld('11', '12', 'CONC_FIX_1');
    await CareerService.saveCareerWorld(saveId, world, createMockMetadata('Concurrency Manager', '11'));

    await prepareAndSimulateFixture(saveId, 'CONC_FIX_1');

    // Worker 1 acquires lock with 30s timeout
    const worker1Lock = await worldRepository.acquirePostMatchLock({
      careerId: saveId,
      fixtureId: 'CONC_FIX_1',
      lockTimeoutMs: 30000,
    });
    assert.strictEqual(worker1Lock.status, 'ACQUIRED');
    assert.ok(worker1Lock.record.lockToken);

    // Worker 2 attempts to acquire lock on same fixture
    const worker2Lock = await worldRepository.acquirePostMatchLock({
      careerId: saveId,
      fixtureId: 'CONC_FIX_1',
      lockTimeoutMs: 30000,
    });
    assert.strictEqual(worker2Lock.status, 'CONCURRENT_IN_PROGRESS', 'Worker 2 must receive CONCURRENT_IN_PROGRESS');

    // Service-level call must throw ConcurrencyConflictError
    await assert.rejects(
      async () => {
        await PostMatchProcessingService.processPostMatch(saveId, 'CONC_FIX_1');
      },
      (err: any) => {
        assert.ok(err instanceof ConcurrencyConflictError);
        assert.ok(err.message.includes('ConcurrentProcessingConflict'));
        return true;
      }
    );

    // Release worker 1 lock safely
    await worldRepository.releasePostMatchLock({
      careerId: saveId,
      fixtureId: 'CONC_FIX_1',
      lockToken: worker1Lock.record.lockToken!,
      fencingVersion: worker1Lock.record.fencingVersion,
    });
  });

  // =========================================================================
  // SUBTEST 5: Expired Lease Reclamation & Fencing Version Monotonicity
  // =========================================================================
  await t.test('5. Lease Reclamation: Expired lease is safely reclaimed with incremented fencing version', async () => {
    const saveId = `test_stage2_reclaim_${Date.now()}`;
    createdSaveIds.push(saveId);

    const world = createTestCareerWorld('11', '12', 'RECLAIM_FIX_1');
    await CareerService.saveCareerWorld(saveId, world, createMockMetadata('Reclaim Manager', '11'));

    await prepareAndSimulateFixture(saveId, 'RECLAIM_FIX_1');

    // Worker A acquires lock with 30s lease
    const workerALock = await worldRepository.acquirePostMatchLock({
      careerId: saveId,
      fixtureId: 'RECLAIM_FIX_1',
      lockTimeoutMs: 30000,
    });
    assert.strictEqual(workerALock.status, 'ACQUIRED');
    assert.strictEqual(workerALock.record.fencingVersion, 1);
    const tokenA = workerALock.record.lockToken!;

    // Deterministically expire lease via authoritative SQLite clock
    await worldRepository.client.$executeRawUnsafe(
      `UPDATE post_match_processing SET lease_expires_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-10 seconds') WHERE career_id = ? AND fixture_id = ?`,
      saveId,
      'RECLAIM_FIX_1'
    );

    // Worker B attempts acquisition after expiry -> must RECLAIM
    const workerBLock = await worldRepository.acquirePostMatchLock({
      careerId: saveId,
      fixtureId: 'RECLAIM_FIX_1',
      lockTimeoutMs: 30000,
    });
    assert.strictEqual(workerBLock.status, 'RECLAIMED', 'Must reclaim expired lease');
    assert.notStrictEqual(workerBLock.record.lockToken, tokenA, 'Worker B must receive a fresh lock token');
    assert.strictEqual(workerBLock.record.fencingVersion, 2, 'Fencing version must monotonically increment to 2');
    assert.strictEqual(workerBLock.record.attemptCount, 2, 'Attempt count must increment to 2');

    // Cleanup worker B lock
    await worldRepository.releasePostMatchLock({
      careerId: saveId,
      fixtureId: 'RECLAIM_FIX_1',
      lockToken: workerBLock.record.lockToken!,
      fencingVersion: workerBLock.record.fencingVersion,
    });
  });

  // =========================================================================
  // SUBTEST 6: CRITICAL ACCEPTANCE PROOF: Stale Worker Commit Rejection
  // =========================================================================
  await t.test('6. FENCING TOKEN PROOF: Stale worker CANNOT commit results after lease reclamation', async () => {
    const saveId = `test_stage2_stale_${Date.now()}`;
    createdSaveIds.push(saveId);

    const world = createTestCareerWorld('11', '12', 'STALE_FIX_1');
    await CareerService.saveCareerWorld(saveId, world, createMockMetadata('Stale Test Manager', '11'));

    await prepareAndSimulateFixture(saveId, 'STALE_FIX_1');

    // 1. Worker 1 acquires lock (Generation 1, token A, version 1)
    const worker1 = await worldRepository.acquirePostMatchLock({
      careerId: saveId,
      fixtureId: 'STALE_FIX_1',
      lockTimeoutMs: 30000,
    });
    const token1 = worker1.record.lockToken!;
    const version1 = worker1.record.fencingVersion;
    assert.strictEqual(version1, 1);

    await worldRepository.startPostMatchProcessing({
      careerId: saveId,
      fixtureId: 'STALE_FIX_1',
      lockToken: token1,
      fencingVersion: version1,
    });

    // 2. Deterministically expire Worker 1's lease via authoritative SQLite clock
    await worldRepository.client.$executeRawUnsafe(
      `UPDATE post_match_processing SET lease_expires_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-10 seconds') WHERE career_id = ? AND fixture_id = ?`,
      saveId,
      'STALE_FIX_1'
    );

    // 3. Worker 2 detects expired lease and reclaims (Generation 2, token B, version 2)
    const worker2 = await worldRepository.acquirePostMatchLock({
      careerId: saveId,
      fixtureId: 'STALE_FIX_1',
      lockTimeoutMs: 30000,
    });
    const token2 = worker2.record.lockToken!;
    const version2 = worker2.record.fencingVersion;
    assert.strictEqual(version2, 2);
    assert.notStrictEqual(token1, token2);

    // 4. Stale Worker 1 wakes up and attempts to commit using token1 and version1!
    let sideEffectCommitted = false;
    await assert.rejects(
      async () => {
        await worldRepository.commitPostMatchProcessing({
          careerId: saveId,
          fixtureId: 'STALE_FIX_1',
          lockToken: token1,
          fencingVersion: version1,
          payloadJson: JSON.stringify({ worker: 'StaleWorker1', rogueData: true }),
          onCommitInTransaction: async () => {
            // This side-effect must be rolled back!
            sideEffectCommitted = true;
          },
        });
      },
      (err: any) => {
        assert.ok(err instanceof StaleFencingTokenError, 'Must throw StaleFencingTokenError');
        assert.ok(err.message.includes('StaleFencingToken'), 'Error message must specify StaleFencingToken');
        return true;
      },
      'Stale Worker 1 MUST NOT be permitted to commit post-match changes'
    );

    // Verify side-effect in transaction did NOT persist
    const recordAfterStaleAttempt = await worldRepository.loadPostMatchProcessing(saveId, 'STALE_FIX_1');
    assert.strictEqual(recordAfterStaleAttempt?.status, 'ACQUIRED', 'Status must remain ACQUIRED by Worker 2');
    assert.strictEqual(recordAfterStaleAttempt?.fencingVersion, 2, 'Version must remain 2');
    assert.strictEqual(recordAfterStaleAttempt?.lockToken, token2, 'Owner must remain Worker 2');

    // 5. Worker 2 transitions to PROCESSING and commits with its valid token2 and version2 -> Succeeded!
    await worldRepository.startPostMatchProcessing({
      careerId: saveId,
      fixtureId: 'STALE_FIX_1',
      lockToken: token2,
      fencingVersion: version2,
    });

    const worker2Commit = await worldRepository.commitPostMatchProcessing({
      careerId: saveId,
      fixtureId: 'STALE_FIX_1',
      lockToken: token2,
      fencingVersion: version2,
      payloadJson: JSON.stringify({ worker: 'ValidWorker2', verified: true }),
    });

    assert.strictEqual(worker2Commit.status, 'COMPLETED');
    assert.strictEqual(worker2Commit.fencingVersion, 2);
    assert.strictEqual(worker2Commit.lockToken, null);

    const finalRecord = (await worldRepository.loadPostMatchProcessing(saveId, 'STALE_FIX_1'))!;
    assert.strictEqual(finalRecord.status, 'COMPLETED');
    const parsedPayload = JSON.parse(finalRecord.payloadJson);
    assert.strictEqual(parsedPayload.worker, 'ValidWorker2', 'Final committed data must belong to Worker 2');
    assert.strictEqual(parsedPayload.rogueData, undefined, 'Rogue data from Worker 1 must never be present');
  });

  // =========================================================================
  // SUBTEST 7: Stale Fencing Version Rejection (Mismatched Version)
  // =========================================================================
  await t.test('7. Fencing Version Enforcement: Mismatched version is strictly rejected', async () => {
    const saveId = `test_stage2_ver_${Date.now()}`;
    createdSaveIds.push(saveId);

    const world = createTestCareerWorld('11', '12', 'VER_FIX_1');
    await CareerService.saveCareerWorld(saveId, world, createMockMetadata('Version Test Manager', '11'));

    await prepareAndSimulateFixture(saveId, 'VER_FIX_1');

    const lock = await worldRepository.acquirePostMatchLock({
      careerId: saveId,
      fixtureId: 'VER_FIX_1',
    });

    // Attempt to commit with wrong fencing version (e.g. 999 instead of 1)
    await assert.rejects(
      async () => {
        await worldRepository.commitPostMatchProcessing({
          careerId: saveId,
          fixtureId: 'VER_FIX_1',
          lockToken: lock.record.lockToken!,
          fencingVersion: 999, // WRONG VERSION
        });
      },
      /StaleFencingToken/
    );

    // Release lock
    await worldRepository.releasePostMatchLock({
      careerId: saveId,
      fixtureId: 'VER_FIX_1',
      lockToken: lock.record.lockToken!,
      fencingVersion: lock.record.fencingVersion,
    });
  });

  // =========================================================================
  // SUBTEST 8: Pipeline Failure & Safe Recovery
  // =========================================================================
  await t.test('8. Failure Handling & Recovery: Pipeline failure marks FAILED and supports retry', async () => {
    const saveId = `test_stage2_fail_${Date.now()}`;
    createdSaveIds.push(saveId);

    const world = createTestCareerWorld('11', '12', 'FAIL_FIX_1');
    await CareerService.saveCareerWorld(saveId, world, createMockMetadata('Failure Manager', '11'));

    await prepareAndSimulateFixture(saveId, 'FAIL_FIX_1');

    // 1. Run with a custom step that throws
    const failingStep = async () => {
      throw new Error('Simulated pipeline step calculation error');
    };

    await assert.rejects(
      async () => {
        await PostMatchProcessingService.processPostMatch(saveId, 'FAIL_FIX_1', {
          customSteps: [failingStep],
        });
      },
      /Simulated pipeline step calculation error/
    );

    // Verify record state is FAILED and lock is released
    const failedRecord = (await worldRepository.loadPostMatchProcessing(saveId, 'FAIL_FIX_1'))!;
    assert.strictEqual(failedRecord.status, 'FAILED', 'Status must be FAILED');
    assert.strictEqual(failedRecord.lockToken, null, 'Lock token must be released');
    assert.ok(failedRecord.lastError?.includes('Simulated pipeline step calculation error'));
    assert.strictEqual(failedRecord.attemptCount, 1);

    // 2. Retry the processing without the failing step -> must recover and succeed!
    const recovered = await PostMatchProcessingService.processPostMatch(saveId, 'FAIL_FIX_1');
    assert.strictEqual(recovered.alreadyCompleted, false);
    assert.strictEqual(recovered.record.status, 'COMPLETED', 'Recovered status must be COMPLETED');
    assert.strictEqual(recovered.record.attemptCount, 2, 'Attempt count must increment to 2');
    assert.strictEqual(recovered.record.fencingVersion, 2, 'Fencing version must increment to 2');
    assert.strictEqual(recovered.record.lastError, null, 'lastError must be cleared on success');
  });

  // =========================================================================
  // SUBTEST 9: Career and Fixture Isolation
  // =========================================================================
  await t.test('9. Isolation: Different fixtures and careers maintain independent processing states', async () => {
    const saveId1 = `test_stage2_iso1_${Date.now()}`;
    const saveId2 = `test_stage2_iso2_${Date.now()}`;
    createdSaveIds.push(saveId1, saveId2);

    const world1 = createTestCareerWorld('11', '12', 'ISO_FIX_A');
    const world2 = createTestCareerWorld('11', '12', 'ISO_FIX_A'); // Same fixture ID in different career

    await CareerService.saveCareerWorld(saveId1, world1, createMockMetadata('Iso Manager 1', '11'));
    await CareerService.saveCareerWorld(saveId2, world2, createMockMetadata('Iso Manager 2', '11'));

    await prepareAndSimulateFixture(saveId1, 'ISO_FIX_A');
    await prepareAndSimulateFixture(saveId2, 'ISO_FIX_A');

    // Process save 1
    const res1 = await PostMatchProcessingService.processPostMatch(saveId1, 'ISO_FIX_A');
    assert.strictEqual(res1.record.status, 'COMPLETED');

    // Check save 2: must still be unprocessed (null)
    const res2Before = await worldRepository.loadPostMatchProcessing(saveId2, 'ISO_FIX_A');
    assert.strictEqual(res2Before, null, 'Save 2 must not be affected by Save 1 processing');

    // Process save 2
    const res2 = await PostMatchProcessingService.processPostMatch(saveId2, 'ISO_FIX_A');
    assert.strictEqual(res2.record.status, 'COMPLETED');
    assert.notStrictEqual(res1.record.id, res2.record.id, 'Records must have distinct primary keys');
  });

  // =========================================================================
  // SUBTEST 10: Service Layer Inspection & Status Query Contract
  // =========================================================================
  await t.test('10. Status Inspection: getProcessingStatus correctly tracks state lifecycle', async () => {
    const saveId = `test_stage2_api_${Date.now()}`;
    createdSaveIds.push(saveId);

    const world = createTestCareerWorld('11', '12', 'STATUS_FIX_1');
    await CareerService.saveCareerWorld(saveId, world, createMockMetadata('Status Manager', '11'));

    // 10a. Unprocessed fixture status is null
    const statusBefore = await PostMatchProcessingService.getProcessingStatus(saveId, 'STATUS_FIX_1');
    assert.strictEqual(statusBefore, null, 'Unprocessed fixture must return null');

    // Simulate fixture
    await prepareAndSimulateFixture(saveId, 'STATUS_FIX_1');

    // 10b. Process post-match
    const execResult = await PostMatchProcessingService.processPostMatch(saveId, 'STATUS_FIX_1');
    assert.strictEqual(execResult.record.status, 'COMPLETED');

    // 10c. Status inspection returns completed record
    const statusAfter = await PostMatchProcessingService.getProcessingStatus(saveId, 'STATUS_FIX_1');
    assert.ok(statusAfter, 'Completed record must exist');
    assert.strictEqual(statusAfter.status, 'COMPLETED');
    assert.strictEqual(statusAfter.fencingVersion, 1);
    assert.strictEqual(statusAfter.attemptCount, 1);
    assert.ok(statusAfter.completedAt);
  });

  // =========================================================================
  // SUBTEST 11: Stage 2.2 (Requirement 1) — Expired Lease Rejected by Commit
  // =========================================================================
  await t.test('11. Stage 2.2 (Req 1): Expired lease is rejected by commit (without replacement and after reclamation)', async () => {
    const saveId = `test_stage2_exp_comm_${Date.now()}`;
    createdSaveIds.push(saveId);

    const world = createTestCareerWorld('11', '12', 'EXP_COMM_FIX_1');
    await CareerService.saveCareerWorld(saveId, world, createMockMetadata('Expired Commit Manager', '11'));
    await prepareAndSimulateFixture(saveId, 'EXP_COMM_FIX_1');

    // Case 1a: Expired owner rejected without replacement worker
    const lockA = await worldRepository.acquirePostMatchLock({
      careerId: saveId,
      fixtureId: 'EXP_COMM_FIX_1',
      lockTimeoutMs: 30000,
    });
    assert.strictEqual(lockA.status, 'ACQUIRED');
    const tokenA = lockA.record.lockToken!;
    const versionA = lockA.record.fencingVersion;

    await worldRepository.startPostMatchProcessing({
      careerId: saveId,
      fixtureId: 'EXP_COMM_FIX_1',
      lockToken: tokenA,
      fencingVersion: versionA,
    });

    // Deterministically expire lease via authoritative SQLite clock
    await worldRepository.client.$executeRawUnsafe(
      `UPDATE post_match_processing SET lease_expires_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-10 seconds') WHERE career_id = ? AND fixture_id = ?`,
      saveId,
      'EXP_COMM_FIX_1'
    );

    // Commit by expired owner must throw StaleFencingTokenError
    await assert.rejects(
      async () => {
        await worldRepository.commitPostMatchProcessing({
          careerId: saveId,
          fixtureId: 'EXP_COMM_FIX_1',
          lockToken: tokenA,
          fencingVersion: versionA,
          payloadJson: JSON.stringify({ summary: 'expired attempt' }),
        });
      },
      /StaleFencingToken/
    );

    // Record status remains PROCESSING and completedAt is null
    const dbRecord = (await worldRepository.loadPostMatchProcessing(saveId, 'EXP_COMM_FIX_1'))!;
    assert.strictEqual(dbRecord.status, 'PROCESSING');
    assert.strictEqual(dbRecord.completedAt, null);

    // Case 1b: Worker B reclaims and Worker A commit is rejected
    const lockB = await worldRepository.acquirePostMatchLock({
      careerId: saveId,
      fixtureId: 'EXP_COMM_FIX_1',
      lockTimeoutMs: 30000,
    });
    assert.strictEqual(lockB.status, 'RECLAIMED');
    const tokenB = lockB.record.lockToken!;
    const versionB = lockB.record.fencingVersion;

    await assert.rejects(
      async () => {
        await worldRepository.commitPostMatchProcessing({
          careerId: saveId,
          fixtureId: 'EXP_COMM_FIX_1',
          lockToken: tokenA,
          fencingVersion: versionA,
        });
      },
      /StaleFencingToken/
    );

    // Worker B commits cleanly
    await worldRepository.startPostMatchProcessing({
      careerId: saveId,
      fixtureId: 'EXP_COMM_FIX_1',
      lockToken: tokenB,
      fencingVersion: versionB,
    });
    const commitB = await worldRepository.commitPostMatchProcessing({
      careerId: saveId,
      fixtureId: 'EXP_COMM_FIX_1',
      lockToken: tokenB,
      fencingVersion: versionB,
    });
    assert.strictEqual(commitB.status, 'COMPLETED');
  });

  // =========================================================================
  // SUBTEST 12: Stage 2.2 (Requirement 2) — Expired Lease Rejected by Renewal
  // =========================================================================
  await t.test('12. Stage 2.2 (Req 2): Expired lease is rejected by renewal (without replacement and after reclamation)', async () => {
    const saveId = `test_stage2_renew_exp_${Date.now()}`;
    createdSaveIds.push(saveId);

    const world = createTestCareerWorld('11', '12', 'RENEW_EXP_FIX_1');
    await CareerService.saveCareerWorld(saveId, world, createMockMetadata('Renew Expired Manager', '11'));
    await prepareAndSimulateFixture(saveId, 'RENEW_EXP_FIX_1');

    // Case 2a: Expired owner rejected without replacement worker
    const lockA = await worldRepository.acquirePostMatchLock({
      careerId: saveId,
      fixtureId: 'RENEW_EXP_FIX_1',
      lockTimeoutMs: 30000,
    });
    const tokenA = lockA.record.lockToken!;
    const versionA = lockA.record.fencingVersion;

    await worldRepository.startPostMatchProcessing({
      careerId: saveId,
      fixtureId: 'RENEW_EXP_FIX_1',
      lockToken: tokenA,
      fencingVersion: versionA,
    });

    // Deterministically expire lease
    await worldRepository.client.$executeRawUnsafe(
      `UPDATE post_match_processing SET lease_expires_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-10 seconds') WHERE career_id = ? AND fixture_id = ?`,
      saveId,
      'RENEW_EXP_FIX_1'
    );

    await assert.rejects(
      async () => {
        await worldRepository.renewPostMatchLease({
          careerId: saveId,
          fixtureId: 'RENEW_EXP_FIX_1',
          lockToken: tokenA,
          fencingVersion: versionA,
          extendMs: 30000,
        });
      },
      /StaleFencingToken/
    );

    // Case 2b: Worker B reclaims and Worker A renewal is rejected
    const lockB = await worldRepository.acquirePostMatchLock({
      careerId: saveId,
      fixtureId: 'RENEW_EXP_FIX_1',
      lockTimeoutMs: 30000,
    });
    assert.strictEqual(lockB.status, 'RECLAIMED');

    await assert.rejects(
      async () => {
        await worldRepository.renewPostMatchLease({
          careerId: saveId,
          fixtureId: 'RENEW_EXP_FIX_1',
          lockToken: tokenA,
          fencingVersion: versionA,
          extendMs: 30000,
        });
      },
      /StaleFencingToken/
    );

    // Worker B lock is intact
    const cur = (await worldRepository.loadPostMatchProcessing(saveId, 'RENEW_EXP_FIX_1'))!;
    assert.strictEqual(cur.lockToken, lockB.record.lockToken);
  });

  // =========================================================================
  // SUBTEST 13: Stage 2.2 (Requirement 3) — Expired Lease Rejected by Failure Recording
  // =========================================================================
  await t.test('13. Stage 2.2 (Req 3): Expired lease is rejected by failure recording (without replacement and after reclamation)', async () => {
    const saveId = `test_stage2_fail_exp_${Date.now()}`;
    createdSaveIds.push(saveId);

    const world = createTestCareerWorld('11', '12', 'FAIL_EXP_FIX_1');
    await CareerService.saveCareerWorld(saveId, world, createMockMetadata('Fail Expired Manager', '11'));
    await prepareAndSimulateFixture(saveId, 'FAIL_EXP_FIX_1');

    // Case 3a: Expired owner rejected without replacement worker
    const lockA = await worldRepository.acquirePostMatchLock({
      careerId: saveId,
      fixtureId: 'FAIL_EXP_FIX_1',
      lockTimeoutMs: 30000,
    });
    const tokenA = lockA.record.lockToken!;
    const versionA = lockA.record.fencingVersion;

    await worldRepository.startPostMatchProcessing({
      careerId: saveId,
      fixtureId: 'FAIL_EXP_FIX_1',
      lockToken: tokenA,
      fencingVersion: versionA,
    });

    // Deterministically expire lease
    await worldRepository.client.$executeRawUnsafe(
      `UPDATE post_match_processing SET lease_expires_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-10 seconds') WHERE career_id = ? AND fixture_id = ?`,
      saveId,
      'FAIL_EXP_FIX_1'
    );

    // Late failure attempt by expired owner must throw StaleFencingTokenError
    await assert.rejects(
      async () => {
        await worldRepository.failPostMatchProcessing({
          careerId: saveId,
          fixtureId: 'FAIL_EXP_FIX_1',
          lockToken: tokenA,
          fencingVersion: versionA,
          error: 'Late failure after expiration',
        });
      },
      /StaleFencingToken/
    );

    // Status remains PROCESSING, not FAILED, and last_error is null
    const recAfterExp = (await worldRepository.loadPostMatchProcessing(saveId, 'FAIL_EXP_FIX_1'))!;
    assert.strictEqual(recAfterExp.status, 'PROCESSING');
    assert.strictEqual(recAfterExp.lastError, null);

    // Case 3b: Worker B reclaims and Worker A failure attempt is rejected
    const lockB = await worldRepository.acquirePostMatchLock({
      careerId: saveId,
      fixtureId: 'FAIL_EXP_FIX_1',
      lockTimeoutMs: 30000,
    });
    assert.strictEqual(lockB.status, 'RECLAIMED');

    await assert.rejects(
      async () => {
        await worldRepository.failPostMatchProcessing({
          careerId: saveId,
          fixtureId: 'FAIL_EXP_FIX_1',
          lockToken: tokenA,
          fencingVersion: versionA,
          error: 'Stale failure attempt',
        });
      },
      /StaleFencingToken/
    );

    const recB = (await worldRepository.loadPostMatchProcessing(saveId, 'FAIL_EXP_FIX_1'))!;
    assert.strictEqual(recB.status, 'ACQUIRED');
    assert.strictEqual(recB.lockToken, lockB.record.lockToken);
    assert.strictEqual(recB.lastError, null);
  });

  // =========================================================================
  // SUBTEST 14: Stage 2.2 (Requirement 4) — Expired Lease Rejected by Lock Release
  // =========================================================================
  await t.test('14. Stage 2.2 (Req 4): Expired lease is rejected by lock release (without replacement and after reclamation)', async () => {
    const saveId = `test_stage2_rel_exp_${Date.now()}`;
    createdSaveIds.push(saveId);

    const world = createTestCareerWorld('11', '12', 'REL_EXP_FIX_1');
    await CareerService.saveCareerWorld(saveId, world, createMockMetadata('Release Expired Manager', '11'));
    await prepareAndSimulateFixture(saveId, 'REL_EXP_FIX_1');

    // Case 4a: Expired owner rejected without replacement worker
    const lockA = await worldRepository.acquirePostMatchLock({
      careerId: saveId,
      fixtureId: 'REL_EXP_FIX_1',
      lockTimeoutMs: 30000,
    });
    const tokenA = lockA.record.lockToken!;
    const versionA = lockA.record.fencingVersion;

    await worldRepository.startPostMatchProcessing({
      careerId: saveId,
      fixtureId: 'REL_EXP_FIX_1',
      lockToken: tokenA,
      fencingVersion: versionA,
    });

    // Deterministically expire lease
    await worldRepository.client.$executeRawUnsafe(
      `UPDATE post_match_processing SET lease_expires_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-10 seconds') WHERE career_id = ? AND fixture_id = ?`,
      saveId,
      'REL_EXP_FIX_1'
    );

    // Release by expired owner must throw StaleFencingTokenError
    await assert.rejects(
      async () => {
        await worldRepository.releasePostMatchLock({
          careerId: saveId,
          fixtureId: 'REL_EXP_FIX_1',
          lockToken: tokenA,
          fencingVersion: versionA,
        });
      },
      /StaleFencingToken/
    );

    // Status remains PROCESSING, not PENDING
    const recAfter = (await worldRepository.loadPostMatchProcessing(saveId, 'REL_EXP_FIX_1'))!;
    assert.strictEqual(recAfter.status, 'PROCESSING');

    // Case 4b: Worker B reclaims and Worker A release is rejected
    const lockB = await worldRepository.acquirePostMatchLock({
      careerId: saveId,
      fixtureId: 'REL_EXP_FIX_1',
      lockTimeoutMs: 30000,
    });
    assert.strictEqual(lockB.status, 'RECLAIMED');

    await assert.rejects(
      async () => {
        await worldRepository.releasePostMatchLock({
          careerId: saveId,
          fixtureId: 'REL_EXP_FIX_1',
          lockToken: tokenA,
          fencingVersion: versionA,
        });
      },
      /StaleFencingToken/
    );

    const recB = (await worldRepository.loadPostMatchProcessing(saveId, 'REL_EXP_FIX_1'))!;
    assert.strictEqual(recB.status, 'ACQUIRED');
    assert.strictEqual(recB.lockToken, lockB.record.lockToken);
  });

  // =========================================================================
  // SUBTEST 15: Stage 2.2 (Requirement 5) — Active Lease Accepted by All Operations
  // =========================================================================
  await t.test('15. Stage 2.2 (Req 5): Active lease is accepted by all appropriate operations (start, renew, fail, release, commit)', async () => {
    const saveId = `test_stage2_active_ops_${Date.now()}`;
    createdSaveIds.push(saveId);

    const world = createTestCareerWorld('11', '12', 'ACT_OPS_FIX_1');
    await CareerService.saveCareerWorld(saveId, world, createMockMetadata('Active Ops Manager', '11'));
    await prepareAndSimulateFixture(saveId, 'ACT_OPS_FIX_1');

    // 5a. Start processing succeeds on active lease
    const lock1 = await worldRepository.acquirePostMatchLock({
      careerId: saveId,
      fixtureId: 'ACT_OPS_FIX_1',
      lockTimeoutMs: 30000,
    });
    await worldRepository.startPostMatchProcessing({
      careerId: saveId,
      fixtureId: 'ACT_OPS_FIX_1',
      lockToken: lock1.record.lockToken!,
      fencingVersion: lock1.record.fencingVersion,
    });
    const afterStart = (await worldRepository.loadPostMatchProcessing(saveId, 'ACT_OPS_FIX_1'))!;
    assert.strictEqual(afterStart.status, 'PROCESSING');

    // 5b. Lease renewal succeeds on active lease
    const renewed = await worldRepository.renewPostMatchLease({
      careerId: saveId,
      fixtureId: 'ACT_OPS_FIX_1',
      lockToken: lock1.record.lockToken!,
      fencingVersion: lock1.record.fencingVersion,
      extendMs: 45000,
    });
    assert.strictEqual(renewed.status, 'PROCESSING');
    assert.strictEqual(renewed.fencingVersion, lock1.record.fencingVersion);

    // 5c. Fail succeeds on active lease
    await worldRepository.failPostMatchProcessing({
      careerId: saveId,
      fixtureId: 'ACT_OPS_FIX_1',
      lockToken: lock1.record.lockToken!,
      fencingVersion: lock1.record.fencingVersion,
      error: 'Legitimate failure during active lease',
    });
    const afterFail = (await worldRepository.loadPostMatchProcessing(saveId, 'ACT_OPS_FIX_1'))!;
    assert.strictEqual(afterFail.status, 'FAILED');
    assert.strictEqual(afterFail.lockToken, null);

    // 5d. Reacquire from FAILED, test releasePostMatchLock on active lease
    const lock2 = await worldRepository.acquirePostMatchLock({
      careerId: saveId,
      fixtureId: 'ACT_OPS_FIX_1',
      lockTimeoutMs: 30000,
    });
    assert.strictEqual(lock2.status, 'RECLAIMED');
    await worldRepository.releasePostMatchLock({
      careerId: saveId,
      fixtureId: 'ACT_OPS_FIX_1',
      lockToken: lock2.record.lockToken!,
      fencingVersion: lock2.record.fencingVersion,
    });
    const afterRelease = (await worldRepository.loadPostMatchProcessing(saveId, 'ACT_OPS_FIX_1'))!;
    assert.strictEqual(afterRelease.status, 'PENDING');
    assert.strictEqual(afterRelease.lockToken, null);

    // 5e. Reacquire from PENDING, transition, and commit succeeds on active lease
    const lock3 = await worldRepository.acquirePostMatchLock({
      careerId: saveId,
      fixtureId: 'ACT_OPS_FIX_1',
      lockTimeoutMs: 30000,
    });
    assert.strictEqual(lock3.status, 'RECLAIMED');
    await worldRepository.startPostMatchProcessing({
      careerId: saveId,
      fixtureId: 'ACT_OPS_FIX_1',
      lockToken: lock3.record.lockToken!,
      fencingVersion: lock3.record.fencingVersion,
    });
    const committed = await worldRepository.commitPostMatchProcessing({
      careerId: saveId,
      fixtureId: 'ACT_OPS_FIX_1',
      lockToken: lock3.record.lockToken!,
      fencingVersion: lock3.record.fencingVersion,
      payloadJson: JSON.stringify({ activeOperationsVerified: true }),
    });
    assert.strictEqual(committed.status, 'COMPLETED');
  });

  // =========================================================================
  // SUBTEST 16: Stage 2.2 (Requirement 6) — Reclaimed Lease Rejects Previous Owner
  // =========================================================================
  await t.test('16. Stage 2.2 (Req 6): A reclaimed lease rejects all operations by previous owner (commit, renew, fail, release)', async () => {
    const saveId = `test_stage2_rec_rej_${Date.now()}`;
    createdSaveIds.push(saveId);

    const world = createTestCareerWorld('11', '12', 'REC_REJ_FIX_1');
    await CareerService.saveCareerWorld(saveId, world, createMockMetadata('Reclaim Reject Manager', '11'));
    await prepareAndSimulateFixture(saveId, 'REC_REJ_FIX_1');

    const lockA = await worldRepository.acquirePostMatchLock({
      careerId: saveId,
      fixtureId: 'REC_REJ_FIX_1',
      lockTimeoutMs: 30000,
    });
    const tokenA = lockA.record.lockToken!;
    const versionA = lockA.record.fencingVersion;

    await worldRepository.startPostMatchProcessing({
      careerId: saveId,
      fixtureId: 'REC_REJ_FIX_1',
      lockToken: tokenA,
      fencingVersion: versionA,
    });

    // Deterministically expire Worker A
    await worldRepository.client.$executeRawUnsafe(
      `UPDATE post_match_processing SET lease_expires_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-10 seconds') WHERE career_id = ? AND fixture_id = ?`,
      saveId,
      'REC_REJ_FIX_1'
    );

    // Worker B reclaims
    const lockB = await worldRepository.acquirePostMatchLock({
      careerId: saveId,
      fixtureId: 'REC_REJ_FIX_1',
      lockTimeoutMs: 30000,
    });
    assert.strictEqual(lockB.status, 'RECLAIMED');
    assert.strictEqual(lockB.record.fencingVersion, versionA + 1);

    // All Worker A operations must be rejected with StaleFencingTokenError
    await assert.rejects(
      async () => {
        await worldRepository.commitPostMatchProcessing({
          careerId: saveId,
          fixtureId: 'REC_REJ_FIX_1',
          lockToken: tokenA,
          fencingVersion: versionA,
        });
      },
      /StaleFencingToken/
    );

    await assert.rejects(
      async () => {
        await worldRepository.renewPostMatchLease({
          careerId: saveId,
          fixtureId: 'REC_REJ_FIX_1',
          lockToken: tokenA,
          fencingVersion: versionA,
        });
      },
      /StaleFencingToken/
    );

    await assert.rejects(
      async () => {
        await worldRepository.failPostMatchProcessing({
          careerId: saveId,
          fixtureId: 'REC_REJ_FIX_1',
          lockToken: tokenA,
          fencingVersion: versionA,
          error: 'Stale attempt',
        });
      },
      /StaleFencingToken/
    );

    await assert.rejects(
      async () => {
        await worldRepository.releasePostMatchLock({
          careerId: saveId,
          fixtureId: 'REC_REJ_FIX_1',
          lockToken: tokenA,
          fencingVersion: versionA,
        });
      },
      /StaleFencingToken/
    );

    // Worker B's lock remains active and unharmed
    const cur = (await worldRepository.loadPostMatchProcessing(saveId, 'REC_REJ_FIX_1'))!;
    assert.strictEqual(cur.lockToken, lockB.record.lockToken);
    assert.strictEqual(cur.fencingVersion, lockB.record.fencingVersion);
  });

  // =========================================================================
  // SUBTEST 17: Stage 2.2 (Requirement 7) — Active Lease Cannot Be Stolen
  // =========================================================================
  await t.test('17. Stage 2.2 (Req 7): Acquisition cannot steal a lease that is still active', async () => {
    const saveId = `test_stage2_no_steal_${Date.now()}`;
    createdSaveIds.push(saveId);

    const world = createTestCareerWorld('11', '12', 'NO_STEAL_FIX_1');
    await CareerService.saveCareerWorld(saveId, world, createMockMetadata('No Steal Manager', '11'));
    await prepareAndSimulateFixture(saveId, 'NO_STEAL_FIX_1');

    const lockA = await worldRepository.acquirePostMatchLock({
      careerId: saveId,
      fixtureId: 'NO_STEAL_FIX_1',
      lockTimeoutMs: 30000,
    });
    assert.strictEqual(lockA.status, 'ACQUIRED');

    // Worker B attempts acquisition while lease is active
    const lockB = await worldRepository.acquirePostMatchLock({
      careerId: saveId,
      fixtureId: 'NO_STEAL_FIX_1',
      lockTimeoutMs: 30000,
    });
    assert.strictEqual(lockB.status, 'CONCURRENT_IN_PROGRESS');
    assert.strictEqual(lockB.record.lockToken, lockA.record.lockToken);
    assert.strictEqual(lockB.record.fencingVersion, 1);
  });

  // =========================================================================
  // SUBTEST 18: Stage 2.2 (Requirements 8 & 9) — Authoritative SQLite Clock & Timestamp Format Consistency
  // =========================================================================
  await t.test('18. Stage 2.2 (Reqs 8 & 9): Single authoritative SQLite clock source & timestamp format consistency', async () => {
    const saveId = `test_stage2_clock_src_${Date.now()}`;
    createdSaveIds.push(saveId);

    const world = createTestCareerWorld('11', '12', 'CLOCK_SRC_FIX_1');
    await CareerService.saveCareerWorld(saveId, world, createMockMetadata('Clock Source Manager', '11'));
    await prepareAndSimulateFixture(saveId, 'CLOCK_SRC_FIX_1');

    const lock = await worldRepository.acquirePostMatchLock({
      careerId: saveId,
      fixtureId: 'CLOCK_SRC_FIX_1',
      lockTimeoutMs: 45000,
    });
    assert.strictEqual(lock.status, 'ACQUIRED');

    // 1. Verify timestamp format conforms to ISO-8601 UTC with milliseconds: YYYY-MM-DDTHH:MM:SS.sssZ
    const isoRegex = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;
    assert.ok(isoRegex.test(lock.record.startedAt!), `startedAt "${lock.record.startedAt}" must match ISO-8601 regex`);
    assert.ok(isoRegex.test(lock.record.leaseExpiresAt!), `leaseExpiresAt "${lock.record.leaseExpiresAt}" must match ISO-8601 regex`);

    // 2. Verify SQLite database clock evaluates lease as active via julianday with millisecond precision
    const activeCheck = await worldRepository.client.$queryRawUnsafe<Array<{ is_active: any }>>(
      `SELECT (julianday(lease_expires_at) > julianday('now')) as is_active FROM post_match_processing WHERE career_id = ? AND fixture_id = ?`,
      saveId,
      'CLOCK_SRC_FIX_1'
    );
    assert.strictEqual(Number(activeCheck[0].is_active), 1, 'SQLite clock must evaluate lease as active');

    // 3. Renew lease and verify extended timestamp also conforms to format and uses SQLite clock
    const renewed = await worldRepository.renewPostMatchLease({
      careerId: saveId,
      fixtureId: 'CLOCK_SRC_FIX_1',
      lockToken: lock.record.lockToken!,
      fencingVersion: lock.record.fencingVersion,
      extendMs: 60000,
    });
    assert.ok(isoRegex.test(renewed.leaseExpiresAt!), `Renewed leaseExpiresAt "${renewed.leaseExpiresAt}" must match ISO-8601 regex`);
    assert.strictEqual(renewed.fencingVersion, lock.record.fencingVersion, 'fencingVersion must be unchanged on renewal');
  });

  // =========================================================================
  // SUBTEST 19: Stage 2.2 (Requirement 10) — Transaction Rollback Verification
  // =========================================================================
  await t.test('19. Stage 2.2 (Req 10): Transaction rollback: callback failure rolls back processing record and mutations', async () => {
    const saveId = `test_stage2_tx_roll_${Date.now()}`;
    createdSaveIds.push(saveId);

    const world = createTestCareerWorld('11', '12', 'TX_ROLL_FIX_1');
    await CareerService.saveCareerWorld(saveId, world, createMockMetadata('Tx Rollback Manager', '11'));
    await prepareAndSimulateFixture(saveId, 'TX_ROLL_FIX_1');

    const lock = await worldRepository.acquirePostMatchLock({
      careerId: saveId,
      fixtureId: 'TX_ROLL_FIX_1',
      lockTimeoutMs: 30000,
    });
    const token = lock.record.lockToken!;
    const version = lock.record.fencingVersion;

    await worldRepository.startPostMatchProcessing({
      careerId: saveId,
      fixtureId: 'TX_ROLL_FIX_1',
      lockToken: token,
      fencingVersion: version,
    });

    // Create sentinel table outside transaction
    await worldRepository.client.$executeRawUnsafe(
      `CREATE TABLE IF NOT EXISTS test_tx_sentinel (id TEXT PRIMARY KEY, val TEXT)`
    );

    const sentinelId = `sentinel_${Date.now()}`;

    // Attempt commit with callback that writes via tx client and then throws
    await assert.rejects(
      async () => {
        await worldRepository.commitPostMatchProcessing({
          careerId: saveId,
          fixtureId: 'TX_ROLL_FIX_1',
          lockToken: token,
          fencingVersion: version,
          onCommitInTransaction: async (tx) => {
            await tx.$executeRawUnsafe(
              `INSERT INTO test_tx_sentinel (id, val) VALUES (?, ?)`,
              sentinelId,
              'should_be_rolled_back'
            );
            throw new Error('Fatal simulated crash during post-match atomic commit');
          },
        });
      },
      /Fatal simulated crash during post-match atomic commit/
    );

    // Verify 1: Post-match processing record was NOT committed (status remains PROCESSING)
    const procRecord = (await worldRepository.loadPostMatchProcessing(saveId, 'TX_ROLL_FIX_1'))!;
    assert.strictEqual(procRecord.status, 'PROCESSING', 'Status must have rolled back to PROCESSING');
    assert.strictEqual(procRecord.completedAt, null, 'completedAt must remain null');
    assert.strictEqual(procRecord.lockToken, token, 'lockToken must still be held');

    // Verify 2: Callback mutation was rolled back (sentinel row does not exist)
    const sentinelRows = await worldRepository.client.$queryRawUnsafe<Array<any>>(
      `SELECT * FROM test_tx_sentinel WHERE id = ?`,
      sentinelId
    );
    assert.strictEqual(sentinelRows.length, 0, 'Sentinel mutation must be rolled back');

    // Cleanup sentinel table
    await worldRepository.client.$executeRawUnsafe(`DROP TABLE IF EXISTS test_tx_sentinel`);
  });

  // =========================================================================
  // SUBTEST 20: Stage 2.2 — Completed Records Invariance
  // =========================================================================
  await t.test('20. Stage 2.2: Completed records cannot be renewed, failed, or reacquired', async () => {
    const saveId = `test_stage2_comp_inv_${Date.now()}`;
    createdSaveIds.push(saveId);

    const world = createTestCareerWorld('11', '12', 'COMP_INV_FIX_1');
    await CareerService.saveCareerWorld(saveId, world, createMockMetadata('Completed Invariance Manager', '11'));
    await prepareAndSimulateFixture(saveId, 'COMP_INV_FIX_1');

    // Process to completion
    const res = await PostMatchProcessingService.processPostMatch(saveId, 'COMP_INV_FIX_1');
    assert.strictEqual(res.record.status, 'COMPLETED');
    const completedVersion = res.record.fencingVersion;

    // 1. Renewal rejected
    await assert.rejects(
      async () => {
        await worldRepository.renewPostMatchLease({
          careerId: saveId,
          fixtureId: 'COMP_INV_FIX_1',
          lockToken: 'any_token',
          fencingVersion: completedVersion,
        });
      },
      /StaleFencingToken/
    );

    // 2. Failure rejected
    await assert.rejects(
      async () => {
        await worldRepository.failPostMatchProcessing({
          careerId: saveId,
          fixtureId: 'COMP_INV_FIX_1',
          lockToken: 'any_token',
          fencingVersion: completedVersion,
          error: 'Attempting to fail a completed match',
        });
      },
      /StaleFencingToken/
    );

    // 3. Release rejected
    await assert.rejects(
      async () => {
        await worldRepository.releasePostMatchLock({
          careerId: saveId,
          fixtureId: 'COMP_INV_FIX_1',
          lockToken: 'any_token',
          fencingVersion: completedVersion,
        });
      },
      /StaleFencingToken/
    );

    // 4. Reacquire returns ALREADY_COMPLETED immediately
    const reacquire = await worldRepository.acquirePostMatchLock({
      careerId: saveId,
      fixtureId: 'COMP_INV_FIX_1',
    });
    assert.strictEqual(reacquire.status, 'ALREADY_COMPLETED');
    assert.strictEqual(reacquire.record.status, 'COMPLETED');
  });

  // =========================================================================
  // SUBTEST 21: Stage 2.3.1 — Exact Lease Boundary & Sub-Second Precision Verification
  // =========================================================================
  await t.test('21. Stage 2.3.1: Exact lease boundary equality, strictly later/earlier, and sub-second precision', async () => {
    const saveId = `test_stage2_msec_${Date.now()}`;
    createdSaveIds.push(saveId);

    const world = createTestCareerWorld('11', '12', 'MSEC_FIX_1');
    await CareerService.saveCareerWorld(saveId, world, createMockMetadata('Millisecond Precision Manager', '11'));
    await prepareAndSimulateFixture(saveId, 'MSEC_FIX_1');

    // -----------------------------------------------------------------------
    // PART A: Single Controlled Database Timestamp Evaluation (Strictly Later, Exactly Equal, Strictly Earlier)
    // -----------------------------------------------------------------------
    const boundaryCheck = await worldRepository.client.$queryRawUnsafe<Array<any>>(`
      WITH controlled_time AS (
        SELECT strftime('%Y-%m-%dT%H:%M:%fZ', '2026-11-16T12:00:10.500Z') AS t0
      )
      SELECT
        -- 1. Strictly later than current db time: ACTIVE (> t0 is 1, <= t0 is 0)
        (julianday('2026-11-16T12:00:10.501Z') > julianday(t0)) AS later_1ms_active,
        (julianday('2026-11-16T12:00:11.000Z') > julianday(t0)) AS later_500ms_active,
        (julianday('2026-11-16T12:00:10.501Z') <= julianday(t0)) AS later_1ms_expired,

        -- 2. Exactly EQUAL to current db time: EXPIRED (> t0 is 0, <= t0 is 1)
        (julianday(t0) > julianday(t0)) AS equal_active,
        (julianday(t0) <= julianday(t0)) AS equal_expired,

        -- 3. Strictly earlier than current db time: EXPIRED (> t0 is 0, <= t0 is 1)
        (julianday('2026-11-16T12:00:10.499Z') > julianday(t0)) AS earlier_1ms_active,
        (julianday('2026-11-16T12:00:10.000Z') > julianday(t0)) AS earlier_500ms_active,
        (julianday('2026-11-16T12:00:10.499Z') <= julianday(t0)) AS earlier_1ms_expired,
        (julianday('2026-11-16T12:00:10.000Z') <= julianday(t0)) AS earlier_500ms_expired
      FROM controlled_time
    `);

    const r = boundaryCheck[0];
    assert.strictEqual(Number(r.later_1ms_active), 1, 'Strictly later (+1ms) must evaluate as active');
    assert.strictEqual(Number(r.later_500ms_active), 1, 'Strictly later (+500ms) must evaluate as active');
    assert.strictEqual(Number(r.later_1ms_expired), 0, 'Strictly later must NOT evaluate as expired');

    assert.strictEqual(Number(r.equal_active), 0, 'Exact equality at boundary must NOT evaluate as active');
    assert.strictEqual(Number(r.equal_expired), 1, 'Exact equality at boundary MUST evaluate as expired');

    assert.strictEqual(Number(r.earlier_1ms_active), 0, 'Strictly earlier (-1ms) must NOT evaluate as active');
    assert.strictEqual(Number(r.earlier_500ms_active), 0, 'Strictly earlier (-500ms) must NOT evaluate as active');
    assert.strictEqual(Number(r.earlier_1ms_expired), 1, 'Strictly earlier (-1ms) MUST evaluate as expired');
    assert.strictEqual(Number(r.earlier_500ms_expired), 1, 'Strictly earlier (-500ms) MUST evaluate as expired');

    // -----------------------------------------------------------------------
    // PART B: In-Table Verification with Sub-Second Future Lease (+500ms)
    // -----------------------------------------------------------------------
    const lock1 = await worldRepository.acquirePostMatchLock({
      careerId: saveId,
      fixtureId: 'MSEC_FIX_1',
      lockTimeoutMs: 30000,
    });
    assert.strictEqual(lock1.status, 'ACQUIRED');
    const token1 = lock1.record.lockToken!;
    const version1 = lock1.record.fencingVersion;

    // Set lease to +500ms
    await worldRepository.client.$executeRawUnsafe(
      `UPDATE post_match_processing SET lease_expires_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '+0.500 seconds') WHERE career_id = ? AND fixture_id = ?`,
      saveId,
      'MSEC_FIX_1'
    );

    const activeEval = await worldRepository.client.$queryRawUnsafe<Array<{ is_active: any }>>(
      `SELECT (julianday(lease_expires_at) > julianday('now')) as is_active FROM post_match_processing WHERE career_id = ? AND fixture_id = ?`,
      saveId,
      'MSEC_FIX_1'
    );
    assert.strictEqual(Number(activeEval[0].is_active), 1, 'Lease with 500ms remaining must evaluate as active in SQLite');

    await worldRepository.startPostMatchProcessing({
      careerId: saveId,
      fixtureId: 'MSEC_FIX_1',
      lockToken: token1,
      fencingVersion: version1,
    });

    const renewed = await worldRepository.renewPostMatchLease({
      careerId: saveId,
      fixtureId: 'MSEC_FIX_1',
      lockToken: token1,
      fencingVersion: version1,
      extendMs: 30000,
    });
    assert.strictEqual(renewed.fencingVersion, version1, 'Renewal preserves fencing version on active lease');

    // -----------------------------------------------------------------------
    // PART C: In-Table Exact Boundary Equality Verification (Lease Equal to Current DB Time)
    // -----------------------------------------------------------------------
    // Set lease to EXACT current SQLite database time
    await worldRepository.client.$executeRawUnsafe(
      `UPDATE post_match_processing SET lease_expires_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE career_id = ? AND fixture_id = ?`,
      saveId,
      'MSEC_FIX_1'
    );

    const exactEval = await worldRepository.client.$queryRawUnsafe<Array<{ is_active: any; is_expired: any }>>(
      `SELECT 
        (julianday(lease_expires_at) > julianday('now')) as is_active,
        (julianday(lease_expires_at) <= julianday('now')) as is_expired
      FROM post_match_processing WHERE career_id = ? AND fixture_id = ?`,
      saveId,
      'MSEC_FIX_1'
    );
    assert.strictEqual(Number(exactEval[0].is_active), 0, 'Lease at exact boundary must NOT evaluate as active');
    assert.strictEqual(Number(exactEval[0].is_expired), 1, 'Lease at exact boundary MUST evaluate as expired');

    // Worker 1 operations MUST ALL be rejected at exact expiration boundary
    await assert.rejects(
      async () => {
        await worldRepository.commitPostMatchProcessing({
          careerId: saveId,
          fixtureId: 'MSEC_FIX_1',
          lockToken: token1,
          fencingVersion: version1,
          payloadJson: '{}',
        });
      },
      /StaleFencingToken/
    );

    await assert.rejects(
      async () => {
        await worldRepository.renewPostMatchLease({
          careerId: saveId,
          fixtureId: 'MSEC_FIX_1',
          lockToken: token1,
          fencingVersion: version1,
        });
      },
      /StaleFencingToken/
    );

    await assert.rejects(
      async () => {
        await worldRepository.failPostMatchProcessing({
          careerId: saveId,
          fixtureId: 'MSEC_FIX_1',
          lockToken: token1,
          fencingVersion: version1,
          error: 'At boundary',
        });
      },
      /StaleFencingToken/
    );

    await assert.rejects(
      async () => {
        await worldRepository.releasePostMatchLock({
          careerId: saveId,
          fixtureId: 'MSEC_FIX_1',
          lockToken: token1,
          fencingVersion: version1,
        });
      },
      /StaleFencingToken/
    );

    // -----------------------------------------------------------------------
    // PART D: Reclamation at Exact Boundary & Rejection of Expired -500ms
    // -----------------------------------------------------------------------
    // Worker 2 reclaims the expired lease at boundary with advanced fencing version
    const lock2 = await worldRepository.acquirePostMatchLock({
      careerId: saveId,
      fixtureId: 'MSEC_FIX_1',
      lockTimeoutMs: 30000,
    });
    assert.strictEqual(lock2.status, 'RECLAIMED');
    assert.strictEqual(lock2.record.fencingVersion, version1 + 1);
    assert.notStrictEqual(lock2.record.lockToken, token1);

    // Stale worker 1 remains strictly rejected
    await assert.rejects(
      async () => {
        await worldRepository.commitPostMatchProcessing({
          careerId: saveId,
          fixtureId: 'MSEC_FIX_1',
          lockToken: token1,
          fencingVersion: version1,
        });
      },
      /StaleFencingToken/
    );

    // In a second fixture, verify -500ms explicitly
    const world2 = createTestCareerWorld('11', '12', 'MSEC_FIX_2');
    await CareerService.saveCareerWorld(saveId, world2, createMockMetadata('Millisecond Precision Manager 2', '11'));
    await prepareAndSimulateFixture(saveId, 'MSEC_FIX_2');

    const fix2Lock1 = await worldRepository.acquirePostMatchLock({
      careerId: saveId,
      fixtureId: 'MSEC_FIX_2',
      lockTimeoutMs: 30000,
    });
    const fix2Token1 = fix2Lock1.record.lockToken!;
    const fix2Version1 = fix2Lock1.record.fencingVersion;

    await worldRepository.client.$executeRawUnsafe(
      `UPDATE post_match_processing SET lease_expires_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-0.500 seconds') WHERE career_id = ? AND fixture_id = ?`,
      saveId,
      'MSEC_FIX_2'
    );

    await assert.rejects(
      async () => {
        await worldRepository.commitPostMatchProcessing({
          careerId: saveId,
          fixtureId: 'MSEC_FIX_2',
          lockToken: fix2Token1,
          fencingVersion: fix2Version1,
        });
      },
      /StaleFencingToken/
    );
  });

  // =========================================================================
  // SUBTEST 22: Stage 2.3 (Issue 2) — Reacquisition of Voluntarily Released PENDING Records & Concurrency
  // =========================================================================
  await t.test('22. Stage 2.3 (Issue 2): Reacquisition of voluntarily released PENDING records, fencing advancement, and concurrent lock race', async () => {
    const saveId = `test_stage2_pending_${Date.now()}`;
    createdSaveIds.push(saveId);

    const world = createTestCareerWorld('11', '12', 'PEND_FIX_1');
    await CareerService.saveCareerWorld(saveId, world, createMockMetadata('Pending Reacquire Manager', '11'));
    await prepareAndSimulateFixture(saveId, 'PEND_FIX_1');

    // 1. Worker A acquires initial lock (version 1)
    const lockA = await worldRepository.acquirePostMatchLock({
      careerId: saveId,
      fixtureId: 'PEND_FIX_1',
      lockTimeoutMs: 30000,
    });
    assert.strictEqual(lockA.status, 'ACQUIRED');
    const tokenA = lockA.record.lockToken!;
    const versionA = lockA.record.fencingVersion;
    assert.strictEqual(versionA, 1);

    // 2. Worker A voluntarily releases the lock
    await worldRepository.releasePostMatchLock({
      careerId: saveId,
      fixtureId: 'PEND_FIX_1',
      lockToken: tokenA,
      fencingVersion: versionA,
    });

    // Verify record state is PENDING with NULL lease and NULL lock token
    const pendingRecord = (await worldRepository.loadPostMatchProcessing(saveId, 'PEND_FIX_1'))!;
    assert.strictEqual(pendingRecord.status, 'PENDING');
    assert.strictEqual(pendingRecord.lockToken, null);
    assert.strictEqual(pendingRecord.leaseExpiresAt, null);

    // 3. Worker B acquires the released PENDING record
    const lockB = await worldRepository.acquirePostMatchLock({
      careerId: saveId,
      fixtureId: 'PEND_FIX_1',
      lockTimeoutMs: 30000,
    });
    assert.ok(lockB.status === 'RECLAIMED' || lockB.status === 'ACQUIRED', 'Worker B must acquire released record');
    const tokenB = lockB.record.lockToken!;
    const versionB = lockB.record.fencingVersion;
    assert.strictEqual(versionB, 2, 'Fencing version must advance from 1 to 2 upon reacquisition');
    assert.ok(tokenB && tokenB !== tokenA, 'Worker B must receive a fresh unique lock token');
    assert.strictEqual(lockB.record.status, 'ACQUIRED');
    assert.ok(lockB.record.leaseExpiresAt !== null, 'Worker B must hold an active lease');

    // 4. Worker A is rejected by every owner-sensitive operation
    await assert.rejects(
      async () => {
        await worldRepository.commitPostMatchProcessing({
          careerId: saveId,
          fixtureId: 'PEND_FIX_1',
          lockToken: tokenA,
          fencingVersion: versionA,
        });
      },
      /StaleFencingToken/
    );

    await assert.rejects(
      async () => {
        await worldRepository.renewPostMatchLease({
          careerId: saveId,
          fixtureId: 'PEND_FIX_1',
          lockToken: tokenA,
          fencingVersion: versionA,
        });
      },
      /StaleFencingToken/
    );

    await assert.rejects(
      async () => {
        await worldRepository.failPostMatchProcessing({
          careerId: saveId,
          fixtureId: 'PEND_FIX_1',
          lockToken: tokenA,
          fencingVersion: versionA,
          error: 'Old worker failure attempt',
        });
      },
      /StaleFencingToken/
    );

    await assert.rejects(
      async () => {
        await worldRepository.releasePostMatchLock({
          careerId: saveId,
          fixtureId: 'PEND_FIX_1',
          lockToken: tokenA,
          fencingVersion: versionA,
        });
      },
      /StaleFencingToken/
    );

    // 5. Worker B releases the lock again to test concurrent acquisitions of PENDING record
    await worldRepository.releasePostMatchLock({
      careerId: saveId,
      fixtureId: 'PEND_FIX_1',
      lockToken: tokenB,
      fencingVersion: versionB,
    });
    const pendingAgain = (await worldRepository.loadPostMatchProcessing(saveId, 'PEND_FIX_1'))!;
    assert.strictEqual(pendingAgain.status, 'PENDING');

    // 6. Two workers concurrently attempt to acquire the PENDING record
    const [raceWorker1, raceWorker2] = await Promise.all([
      worldRepository.acquirePostMatchLock({ careerId: saveId, fixtureId: 'PEND_FIX_1', lockTimeoutMs: 30000 }),
      worldRepository.acquirePostMatchLock({ careerId: saveId, fixtureId: 'PEND_FIX_1', lockTimeoutMs: 30000 }),
    ]);

    const winner = raceWorker1.status !== 'CONCURRENT_IN_PROGRESS' ? raceWorker1 : raceWorker2;
    const loser = raceWorker1.status === 'CONCURRENT_IN_PROGRESS' ? raceWorker1 : raceWorker2;

    assert.ok(winner.status === 'RECLAIMED' || winner.status === 'ACQUIRED', 'One worker must successfully acquire');
    assert.strictEqual(loser.status, 'CONCURRENT_IN_PROGRESS', 'Concurrent worker must be rejected with CONCURRENT_IN_PROGRESS');
    assert.strictEqual(winner.record.fencingVersion, 3, 'Fencing version must advance to 3');

    // 7. Active lease cannot be stolen by another worker
    const stealAttempt = await worldRepository.acquirePostMatchLock({
      careerId: saveId,
      fixtureId: 'PEND_FIX_1',
      lockTimeoutMs: 30000,
    });
    assert.strictEqual(stealAttempt.status, 'CONCURRENT_IN_PROGRESS');

    // 8. Start and commit to completion
    await worldRepository.startPostMatchProcessing({
      careerId: saveId,
      fixtureId: 'PEND_FIX_1',
      lockToken: winner.record.lockToken!,
      fencingVersion: winner.record.fencingVersion,
    });

    const completed = await worldRepository.commitPostMatchProcessing({
      careerId: saveId,
      fixtureId: 'PEND_FIX_1',
      lockToken: winner.record.lockToken!,
      fencingVersion: winner.record.fencingVersion,
      payloadJson: JSON.stringify({ completed: true }),
    });
    assert.strictEqual(completed.status, 'COMPLETED');

    // 9. A COMPLETED record cannot be reacquired
    const compReacquire = await worldRepository.acquirePostMatchLock({
      careerId: saveId,
      fixtureId: 'PEND_FIX_1',
    });
    assert.strictEqual(compReacquire.status, 'ALREADY_COMPLETED');
    assert.strictEqual(compReacquire.record.status, 'COMPLETED');
  });
});
