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
  InjuryEngine,
  PreMatchValidator,
  isPlayerAvailableForSelection,
} from '@fbm/engine';
import type { SimPlayer, SimClub, SimCompetition, Fixture, DetailedMatchResult } from '@fbm/engine';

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
  fixtureId: string = 'STAGE3_4_FIX_01',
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

test('STAGE 3.4 — Injury Lifecycle & Recovery Integration Suite', async (t) => {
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
  // SUBTEST 1: Post-Match Pipeline Injury Generation & Persistence
  // =========================================================================
  await t.test('1. Post-match pipeline detects INJURY event, generates GranularActiveInjury, and commits atomically', async () => {
    const saveId = `test_stage3_4_pipeline_${Date.now()}`;
    createdSaveIds.push(saveId);

    const world = createTestCareerWorld('11', '12', 'STAGE3_4_FIX_01');
    await CareerService.saveCareerWorld(saveId, world, createMockMetadata('Injury Manager', '11'));

    await prepareAndSimulateFixture(saveId, 'STAGE3_4_FIX_01');

    // Inject an INJURY match event into simulation payload to guarantee test coverage
    const simRecord = (await worldRepository.loadMatchSimulation(saveId, 'STAGE3_4_FIX_01'))!;
    const simResult: DetailedMatchResult = JSON.parse(simRecord.payloadJson);

    const injuredPlayerId = 'ARS_1'; // Star goalkeeper / player
    simResult.events.push({
      id: 'inj_event_01',
      sequenceNumber: simResult.events.length + 1,
      minute: 28,
      second: 15,
      phase: 'FIRST_HALF',
      type: 'INJURY',
      teamId: '11',
      primaryPlayerId: injuredPlayerId,
      primaryPlayerName: 'ARS Player 1',
      detail: 'Injury: ARS Player 1 is down in agony clutching hamstring',
    });

    await worldRepository.client.$executeRawUnsafe(
      `UPDATE match_simulations SET payload_json = ? WHERE career_id = ? AND fixture_id = ?`,
      JSON.stringify(simResult),
      saveId,
      'STAGE3_4_FIX_01'
    );

    const { version: preVersion } = await CareerService.loadCareerWorld(saveId);

    // Run post-match processing
    const execResult = await PostMatchProcessingService.processPostMatch(saveId, 'STAGE3_4_FIX_01');
    assert.strictEqual(execResult.alreadyCompleted, false);
    assert.strictEqual(execResult.record.status, 'COMPLETED');

    // Verify stage results metadata
    const injuryStage = execResult.stageResults?.injuries as any;
    assert.ok(injuryStage, 'Injury stage results must be recorded');
    assert.strictEqual(injuryStage.count, 1);
    assert.strictEqual(injuryStage.injuries[0].playerId, injuredPlayerId);
    assert.ok(injuryStage.injuries[0].daysRemaining > 0);
    assert.ok(injuryStage.injuries[0].description);

    // Verify persisted career world state
    const { world: updatedWorld, version: updatedVersion } = await CareerService.loadCareerWorld(saveId);
    assert.strictEqual(updatedVersion, preVersion + 1, 'Save version must atomically increment');

    const injuredPlayer = updatedWorld.players.find(p => p.id === injuredPlayerId)!;
    assert.ok(injuredPlayer.activeInjury, 'Player must have activeInjury populated');
    assert.strictEqual(injuredPlayer.activeInjury!.isLegacyUnclassified, false);
    assert.strictEqual(injuredPlayer.activeInjury!.status, 'TREATMENT');
    assert.strictEqual(injuredPlayer.isInjured, true);
    assert.strictEqual(injuredPlayer.injuryDaysRemaining, injuredPlayer.activeInjury!.daysRemaining);
    assert.ok(injuredPlayer.condition! <= 45, 'Injured player condition must experience acute drop');
  });

  // =========================================================================
  // SUBTEST 2: Strict Idempotency: Repeated Calls Do Not Duplicate or Heal Injuries
  // =========================================================================
  await t.test('2. Strict Idempotency: Repeated post-match calls return alreadyCompleted with zero injury duplication or mutation', async () => {
    const saveId = `test_stage3_4_idemp_${Date.now()}`;
    createdSaveIds.push(saveId);

    const world = createTestCareerWorld('11', '12', 'STAGE3_4_FIX_IDEMP');
    await CareerService.saveCareerWorld(saveId, world, createMockMetadata('Idemp Injury Manager', '11'));
    await prepareAndSimulateFixture(saveId, 'STAGE3_4_FIX_IDEMP');

    // Run 1
    const run1 = await PostMatchProcessingService.processPostMatch(saveId, 'STAGE3_4_FIX_IDEMP');
    assert.strictEqual(run1.alreadyCompleted, false);

    const { world: worldAfterRun1, version: version1 } = await CareerService.loadCareerWorld(saveId);

    // Run 2 (repeated call)
    const run2 = await PostMatchProcessingService.processPostMatch(saveId, 'STAGE3_4_FIX_IDEMP');
    assert.strictEqual(run2.alreadyCompleted, true);

    // Run 3
    const run3 = await PostMatchProcessingService.processPostMatch(saveId, 'STAGE3_4_FIX_IDEMP');
    assert.strictEqual(run3.alreadyCompleted, true);

    const { world: worldAfterRun3, version: version3 } = await CareerService.loadCareerWorld(saveId);
    assert.strictEqual(version3, version1, 'Save version must remain identical');

    // Verify all players have identical injury status
    for (let i = 0; i < worldAfterRun1.players.length; i++) {
      const p1 = worldAfterRun1.players[i];
      const p3 = worldAfterRun3.players[i];
      assert.strictEqual(p1.isInjured, p3.isInjured);
      assert.strictEqual(p1.injuryDaysRemaining, p3.injuryDaysRemaining);
      assert.deepStrictEqual(p1.activeInjury, p3.activeInjury);
    }
  });

  // =========================================================================
  // SUBTEST 3: Selection Safeguards: Injured Players Rejected by PreMatchValidator & AI Manager
  // =========================================================================
  await t.test('3. Selection Safeguard: PreMatchValidator and AI Manager strictly reject injured players', async () => {
    const saveId = `test_stage3_4_sel_${Date.now()}`;
    createdSaveIds.push(saveId);

    const world = createTestCareerWorld('11', '12', 'STAGE3_4_FIX_SEL');
    const humanStarters = world.players.filter(p => p.clubId === '11').slice(0, 11);
    const injuredStarter = humanStarters[0];

    // Give player an active injury
    InjuryEngine.generateMatchInjury(injuredStarter, {
      forcedType: 'HAMSTRING_STRAIN',
      forcedSeverity: 'MODERATE',
      seed: 9876,
    });

    await CareerService.saveCareerWorld(saveId, world, createMockMetadata('Selection Manager', '11'));

    // Check PreMatchValidator directly with injuredStarter placed in the starting XI
    const prep = await MatchdayService.getPreparation(saveId, 'STAGE3_4_FIX_SEL');
    prep.startingXI[0].playerId = injuredStarter.id;
    const validation = PreMatchValidator.validate({
      saveId,
      world,
      fixtureId: 'STAGE3_4_FIX_SEL',
      clubId: '11',
      preparation: prep,
      expectedVersion: prep.version,
    });

    assert.strictEqual(validation.valid, false, 'Lineup with injured player must be rejected as invalid');
    assert.ok(
      validation.errors.some(e => e.includes(injuredStarter.name) || e.includes('injur') || e.includes('Injured')),
      `Validation error should cite injury: ${validation.errors.join('; ')}`
    );

    // Verify high-level eligibility clearance
    const clearance = isPlayerAvailableForSelection(injuredStarter, 'GB1');
    assert.strictEqual(clearance.available, false);
    assert.strictEqual(clearance.ineligibilityCategory, 'INJURED');

    // Verify AI Manager never selects an injured player
    const aiManager = world.getManager('12')!;
    const aiSquad = world.players.filter(p => p.clubId === '12');
    const injuredAiPlayer = aiSquad[0];
    InjuryEngine.generateMatchInjury(injuredAiPlayer, {
      forcedType: 'ANKLE_SPRAIN',
      forcedSeverity: 'MODERATE',
      seed: 1111,
    });

    const aiSelection = aiManager.prepareMatchSelection(aiSquad, {
      isHome: false,
      opponentClubId: '11',
      opponentReputation: 85,
      ownReputation: 83,
      fixtureImportance: 'NORMAL',
      competitionId: 'GB1',
    });

    const selectedIds = new Set([
      ...aiSelection.lineup.starters.map(p => p.id),
      ...aiSelection.lineup.substitutes.map(p => p.id),
    ]);

    assert.strictEqual(selectedIds.has(injuredAiPlayer.id), false, 'AI manager must never select injured player');
  });

  // =========================================================================
  // SUBTEST 4: Calendar Healing Progression vs Match Simulation Invariance
  // =========================================================================
  await t.test('4. Calendar Day Healing: Healing advances through elapsed calendar time; matches do NOT heal injuries', async () => {
    const saveId = `test_stage3_4_heal_${Date.now()}`;
    createdSaveIds.push(saveId);

    const world = createTestCareerWorld('11', '12', 'STAGE3_4_FIX_HEAL');
    const player = world.players.find(p => p.id === 'ARS_2')!;

    // Generate minor 4-day injury
    InjuryEngine.generateMatchInjury(player, {
      forcedType: 'DEAD_LEG',
      forcedSeverity: 'MINOR',
      seed: 4444,
    });

    const initialDays = player.activeInjury!.daysRemaining!;
    assert.ok(initialDays > 0);

    await CareerService.saveCareerWorld(saveId, world, createMockMetadata('Heal Manager', '11'));

    // 1. Simulating match does NOT heal injury
    await prepareAndSimulateFixture(saveId, 'STAGE3_4_FIX_HEAL');
    const { world: worldAfterSim } = await CareerService.loadCareerWorld(saveId);
    const playerAfterSim = worldAfterSim.players.find(p => p.id === 'ARS_2')!;
    assert.strictEqual(playerAfterSim.activeInjury!.daysRemaining, initialDays, 'Match simulation must never heal injury');

    // 2. Advance 1 calendar day
    worldAfterSim.calendar.advanceDay(worldAfterSim.fixtures, worldAfterSim.players);
    const playerDay1 = worldAfterSim.players.find(p => p.id === 'ARS_2')!;
    assert.strictEqual(playerDay1.activeInjury!.daysRemaining, initialDays - 1, 'Calendar advanceDay must heal 1 day');

    // 3. Advance remaining days until healed
    for (let d = 0; d < initialDays; d++) {
      worldAfterSim.calendar.advanceDay(worldAfterSim.fixtures, worldAfterSim.players);
    }

    const playerHealed = worldAfterSim.players.find(p => p.id === 'ARS_2')!;
    assert.strictEqual(playerHealed.activeInjury, null, 'Player must be fully healed after required calendar days');
    assert.strictEqual(playerHealed.isInjured, false);
    assert.strictEqual(isPlayerAvailableForSelection(playerHealed, 'GB1').available, true);
  });
});
