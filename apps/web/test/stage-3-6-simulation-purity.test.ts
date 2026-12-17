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
  isPlayerSuspendedInCompetition,
} from '@fbm/engine';
import type {
  SimPlayer,
  SimClub,
  SimCompetition,
  Fixture,
  DetailedMatchResult,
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
  fixtureId: string = 'STAGE3_6_FIX_01',
  scheduledDate: string = '2024-08-17T15:00:00.000Z',
  competitionId: string = 'GB1',
  seed: number = 7777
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

test('STAGE 3.6.2: Match Simulation Purity & Mutation Decoupling Suite', async (t) => {
  prepareTestDatabase();
  const createdSaveIds: string[] = [];

  const initialDiagnostics = getCoreDbDiagnostics();
  assert.strictEqual(initialDiagnostics.hash, BASELINE_CORE_HASH, 'Initial core DB hash must match baseline');
  assert.strictEqual(initialDiagnostics.saveCount, BASELINE_SAVE_COUNT, 'Initial core DB save count must be 219');
  assert.strictEqual(initialDiagnostics.integrity, 'ok', 'Initial core DB PRAGMA integrity_check must be ok');
  assert.strictEqual(initialDiagnostics.fkViolations, 0, 'Initial core DB foreign keys must have 0 violations');

  t.after(async () => {
    // Teardown test saves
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
  // SUBTEST 1: MatchSimulationService.simulateMatch() is 100% Pure for Player Lifecycle State
  // =========================================================================
  await t.test('1. simulateMatch() updates fixture and standings, but leaves player lifecycle fields 100% unmutated', async () => {
    const saveId = `test_stage3_6_purity_${Date.now()}`;
    createdSaveIds.push(saveId);

    const world = createTestCareerWorld('11', '12', 'STAGE3_6_FIX_01', '2024-08-17T15:00:00.000Z', 'GB1');

    // Setup specific test conditions on players:
    // 1. ARS_1 (starter): 4 yellow cards, 100 condition, 0 fatigue, 85 sharpness, 10 XP
    const ars1 = world.players.find(p => p.id === 'ARS_1')!;
    ars1.yellowCardCount = 4;
    ars1.condition = 100;
    ars1.cumulativeFatigue = 0;
    ars1.matchSharpness = 85;
    ars1.progressionXp = 10;
    ars1.isInjured = false;
    ars1.isSuspended = false;

    // 2. ARS_24 (sitting reserve, not in squad lineup): suspended with 1 match remaining
    const arsSitting = world.players.find(p => p.id === 'ARS_24')!;
    arsSitting.activeSuspensions = [
      {
        id: 'susp_sitting_01',
        scopeType: 'KNOWN_COMPETITION',
        isLegacyUnclassified: false,
        competitionId: 'GB1',
        applicableCompetitionIds: ['GB1'],
        totalMatches: 1,
        matchesRemaining: 1,
        reason: 'RED_CARD',
        startDate: '2024-08-10',
      },
    ];

    await CareerService.saveCareerWorld(saveId, world, createMockMetadata('Purity Manager', '11'));

    // Prepare matchday and mark READY
    await ensureSquadRegistered(saveId, 'STAGE3_6_FIX_01');
    const prep = await MatchdayService.getPreparation(saveId, 'STAGE3_6_FIX_01');
    await MatchdayService.markPreparationReady(saveId, 'STAGE3_6_FIX_01', prep.version);

    // Capture normalized snapshot of all players immediately before calling simulateMatch
    const { world: worldBeforeSim } = await CareerService.loadCareerWorld(saveId);
    const snapshotBefore = new Map<string, {
      condition: number;
      cumulativeFatigue?: number;
      matchSharpness?: number | null;
      progressionXp?: number;
      attributes: Record<string, number>;
      isInjured?: boolean;
      activeInjury?: any;
      isSuspended?: boolean;
      activeSuspensions?: any[];
      yellowCardCount?: number;
      redCardCount?: number;
      suspensionMatchesRemaining?: number;
    }>();

    for (const p of worldBeforeSim.players) {
      snapshotBefore.set(p.id, {
        condition: p.condition,
        cumulativeFatigue: p.cumulativeFatigue,
        matchSharpness: p.matchSharpness,
        progressionXp: p.progressionXp,
        attributes: { ...p.attributes },
        isInjured: p.isInjured,
        activeInjury: p.activeInjury ? JSON.parse(JSON.stringify(p.activeInjury)) : undefined,
        isSuspended: p.isSuspended,
        activeSuspensions: p.activeSuspensions ? JSON.parse(JSON.stringify(p.activeSuspensions)) : [],
        yellowCardCount: p.yellowCardCount,
        redCardCount: p.redCardCount,
        suspensionMatchesRemaining: p.suspensionMatchesRemaining,
      });
    }

    // Call simulateMatch()
    const simResult = await MatchSimulationService.simulateMatch(saveId, 'STAGE3_6_FIX_01');

    // 1. Verify match outcome is valid and completed
    assert.strictEqual(simResult.status, 'COMPLETED');
    assert.strictEqual(typeof simResult.homeScore, 'number');
    assert.strictEqual(typeof simResult.awayScore, 'number');
    assert.ok(simResult.events.length > 0, 'Simulation must produce match events');
    assert.ok(simResult.playerPerformances.length >= 22, 'Simulation must produce performances');

    // 2. Verify simulation record was persisted to SQLite
    const persistedSim = await worldRepository.loadMatchSimulation(saveId, 'STAGE3_6_FIX_01');
    assert.ok(persistedSim, 'Match simulation record must exist in SQLite');
    assert.strictEqual(persistedSim!.status, 'COMPLETED');
    assert.strictEqual(persistedSim!.homeScore, simResult.homeScore);
    assert.strictEqual(persistedSim!.awayScore, simResult.awayScore);

    // 3. Reload world and verify fixture completion and standings
    const { world: reloadedWorld } = await CareerService.loadCareerWorld(saveId);
    const reloadedFix = reloadedWorld.fixtures.find(f => f.id === 'STAGE3_6_FIX_01')!;
    assert.strictEqual(reloadedFix.status, 'COMPLETED');
    assert.strictEqual(reloadedFix.homeScore, simResult.homeScore);
    assert.strictEqual(reloadedFix.awayScore, simResult.awayScore);

    // Verify match events are persisted in career_fixture_archives (S7/S8 contract)
    const archived = await worldRepository.getArchivedFixtureEvents(saveId, 'STAGE3_6_FIX_01');
    assert.ok(archived && archived.matchEventsJson, 'Fixture events must be retrievable from career_fixture_archives');
    assert.strictEqual(archived!.fixtureId, 'STAGE3_6_FIX_01');
    const archivedEvents = JSON.parse(archived!.matchEventsJson);
    assert.strictEqual(archivedEvents.length, simResult.events.length, 'Archived event count must match simulation');
    const isolatedArchive = await worldRepository.getArchivedFixtureEvents(`${saveId}_other`, 'STAGE3_6_FIX_01');
    assert.strictEqual(isolatedArchive, null, 'Archived events must remain career-isolated');

    const standings = reloadedWorld.competitionManager.getStandings('GB1');
    const homeStanding = standings.find(s => s.clubId === '11')!;
    const awayStanding = standings.find(s => s.clubId === '12')!;
    assert.strictEqual(homeStanding.played, 1, 'Home club must have played 1 match');
    assert.strictEqual(awayStanding.played, 1, 'Away club must have played 1 match');

    // 4. PURITY VERIFICATION: Every single player must be 100% UNMUTATED
    for (const p of reloadedWorld.players) {
      const before = snapshotBefore.get(p.id)!;
      assert.ok(before, `Baseline snapshot must exist for player ${p.id}`);

      // Condition, fatigue, sharpness, XP
      assert.strictEqual(
        p.condition,
        before.condition,
        `Player ${p.id} condition must be unmutated by simulateMatch (expected ${before.condition}, got ${p.condition})`
      );
      assert.strictEqual(
        p.cumulativeFatigue ?? 0,
        before.cumulativeFatigue ?? 0,
        `Player ${p.id} cumulativeFatigue must be unmutated by simulateMatch`
      );
      assert.strictEqual(
        p.matchSharpness,
        before.matchSharpness,
        `Player ${p.id} matchSharpness must be unmutated by simulateMatch`
      );
      assert.strictEqual(
        p.progressionXp ?? 0,
        before.progressionXp ?? 0,
        `Player ${p.id} progressionXp must be unmutated by simulateMatch`
      );

      // Attributes
      for (const [attrName, attrVal] of Object.entries(p.attributes)) {
        assert.strictEqual(
          attrVal,
          before.attributes[attrName],
          `Player ${p.id} attribute ${attrName} must be unmutated by simulateMatch`
        );
      }

      // Injury state
      assert.strictEqual(
        p.isInjured,
        before.isInjured,
        `Player ${p.id} isInjured must be unmutated by simulateMatch`
      );
      assert.deepStrictEqual(
        p.activeInjury,
        before.activeInjury,
        `Player ${p.id} activeInjury must be unmutated by simulateMatch`
      );

      // Disciplinary & suspension state
      assert.strictEqual(
        p.isSuspended,
        before.isSuspended,
        `Player ${p.id} isSuspended must be unmutated by simulateMatch`
      );
      assert.strictEqual(
        p.yellowCardCount ?? 0,
        before.yellowCardCount ?? 0,
        `Player ${p.id} yellowCardCount must be unmutated by simulateMatch`
      );
      assert.strictEqual(
        p.redCardCount ?? 0,
        before.redCardCount ?? 0,
        `Player ${p.id} redCardCount must be unmutated by simulateMatch`
      );
      assert.strictEqual(
        p.suspensionMatchesRemaining ?? 0,
        before.suspensionMatchesRemaining ?? 0,
        `Player ${p.id} suspensionMatchesRemaining must be unmutated by simulateMatch`
      );
      assert.deepStrictEqual(
        p.activeSuspensions ?? [],
        before.activeSuspensions ?? [],
        `Player ${p.id} activeSuspensions must be unmutated by simulateMatch`
      );
    }

    // Specific assertions on key players:
    const reloadedArs1 = reloadedWorld.players.find(p => p.id === 'ARS_1')!;
    assert.strictEqual(reloadedArs1.condition, 100, 'Starter condition must still be 100');
    assert.strictEqual(reloadedArs1.yellowCardCount, 4, 'Starter cards must still be 4');
    assert.strictEqual(reloadedArs1.isSuspended, false, 'Starter must not be suspended');

    const reloadedArsSitting = reloadedWorld.players.find(p => p.id === 'ARS_24')!;
    const sittingSuspCheck = isPlayerSuspendedInCompetition(reloadedArsSitting, 'GB1');
    assert.strictEqual(sittingSuspCheck.suspended, true, 'Sitting player must still be suspended in GB1');
    assert.strictEqual(reloadedArsSitting.activeSuspensions?.[0]?.matchesRemaining, 1, 'Sitting ban must NOT be decremented by simulateMatch');
  });

  // =========================================================================
  // SUBTEST 2: Authoritative PostMatchProcessingService Mutates State Exactly Once
  // =========================================================================
  await t.test('2. PostMatchProcessingService is the sole owner of mutations, applying them cleanly after simulation', async () => {
    const saveId = `test_stage3_6_pipeline_owner_${Date.now()}`;
    createdSaveIds.push(saveId);

    const world = createTestCareerWorld('11', '12', 'STAGE3_6_FIX_02', '2024-08-17T15:00:00.000Z', 'GB1');

    // ARS_24 sitting suspended
    const arsSitting = world.players.find(p => p.id === 'ARS_24')!;
    arsSitting.activeSuspensions = [
      {
        id: 'susp_sitting_02',
        scopeType: 'KNOWN_COMPETITION',
        isLegacyUnclassified: false,
        competitionId: 'GB1',
        applicableCompetitionIds: ['GB1'],
        totalMatches: 1,
        matchesRemaining: 1,
        reason: 'RED_CARD',
        startDate: '2024-08-10',
      },
    ];

    await CareerService.saveCareerWorld(saveId, world, createMockMetadata('Pipeline Owner Manager', '11'));

    await ensureSquadRegistered(saveId, 'STAGE3_6_FIX_02');
    const prep = await MatchdayService.getPreparation(saveId, 'STAGE3_6_FIX_02');
    await MatchdayService.markPreparationReady(saveId, 'STAGE3_6_FIX_02', prep.version);

    // Run simulation
    await MatchSimulationService.simulateMatch(saveId, 'STAGE3_6_FIX_02');

    // Confirm sitting ban is still 1 before pipeline
    const { world: worldBeforePipeline } = await CareerService.loadCareerWorld(saveId);
    const sittingBefore = worldBeforePipeline.players.find(p => p.id === 'ARS_24')!;
    assert.strictEqual(isPlayerSuspendedInCompetition(sittingBefore, 'GB1').suspended, true);
    assert.strictEqual(sittingBefore.activeSuspensions?.[0]?.matchesRemaining, 1);

    // Now execute PostMatchProcessingService
    const result = await PostMatchProcessingService.processPostMatch(saveId, 'STAGE3_6_FIX_02');
    assert.strictEqual(result.record.status, 'COMPLETED');

    // Verify mutations happened under the pipeline
    const { world: worldAfterPipeline } = await CareerService.loadCareerWorld(saveId);
    const sittingAfter = worldAfterPipeline.players.find(p => p.id === 'ARS_24')!;

    // Sitting ban was served by the pipeline (and ONLY once by the pipeline)
    assert.strictEqual(isPlayerSuspendedInCompetition(sittingAfter, 'GB1').suspended, false);
    assert.strictEqual(sittingAfter.activeSuspensions?.length ?? 0, 0);

    // Check that participating starters experienced fatigue/condition decay under the pipeline
    const starterAfter = worldAfterPipeline.players.find(p => p.id === 'ARS_1')!;
    assert.ok(starterAfter.condition < 100, `Starter condition must have decayed under pipeline (was 100, now ${starterAfter.condition})`);
  });

  // =========================================================================
  // SUBTEST 3: Repeated simulateMatch() Calls Are Idempotent & Non-Mutating
  // =========================================================================
  await t.test('3. Calling simulateMatch() repeatedly returns cached simulation without duplicate standings or mutations', async () => {
    const saveId = `test_stage3_6_idempotency_${Date.now()}`;
    createdSaveIds.push(saveId);

    const world = createTestCareerWorld('11', '12', 'STAGE3_6_FIX_03', '2024-08-17T15:00:00.000Z', 'GB1');
    await CareerService.saveCareerWorld(saveId, world, createMockMetadata('Idempotency Manager', '11'));

    await ensureSquadRegistered(saveId, 'STAGE3_6_FIX_03');
    const prep = await MatchdayService.getPreparation(saveId, 'STAGE3_6_FIX_03');
    await MatchdayService.markPreparationReady(saveId, 'STAGE3_6_FIX_03', prep.version);

    const res1 = await MatchSimulationService.simulateMatch(saveId, 'STAGE3_6_FIX_03');
    const res2 = await MatchSimulationService.simulateMatch(saveId, 'STAGE3_6_FIX_03');

    assert.strictEqual(res1.simulationId, res2.simulationId);
    assert.strictEqual(res1.homeScore, res2.homeScore);
    assert.strictEqual(res1.awayScore, res2.awayScore);

    const { world: finalWorld } = await CareerService.loadCareerWorld(saveId);
    const standings = finalWorld.competitionManager.getStandings('GB1');
    const homeStanding = standings.find(s => s.clubId === '11')!;
    assert.strictEqual(homeStanding.played, 1, 'Match count must remain exactly 1 after repeated call');
  });
});
