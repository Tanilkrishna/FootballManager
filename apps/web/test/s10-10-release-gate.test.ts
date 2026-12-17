import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import * as crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import puppeteer from 'puppeteer-core';
import { findRepoRoot } from '@fbm/db';
import { prepareTestDatabase } from '@fbm/db/testing';
import { FootballWorld } from '@fbm/engine';

const repoRoot = findRepoRoot();
const TEST_DB = path.join(repoRoot, 'data', 'fbm_test_s10_10_gate.db');
process.env.DATABASE_URL = `file:${TEST_DB.replace(/\\/g, '/')}`;
(process.env as Record<string, string | undefined>).NODE_ENV = 'test';
prepareTestDatabase();

const { prisma, worldRepository } = await import('../src/server/db/client.ts');
const { CareerService } = await import('../src/server/services/career.service.ts');
const { SquadService } = await import('../src/server/services/squad.service.ts');
const { BoardService } = await import('../src/server/services/board.service.ts');
const { ManagerCareerService } = await import('../src/server/services/manager-career.service.ts');
const { DashboardService } = await import('../src/server/services/dashboard.service.ts');

const BASELINE_CORE_HASH = '23117384fd8f688d12a3e5b4ec25cdf7c9f7e2144df30aa6e4ab6bdedcbee73b';

function getCoreHash(): string {
  const buf = fs.readFileSync(path.join(repoRoot, 'data', 'fbm_core.db'));
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function findBrowserExecutable(): string | null {
  const candidates = [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  ];
  return candidates.find((p) => fs.existsSync(p)) ?? null;
}

async function waitForServer(url: string, timeoutMs = 45000): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 400));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

test.after(async () => {
  await prisma.$disconnect();
  for (const suffix of ['', '-wal', '-shm']) {
    const p = `${TEST_DB}${suffix}`;
    if (fs.existsSync(p)) {
      try { fs.unlinkSync(p); } catch {}
    }
  }
});

test('S10.10 Release Gate: Integration, Compatibility, Exploits & Browser E2E', async (t) => {
  assert.equal(getCoreHash(), BASELINE_CORE_HASH, 'Protected core DB hash must remain unchanged');
  let saveId = '';

  await t.test('1. Career creation with difficulty, personality, dynamics, board & Hall of Fame', async () => {
    const club = await prisma.club.findFirst({ where: { competitionId: 'GB1' } });
    assert.ok(club);

    const res = await CareerService.createCareer({
      managerName: 'Stage Ten Boss',
      nationality: 'England',
      tacticalPhilosophy: 'GEGENPRESS',
      clubId: club.id,
      difficulty: 'PROFESSIONAL',
    });
    saveId = res.saveId;

    const dyn = await SquadService.getSquadDynamics(saveId);
    assert.ok(dyn.atmosphere >= 0 && dyn.atmosphere <= 100);
    assert.ok(dyn.hierarchy.length === 6);

    const board = await BoardService.getBoardState(saveId);
    assert.equal(board.boardState?.supporterConfidence, 65);

    const mgr = await ManagerCareerService.getManagerProfile(saveId);
    assert.equal(mgr.difficulty, 'PROFESSIONAL');
    assert.ok(mgr.hallOfFame);
    assert.ok(mgr.humanManager.reputationBreakdown);
  });

  await t.test('2. Fault & Exploit Testing: cooldowns, invalid interactions, hidden trait non-leakage', async () => {
    const squad = await SquadService.getSquadOverview(saveId);
    const p = squad.players[0];
    const profile = await SquadService.getPlayerProfile(saveId, p.id);

    // Must not expose raw hidden personality attributes
    assert.equal((profile as any).personality, undefined);
    assert.ok(profile.personalitySummary);
    assert.ok(profile.happinessSummary);
    assert.ok(profile.relationship);

    // First valid interaction succeeds
    const int1 = await SquadService.interactWithPlayer(saveId, p.id, 'PRAISE_TRAINING');
    assert.ok(int1.record);

    // Immediate repeat must be blocked by cooldown
    await assert.rejects(
      () => SquadService.interactWithPlayer(saveId, p.id, 'PRAISE_TRAINING'),
      /InteractionRejected/
    );

    // Invalid cross-club player must fail
    await assert.rejects(
      () => SquadService.interactWithPlayer(saveId, 'non_existent_player', 'PRAISE_TRAINING'),
      /PlayerNotFound/
    );
  });

  await t.test('3. Backward Compatibility: verify preserved saves in isolated copy of fbm_core.db', async () => {
    const compatDb = path.join(repoRoot, 'data', 'fbm_test_s10_compat.db');
    fs.copyFileSync(path.join(repoRoot, 'data', 'fbm_core.db'), compatDb);
    try {
      const { DatabaseSync } = await import('node:sqlite');
      const db = new DatabaseSync(compatDb, { readOnly: true });
      const ids = db.prepare('SELECT id FROM save_games').all() as Array<{ id: string }>;
      assert.equal(ids.length, 219, 'Core DB copy must contain all 219 baseline saves');
      const getOne = db.prepare('SELECT payload_json FROM save_games WHERE id = ?');
      let checked = 0;
      for (const { id } of ids.slice(0, 15)) {
        const row = getOne.get(id) as { payload_json: string };
        const parsed = JSON.parse(row.payload_json);
        const w = new FootballWorld([], [], [], [], { seed: parsed.seed || 1337 });
        await w.loadWorld({ save: async () => {}, load: async () => parsed });
        assert.ok(w.players.every((pl) => pl.personality && pl.personality.isSimulated));
        checked++;
      }
      assert.equal(checked, 15);
      db.close();
    } finally {
      for (const suffix of ['', '-wal', '-shm']) {
        const p = `${compatDb}${suffix}`;
        if (fs.existsSync(p)) { try { fs.unlinkSync(p); } catch {} }
      }
    }
  });

  await t.test('4. Production Browser E2E (Desktop 1440x900 & Mobile 390x844)', async () => {
    const exe = findBrowserExecutable();
    assert.ok(exe, 'Chrome or Edge executable must be present for browser verification');

    const port = 3199;
    const webDir = path.join(repoRoot, 'apps', 'web');
    const nextBin = path.join(webDir, 'node_modules', 'next', 'dist', 'bin', 'next');
    const server = spawn(process.execPath, [nextBin, 'start', '-p', String(port), '-H', '127.0.0.1'], {
      cwd: webDir,
      env: {
        ...process.env,
        NODE_ENV: 'production',
        FBM_TEST_MODE: '1',
        DATABASE_URL: process.env.DATABASE_URL,
        NODE_PATH: path.resolve(webDir, '../../packages/db/node_modules'),
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let serverLogs = '';
    server.stderr?.on('data', (d) => { serverLogs += d.toString(); });
    server.stdout?.on('data', (d) => { serverLogs += d.toString(); });
    let browser: Awaited<ReturnType<typeof puppeteer.launch>> | null = null;

    try {
      await waitForServer(`http://127.0.0.1:${port}/`);
      const probe = await fetch(`http://127.0.0.1:${port}/api/careers/${saveId}/dashboard`);
      if (!probe.ok) {
        throw new Error(`API probe failed (${probe.status}). Server logs:\n${serverLogs.slice(-1500)}`);
      }
      browser = await puppeteer.launch({ executablePath: exe, headless: true });
      const consoleErrors: string[] = [];
      const failedRequests: string[] = [];

      const page = await browser.newPage();
      page.on('console', (msg) => {
        if (msg.type() === 'error') consoleErrors.push(msg.text());
      });
      page.on('requestfailed', (req) => {
        failedRequests.push(`${req.url()} (${req.failure()?.errorText})`);
      });

      const routes = [
        `/career/new`,
        `/career/${saveId}/dashboard`,
        `/career/${saveId}/squad`,
        `/career/${saveId}/board`,
        `/career/${saveId}/profile`,
        `/career/${saveId}/jobs`,
        `/career/${saveId}/inbox`,
      ];

      // Desktop 1440x900
      await page.setViewport({ width: 1440, height: 900 });
      for (const r of routes) {
        await page.goto(`http://127.0.0.1:${port}${r}`, { waitUntil: 'networkidle2' });
        const text = await page.evaluate(() => document.body.innerText);
        assert.ok(text.trim().length > 50, `Route ${r} rendered non-empty content`);
      }

      // Verify Dynamics tab on Squad page
      await page.goto(`http://127.0.0.1:${port}/career/${saveId}/squad`, { waitUntil: 'networkidle2' });
      const clickedDyn = await page.evaluate(() => {
        const b = Array.from(document.querySelectorAll('button')).find((x) => x.textContent?.trim() === 'Dynamics');
        if (b) { (b as HTMLElement).click(); return true; }
        return false;
      });
      if (clickedDyn) {
        await page.waitForFunction(() => document.body.innerText.includes('Team Atmosphere'), { timeout: 10000 });
      }

      // Mobile 390x844 overflow check
      await page.setViewport({ width: 390, height: 844 });
      for (const r of routes) {
        await page.goto(`http://127.0.0.1:${port}${r}`, { waitUntil: 'networkidle2' });
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 2);
        assert.equal(overflow, false, `No horizontal overflow on mobile for ${r}`);
      }

      assert.equal(consoleErrors.length, 0, `Console errors: ${consoleErrors.join('; ')}`);
      assert.equal(failedRequests.length, 0, `Failed requests: ${failedRequests.join('; ')}`);
    } finally {
      if (browser) await browser.close().catch(() => {});
      server.kill('SIGTERM');
    }
  });
});
