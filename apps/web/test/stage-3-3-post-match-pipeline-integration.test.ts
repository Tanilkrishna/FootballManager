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
  RecoveryEngine,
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
    matchSharpness: null,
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
      naturalFitness: 75,
      pace: ovr,
      stamina: 70,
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
      squad.push(createMockPlayer(`${prefix}_${idx}`, clubId, `${prefix} Player ${idx}`, pos, 78, 22 + (idx % 6)));
      idx++;
    }
  }
  return squad;
}

function createTestCareerWorld(
  humanClubId: string = '11',
  aiClubId: string = '12',
  fixtureId: string = 'STAGE3_FIX_01',
  scheduledDate: string = '2024-08-17T15:00:00.000Z',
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
    scheduledDate,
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

test('STAGE 3.3 — Condition Decay, Fatigue & Match Sharpness Integration Suite', async (t) => {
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
  });

  // =========================================================================
  // SUBTEST 1: Post-Match Pipeline Execution: Condition, Fatigue & Sharpness Mutations
  // =========================================================================
  await t.test('1. Post-match pipeline executes condition decay, fatigue accumulation, sharpness gain, and XP progression', async () => {
    const saveId = `test_stage3_pipeline_${Date.now()}`;
    createdSaveIds.push(saveId);

    const world = createTestCareerWorld('11', '12', 'STAGE3_FIX_01');
    await CareerService.saveCareerWorld(saveId, world, createMockMetadata('Manager Pipeline', '11'));

    // Verify initial condition and fatigue
    const initialArsenalStarters = world.players.filter(p => p.clubId === '11').slice(0, 11);
    for (const p of initialArsenalStarters) {
      assert.strictEqual(p.condition, 100, 'Initial condition must be 100');
      assert.strictEqual(p.cumulativeFatigue, 0, 'Initial cumulativeFatigue must be 0');
      assert.strictEqual(p.matchSharpness, null, 'Initial matchSharpness must be null');
      assert.strictEqual(p.progressionXp, 0, 'Initial progressionXp must be 0');
    }

    // Simulate match
    const simResult = await prepareAndSimulateFixture(saveId, 'STAGE3_FIX_01');
    assert.strictEqual(simResult.status, 'COMPLETED');

    const { version: preVersion } = await CareerService.loadCareerWorld(saveId);

    // Execute post-match processing
    const execResult = await PostMatchProcessingService.processPostMatch(saveId, 'STAGE3_FIX_01');
    assert.strictEqual(execResult.alreadyCompleted, false);
    assert.strictEqual(execResult.record.status, 'COMPLETED');
    assert.ok(execResult.stageResults, 'Stage results must be present');

    // Verify stage results metadata
    const condFatigueStage = execResult.stageResults?.conditionAndFatigue as any;
    assert.ok(condFatigueStage, 'Condition and fatigue stage results must be recorded');
    assert.ok(condFatigueStage.updatedCount > 0, 'Should have updated players');

    const progStage = execResult.stageResults?.progression as any;
    assert.ok(progStage, 'Progression stage results must be recorded');
    assert.ok(progStage.updatedCount > 0, 'Should have progressed players who played minutes');

    // Verify persisted career world state
    const { world: updatedWorld, version: updatedVersion } = await CareerService.loadCareerWorld(saveId);
    assert.strictEqual(updatedVersion, preVersion + 1, `Save version must have atomically incremented from ${preVersion} to ${preVersion + 1}`);

    // Find players who actually played minutes
    const simRecord = await worldRepository.loadMatchSimulation(saveId, 'STAGE3_FIX_01');
    const parsedSim = JSON.parse(simRecord!.payloadJson);
    const playedPerfMap = new Map<string, any>(
      parsedSim.playerPerformances.map((perf: any) => [perf.playerId, perf])
    );

    for (const p of updatedWorld.players) {
      const perf = playedPerfMap.get(p.id);
      if (perf && perf.minutesPlayed > 0) {
        // Player participated in match
        assert.ok(p.condition! < 100, `Player ${p.name} played ${perf.minutesPlayed} mins, condition (${p.condition}) must be < 100`);
        assert.ok((p.cumulativeFatigue ?? 0) > 0, `Player ${p.name} cumulativeFatigue (${p.cumulativeFatigue}) must be > 0`);
        assert.ok(p.matchSharpness !== null && p.matchSharpness !== undefined && p.matchSharpness > 50, `Player ${p.name} matchSharpness (${p.matchSharpness}) must be > 50`);
        assert.ok((p.progressionXp ?? 0) > 0, `Player ${p.name} progressionXp (${p.progressionXp}) must be > 0`);
      } else if (p.clubId === '11') {
        // Unused squad player
        assert.strictEqual(p.condition, 100, `Unused player ${p.name} condition must remain 100`);
        assert.strictEqual(p.cumulativeFatigue, 0, `Unused player ${p.name} fatigue must remain 0`);
        assert.strictEqual(p.matchSharpness, null, `Unused player ${p.name} sharpness must remain null`);
      }
    }
  });

  // =========================================================================
  // SUBTEST 2: Atomic CAS Concurrency & Transaction Atomicity
  // =========================================================================
  await t.test('2. Atomic CAS snapshot persistence commits snapshot and completed record together, or rolls back on conflict', async () => {
    const saveId = `test_stage3_cas_${Date.now()}`;
    createdSaveIds.push(saveId);

    const world = createTestCareerWorld('11', '12', 'STAGE3_FIX_CAS');
    await CareerService.saveCareerWorld(saveId, world, createMockMetadata('CAS Manager', '11'));
    await prepareAndSimulateFixture(saveId, 'STAGE3_FIX_CAS');

    // Acquire lock manually
    const lock = await worldRepository.acquirePostMatchLock({ careerId: saveId, fixtureId: 'STAGE3_FIX_CAS' });
    const token = lock.record.lockToken!;
    const fencingVersion = lock.record.fencingVersion;

    await worldRepository.startPostMatchProcessing({
      careerId: saveId,
      fixtureId: 'STAGE3_FIX_CAS',
      lockToken: token,
      fencingVersion,
    });

    // Test CAS Conflict: Simulate concurrent update bumping save_games version from 1 to 2
    await worldRepository.client.$executeRawUnsafe(
      `UPDATE save_games SET version = 99 WHERE id = ?`,
      saveId
    );

    // Attempting commit with expectedVersion = 1 must throw ConcurrencyConflictError
    await assert.rejects(
      async () => {
        await worldRepository.commitPostMatchProcessing({
          careerId: saveId,
          fixtureId: 'STAGE3_FIX_CAS',
          lockToken: token,
          fencingVersion,
          payloadJson: JSON.stringify({ test: 'cas_conflict' }),
          worldSnapshotParams: {
            saveId,
            name: 'CAS Manager - Arsenal FC',
            season: '2024/2025',
            currentDate: '2024-08-17',
            payloadJson: '{}',
            expectedVersion: 1, // Stale version!
          },
        });
      },
      /ConcurrencyConflict/
    );

    // Verify PostMatchProcessing record remains PROCESSING (did not commit)
    const procRecord = (await worldRepository.loadPostMatchProcessing(saveId, 'STAGE3_FIX_CAS'))!;
    assert.strictEqual(procRecord.status, 'PROCESSING');
    assert.strictEqual(procRecord.completedAt, null);
  });

  // =========================================================================
  // SUBTEST 3: Strict Idempotency: Duplicate Post-Match Calls Cause Zero Side Effects
  // =========================================================================
  await t.test('3. Strict Idempotency: Repeated processing calls return alreadyCompleted with zero duplicate mutations', async () => {
    const saveId = `test_stage3_idemp_${Date.now()}`;
    createdSaveIds.push(saveId);

    const world = createTestCareerWorld('11', '12', 'STAGE3_FIX_IDEMP');
    await CareerService.saveCareerWorld(saveId, world, createMockMetadata('Idemp Manager', '11'));
    await prepareAndSimulateFixture(saveId, 'STAGE3_FIX_IDEMP');

    const { version: preVersion } = await CareerService.loadCareerWorld(saveId);

    // First call
    const run1 = await PostMatchProcessingService.processPostMatch(saveId, 'STAGE3_FIX_IDEMP');
    assert.strictEqual(run1.alreadyCompleted, false);
    assert.strictEqual(run1.record.status, 'COMPLETED');

    const { world: worldAfterRun1, version: version1 } = await CareerService.loadCareerWorld(saveId);
    assert.strictEqual(version1, preVersion + 1);

    // Record player states after run 1
    const playerSnapshot1 = worldAfterRun1.players.map(p => ({
      id: p.id,
      condition: p.condition,
      fatigue: p.cumulativeFatigue,
      sharpness: p.matchSharpness,
      xp: p.progressionXp,
    }));

    // Second call
    const run2 = await PostMatchProcessingService.processPostMatch(saveId, 'STAGE3_FIX_IDEMP');
    assert.strictEqual(run2.alreadyCompleted, true);
    assert.strictEqual(run2.record.id, run1.record.id);

    // Third call
    const run3 = await PostMatchProcessingService.processPostMatch(saveId, 'STAGE3_FIX_IDEMP');
    assert.strictEqual(run3.alreadyCompleted, true);

    // Verify career world state is completely untouched (no double-counting)
    const { world: worldAfterRun3, version: version3 } = await CareerService.loadCareerWorld(saveId);
    assert.strictEqual(version3, version1, 'Save version must remain unchanged on idempotent calls');

    const playerSnapshot3 = worldAfterRun3.players.map(p => ({
      id: p.id,
      condition: p.condition,
      fatigue: p.cumulativeFatigue,
      sharpness: p.matchSharpness,
      xp: p.progressionXp,
    }));

    assert.deepStrictEqual(playerSnapshot1, playerSnapshot3, 'Player states must be identical (zero double counting)');
  });

  // =========================================================================
  // SUBTEST 4: Lease Expiration Rollback & Safe Reclamation
  // =========================================================================
  await t.test('4. Lease expiration aborts commit, rolls back transaction, and allows clean reclaimer completion', async () => {
    const saveId = `test_stage3_reclaim_${Date.now()}`;
    createdSaveIds.push(saveId);

    const world = createTestCareerWorld('11', '12', 'STAGE3_FIX_RECLAIM');
    await CareerService.saveCareerWorld(saveId, world, createMockMetadata('Reclaim Manager', '11'));
    await prepareAndSimulateFixture(saveId, 'STAGE3_FIX_RECLAIM');

    // Worker 1 acquires lock
    const worker1Lock = await worldRepository.acquirePostMatchLock({
      careerId: saveId,
      fixtureId: 'STAGE3_FIX_RECLAIM',
      lockTimeoutMs: 1000,
    });
    const token1 = worker1Lock.record.lockToken!;
    const version1 = worker1Lock.record.fencingVersion;

    await worldRepository.startPostMatchProcessing({
      careerId: saveId,
      fixtureId: 'STAGE3_FIX_RECLAIM',
      lockToken: token1,
      fencingVersion: version1,
    });

    // Deterministically expire Worker 1's lease
    await worldRepository.client.$executeRawUnsafe(
      `UPDATE post_match_processing SET lease_expires_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-5 seconds') WHERE career_id = ? AND fixture_id = ?`,
      saveId,
      'STAGE3_FIX_RECLAIM'
    );

    const { version: preVersion } = await CareerService.loadCareerWorld(saveId);

    // Worker 1 attempts commit with expired lease -> StaleFencingTokenError
    await assert.rejects(
      async () => {
        await worldRepository.commitPostMatchProcessing({
          careerId: saveId,
          fixtureId: 'STAGE3_FIX_RECLAIM',
          lockToken: token1,
          fencingVersion: version1,
          payloadJson: JSON.stringify({ staleWorker: true }),
          worldSnapshotParams: {
            saveId,
            name: 'Reclaim Manager - Arsenal FC',
            season: '2024/2025',
            currentDate: '2024-08-17',
            payloadJson: '{}',
            expectedVersion: preVersion,
          },
        });
      },
      /StaleFencingToken/
    );

    // Verify save_games version is still preVersion (rolled back!)
    const currentSave = await worldRepository.loadWorldSnapshotWithMeta(saveId);
    assert.strictEqual(currentSave!.version, preVersion, `Save version must remain ${preVersion} after transaction rollback`);

    // Worker 2 (reclaimer) acquires lock and completes post-match pipeline cleanly
    const reclaimerResult = await PostMatchProcessingService.processPostMatch(saveId, 'STAGE3_FIX_RECLAIM');
    assert.strictEqual(reclaimerResult.reclaimed, true, 'Worker 2 must have reclaimed the expired lease');
    assert.strictEqual(reclaimerResult.record.status, 'COMPLETED');
    assert.strictEqual(reclaimerResult.record.fencingVersion, version1 + 1);

    // Verify save_games updated cleanly by reclaimer to preVersion + 1
    const finalSave = await worldRepository.loadWorldSnapshotWithMeta(saveId);
    assert.strictEqual(finalSave!.version, preVersion + 1, `Reclaimer must successfully increment save version to ${preVersion + 1}`);
  });

  // =========================================================================
  // SUBTEST 5: Congestion Fatigue Multiplier (<48h vs >72h)
  // =========================================================================
  await t.test('5. Fixture congestion (<48h) applies +50% severe fatigue multiplier', async () => {
    const playerYoung = createMockPlayer('TEST_P1', '11', 'Young Gun', 'CM', 78, 21);
    const playerVeteran = createMockPlayer('TEST_P2', '11', 'Old Master', 'CM', 78, 33);

    const normalFixtures: Fixture[] = [
      {
        id: 'PREV_FIX',
        competitionId: 'GB1',
        season: '2024/2025',
        round: 1,
        homeClubId: '11',
        awayClubId: '99',
        scheduledDate: '2024-08-10T15:00:00.000Z', // 7 days prior (>72h)
        status: 'COMPLETED',
        homeScore: 1,
        awayScore: 0,
        isVerified: true,
      },
    ];

    const congestedFixtures: Fixture[] = [
      {
        id: 'PREV_FIX_CONGESTED',
        competitionId: 'GB1',
        season: '2024/2025',
        round: 1,
        homeClubId: '11',
        awayClubId: '99',
        scheduledDate: '2024-08-16T15:00:00.000Z', // 24 hours prior (<48h)
        status: 'COMPLETED',
        homeScore: 1,
        awayScore: 0,
        isVerified: true,
      },
    ];

    const matchDate = new Date('2024-08-17T15:00:00.000Z');

    const normalFatigueYoung = RecoveryEngine.calculateMatchFatigueAccumulation(
      playerYoung,
      90,
      matchDate,
      normalFixtures
    );

    const congestedFatigueYoung = RecoveryEngine.calculateMatchFatigueAccumulation(
      playerYoung,
      90,
      matchDate,
      congestedFixtures
    );

    // Base fatigue 14 * 0.9 (age 21) = 12.6. Congested = 12.6 * 1.5 = 18.9 (~19)
    assert.ok(
      congestedFatigueYoung > normalFatigueYoung,
      `Congested fatigue (${congestedFatigueYoung}) must exceed normal fatigue (${normalFatigueYoung})`
    );
    assert.strictEqual(
      Math.round(congestedFatigueYoung / normalFatigueYoung * 10) / 10,
      1.5,
      'Congestion ratio must be approximately 1.5 (+50%)'
    );

    // Veteran accumulates even higher fatigue due to age factor
    const normalFatigueVeteran = RecoveryEngine.calculateMatchFatigueAccumulation(
      playerVeteran,
      90,
      matchDate,
      normalFixtures
    );
    assert.ok(
      normalFatigueVeteran > normalFatigueYoung,
      `Veteran fatigue (${normalFatigueVeteran}) must exceed young fatigue (${normalFatigueYoung})`
    );
  });

  // =========================================================================
  // SUBTEST 6: Rest Day Recovery, Chronic Fatigue Ceiling & Sharpness Decay
  // =========================================================================
  await t.test('6. Non-match days: RecoveryEngine dissipates chronic fatigue, recovers condition towards ceiling, and decays sharpness', async () => {
    const player = createMockPlayer('REST_P1', '11', 'Tired Star', 'ST', 80, 26);
    player.condition = 55;
    player.cumulativeFatigue = 60; // High chronic fatigue
    player.matchSharpness = 85;

    // Condition ceiling for 60 fatigue: max(60, 100 - round(60 * 0.4)) = 100 - 24 = 76
    const ceiling = RecoveryEngine.getConditionCeiling(player.cumulativeFatigue);
    assert.strictEqual(ceiling, 76, 'Ceiling for 60 fatigue must be 76');

    // Simulate 1 day of recovery
    const [day1Result] = RecoveryEngine.simulateDayRecovery([player], 1);

    assert.ok((day1Result.fatigueDissipated ?? 0) > 0, 'Fatigue must dissipate on rest day');
    assert.ok(player.cumulativeFatigue < 60, 'Cumulative fatigue must decrease');
    assert.ok(player.condition > 55, 'Condition must increase');
    assert.ok(player.condition <= (day1Result.conditionCeiling ?? 100), 'Condition must not exceed condition ceiling');
    assert.strictEqual(player.matchSharpness, 84, 'Match sharpness must decay by 1.0 point on inactivity day');

    // Simulate 10 days of rest
    RecoveryEngine.simulateDayRecovery([player], 10);
    assert.ok(player.cumulativeFatigue < 20, '10 days of rest should dissipate substantial fatigue');
    assert.ok(player.condition >= 90, 'Condition should recover close to full');
    assert.ok(player.matchSharpness! <= 75, 'Sharpness should decay across 10 days of inactivity');

    // Inactivity decay floor check (floor is 35)
    player.matchSharpness = 36;
    RecoveryEngine.simulateDayRecovery([player], 5);
    assert.strictEqual(player.matchSharpness, 35, 'Match sharpness cannot decay below floor of 35');

    // Legacy unmigrated player (matchSharpness = null) remains null without fabrication
    const legacyPlayer = createMockPlayer('LEGACY_P1', '11', 'Legacy Star', 'CB', 78, 25);
    legacyPlayer.matchSharpness = null;
    const [legacyResult] = RecoveryEngine.simulateDayRecovery([legacyPlayer], 3);
    assert.strictEqual(legacyPlayer.matchSharpness, null, 'Legacy player matchSharpness must remain null on rest days');
    assert.strictEqual(legacyResult.newSharpness, null);
  });
});
