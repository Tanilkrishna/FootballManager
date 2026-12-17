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
  FootballWorld,
  AIManager,
  ManagerProfileFactory,
  DisciplinaryEngine,
  isPlayerAvailableForSelection,
} from '@fbm/engine';
import type {
  SimPlayer,
  SimClub,
  SimCompetition,
  Fixture,
  DetailedMatchResult,
  GranularActiveSuspension,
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
    activeSuspensions: [],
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
  fixtureId: string = 'STAGE3_5_FIX_01',
  scheduledDate: string = '2024-08-17T15:00:00.000Z',
  competitionId: string = 'GB1',
  seed: number = 5555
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
  };

  const clCompetition: SimCompetition = {
    id: 'CL',
    name: 'UEFA Champions League',
    code: 'UCL',
    country: 'Europe',
    tier: 1,
    reputation: 95,
    format: 'GROUP_KNOCKOUT',
    teamsCount: 2,
    relegationSlots: 0,
    promotionSlots: 0,
    continentalSlots: 0,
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
    competitionId,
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
    [plCompetition, clCompetition],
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

async function prepareAndSimulateFixture(saveId: string, fixtureId: string) {
  await ensureSquadRegistered(saveId, fixtureId);
  const prep = await MatchdayService.getPreparation(saveId, fixtureId);
  await MatchdayService.markPreparationReady(saveId, fixtureId, prep.version);
  return await MatchSimulationService.simulateMatch(saveId, fixtureId);
}

test('STAGE 3.5 — Competition-Specific Disciplinary Pipeline Integration Suite', async (t) => {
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
  // SUBTEST 1: Post-Match Pipeline Card Recording & Persistence
  // =========================================================================
  await t.test('1. Post-match pipeline detects RED_CARD event, creates GranularActiveSuspension, and commits atomically', async () => {
    const saveId = `test_stage3_5_pipeline_${Date.now()}`;
    createdSaveIds.push(saveId);

    const world = createTestCareerWorld('11', '12', 'STAGE3_5_FIX_01', '2024-08-17T15:00:00.000Z', 'GB1');
    await CareerService.saveCareerWorld(saveId, world, createMockMetadata('Discipline Manager', '11'));

    await prepareAndSimulateFixture(saveId, 'STAGE3_5_FIX_01');

    // Inject a RED_CARD event into the simulation payload
    const simRecord = (await worldRepository.loadMatchSimulation(saveId, 'STAGE3_5_FIX_01'))!;
    const simResult: DetailedMatchResult = JSON.parse(simRecord.payloadJson);

    const redPlayerId = 'ARS_1'; // Star starter
    simResult.events.push({
      id: 'red_event_01',
      sequenceNumber: simResult.events.length + 1,
      minute: 65,
      second: 30,
      phase: 'SECOND_HALF',
      type: 'RED_CARD',
      teamId: '11',
      primaryPlayerId: redPlayerId,
      primaryPlayerName: 'ARS Player 1',
      detail: 'Red card: Serious foul play with straight red',
    });

    await worldRepository.client.$executeRawUnsafe(
      `UPDATE match_simulations SET payload_json = ? WHERE career_id = ? AND fixture_id = ?`,
      JSON.stringify(simResult),
      saveId,
      'STAGE3_5_FIX_01'
    );

    const { version: preVersion } = await CareerService.loadCareerWorld(saveId);

    // Execute post-match processing
    const result = await PostMatchProcessingService.processPostMatch(saveId, 'STAGE3_5_FIX_01');
    assert.strictEqual(result.alreadyCompleted, false);
    assert.strictEqual(result.record.status, 'COMPLETED');
    assert.strictEqual(result.record.fencingVersion, 1);

    // Verify stageData recorded disciplinary event
    const payload = JSON.parse(result.record.payloadJson);
    const stageData = payload.stageData;
    assert.ok(stageData.discipline);
    assert.ok(stageData.discipline.recordedCount >= 1);
    const redRecord = stageData.discipline.recorded.find((r: any) => r.playerId === redPlayerId && r.cardType === 'RED_CARD');
    assert.ok(redRecord, 'Disciplinary record for red card player must exist in stageData');
    assert.strictEqual(redRecord.playerId, redPlayerId);
    assert.strictEqual(redRecord.cardType, 'RED_CARD');

    // Load persisted world and verify player disciplinary state
    const { world: worldAfter, version: postVersion } = await CareerService.loadCareerWorld(saveId);
    assert.strictEqual(postVersion, preVersion + 1, 'Version must increment by exactly 1 in atomic CAS transaction');

    const penalizedPlayer = worldAfter.players.find(p => p.id === redPlayerId)!;
    assert.ok(penalizedPlayer.activeSuspensions);
    assert.strictEqual(penalizedPlayer.activeSuspensions.length, 1);

    const susp = penalizedPlayer.activeSuspensions[0] as GranularActiveSuspension;
    assert.strictEqual(susp.scopeType, 'KNOWN_COMPETITION');
    assert.strictEqual(susp.competitionId, 'GB1');
    assert.strictEqual(susp.reason, 'RED_CARD');
    assert.strictEqual(susp.matchesRemaining, 3);
    assert.strictEqual(susp.totalMatches, 3);

    // Canonical projection check
    assert.strictEqual(penalizedPlayer.isSuspended, false);
    assert.strictEqual(isPlayerAvailableForSelection(penalizedPlayer, 'GB1').available, false);
    assert.strictEqual(isPlayerAvailableForSelection(penalizedPlayer, 'CL').available, true);
  });

  // =========================================================================
  // SUBTEST 2: Strict Idempotency on Repeated Processing
  // =========================================================================
  await t.test('2. Strict Idempotency: Repeated post-match calls return alreadyCompleted with zero card/ban duplication', async () => {
    const saveId = `test_stage3_5_idemp_${Date.now()}`;
    createdSaveIds.push(saveId);

    const world = createTestCareerWorld('11', '12', 'STAGE3_5_FIX_IDEMP', '2024-08-17T15:00:00.000Z', 'GB1');
    await CareerService.saveCareerWorld(saveId, world, createMockMetadata('Idemp Manager', '11'));

    await prepareAndSimulateFixture(saveId, 'STAGE3_5_FIX_IDEMP');

    // First post-match execution
    const res1 = await PostMatchProcessingService.processPostMatch(saveId, 'STAGE3_5_FIX_IDEMP');
    assert.strictEqual(res1.alreadyCompleted, false);

    const { world: world1, version: version1 } = await CareerService.loadCareerWorld(saveId);
    const yellowCount1 = world1.players.map(p => p.yellowCardCount || 0);
    const suspensions1 = world1.players.map(p => p.activeSuspensions?.length || 0);

    // Second post-match execution (repeat)
    const res2 = await PostMatchProcessingService.processPostMatch(saveId, 'STAGE3_5_FIX_IDEMP');
    assert.strictEqual(res2.alreadyCompleted, true);
    assert.strictEqual(res2.record.status, 'COMPLETED');

    const { world: world2, version: version2 } = await CareerService.loadCareerWorld(saveId);
    assert.strictEqual(version2, version1, 'Save version must NOT advance on repeat call');

    const yellowCount2 = world2.players.map(p => p.yellowCardCount || 0);
    const suspensions2 = world2.players.map(p => p.activeSuspensions?.length || 0);

    assert.deepStrictEqual(yellowCount2, yellowCount1, 'Yellow card counts must not change on repeat execution');
    assert.deepStrictEqual(suspensions2, suspensions1, 'Suspensions must not change on repeat execution');
  });

  // =========================================================================
  // SUBTEST 3: Serving Suspensions in Post-Match Pipeline
  // =========================================================================
  await t.test('3. Serving Suspensions: Non-participating player serves ban during matching competition fixture', async () => {
    const saveId = `test_stage3_5_serve_${Date.now()}`;
    createdSaveIds.push(saveId);

    const world = createTestCareerWorld('11', '12', 'STAGE3_5_FIX_SERVE', '2024-08-17T15:00:00.000Z', 'GB1');

    // Give a reserve player a 2-match ban in GB1 (ARS_20 is not a starter)
    const reservePlayer = world.players.find(p => p.id === 'ARS_20')!;
    const testSusp: GranularActiveSuspension = {
      id: 'susp_initial_serve_test',
      scopeType: 'KNOWN_COMPETITION',
      isLegacyUnclassified: false,
      competitionId: 'GB1',
      matchesRemaining: 2,
      totalMatches: 2,
      reason: 'RED_CARD',
      startDate: '2024-08-16',
    };
    reservePlayer.activeSuspensions = [testSusp];

    await CareerService.saveCareerWorld(saveId, world, createMockMetadata('Serve Manager', '11'));

    // Simulate match; ARS_20 is not picked in starting XI
    await prepareAndSimulateFixture(saveId, 'STAGE3_5_FIX_SERVE');

    // Run post-match processing
    const res = await PostMatchProcessingService.processPostMatch(saveId, 'STAGE3_5_FIX_SERVE');
    assert.strictEqual(res.alreadyCompleted, false);

    // Verify ban was served: matchesRemaining decreased from 2 to 1
    const { world: worldAfter } = await CareerService.loadCareerWorld(saveId);
    const reserveAfter = worldAfter.players.find(p => p.id === 'ARS_20')!;
    assert.ok(reserveAfter.activeSuspensions);
    assert.strictEqual(reserveAfter.activeSuspensions.length, 1);
    assert.strictEqual(
      (reserveAfter.activeSuspensions[0] as GranularActiveSuspension).matchesRemaining,
      1,
      'Matches remaining must decrement by 1 after sitting out fixture'
    );
  });

  // =========================================================================
  // SUBTEST 4: Competition Isolation in Post-Match Pipeline
  // =========================================================================
  await t.test('4. Post-Match Competition Isolation: Premier League ban is NOT served in Champions League fixture', async () => {
    const saveId = `test_stage3_5_ucl_${Date.now()}`;
    createdSaveIds.push(saveId);

    // Create a Champions League fixture ('CL')
    const world = createTestCareerWorld('11', '12', 'STAGE3_5_FIX_UCL', '2024-09-17T19:45:00.000Z', 'CL');

    // Give reserve player an active GB1 (Premier League) ban with 2 matches remaining
    const reservePlayer = world.players.find(p => p.id === 'ARS_20')!;
    const plSusp: GranularActiveSuspension = {
      id: 'susp_pl_ucl_isolation',
      scopeType: 'KNOWN_COMPETITION',
      isLegacyUnclassified: false,
      competitionId: 'GB1',
      matchesRemaining: 2,
      totalMatches: 2,
      reason: 'RED_CARD',
      startDate: '2024-08-16',
    };
    reservePlayer.activeSuspensions = [plSusp];

    await CareerService.saveCareerWorld(saveId, world, createMockMetadata('UCL Manager', '11'));

    // Simulate CL match
    await prepareAndSimulateFixture(saveId, 'STAGE3_5_FIX_UCL');

    // Process post-match
    await PostMatchProcessingService.processPostMatch(saveId, 'STAGE3_5_FIX_UCL');

    // Verify that the GB1 ban was NOT served in a CL fixture!
    const { world: worldAfter } = await CareerService.loadCareerWorld(saveId);
    const reserveAfter = worldAfter.players.find(p => p.id === 'ARS_20')!;
    assert.ok(reserveAfter.activeSuspensions);
    assert.strictEqual(
      (reserveAfter.activeSuspensions[0] as GranularActiveSuspension).matchesRemaining,
      2,
      'GB1 suspension matches remaining must remain strictly unchanged after CL fixture'
    );
  });
});
