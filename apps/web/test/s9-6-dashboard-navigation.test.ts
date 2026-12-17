import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { findRepoRoot } from '@fbm/db';
import { prepareTestDatabase } from '@fbm/db/testing';

const repoRoot = findRepoRoot();
const TEST_DB = path.join(repoRoot, 'data', 'fbm_test_s9_6_dash.db');
process.env.DATABASE_URL = `file:${TEST_DB.replace(/\\/g, '/')}`;
(process.env as Record<string, string | undefined>).NODE_ENV = 'test';
prepareTestDatabase();

const { prisma, worldRepository } = await import('../src/server/db/client.ts');
const { CareerService } = await import('../src/server/services/career.service.ts');
const { DashboardService } = await import('../src/server/services/dashboard.service.ts');

test.after(() => {
  for (const suffix of ['', '-wal', '-shm']) {
    const p = `${TEST_DB}${suffix}`;
    if (fs.existsSync(p)) {
      try { fs.unlinkSync(p); } catch {}
    }
  }
});

test('S9.6: Dashboard Data, Activity Feed & Safe Career Deletion', async (t) => {
  let saveA = '';
  let saveB = '';

  await t.test('1. Dashboard returns standings, inbox badge counts, and progression state', async () => {
    const club = await prisma.club.findFirst({ where: { competitionId: 'GB1' } });
    assert.ok(club);
    const createdA = await CareerService.createCareer({
      managerName: 'Dash A',
      nationality: 'England',
      tacticalPhilosophy: 'BALANCED',
      clubId: club.id,
    });
    const createdB = await CareerService.createCareer({
      managerName: 'Dash B',
      nationality: 'Spain',
      tacticalPhilosophy: 'POSSESSION',
      clubId: club.id,
    });
    saveA = createdA.saveId;
    saveB = createdB.saveId;

    const dash = await DashboardService.getDashboardData(saveA);
    assert.ok(dash.standings.length >= 6);
    assert.equal(typeof dash.careerSummary?.unreadInboxCount, 'number');
    assert.equal(typeof dash.careerSummary?.mandatoryDecisionCount, 'number');
    assert.ok(Array.isArray(dash.recentActivity));
    assert.ok(dash.progression);
  });

  await t.test('2. Safe career deletion removes all career-owned rows and preserves other saves & shared data', async () => {
    const clubCountBefore = await prisma.club.count();
    await CareerService.advanceCareerDay(saveA, 1, { mode: 'DAY' });

    const del = await CareerService.deleteCareer(saveA);
    assert.equal(del.deleted, true);

    const countA = (await prisma.$queryRawUnsafe<Array<{ c: number | bigint }>>(
      'SELECT count(*) as c FROM save_games WHERE id = ?',
      saveA
    ))[0].c;
    const genA = (await prisma.$queryRawUnsafe<Array<{ c: number | bigint }>>(
      'SELECT count(*) as c FROM save_generations WHERE career_id = ?',
      saveA
    ))[0].c;
    const countB = (await prisma.$queryRawUnsafe<Array<{ c: number | bigint }>>(
      'SELECT count(*) as c FROM save_games WHERE id = ?',
      saveB
    ))[0].c;

    assert.equal(Number(countA), 0);
    assert.equal(Number(genA), 0);
    assert.equal(Number(countB), 1);
    assert.equal(await prisma.club.count(), clubCountBefore);

    await assert.rejects(() => CareerService.deleteCareer(saveA), /CareerNotFound/);
  });

  await t.test('3. Active match session blocks career deletion', async () => {
    const loadedB = await CareerService.loadCareerWorld(saveB);
    const fix = loadedB.world.fixtures.find(
      (f) => f.homeClubId === loadedB.metadata.clubId || f.awayClubId === loadedB.metadata.clubId
    )!;
    await worldRepository.findActiveMatchSession(saveB);
    await prisma.$executeRawUnsafe(
      `INSERT INTO match_sessions (career_id, fixture_id, status, phase, minute, payload_json, version, schema_version, engine_version, base_world_version)
       VALUES (?, ?, 'IN_PROGRESS', 'FIRST_HALF', 12, '{}', 1, 1, '1.0', 1)`,
      saveB,
      fix.id
    );

    await assert.rejects(() => CareerService.deleteCareer(saveB), /ActiveProcessingConflict/);
  });
});
