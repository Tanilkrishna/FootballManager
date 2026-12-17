import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { prepareTestDatabase, cleanupTestDatabase } from '@fbm/db/testing';

const testDbPath = prepareTestDatabase({ workerId: 's8_run_a' });
const rawDbPath = testDbPath.replace(/^file:/, '');

const { prisma, worldRepository, ArchiveConflictError, ConcurrencyConflictError } = await import('../src/server/db/client.ts');
const { CareerService } = await import('../src/server/services/career.service.ts');
const { FinancesService } = await import('../src/server/services/finances.service.ts');
const { FootballWorld, RoundRobinGenerator } = await import('@fbm/engine');

test.after(async () => {
  await prisma.$disconnect();
  cleanupTestDatabase(testDbPath);
});

function measurePhysicalDbBytes(dbFile: string) {
  const mainBytes = fs.existsSync(dbFile) ? fs.statSync(dbFile).size : 0;
  const walBytes = fs.existsSync(`${dbFile}-wal`) ? fs.statSync(`${dbFile}-wal`).size : 0;
  const shmBytes = fs.existsSync(`${dbFile}-shm`) ? fs.statSync(`${dbFile}-shm`).size : 0;
  return { mainBytes, walBytes, shmBytes, totalBytes: mainBytes + walBytes + shmBytes };
}

test('S8-RunA-1: Archive conflict detection, idempotency, and version/snapshot atomicity', async () => {
  await worldRepository.ensureSaveGameTable();
  await worldRepository.ensureArchiveTables();

  const careerId = `s8_conflict_test_${Date.now()}`;
  const v1 = await worldRepository.saveWorldWithArchive({
    id: careerId,
    name: 'Conflict Test',
    season: '2024/2025',
    currentDate: '2024-08-10',
    payloadJson: JSON.stringify({ version: '2.0.0', test: 1 }),
    archive: {
      fixtureEvents: [
        {
          fixtureId: 'fix_1',
          competitionId: 'EN1',
          season: '2024/2025',
          scheduledDate: '2024-08-10',
          homeClubId: 'c1',
          awayClubId: 'c2',
          homeScore: 2,
          awayScore: 1,
          matchEventsJson: '[{"minute":10,"type":"GOAL"}]',
        },
      ],
      managerLogs: [
        { managerId: 'mgr_1', clubId: 'c1', seqIndex: 0, entryText: 'Signed player A' },
      ],
      transactions: [
        {
          txId: 'tx_1',
          clubId: 'c1',
          txType: 'TRANSFER_FEE',
          amountEur: -500000,
          txDate: '2024-08-10',
          season: '2024/2025',
          description: 'Signed player A',
          referenceId: 'ref_1',
          payloadJson: '{"id":"tx_1"}',
        },
      ],
    },
  });
  assert.equal(v1.version, 1);

  // 1. Identical retry succeeds idempotently
  const v2 = await worldRepository.saveWorldWithArchive({
    id: careerId,
    name: 'Conflict Test',
    season: '2024/2025',
    currentDate: '2024-08-11',
    payloadJson: JSON.stringify({ version: '2.0.0', test: 2 }),
    expectedVersion: 1,
    archive: {
      fixtureEvents: [
        {
          fixtureId: 'fix_1',
          competitionId: 'EN1',
          season: '2024/2025',
          scheduledDate: '2024-08-10',
          homeClubId: 'c1',
          awayClubId: 'c2',
          homeScore: 2,
          awayScore: 1,
          matchEventsJson: '[{"minute":10,"type":"GOAL"}]',
        },
      ],
      managerLogs: [
        { managerId: 'mgr_1', clubId: 'c1', seqIndex: 0, entryText: 'Signed player A' },
      ],
      transactions: [
        {
          txId: 'tx_1',
          clubId: 'c1',
          txType: 'TRANSFER_FEE',
          amountEur: -500000,
          txDate: '2024-08-10',
          season: '2024/2025',
          description: 'Signed player A',
          referenceId: 'ref_1',
          payloadJson: '{"id":"tx_1"}',
        },
      ],
    },
  });
  assert.equal(v2.version, 2);

  // 2. Conflicting fixture archive throws ArchiveConflictError & preserves version=2
  await assert.rejects(
    () =>
      worldRepository.saveWorldWithArchive({
        id: careerId,
        name: 'Conflict Test',
        season: '2024/2025',
        currentDate: '2024-08-12',
        payloadJson: JSON.stringify({ version: '2.0.0', test: 3 }),
        expectedVersion: 2,
        archive: {
          fixtureEvents: [
            {
              fixtureId: 'fix_1',
              competitionId: 'EN1',
              season: '2024/2025',
              scheduledDate: '2024-08-10',
              homeClubId: 'c1',
              awayClubId: 'c2',
              homeScore: 3, // tampered score!
              awayScore: 1,
              matchEventsJson: '[{"minute":10,"type":"GOAL"}]',
            },
          ],
        },
      }),
    (err: any) => err instanceof ArchiveConflictError || err?.name === 'ArchiveConflictError'
  );

  // 3. Conflicting manager log archive throws ArchiveConflictError
  await assert.rejects(
    () =>
      worldRepository.saveWorldWithArchive({
        id: careerId,
        name: 'Conflict Test',
        season: '2024/2025',
        currentDate: '2024-08-12',
        payloadJson: JSON.stringify({ version: '2.0.0', test: 3 }),
        expectedVersion: 2,
        archive: {
          managerLogs: [
            { managerId: 'mgr_1', clubId: 'c1', seqIndex: 0, entryText: 'TAMPERED LOG' },
          ],
        },
      }),
    (err: any) => err instanceof ArchiveConflictError || err?.name === 'ArchiveConflictError'
  );

  // 4. Conflicting transaction archive throws ArchiveConflictError
  await assert.rejects(
    () =>
      worldRepository.saveWorldWithArchive({
        id: careerId,
        name: 'Conflict Test',
        season: '2024/2025',
        currentDate: '2024-08-12',
        payloadJson: JSON.stringify({ version: '2.0.0', test: 3 }),
        expectedVersion: 2,
        archive: {
          transactions: [
            {
              txId: 'tx_1',
              clubId: 'c1',
              txType: 'TRANSFER_FEE',
              amountEur: -999999, // tampered amount!
              txDate: '2024-08-10',
              season: '2024/2025',
              description: 'Signed player A',
              referenceId: 'ref_1',
              payloadJson: '{"id":"tx_1"}',
            },
          ],
        },
      }),
    (err: any) => err instanceof ArchiveConflictError || err?.name === 'ArchiveConflictError'
  );

  const metaAfterConflict = await worldRepository.loadWorldSnapshotWithMeta(careerId);
  assert.equal(metaAfterConflict?.version, 2, 'Failed archive writes must not advance save version');

  // 5. Failed snapshot write (CAS mismatch) rolls back new archive delta
  await assert.rejects(
    () =>
      worldRepository.saveWorldWithArchive({
        id: careerId,
        name: 'Conflict Test',
        season: '2024/2025',
        currentDate: '2024-08-12',
        payloadJson: JSON.stringify({ version: '2.0.0', test: 4 }),
        expectedVersion: 999, // stale version!
        archive: {
          fixtureEvents: [
            {
              fixtureId: 'fix_should_rollback',
              competitionId: 'EN1',
              season: '2024/2025',
              scheduledDate: '2024-08-12',
              homeClubId: 'c1',
              awayClubId: 'c2',
              homeScore: 1,
              awayScore: 0,
              matchEventsJson: '[]',
            },
          ],
        },
      }),
    (err: any) => err instanceof ConcurrencyConflictError || err?.name === 'ConcurrencyConflictError'
  );

  const rolledBack = await worldRepository.getArchivedFixtureEvents(careerId, 'fix_should_rollback');
  assert.equal(rolledBack, null, 'Failed snapshot write must roll back archive delta');
});

test('S8-RunA-2: Employment/Club-Org save pathway preserves archives & financial dependencies', async () => {
  const clubs = await prisma.club.findMany({ take: 2 });
  assert.ok(clubs.length >= 2);
  const init = await CareerService.createCareer({
    managerName: 'S8 Safety Mgr',
    nationality: 'England',
    tacticalPhilosophy: 'BALANCED',
    clubId: clubs[0].id,
  });

  // Advance until at least 1 match is played
  for (let i = 0; i < 14; i++) {
    await CareerService.advanceCareerDay(init.saveId);
  }

  const loaded1 = await CareerService.loadCareerWorld(init.saveId);
  const w1 = loaded1.world;
  const completedFix = w1.fixtures.find((f) => f.status === 'COMPLETED');
  assert.ok(completedFix, 'Expected at least 1 completed fixture');

  // Schedule an installment and record an old-season tx + rollback check
  w1.transferMarket.finances.scheduleInstallments({
    transferId: 'tr_s8_1',
    buyerClubId: clubs[0].id,
    sellerClubId: clubs[1].id,
    totalDeferredFeeEur: 200_000,
    installmentsCount: 2,
    intervalMonths: 6,
    startDate: '2024-09-01',
  });

  // Save via requireNoActiveMatch: true (the pathway used by academy/finances/staff/training/infrastructure)
  const { version: vNext } = await CareerService.saveCareerWorld(
    init.saveId,
    w1,
    loaded1.metadata,
    loaded1.version,
    { requireNoActiveMatch: true }
  );
  assert.ok(vNext > loaded1.version);

  // Verify completed fixture events are preserved in archive table and installments survived reload
  const archivedFix = await worldRepository.getArchivedFixtureEvents(init.saveId, completedFix.id);
  assert.ok(archivedFix && archivedFix.matchEventsJson.length > 0, 'Archive must be written during requireNoActiveMatch save');

  const reloaded = await CareerService.loadCareerWorld(init.saveId);
  const installments = reloaded.world.transferMarket.finances.getInstallments(clubs[0].id);
  assert.equal(installments.length, 2, 'Scheduled installments must survive active-world save/reload');

  const finOverview = await FinancesService.getFinancesOverview(init.saveId);
  assert.ok(finOverview.finances && finOverview.finances.balanceEur !== undefined);
});

test('S8-RunA-3: Comparable SQLite save/load/query timings and physical DB size', async () => {
  const clubs = await prisma.club.findMany({ take: 1 });
  const initStart = Date.now();
  const init = await CareerService.createCareer({
    managerName: 'S8 Perf Mgr',
    nationality: 'Spain',
    tacticalPhilosophy: 'ATTACKING',
    clubId: clubs[0].id,
  });
  const initMs = Date.now() - initStart;

  // Ordinary save (0 new archives)
  const loaded = await CareerService.loadCareerWorld(init.saveId);
  const ordSaveStart = Date.now();
  const resOrd = await CareerService.saveCareerWorld(init.saveId, loaded.world, loaded.metadata, loaded.version);
  const ordSaveMs = Date.now() - ordSaveStart;

  // Advance 14 days (matchdays) and measure incremental save
  for (let i = 0; i < 14; i++) {
    await CareerService.advanceCareerDay(init.saveId);
  }
  const afterMatchLoadStart = Date.now();
  const reloaded = await CareerService.loadCareerWorld(init.saveId);
  const activeLoadMs = Date.now() - afterMatchLoadStart;

  const qFixStart = Date.now();
  const fixList = await worldRepository.queryArchivedFixtures(init.saveId, { limit: 50 });
  const qFixMs = Date.now() - qFixStart;

  const qTxStart = Date.now();
  await worldRepository.queryArchivedTransactions(init.saveId, { clubId: clubs[0].id, limit: 50 });
  const qTxMs = Date.now() - qTxStart;

  const stats = await worldRepository.getCareerStorageStats(init.saveId);
  const phys = measurePhysicalDbBytes(rawDbPath);

  console.log('[S8 Run A SQLite Benchmarks]', JSON.stringify({
    initMs,
    ordSaveMs,
    activeLoadMs,
    qFixMs,
    qTxMs,
    archivedFixtures: fixList.length,
    stats,
    physicalDb: phys,
  }));
  assert.ok(stats.activeSnapshotBytes > 0);
  assert.ok(phys.mainBytes > 0);
});
