import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { prepareTestDatabase, cleanupTestDatabase } from '@fbm/db/testing';

const testDbPath = prepareTestDatabase({ workerId: 's7_sqlite' });

const { prisma, worldRepository } = await import('../src/server/db/client.ts');
const { CareerService } = await import('../src/server/services/career.service.ts');
const { SquadService } = await import('../src/server/services/squad.service.ts');
const { FinancesService } = await import('../src/server/services/finances.service.ts');
const { FootballWorld, RoundRobinGenerator, SqliteStorageAdapter } = await import('@fbm/engine');

test.after(async () => {
  await prisma.$disconnect();
  cleanupTestDatabase(testDbPath);
});

test('S7-SQLite-1: Atomic archive write, indexed retrieval, EXPLAIN QUERY PLAN, and career isolation', async () => {
  await worldRepository.ensureSaveGameTable();
  await worldRepository.ensureArchiveTables();

  const comps = [
    {
      id: 'FR1',
      name: 'Ligue 1',
      code: 'FR1',
      country: 'France',
      tier: 1,
      reputation: 82,
      format: 'LEAGUE' as const,
      teamsCount: 2,
      relegationSlots: 0,
      promotionSlots: 0,
      continentalSlots: 1,
      active: true,
    },
  ];
  const clubs = ['c1', 'c2'].map((id) => ({
    id,
    name: `Club ${id}`,
    shortName: id.toUpperCase(),
    competitionId: 'FR1',
    reputation: 75,
    balanceEur: 10_000_000,
    transferBudgetEur: 3_000_000,
    weeklyWageBudgetEur: 150_000,
    trainingFacilities: 60,
    youthFacilities: 60,
    primaryColor: '#000',
    secondaryColor: '#FFF',
  }));
  const players = clubs.flatMap((c) =>
    Array.from({ length: 16 }, (_, i) => ({
      id: `${c.id}_p${i}`,
      clubId: c.id,
      name: `${c.id} P${i}`,
      primaryPosition: (i <= 1 ? 'GK' : i <= 5 ? 'CB' : i <= 10 ? 'CM' : 'ST') as any,
      overallRating: 70,
      potentialRating: 76,
      condition: 100,
      attributes: {} as any,
      wageWeeklyEur: 2500,
      marketValueEur: 300_000,
      nationality: 'France',
      dateOfBirth: '1999-03-10',
    }))
  );

  const world = new FootballWorld(comps, clubs, players, [], {
    seed: 711,
    initializationProfile: 'autonomous',
  });
  world.fixtures.push(
    ...RoundRobinGenerator.generateDoubleRoundRobin(
      'FR1',
      '2024/2025',
      ['c1', 'c2'],
      world.calendar.seasonCalendar,
      { seed: 711 }
    )
  );
  await world.advanceToNextMatchday(90);
  await world.advanceDay();

  const mgr = world.getManager('c1')!;
  for (let i = 0; i < 65; i++) mgr.logDecision(`[Test] Decision ${i}`);
  world.transferMarket.finances.recordTransaction({
    date: '2023-07-15',
    clubId: 'c1',
    type: 'SPONSORSHIP',
    amountEur: 50_000,
    description: 'Old season sponsorship',
  });
  for (let i = 0; i < 62; i++) {
    world.transferMarket.finances.recordTransaction({
      date: '2024-09-01',
      clubId: 'c1',
      type: 'MATCHDAY_INCOME',
      amountEur: 1000,
      description: `Tx ${i}`,
    });
  }

  const adapterA = new SqliteStorageAdapter(worldRepository, 's7_career_a');
  await world.saveWorld(adapterA);

  // Verify SQLite archive stats & retrieval
  const statsA = await worldRepository.getCareerStorageStats('s7_career_a');
  assert.ok(statsA.activeSnapshotBytes > 0);
  assert.ok(statsA.fixtureArchiveCount >= 1);
  assert.ok(statsA.managerLogArchiveCount >= 15);
  assert.ok(statsA.transactionArchiveCount >= 1);

  const archivedFix = await worldRepository.queryArchivedFixtures('s7_career_a', {
    season: '2024/2025',
    competitionId: 'FR1',
  });
  assert.equal(archivedFix.length, statsA.fixtureArchiveCount);

  const singleFix = await worldRepository.getArchivedFixtureEvents('s7_career_a', archivedFix[0].fixtureId);
  assert.ok(singleFix && singleFix.matchEventsJson.length > 0);

  const logs = await worldRepository.getArchivedManagerLogs('s7_career_a', mgr.profile.id);
  assert.equal(logs.length, statsA.managerLogArchiveCount);

  const oldTxs = await worldRepository.queryArchivedTransactions('s7_career_a', { clubId: 'c1' });
  assert.ok(oldTxs.some((t) => t.txDate === '2023-07-15'));

  // Career isolation: career_b sees 0 records from career_a
  const fixB = await worldRepository.queryArchivedFixtures('s7_career_b', { season: '2024/2025' });
  assert.equal(fixB.length, 0);

  // EXPLAIN QUERY PLAN verifies index usage on career_fixture_archives
  const plan = await prisma.$queryRawUnsafe<Array<{ detail: string }>>(
    `EXPLAIN QUERY PLAN SELECT fixture_id FROM career_fixture_archives WHERE career_id = ? AND season = ? AND competition_id = ?`,
    's7_career_a',
    '2024/2025',
    'FR1'
  );
  const details = plan.map((r) => r.detail);
  console.log('[S7 EXPLAIN QUERY PLAN]', details);
  assert.ok(
    details.some((d) => /USING (COVERING )?(INDEX|PRIMARY KEY)/i.test(d)),
    `Expected indexed query plan, got: ${details.join(' | ')}`
  );

  // Deleting career_b archives does not affect career_a
  await worldRepository.deleteCareerArchives('s7_career_b');
  const statsAAfter = await worldRepository.getCareerStorageStats('s7_career_a');
  assert.equal(statsAAfter.fixtureArchiveCount, statsA.fixtureArchiveCount);
});

test('S7-SQLite-2: CareerService, FinancesService, SquadService & Legacy 219-save isolated migration', async () => {
  // 1. Fresh career creation & day advancement via CareerService
  const clubs = await prisma.club.findMany({ take: 1 });
  assert.ok(clubs.length > 0);
  const init = await CareerService.createCareer({
    managerName: 'S7 Test Manager',
    nationality: 'France',
    tacticalPhilosophy: 'BALANCED',
    clubId: clubs[0].id,
  });

  const metaBefore = await worldRepository.loadWorldSnapshotWithMeta(init.saveId);
  assert.ok(metaBefore);
  const parsedBefore = JSON.parse(metaBefore.payload_json);
  assert.equal(parsedBefore.version, '2.0.0');

  const adv = await CareerService.advanceCareerDay(init.saveId);
  assert.equal(adv.success, true);

  const finOverview = await FinancesService.getFinancesOverview(init.saveId);
  assert.ok(finOverview.finances && finOverview.finances.balanceEur > 0);

  const { world } = await CareerService.loadCareerWorld(init.saveId);
  const samplePlayer = world.players.find((p) => p.clubId === clubs[0].id)!;
  const profile = await SquadService.getPlayerProfile(init.saveId, samplePlayer.id);
  assert.ok(profile && profile.id === samplePlayer.id);

  // 2. Legacy 1.0.0 save migration on isolated DB copy (existing saves from fbm_core.db)
  const legacyRows = await prisma.$queryRawUnsafe<Array<{ id: string; payload_json: string }>>(
    `SELECT id, payload_json FROM save_games WHERE id != ? LIMIT 1`,
    init.saveId
  );
  if (legacyRows.length > 0) {
    const legId = legacyRows[0].id;
    const { world: legWorld } = await CareerService.loadCareerWorld(legId);
    const legClubId = legWorld.clubs[0].id;
    const origBalance = legWorld.transferMarket.finances.getFinances(legClubId)?.balanceEur;
    const origPlayers = legWorld.players.length;

    await CareerService.saveCareerWorld(legId, legWorld, {
      managerName: 'Legacy',
      managerNationality: 'England',
      tacticalPhilosophy: 'BALANCED',
      clubId: legClubId,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });

    const migratedMeta = await worldRepository.loadWorldSnapshotWithMeta(legId);
    const migratedJson = JSON.parse(migratedMeta!.payload_json);
    assert.equal(migratedJson.version, '2.0.0');

    const { world: reloadedLeg } = await CareerService.loadCareerWorld(legId);
    assert.equal(reloadedLeg.players.length, origPlayers);
    assert.equal(reloadedLeg.transferMarket.finances.getFinances(legClubId)?.balanceEur, origBalance);
  }

  assert.ok(fs.existsSync(testDbPath.replace(/^file:/, '')));
});
