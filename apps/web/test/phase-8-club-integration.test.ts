import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { CareerService } from '../src/server/services/career.service.ts';
import { FinancesService } from '../src/server/services/finances.service.ts';
import { StaffService } from '../src/server/services/staff.service.ts';
import { TrainingService } from '../src/server/services/training.service.ts';
import { AcademyService } from '../src/server/services/academy.service.ts';
import { InfrastructureService } from '../src/server/services/infrastructure.service.ts';
import { prisma, worldRepository } from '../src/server/db/client.ts';
import { ClubOrgHydrator } from '@fbm/engine';

test('PHASE 8 — Web Integration, 219-Save Compatibility & Performance Profiling', async (t) => {
  await t.test('1. Full Phase 8 Service Lifecycle: Finances, Staff, Training, Academy, Infrastructure & CAS', async () => {
    const club = await prisma.club.findFirst({
      orderBy: { reputation: 'desc' },
      select: { id: true, name: true },
    });
    assert.ok(club, 'Expected a real club');

    const created = await CareerService.createCareer({
      clubId: club.id,
      managerName: 'Phase8 Tester',
      nationality: 'England',
      tacticalPhilosophy: 'BALANCED',
    });

    const fin1 = await FinancesService.getFinancesOverview(created.saveId);
    assert.equal(fin1.club?.id, club.id);
    assert.ok(fin1.forecast30d && fin1.forecast90d);
    assert.equal(fin1.policyAssessment?.category, 'SIMULATION_FINANCIAL_POLICY');

    const ticketRes = await FinancesService.updateTicketPricing(created.saveId, {
      ticketPriceEur: 48,
      expectedVersion: fin1.version,
    });
    assert.equal(ticketRes.ticketPriceEur, 48);

    // CAS conflict check
    await assert.rejects(
      () =>
        FinancesService.updateTicketPricing(created.saveId, {
          ticketPriceEur: 50,
          expectedVersion: fin1.version, // stale
        }),
      /ConcurrencyConflict/
    );

    const staff1 = await StaffService.getStaffOverview(created.saveId);
    assert.ok(staff1.staff.length >= 6);
    assert.ok(staff1.scouts.length >= 1);

    const firstStaff = staff1.staff[0];
    const relRes = await StaffService.releaseStaff(created.saveId, firstStaff.id, {
      expectedVersion: staff1.version,
    });
    assert.equal(relRes.success, true);

    const tr1 = await TrainingService.getTrainingOverview(created.saveId);
    assert.ok(tr1.players.length >= 11);
    const trUpd = await TrainingService.updateTraining(created.saveId, {
      playerPlan: {
        playerId: tr1.players[0].id,
        focus: 'PLAYMAKING',
        intensity: 'INTENSE',
      },
      expectedVersion: tr1.version,
    });
    assert.equal(trUpd.success, true);

    const ac1 = await AcademyService.getAcademyOverview(created.saveId);
    assert.ok(ac1.academy && ac1.academy.players.length > 0);
    const yp = ac1.academy.players[0];
    const promo = await AcademyService.promotePlayer(created.saveId, {
      playerId: yp.id,
      expectedVersion: ac1.version,
    });
    assert.equal(promo.promotedPlayer.id, yp.id);

    const inf1 = await InfrastructureService.getInfrastructureOverview(created.saveId);
    const reqRes = await InfrastructureService.submitBoardRequest(created.saveId, {
      type: 'UPGRADE_FACILITY',
      facilityType: 'TRAINING',
      requestedLevels: 3,
      expectedVersion: inf1.version,
    });
    assert.equal(reqRes.request.status, 'APPROVED');

    // Verify reload persistence
    const inf2 = await InfrastructureService.getInfrastructureOverview(created.saveId);
    assert.equal(inf2.infrastructure?.activeProjects.length, 1);

    await worldRepository.deleteSaveGame(created.saveId);
  });

  await t.test('2. Legacy 219-Save Phase 8 Hydration Compatibility on Isolated Copy of fbm_core.db', () => {
    const coreDbPath = path.resolve(process.cwd(), '../../data/fbm_core.db');
    assert.ok(fs.existsSync(coreDbPath), 'Core DB must exist');

    const tmpDbPath = path.resolve(process.cwd(), 'tmp_phase8_219_check.db');
    fs.copyFileSync(coreDbPath, tmpDbPath);

    try {
      const db = new DatabaseSync(tmpDbPath, { readOnly: true });
      const ids = db.prepare('SELECT id FROM save_games').all() as Array<{ id: string }>;
      assert.equal(ids.length, 219, 'Expected 219 legacy saves');

      const getStmt = db.prepare('SELECT payload_json FROM save_games WHERE id = ?');
      let hydratedCount = 0;
      for (const { id } of ids) {
        const row = getStmt.get(id) as { payload_json: string };
        const parsed = JSON.parse(row.payload_json);
        const org = ClubOrgHydrator.createEmptyState(parsed.seed ?? 1337);
        const firstClub = parsed.clubs?.[0];
        if (firstClub) {
          ClubOrgHydrator.ensureClubInitialized({
            orgState: org,
            club: firstClub,
            competition: parsed.competitions?.[0],
            seed: parsed.seed ?? 1337,
            currentDate: parsed.calendar?.currentDate?.slice(0, 10) ?? '2024-08-16',
          });
          assert.equal(org.financialProfilesByClub[firstClub.id].debtBalanceEur, 0);
          assert.equal(org.idempotency.processedStaffPayrollWeeks.length, 0);
        }
        hydratedCount++;
      }
      assert.equal(hydratedCount, 219);
      db.close();
    } finally {
      if (fs.existsSync(tmpDbPath)) fs.unlinkSync(tmpDbPath);
    }
  });

  await t.test('3. Performance, Memory & Multi-Season Save Growth Benchmark', async () => {
    const club = await prisma.club.findFirst({ select: { id: true } });
    assert.ok(club);

    const tCreate0 = performance.now();
    const created = await CareerService.createCareer({
      clubId: club.id,
      managerName: 'Perf Profiler',
      nationality: 'Germany',
      tacticalPhilosophy: 'BALANCED',
    });
    const createMs = Math.round(performance.now() - tCreate0);

    const tCold0 = performance.now();
    const loadedCold = await CareerService.loadCareerWorld(created.saveId);
    const coldLoadMs = Math.round(performance.now() - tCold0);

    const tWarm0 = performance.now();
    await CareerService.loadCareerWorld(created.saveId);
    const warmLoadMs = Math.round(performance.now() - tWarm0);

    const tDay0 = performance.now();
    await CareerService.advanceCareerDay(created.saveId);
    const dayMs = Math.round(performance.now() - tDay0);

    const sizeBeforeBytes = Buffer.byteLength(
      JSON.stringify(loadedCold.world.serializeWorld()),
      'utf8'
    );

    // Run 3 seasons on the loaded world to measure multi-season snapshot growth & memory
    const world = loadedCold.world;
    world.ensureClubOrgInitialized(club.id);
    const tSeason0 = performance.now();
    await world.advanceSeason();
    const season1Ms = Math.round(performance.now() - tSeason0);
    await world.advanceSeason();
    await world.advanceSeason();

    const serializedAfter3 = JSON.stringify(world.serializeWorld());
    const sizeAfter3Bytes = Buffer.byteLength(serializedAfter3, 'utf8');
    const mem = process.memoryUsage();
    const rssMb = Math.round(mem.rss / (1024 * 1024));
    const heapMb = Math.round(mem.heapUsed / (1024 * 1024));

    console.log(
      `[PERF] create=${createMs}ms coldLoad=${coldLoadMs}ms warmLoad=${warmLoadMs}ms advanceDay=${dayMs}ms season1=${season1Ms}ms sizeStart=${sizeBeforeBytes}B size3Seasons=${sizeAfter3Bytes}B rss=${rssMb}MB heap=${heapMb}MB`
    );

    assert.ok(coldLoadMs < 10000, `Cold load ${coldLoadMs}ms exceeded 10000ms safety bound`);
    assert.ok(dayMs < 10000, `Advance day ${dayMs}ms exceeded 10000ms safety bound`);
    assert.ok(rssMb < 1536, `RSS ${rssMb}MB exceeded 1536MB budget`);

    await worldRepository.deleteSaveGame(created.saveId);
  });
});
