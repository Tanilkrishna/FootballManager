process.env.DATABASE_URL = process.env.DATABASE_URL || 'file:./data/fbm_test.db';

import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import * as fs from 'node:fs';
import * as path from 'node:path';
import puppeteer from 'puppeteer-core';
import { prepareTestDatabase } from '@fbm/db/testing';
import { prisma, worldRepository } from '../src/server/db/client.ts';
import { CareerService } from '../src/server/services/career.service.ts';
import { MatchdayService } from '../src/server/services/matchday.service.ts';

function findBrowserExecutable(): string | null {
  const candidates = [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  ];
  return candidates.find((p) => fs.existsSync(p)) ?? null;
}

async function waitForText(
  page: Awaited<ReturnType<Awaited<ReturnType<typeof puppeteer.launch>>['newPage']>>,
  needle: string,
  timeoutMs: number,
  getDiag?: () => string
): Promise<void> {
  try {
    await page.waitForFunction(
      (t: string) => (document.body.textContent || '').toLowerCase().includes(t.toLowerCase()),
      { timeout: timeoutMs },
      needle
    );
  } catch (err) {
    const bodyText = await page.evaluate(() => document.body.innerText).catch(() => '');
    const diag = getDiag ? `\n${getDiag()}` : '';
    throw new Error(
      `Timed out waiting for text ${JSON.stringify(needle)} (${timeoutMs}ms): ${err instanceof Error ? err.message : String(err)}\nbodyText=${JSON.stringify(bodyText.slice(0, 1200))}${diag}`
    );
  }
}

async function waitForServer(url: string, timeoutMs: number = 45000, getLogs?: () => string): Promise<void> {
  const start = Date.now();
  let lastStatus: string | number = 'no-response';
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      lastStatus = res.status;
      if (res.ok) return;
    } catch (e) {
      lastStatus = e instanceof Error ? e.message : String(e);
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  const logs = getLogs ? `\nServer logs:\n${getLogs()}` : '';
  throw new Error(`Timed out waiting for server at ${url} (lastStatus=${lastStatus})${logs}`);
}

test('PHASE 6 — Executable Headless Browser E2E Verification (Play Live Match -> Half-Time -> Tactics/Subs -> Refresh -> Full-Time -> Post-Match -> Dashboard)', async (t) => {
  const browserPath = findBrowserExecutable();
  assert.ok(browserPath, 'Chrome or Edge executable must be available for browser E2E');

  prepareTestDatabase();
  const createdSaveIds: string[] = [];
  let serverProc: ReturnType<typeof spawn> | null = null;
  let browser: Awaited<ReturnType<typeof puppeteer.launch>> | null = null;

  t.after(async () => {
    if (browser) {
      await browser.close().catch(() => {});
    }
    if (serverProc && !serverProc.killed) {
      serverProc.kill('SIGTERM');
    }
    for (const sid of createdSaveIds) {
      await worldRepository.deletePostMatchProcessing(sid).catch(() => {});
      await worldRepository.deleteMatchSessions(sid).catch(() => {});
      await worldRepository.deleteMatchSimulations(sid).catch(() => {});
      await worldRepository.deleteMatchPreparations(sid).catch(() => {});
      await worldRepository.deleteSaveGame(sid).catch(() => {});
    }
  });

  // 1. Create career & prepare fixture
  const sched = await prisma.fixture.findFirst({
    where: { status: 'SCHEDULED', competition: { format: 'LEAGUE', active: true } },
    select: { homeClubId: true },
  });
  assert.ok(sched);

  const created = await CareerService.createCareer({
    managerName: 'Browser E2E Manager',
    nationality: 'England',
    tacticalPhilosophy: 'BALANCED',
    clubId: sched.homeClubId,
  });
  const saveId = created.saveId;
  createdSaveIds.push(saveId);

  const nextCtx = await MatchdayService.getNextFixtureContext(saveId);
  const fixtureId = nextCtx.fixture!.id;
  const prep = await MatchdayService.getPreparation(saveId, fixtureId);

  const { world, metadata, version } = await CareerService.loadCareerWorld(saveId);
  const fixObj = world.fixtures.find((f) => f.id === fixtureId)!;
  const clubPlayers = world.players.filter((p) => p.clubId === sched.homeClubId);
  const reg = world.transferMarket.registrations.autoRegisterSquad(
    fixObj.competitionId,
    world.currentSeason,
    sched.homeClubId,
    clubPlayers
  );
  for (const s of prep.startingXI) {
    if (s.playerId && !reg.registeredPlayerIds.includes(s.playerId) && !reg.under21PlayerIds.includes(s.playerId)) {
      reg.registeredPlayerIds.push(s.playerId);
    }
  }
  for (const subId of prep.substitutePlayerIds) {
    if (!reg.registeredPlayerIds.includes(subId) && !reg.under21PlayerIds.includes(subId)) {
      reg.registeredPlayerIds.push(subId);
    }
  }
  await CareerService.saveCareerWorld(saveId, world, metadata, version);
  await MatchdayService.markPreparationReady(saveId, fixtureId, prep.version);

  // 2. Start Next.js production server on isolated fbm_test.db
  const port = 3106;
  const webDir = process.cwd();
  const nextBin = path.resolve(webDir, 'node_modules/next/dist/bin/next');
  let serverLogs = '';
  serverProc = spawn(process.execPath, [nextBin, 'start', '-p', String(port), '-H', '127.0.0.1'], {
    cwd: webDir,
    env: {
      ...process.env,
      DATABASE_URL: process.env.DATABASE_URL || 'file:./data/fbm_test.db',
      FBM_TEST_MODE: '1',
      NODE_ENV: 'production',
      NODE_PATH: path.resolve(webDir, '../../packages/db/node_modules'),
    },
    stdio: 'pipe',
  });
  serverProc.stdout?.on('data', (chunk) => { serverLogs += chunk.toString(); });
  serverProc.stderr?.on('data', (chunk) => { serverLogs += chunk.toString(); });

  await waitForServer(`http://127.0.0.1:${port}/api/careers`, 45000, () => serverLogs);

  // 3. Launch headless browser
  browser = await puppeteer.launch({
    executablePath: browserPath,
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox'],
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 900 });
  const pageErrors: string[] = [];
  const consoleErrors: string[] = [];
  page.on('pageerror', (err) => pageErrors.push(err instanceof Error ? err.message : String(err)));
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });

  const liveUrl = `http://127.0.0.1:${port}/career/${saveId}/matchday/${fixtureId}/live`;
  const resp = await page.goto(liveUrl, { waitUntil: 'networkidle0' });

  // A. Verify Pre-Match screen has Play Live Match & Instant Result
  try {
    await page.waitForSelector('button', { timeout: 10000 });
  } catch (err) {
    const bodyText = await page.evaluate(() => document.body.innerText).catch(() => '');
    throw new Error(
      `waitForSelector('button') failed (httpStatus=${resp?.status()}): ${err instanceof Error ? err.message : String(err)}\n` +
      `bodyText=${JSON.stringify(bodyText)}\npageErrors=${JSON.stringify(pageErrors)}\nconsoleErrors=${JSON.stringify(consoleErrors)}\nserverLogs=${serverLogs}`
    );
  }
  const preText = await page.evaluate(() => document.body.innerText);
  assert.ok(preText.includes('Play Live Match'), 'Play Live Match button must render');
  assert.ok(preText.includes('Instant Result'), 'Instant Result button must render');

  const diag = () => `pageErrors=${JSON.stringify(pageErrors)}\nconsoleErrors=${JSON.stringify(consoleErrors)}`;

  // B. Click Play Live Match, verify Tactical Pitch & Playback controls
  await page.evaluate(() => {
    const btn = Array.from(document.querySelectorAll('button')).find((b) => b.textContent?.includes('Play Live Match'));
    btn?.click();
  });

  await waitForText(page, 'Tactical Pitch', 20000, diag);

  // Switch speed 1x -> 2x -> 4x, let a tick run, then pause
  await page.evaluate(() => {
    const speedBtn = Array.from(document.querySelectorAll('button')).find((b) => b.textContent?.trim() === '1x');
    speedBtn?.click();
  });
  await new Promise((r) => setTimeout(r, 2600));
  await page.evaluate(() => {
    const pauseBtn = document.querySelector('button[title="Pause"]') as HTMLButtonElement | null;
    pauseBtn?.click();
  });

  // C. Apply live tactical change (ATTACKING)
  await page.evaluate(() => {
    const selects = Array.from(document.querySelectorAll('select'));
    const mentalitySelect = selects[1];
    if (mentalitySelect) {
      mentalitySelect.value = 'ATTACKING';
      mentalitySelect.dispatchEvent(new Event('change', { bubbles: true }));
    }
  });
  await page.evaluate(() => {
    const applyBtn = Array.from(document.querySelectorAll('button')).find((b) => b.textContent?.includes('Apply Tactics'));
    applyBtn?.click();
  });
  await waitForText(page, 'TACTICAL CHANGE', 10000, diag);

  // D. Skip to Half-Time & verify mandatory pause + free half-time substitution
  await page.evaluate(() => {
    const skipBtn = Array.from(document.querySelectorAll('button')).find((b) => b.textContent?.includes('Skip to Half-Time'));
    skipBtn?.click();
  });
  await waitForText(page, 'Half-Time Team Talk & Management', 15000, diag);

  // Perform a half-time substitution (must consume 0 stoppage windows)
  await page.evaluate(() => {
    const selects = Array.from(document.querySelectorAll('select'));
    const outSel = selects.find((s) => s.options[0]?.text.includes('Player Off'));
    const inSel = selects.find((s) => s.options[0]?.text.includes('Substitute On'));
    if (outSel && inSel && outSel.options.length > 2 && inSel.options.length > 2) {
      outSel.value = outSel.options[2].value;
      outSel.dispatchEvent(new Event('change', { bubbles: true }));
      inSel.value = inSel.options[2].value;
      inSel.dispatchEvent(new Event('change', { bubbles: true }));
    }
  });
  await page.evaluate(() => {
    const qBtn = Array.from(document.querySelectorAll('button')).find((b) => b.textContent?.includes('Queue Change'));
    qBtn?.click();
  });
  await page.evaluate(() => {
    const cBtn = Array.from(document.querySelectorAll('button')).find((b) => b.textContent?.includes('Confirm (1) Sub'));
    cBtn?.click();
  });
  await waitForText(page, 'Substitutions (1/', 10000, diag);
  const htText = await page.evaluate(() => document.body.textContent || '');
  assert.ok(htText.includes('Break (Free Window)'), 'Half-time must indicate free substitution window');

  // E. Refresh browser during active match & verify recovery without duplicate events
  const eventCountBefore = await page.evaluate(() => document.querySelectorAll('.space-y-2\\.5 > div').length);
  await page.reload({ waitUntil: 'networkidle0' });
  await waitForText(page, 'Half-Time Team Talk & Management', 15000, diag);
  const eventCountAfter = await page.evaluate(() => document.querySelectorAll('.space-y-2\\.5 > div').length);
  assert.strictEqual(eventCountAfter, eventCountBefore, 'Commentary event count must not duplicate after refresh');

  // Start Second Half
  await page.evaluate(() => {
    const start2Btn = Array.from(document.querySelectorAll('button')).find((b) => b.textContent?.includes('Start Second Half'));
    start2Btn?.click();
  });
  await waitForText(page, 'SECOND HALF', 10000, diag);

  // F. Skip to Full Time & verify Stage 5 Post-Match Lifecycle Gate
  await page.waitForFunction(() => {
    const ftBtn = Array.from(document.querySelectorAll('button')).find((b) => b.textContent?.includes('Skip to Full Time'));
    return Boolean(ftBtn && !ftBtn.disabled);
  }, { timeout: 10000 });
  await page.evaluate(() => {
    const ftBtn = Array.from(document.querySelectorAll('button')).find((b) => b.textContent?.includes('Skip to Full Time'));
    ftBtn?.click();
  });
  await waitForText(page, 'Full-Time Match Result', 20000, diag);
  await waitForText(page, 'Post-Match Lifecycle Committed Atomically', 20000, diag);

  const proceedLink = await page.$('a[href*="/dashboard"]');
  assert.ok(proceedLink, 'Proceed to Dashboard link must be enabled after post-match completes');

  // G. Check mobile viewport & zero uncaught page errors
  await page.setViewport({ width: 390, height: 844 });
  const mobileText = await page.evaluate(() => document.body.textContent || '');
  assert.ok(mobileText.includes('Full-Time Match Result'));
  assert.strictEqual(pageErrors.length, 0, `Expected 0 uncaught page errors, got: ${pageErrors.join('; ')}`);
});
