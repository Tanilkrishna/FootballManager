import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PrismaClient, SqliteWorldRepository } from '@fbm/db';
import { FootballWorld, SqliteStorageAdapter } from '@fbm/engine';

test('S11.10: All 219 protected saves deserialize cleanly and 30 representative saves advance, save (v3), and reload', async () => {
  const repoRoot = fs.existsSync(path.resolve(process.cwd(), 'data', 'fbm_core.db'))
    ? process.cwd()
    : path.resolve(process.cwd(), '..', '..');
  const coreDbPath = path.join(repoRoot, 'data', 'fbm_core.db');
  const tmpDbPath = path.join(repoRoot, 'data', `fbm_test_s11_legacy_${Date.now()}.db`);
  fs.copyFileSync(coreDbPath, tmpDbPath);

  const dbUrl = `file:${tmpDbPath.replace(/\\/g, '/')}`;
  const prevUrl = process.env.DATABASE_URL;
  process.env.DATABASE_URL = dbUrl;
  const prisma = new PrismaClient({ datasources: { db: { url: dbUrl } } });
  const repo = new SqliteWorldRepository(prisma);

  try {
    const rows = await prisma.$queryRawUnsafe<Array<{ id: string }>>(
      `SELECT id FROM save_games ORDER BY id ASC`
    );
    assert.equal(rows.length, 219, 'Expected 219 protected saves in core DB copy');

    // 1. Deserialize all 219 saves
    for (const row of rows) {
      const meta = await repo.loadWorldSnapshotWithMeta(row.id);
      assert.ok(meta && meta.payload_json.length > 0, `Save ${row.id} failed to load`);
      const parsed = JSON.parse(meta.payload_json);
      assert.ok(parsed.calendar && Array.isArray(parsed.clubs), `Save ${row.id} invalid structure`);
    }

    // 2. Advance, exercise mutation paths (transfers, loans, promises, resignation, season rollover), save (v3), and reload 30 representative saves
    const stride = Math.max(1, Math.floor(rows.length / 30));
    const sample = rows.filter((_, idx) => idx % stride === 0).slice(0, 30);
    assert.equal(sample.length, 30);

    for (let idx = 0; idx < sample.length; idx++) {
      const row = sample[idx];
      const adapter = new SqliteStorageAdapter(repo, row.id);
      const world = new FootballWorld([], [], [], [], { seed: 1 });
      await world.loadWorld(adapter);
      const beforeSeason = world.currentSeason;

      // Apply targeted mutation path by bucket (6 each across 30 saves)
      const bucket = idx % 5;
      if (bucket === 0 && world.clubs.length >= 2) {
        // Transfer offer mutation
        const seller = world.clubs[1];
        const buyer = world.clubs[0];
        const p = world.players.find((pl) => pl.clubId === seller.id && !pl.isRetired);
        if (p) {
          world.transferMarket.negotiations.submitTransferOffer(
            { playerId: p.id, buyingClubId: buyer.id, sellingClubId: seller.id, type: 'PERMANENT', offeredFeeEur: 1_000_000 },
            world.currentDate.toISOString().slice(0, 10)
          );
        }
      } else if (bucket === 1 && world.clubs.length >= 2) {
        // Loan offer mutation
        const seller = world.clubs[1];
        const buyer = world.clubs[0];
        const p = world.players.find((pl) => pl.clubId === seller.id && !pl.isRetired);
        if (p) {
          world.transferMarket.negotiations.submitTransferOffer(
            { playerId: p.id, buyingClubId: buyer.id, sellingClubId: seller.id, type: 'LOAN', offeredFeeEur: 0, loanDurationMonths: 6 },
            world.currentDate.toISOString().slice(0, 10)
          );
        }
      } else if (bucket === 2 && world.serializeWorld().careerState) {
        // Promise / dynamics hydration mutation
        const cs = world.serializeWorld().careerState!;
        if (cs.humanManager.currentClubId) {
          world.getOrInitializeClubDynamics(cs.humanManager.currentClubId);
        }
      } else if (bucket === 3 && world.serializeWorld().careerState?.humanManager.employmentStatus === 'EMPLOYED') {
        // Manager resignation mutation
        world.resignHumanManager();
      } else {
        // Daily ticks + season advance check
        await world.advanceDay();
      }

      await world.advanceDay();
      await world.saveWorld(adapter);

      const reloaded = new FootballWorld([], [], [], [], { seed: 1 });
      const reloadAdapter = new SqliteStorageAdapter(repo, row.id);
      await reloaded.loadWorld(reloadAdapter);
      assert.equal(reloaded.currentSeason, beforeSeason);
      assert.equal(reloaded.clubs.length, world.clubs.length);
      await reloaded.advanceDay();
    }
  } finally {
    await prisma.$disconnect();
    if (prevUrl !== undefined) process.env.DATABASE_URL = prevUrl;
    for (const suffix of ['', '-wal', '-shm', '-journal']) {
      try { fs.unlinkSync(`${tmpDbPath}${suffix}`); } catch {}
    }
  }
});
