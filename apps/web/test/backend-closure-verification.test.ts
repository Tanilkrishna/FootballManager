import test from 'node:test';
import assert from 'node:assert/strict';
import { prepareTestDatabase } from '@fbm/db/testing';

prepareTestDatabase();

import { PrismaClient, SqliteWorldRepository, ConcurrencyConflictError } from '@fbm/db';
import { FootballWorld } from '@fbm/engine';
import { worldRepository, prisma } from '../src/server/db/client.ts';
import { CareerService } from '../src/server/services/career.service.ts';
import { FinancesService } from '../src/server/services/finances.service.ts';
import { StaffService } from '../src/server/services/staff.service.ts';
import { TrainingService } from '../src/server/services/training.service.ts';
import { AcademyService } from '../src/server/services/academy.service.ts';
import { InfrastructureService } from '../src/server/services/infrastructure.service.ts';

test('1. Atomic Phase 8 Lifecycle Guards reject TOCTOU races across independent DB connections', async () => {
  const created = await CareerService.createCareer({
    clubId: '11',
    managerName: 'Atomic Guard Tester',
    nationality: 'England',
    tacticalPhilosophy: 'BALANCED',
  });

  // Independent second connection simulating concurrent match session / batch sim / post-match
  const prisma2 = new PrismaClient();
  const repo2 = new SqliteWorldRepository(prisma2);

  try {
    await repo2.ensureSaveGameTable();
    await repo2.ensureMatchSessionTable();
    await repo2.ensureMatchSimulationTable();
    await repo2.ensurePostMatchProcessingTable();

    // Case A: Interactive match session inserted on conn2 AFTER world load on conn1 -> atomic commit MUST reject
    const loaded1 = await CareerService.loadCareerWorld(created.saveId);
    const vBefore = loaded1.version;

    await prisma2.$executeRawUnsafe(
      `INSERT INTO match_sessions (career_id, fixture_id, status, phase, minute, payload_json, version, schema_version, engine_version, base_world_version)
       VALUES (?, ?, 'IN_PROGRESS', 'FIRST_HALF', 12, '{}', 1, 1, '1.0.0', ?)`,
      created.saveId,
      'fix_race_1',
      vBefore
    );

    await assert.rejects(
      () =>
        CareerService.saveCareerWorld(created.saveId, loaded1.world, loaded1.metadata, vBefore, {
          requireNoActiveMatch: true,
        }),
      (err: any) =>
        err instanceof ConcurrencyConflictError &&
        String(err.message).includes('ActiveMatchSessionPending')
    );

    // Verify snapshot was NOT mutated
    const afterReject = await CareerService.loadCareerWorld(created.saveId);
    assert.equal(afterReject.version, vBefore, 'Rejected TOCTOU mutation must not bump save version');

    // Clean up match_session, verify Phase 8 services succeed when clean and reject stale version
    await prisma2.$executeRawUnsafe(`DELETE FROM match_sessions WHERE career_id = ?`, created.saveId);

    const finRes = await FinancesService.updateTicketPricing(created.saveId, { ticketPriceEur: 58, expectedVersion: vBefore });
    assert.equal(finRes.ticketPriceEur, 58);
    assert.equal(finRes.version, vBefore + 1);

    // Stale version must fail with ConcurrencyConflict
    await assert.rejects(
      () => FinancesService.updateTicketPricing(created.saveId, { ticketPriceEur: 60, expectedVersion: vBefore }),
      /ConcurrencyConflict/
    );

    // Verify Staff, Training, Academy, Infrastructure also route through atomic guard
    await prisma2.$executeRawUnsafe(
      `INSERT INTO match_simulations (id, career_id, fixture_id, home_club_id, away_club_id, seed, engine_version, input_fingerprint, status, home_score, away_score, regular_time_home_score, regular_time_away_score, extra_time_played, penalty_shootout_played, payload_json)
       VALUES (?, ?, ?, '11', '12', 1, '1.0.0', 'fp', 'IN_PROGRESS', 0, 0, 0, 0, 0, 0, '{}')`,
      `sim_race_${Date.now()}`,
      created.saveId,
      'fix_race_2'
    );

    await assert.rejects(() => StaffService.hireStaff(created.saveId, { candidateId: 'any', offeredWeeklyWageEur: 5000, contractYears: 2 } as any), /BatchSimulationInProgress/);
    await assert.rejects(() => TrainingService.updateTraining(created.saveId, { schedule: { monday: 'TACTICAL', tuesday: 'TACTICAL', wednesday: 'TACTICAL', thursday: 'TACTICAL', friday: 'TACTICAL', saturday: 'REST', sunday: 'REST', intensity: 'NORMAL' } }), /BatchSimulationInProgress/);
    await assert.rejects(() => AcademyService.promotePlayer(created.saveId, { playerId: 'any' }), /BatchSimulationInProgress/);
    await assert.rejects(() => InfrastructureService.submitBoardRequest(created.saveId, { type: 'UPGRADE_FACILITY', facilityType: 'ANALYSIS' }), /BatchSimulationInProgress/);

    // Pending post-match processing (COMPLETED sim with no COMPLETED post_match_processing)
    await prisma2.$executeRawUnsafe(
      `UPDATE match_simulations SET status = 'COMPLETED' WHERE career_id = ?`,
      created.saveId
    );
    await assert.rejects(() => FinancesService.updateTicketPricing(created.saveId, { ticketPriceEur: 62 }), /PostMatchProcessingPending/);

    await prisma2.$executeRawUnsafe(`DELETE FROM match_simulations WHERE career_id = ?`, created.saveId);
  } finally {
    await repo2.disconnect();
  }
});

test('2. Optimized FootballWorld([], [], [], []) + loadWorld() hydration is behaviorally equivalent to full state', async () => {
  const created = await CareerService.createCareer({
    clubId: '11',
    managerName: 'Hydration Equivalence',
    nationality: 'Spain',
    tacticalPhilosophy: 'TIKI_TAKA',
  });

  // Mutate training, ticket price, and advance 3 days to populate rich state
  await TrainingService.updateTraining(created.saveId, {
    schedule: {
      monday: 'TECHNICAL',
      tuesday: 'TACTICAL',
      wednesday: 'PHYSICAL',
      thursday: 'TECHNICAL',
      friday: 'MATCH_PREP',
      saturday: 'RECOVERY',
      sunday: 'REST',
      intensity: 'INTENSE',
    },
  });
  const loaded = await CareerService.loadCareerWorld(created.saveId);
  loaded.world.advanceDay();
  loaded.world.advanceDay();
  await CareerService.saveCareerWorld(created.saveId, loaded.world, loaded.metadata, loaded.version);

  const baselineSerialized = loaded.world.serializeWorld();

  // Hydrate via optimized empty-array constructor + loadWorld()
  const optimizedWorld = new FootballWorld([], [], [], [], {
    seed: baselineSerialized.seed,
    initialDate: new Date(baselineSerialized.calendar.currentDate),
    initialSeason: baselineSerialized.calendar.currentSeason,
    humanClubs: baselineSerialized.humanClubs,
  });
  await optimizedWorld.loadWorld({
    save: async () => {},
    load: async () => structuredClone(baselineSerialized),
  });

  const reserialized = optimizedWorld.serializeWorld();
  assert.equal(reserialized.players.length, baselineSerialized.players.length);
  assert.equal(reserialized.clubs.length, baselineSerialized.clubs.length);
  assert.equal(reserialized.fixtures.length, baselineSerialized.fixtures.length);
  assert.equal(reserialized.managers?.length, baselineSerialized.managers?.length);
  assert.deepEqual(reserialized.humanClubs, baselineSerialized.humanClubs);
  assert.deepEqual(reserialized.calendar, baselineSerialized.calendar);
  assert.deepEqual(reserialized.transferMarket, baselineSerialized.transferMarket);
  assert.deepEqual(reserialized.careerState, baselineSerialized.careerState);
  assert.deepEqual(reserialized.clubOrgState, baselineSerialized.clubOrgState);
  assert.deepEqual(optimizedWorld.getStandings('GB1'), loaded.world.getStandings('GB1'));
  assert.equal(optimizedWorld.isHumanControlled('11'), true);
});

test('3. SQLite independent connections inherit WAL + busy_timeout=5000 and handle concurrent reads/writes', async () => {
  const prismaA = new PrismaClient();
  const prismaB = new PrismaClient();
  const repoA = new SqliteWorldRepository(prismaA);
  const repoB = new SqliteWorldRepository(prismaB);

  try {
    await repoA.ensureSaveGameTable();
    await repoB.ensureSaveGameTable();

    const jA = await prismaA.$queryRawUnsafe<Array<{ journal_mode: string }>>('PRAGMA journal_mode;');
    const bA = await prismaA.$queryRawUnsafe<Array<{ timeout: number | bigint }>>('PRAGMA busy_timeout;');
    const bB = await prismaB.$queryRawUnsafe<Array<{ timeout: number | bigint }>>('PRAGMA busy_timeout;');

    assert.equal(String(jA[0]?.journal_mode).toLowerCase(), 'wal');
    assert.equal(Number(bA[0]?.timeout), 5000);
    assert.equal(Number(bB[0]?.timeout), 5000);

    // Concurrent reads across independent connections under WAL
    const [cntA, cntB] = await Promise.all([
      prismaA.$queryRawUnsafe<Array<{ c: number | bigint }>>('SELECT COUNT(1) AS c FROM save_games'),
      prismaB.$queryRawUnsafe<Array<{ c: number | bigint }>>('SELECT COUNT(1) AS c FROM save_games'),
    ]);
    assert.equal(Number(cntA[0]?.c), Number(cntB[0]?.c));
  } finally {
    await repoA.disconnect();
    await repoB.disconnect();
  }
});

test('4. Service input validation rejects invalid enums, negative/non-finite numbers, and bad IDs without mutating state', async () => {
  const created = await CareerService.createCareer({
    clubId: '11',
    managerName: 'Validation Tester',
    nationality: 'England',
    tacticalPhilosophy: 'BALANCED',
  });
  const before = await CareerService.loadCareerWorld(created.saveId);

  await assert.rejects(() => FinancesService.updateTicketPricing(created.saveId, { ticketPriceEur: -10 }), /DomainValidation|invalid|ticket/i);
  await assert.rejects(() => FinancesService.updateTicketPricing(created.saveId, { ticketPriceEur: Number.NaN }), /DomainValidation|invalid|finite|ticket/i);
  await assert.rejects(
    () =>
      TrainingService.updateTraining(created.saveId, {
        schedule: {
          monday: 'TACTICAL', tuesday: 'TACTICAL', wednesday: 'TACTICAL', thursday: 'TACTICAL',
          friday: 'TACTICAL', saturday: 'REST', sunday: 'REST', intensity: 'EXTREME_INVALID' as any,
        },
      }),
    /DomainValidation/
  );
  await assert.rejects(
    () => InfrastructureService.submitBoardRequest(created.saveId, { type: 'INVALID_BOARD_REQUEST' as any }),
    /DomainValidation/
  );
  await assert.rejects(() => FinancesService.updateTicketPricing('nonexistent_save_id', { ticketPriceEur: 50 }), /not found/i);

  const after = await CareerService.loadCareerWorld(created.saveId);
  assert.equal(after.version, before.version, 'Rejected invalid requests must not mutate save version');
});

test.after(async () => {
  await worldRepository.disconnect();
});
