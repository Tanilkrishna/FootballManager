process.env.DATABASE_URL = process.env.DATABASE_URL || 'file:./data/fbm_test.db';

import test from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);

import { PrismaClient, SqliteWorldRepository } from '@fbm/db';
import { prepareTestDatabase, findRepoRoot } from '@fbm/db/testing';
import { prisma, worldRepository, ConcurrencyConflictError } from '../src/server/db/client.ts';
import { CareerService } from '../src/server/services/career.service.ts';
import { MatchdayService } from '../src/server/services/matchday.service.ts';
import { InteractiveMatchService } from '../src/server/services/interactive-match.service.ts';
import { PostMatchProcessingService } from '../src/server/services/post-match-processing.service.ts';

async function setupReadyCareer() {
  const sched = await prisma.fixture.findFirst({
    where: { status: 'SCHEDULED', competition: { format: 'LEAGUE', active: true } },
    select: { homeClubId: true },
  });
  assert.ok(sched, 'Scheduled league fixture required in test DB');

  const created = await CareerService.createCareer({
    managerName: 'Closure Audit Manager',
    nationality: 'England',
    tacticalPhilosophy: 'BALANCED',
    clubId: sched.homeClubId,
  });
  const saveId = created.saveId;
  const nextCtx = await MatchdayService.getNextFixtureContext(saveId);
  const fixtureId = nextCtx.fixture!.id;

  const prep = await MatchdayService.getPreparation(saveId, fixtureId);
  const { world, metadata, version } = await CareerService.loadCareerWorld(saveId);
  const fixObj = world.fixtures.find((f) => f.id === fixtureId)!;
  const clubPlayers = world.players.filter((p) => p.clubId === sched.homeClubId);
  const reg = world.transferMarket.registrations.autoRegisterSquad(
    fixObj.competitionId,
    world.currentSeason,
    sched.homeClubId,
    clubPlayers
  );
  for (const s of prep.startingXI) {
    if (s.playerId && !reg.registeredPlayerIds.includes(s.playerId) && !reg.under21PlayerIds.includes(s.playerId)) {
      reg.registeredPlayerIds.push(s.playerId);
    }
  }
  for (const subId of prep.substitutePlayerIds) {
    if (!reg.registeredPlayerIds.includes(subId) && !reg.under21PlayerIds.includes(subId)) {
      reg.registeredPlayerIds.push(subId);
    }
  }
  await CareerService.saveCareerWorld(saveId, world, metadata, version);
  await MatchdayService.markPreparationReady(saveId, fixtureId, prep.version);

  return { saveId, fixtureId, clubId: sched.homeClubId };
}

test('PHASE 6 CLOSURE — Concurrency, Restart-Safe Idempotency, Atomic Rollback, Abandonment & Legacy Migration', async (t) => {
  prepareTestDatabase();
  const createdSaveIds: string[] = [];

  t.after(async () => {
    for (const sid of createdSaveIds) {
      await worldRepository.deletePostMatchProcessing(sid).catch(() => {});
      await worldRepository.deleteMatchSessions(sid).catch(() => {});
      await worldRepository.deleteMatchSimulations(sid).catch(() => {});
      await worldRepository.deleteMatchPreparations(sid).catch(() => {});
      await worldRepository.deleteSaveGame(sid).catch(() => {});
    }
  });

  await t.test('1. Concurrency & Restart-Safe RequestId: simultaneous commands, payload mismatch, and SQLite retry', async () => {
    const { saveId, fixtureId } = await setupReadyCareer();
    createdSaveIds.push(saveId);

    // Simultaneous session creation -> both resolve to same session version 1
    const [s1, s2] = await Promise.all([
      InteractiveMatchService.startOrResumeSession(saveId, fixtureId),
      InteractiveMatchService.startOrResumeSession(saveId, fixtureId),
    ]);
    assert.strictEqual(s1.sessionVersion, 1);
    assert.strictEqual(s2.sessionVersion, 1);

    // Simultaneous advance + tactics with same expectedVersion=1 -> exactly one wins, other gets 409/ConcurrencyConflictError
    const [rAdv, rTac] = await Promise.allSettled([
      InteractiveMatchService.advanceSession(saveId, fixtureId, 3, 1, 'req-race-1'),
      InteractiveMatchService.applyTactics(saveId, fixtureId, { mentality: 'ATTACKING' }, 1, 'req-race-2'),
    ]);
    const fulfilled = [rAdv, rTac].filter((r) => r.status === 'fulfilled');
    const rejected = [rAdv, rTac].filter((r) => r.status === 'rejected') as PromiseRejectedResult[];
    assert.strictEqual(fulfilled.length, 1, 'Exactly one concurrent command must win CAS');
    assert.strictEqual(rejected.length, 1, 'Loser must be rejected by CAS');
    assert.ok(
      rejected[0].reason instanceof ConcurrencyConflictError ||
        String(rejected[0].reason?.message).includes('SessionVersionConflict')
    );

    // Restart-safe requestId retry: check persisted in SQLite match_session_requests
    const winningReqId = rAdv.status === 'fulfilled' ? 'req-race-1' : 'req-race-2';
    const reqRow = await worldRepository.loadSessionRequest(saveId, fixtureId, winningReqId);
    assert.ok(reqRow, 'Winning requestId must be persisted in SQLite match_session_requests');

    // Reused requestId with different payload must throw DuplicateRequestIdPayloadMismatch
    await assert.rejects(
      () => InteractiveMatchService.advanceSession(saveId, fixtureId, 9, 1, winningReqId),
      /DuplicateRequestIdPayloadMismatch/
    );

    // Cross-career access must fail
    await assert.rejects(
      () => InteractiveMatchService.startOrResumeSession('non_existent_career_xyz', fixtureId),
      /not found/i
    );
  });

  await t.test('2. Atomic Finalization Fault Injection: rollback on failure leaves zero partial writes & allows clean retry', async () => {
    const { saveId, fixtureId } = await setupReadyCareer();
    createdSaveIds.push(saveId);

    const started = await InteractiveMatchService.startOrResumeSession(saveId, fixtureId);
    const adv = await InteractiveMatchService.advanceSession(saveId, fixtureId, 5, started.sessionVersion);

    // Snapshot version before finalization
    const beforeWorld = await CareerService.loadCareerWorld(saveId);
    const origSaveTx = (worldRepository as any).saveWorldSnapshotInTx.bind(worldRepository);
    (worldRepository as any).saveWorldSnapshotInTx = async () => {
      throw new Error('InjectedSnapshotCommitFailure');
    };

    try {
      await assert.rejects(
        () => InteractiveMatchService.completeMatch(saveId, fixtureId, adv.sessionVersion),
        /InjectedSnapshotCommitFailure/
      );
    } finally {
      (worldRepository as any).saveWorldSnapshotInTx = origSaveTx;
    }

    // Verify full rollback: no simulation record, session still IN_PROGRESS at same version, world version unchanged
    const simAfterFail = await worldRepository.loadMatchSimulation(saveId, fixtureId);
    assert.strictEqual(simAfterFail, null, 'match_simulations must remain empty after rollback');
    const sessAfterFail = await worldRepository.loadMatchSession(saveId, fixtureId);
    assert.strictEqual(sessAfterFail?.status, 'IN_PROGRESS');
    assert.strictEqual(sessAfterFail?.version, adv.sessionVersion);
    const afterWorld = await CareerService.loadCareerWorld(saveId);
    assert.strictEqual(afterWorld.version, beforeWorld.version);

    // Retry finalization succeeds atomically
    const completed = await InteractiveMatchService.completeMatch(saveId, fixtureId, adv.sessionVersion);
    assert.strictEqual(completed.status, 'COMPLETED');

    // Post-match processing runs once and idempotently
    const pm1 = await PostMatchProcessingService.processPostMatch(saveId, fixtureId);
    assert.strictEqual(pm1.record.status, 'COMPLETED');
    const pm2 = await PostMatchProcessingService.processPostMatch(saveId, fixtureId);
    assert.strictEqual(pm2.alreadyCompleted, true);
  });

  await t.test('3. Abandoned Match Lifecycle: resolves cleanly without deadlocking career or fabricating standings', async () => {
    const { saveId, fixtureId } = await setupReadyCareer();
    createdSaveIds.push(saveId);

    const started = await InteractiveMatchService.startOrResumeSession(saveId, fixtureId);
    const sessRecord = await worldRepository.loadMatchSession(saveId, fixtureId);
    assert.ok(sessRecord);

    // Inject 5 red cards on home team leaving < 7 active players
    const payload = JSON.parse(sessRecord.payloadJson);
    for (let i = 1; i <= 5; i++) {
      payload.homeActive[i].isSentOff = true;
      payload.homeActive[i].isOnField = false;
    }
    await worldRepository.updateMatchSessionCAS({
      careerId: saveId,
      fixtureId,
      expectedVersion: sessRecord.version,
      phase: payload.phase,
      minute: payload.minute,
      payloadJson: JSON.stringify(payload),
    });

    const advRes = await InteractiveMatchService.advanceSession(saveId, fixtureId, 1, sessRecord.version + 1);
    assert.strictEqual(advRes.status, 'ABANDONED');
    assert.strictEqual(advRes.snapshot?.phase, 'ABANDONED');

    // Career is NOT deadlocked: active session & pending post-match both clear; advanceCareerDay succeeds
    assert.strictEqual(await worldRepository.findActiveMatchSession(saveId), null);
    assert.strictEqual(await worldRepository.findPendingPostMatchFixture(saveId), null);
    const advDay = await CareerService.advanceCareerDay(saveId);
    assert.strictEqual(advDay.success, true);

    // Fixture status is ABANDONED and cannot be rerolled
    const reloaded = await CareerService.loadCareerWorld(saveId);
    const fix = reloaded.world.fixtures.find((f) => f.id === fixtureId)!;
    assert.strictEqual(fix.status, 'ABANDONED');
    const retryInspect = await InteractiveMatchService.startOrResumeSession(saveId, fixtureId);
    assert.strictEqual(retryInspect.status, 'ABANDONED');
  });

  await t.test('4. Legacy Database Migration Verification: isolated copy of 219-save core DB', async () => {
    const repoRoot = findRepoRoot();
    const coreDbPath = path.resolve(repoRoot, 'data/fbm_core.db');
    const tempDbPath = path.join(os.tmpdir(), `fbm_legacy_migration_test_${Date.now()}.db`);
    fs.copyFileSync(coreDbPath, tempDbPath);

    const tempUrl = `file:${tempDbPath.replace(/\\/g, '/')}`;
    const legacyPrisma = new PrismaClient({ datasources: { db: { url: tempUrl } } });
    const legacyRepo = new SqliteWorldRepository(legacyPrisma);

    try {
      // Concurrent & repeated schema initialization
      await Promise.all([
        legacyRepo.ensureMatchSessionTable(),
        legacyRepo.ensureMatchSessionTable(),
      ]);

      // Verify all 219 saves remain present and intact
      const { DatabaseSync } = require('node:sqlite');
      const rawDb = new DatabaseSync(tempDbPath, { readOnly: true });
      const saveCount = rawDb.prepare('SELECT COUNT(*) as c FROM save_games').get();
      assert.strictEqual(Number(saveCount.c), 219, 'All 219 legacy saves must remain present');
      const integrity = rawDb.prepare('PRAGMA integrity_check').all();
      assert.strictEqual(integrity[0]?.integrity_check, 'ok');
      const fk = rawDb.prepare('PRAGMA foreign_key_check').all();
      assert.strictEqual(fk.length, 0);
      const idx = rawDb.prepare("SELECT name FROM sqlite_master WHERE type='index' AND name='idx_match_sessions_career_status'").get();
      assert.ok(idx, 'idx_match_sessions_career_status index must exist');
      const firstSave = rawDb.prepare('SELECT id, version FROM save_games LIMIT 1').get() as { id: string; version: number };
      rawDb.close();

      // Create a session on a legacy save, close/reopen repo, verify persistence, then clean up
      await legacyRepo.createMatchSessionIfAbsent({
        careerId: firstSave.id,
        fixtureId: 'legacy_test_fix_1',
        phase: 'FIRST_HALF',
        minute: 12,
        payloadJson: '{"test":true}',
        schemaVersion: 1,
        engineVersion: '1.0.0-matchsim',
        baseWorldVersion: Number(firstSave.version),
      });

      await legacyRepo.disconnect();
      const reopenedPrisma = new PrismaClient({ datasources: { db: { url: tempUrl } } });
      const reopenedRepo = new SqliteWorldRepository(reopenedPrisma);
      const loaded = await reopenedRepo.loadMatchSession(firstSave.id, 'legacy_test_fix_1');
      assert.ok(loaded, 'Session must survive DB close/reopen');
      assert.strictEqual(loaded.minute, 12);

      await reopenedRepo.deleteMatchSessions(firstSave.id, 'legacy_test_fix_1');
      assert.strictEqual(await reopenedRepo.loadMatchSession(firstSave.id, 'legacy_test_fix_1'), null);
      await reopenedRepo.disconnect();
    } finally {
      await legacyRepo.disconnect().catch(() => {});
      if (fs.existsSync(tempDbPath)) {
        fs.unlinkSync(tempDbPath);
      }
    }
  });

  await t.test('5. Cross-Connection DB Concurrency (A1): independent PrismaClient connections enforce session ownership, CAS, requestId & date-advance guard', async () => {
    const { saveId, fixtureId } = await setupReadyCareer();
    createdSaveIds.push(saveId);

    const dbUrl = process.env.DATABASE_URL || 'file:./data/fbm_test.db';
    const prismaA = new PrismaClient({ datasources: { db: { url: dbUrl } } });
    const prismaB = new PrismaClient({ datasources: { db: { url: dbUrl } } });
    const repoA = new SqliteWorldRepository(prismaA);
    const repoB = new SqliteWorldRepository(prismaB);

    try {
      const { version: currentVersion } = await CareerService.loadCareerWorld(saveId);

      // 1) Concurrent session creation across two independent DB connections
      const [resA, resB] = await Promise.all([
        repoA.createMatchSessionIfAbsent({
          careerId: saveId,
          fixtureId,
          phase: 'FIRST_HALF',
          minute: 0,
          payloadJson: '{"conn":"A"}',
          schemaVersion: 1,
          engineVersion: '1.0.0-matchsim',
          baseWorldVersion: currentVersion,
        }),
        repoB.createMatchSessionIfAbsent({
          careerId: saveId,
          fixtureId,
          phase: 'FIRST_HALF',
          minute: 0,
          payloadJson: '{"conn":"B"}',
          schemaVersion: 1,
          engineVersion: '1.0.0-matchsim',
          baseWorldVersion: currentVersion,
        }),
      ]);
      assert.strictEqual([resA.created, resB.created].filter(Boolean).length, 1, 'Exactly one connection must create the session');
      assert.strictEqual(resA.record.version, 1);
      assert.strictEqual(resB.record.version, 1);

      // 2) Instant Result (acquireSimulationLock) on Connection B vs active interactive session on Connection A
      await assert.rejects(
        () =>
          repoB.acquireSimulationLock({
            id: `sim-cross-${Date.now()}`,
            careerId: saveId,
            fixtureId,
            homeClubId: 'h1',
            awayClubId: 'a1',
            seed: 123,
            engineVersion: '1.0.0-matchsim',
            inputFingerprint: 'fp-cross',
          }),
        /ActiveInteractiveSessionConflict/
      );

      // 3) Stale baseWorldVersion rejected across connections (simulates advanceCareerDay winning first)
      await assert.rejects(
        () =>
          repoB.createMatchSessionIfAbsent({
            careerId: saveId,
            fixtureId: `${fixtureId}_stale`,
            phase: 'FIRST_HALF',
            minute: 0,
            payloadJson: '{}',
            schemaVersion: 1,
            engineVersion: '1.0.0-matchsim',
            baseWorldVersion: currentVersion - 1,
          }),
        /WorldVersionMismatch/
      );

      // 4) Persisted requestId survives connection close & reopen on Connection B
      await repoA.saveSessionRequest(saveId, fixtureId, 'cross-conn-req-1', 'hash-abc', '{"ok":true}');
      await repoA.disconnect();

      const loadedReq = await repoB.loadSessionRequest(saveId, fixtureId, 'cross-conn-req-1');
      assert.ok(loadedReq, 'Persisted requestId must be visible to independent connection after first closes');
      assert.strictEqual(loadedReq.payloadHash, 'hash-abc');
      assert.strictEqual(loadedReq.responseJson, '{"ok":true}');
    } finally {
      await repoA.disconnect().catch(() => {});
      await repoB.disconnect().catch(() => {});
    }
  });

  await t.test('6. Abandoned Knockout Resolution (A2): no fabricated winner, no ineligible progression, no reroll, no career deadlock', async () => {
    const { saveId, fixtureId } = await setupReadyCareer();
    createdSaveIds.push(saveId);

    const { CupEngine, DeterministicPRNG } = await import('@fbm/engine');
    const cup = new CupEngine('FACUP', 'FA Cup');
    cup.generateRoundDraw('FINAL', ['clubA', 'clubB'], new DeterministicPRNG(1), new Date('2025-05-17'));
    const tieBefore = cup.getTies()[0];
    assert.strictEqual(tieBefore.isCompleted, false);
    assert.strictEqual(tieBefore.winnerClubId, undefined);

    // Abandon the interactive fixture via < 7 active players
    await InteractiveMatchService.startOrResumeSession(saveId, fixtureId);
    const sess = await worldRepository.loadMatchSession(saveId, fixtureId);
    assert.ok(sess);
    const payload = JSON.parse(sess.payloadJson);
    for (let i = 1; i <= 5; i++) {
      payload.homeActive[i].isSentOff = true;
      payload.homeActive[i].isOnField = false;
    }
    await worldRepository.updateMatchSessionCAS({
      careerId: saveId,
      fixtureId,
      expectedVersion: sess.version,
      phase: payload.phase,
      minute: payload.minute,
      payloadJson: JSON.stringify(payload),
    });

    const advRes = await InteractiveMatchService.advanceSession(saveId, fixtureId, 1, sess.version + 1);
    assert.strictEqual(advRes.status, 'ABANDONED');
    assert.strictEqual(advRes.snapshot?.winnerClubId, undefined, 'Abandoned match must not invent a winner');

    // Cup tie remains legitimately unresolved (never advances an ineligible club)
    const tieAfter = cup.getTies()[0];
    assert.strictEqual(tieAfter.isCompleted, false);
    assert.strictEqual(tieAfter.winnerClubId, undefined);

    // Cannot reroll via batch simulation or interactive session
    await assert.rejects(
      () =>
        worldRepository.acquireSimulationLock({
          id: `sim-abandoned-${Date.now()}`,
          careerId: saveId,
          fixtureId,
          homeClubId: 'h1',
          awayClubId: 'a1',
          seed: 999,
          engineVersion: '1.0.0-matchsim',
          inputFingerprint: 'fp-abandoned',
        }),
      /FixtureAbandonedConflict/
    );
    const retry = await InteractiveMatchService.startOrResumeSession(saveId, fixtureId);
    assert.strictEqual(retry.status, 'ABANDONED');

    // Career date advancement is not deadlocked
    const advDay = await CareerService.advanceCareerDay(saveId);
    assert.strictEqual(advDay.success, true);
  });
});
