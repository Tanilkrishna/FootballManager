process.env.DATABASE_URL = process.env.DATABASE_URL || 'file:./data/fbm_test.db';

import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import * as fs from 'node:fs';
import * as path from 'node:path';
import puppeteer from 'puppeteer-core';
import { prepareTestDatabase } from '@fbm/db/testing';
import { JobMarketEngine } from '@fbm/engine';
import { prisma, worldRepository } from '../src/server/db/client.ts';
import { CareerService } from '../src/server/services/career.service.ts';

function findBrowserExecutable(): string | null {
  const candidates = [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  ];
  return candidates.find((p) => fs.existsSync(p)) ?? null;
}

async function waitForServer(url: string, timeoutMs: number = 45000, getLogs?: () => string): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // starting
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`Timed out waiting for server at ${url}\n${getLogs ? getLogs() : ''}`);
}

async function waitForText(
  page: Awaited<ReturnType<Awaited<ReturnType<typeof puppeteer.launch>>['newPage']>>,
  needle: string,
  timeoutMs: number
): Promise<void> {
  await page.waitForFunction(
    (t: string) => (document.body.textContent || '').toLowerCase().includes(t.toLowerCase()),
    { timeout: timeoutMs },
    needle
  );
}

test('PHASE 7 — Executable Headless Browser E2E (Board -> Inbox -> Resign -> Unemployed -> Apply/Negotiate/Switch -> Profile -> Retire)', async (t) => {
  const browserPath = findBrowserExecutable();
  assert.ok(browserPath, 'Chrome or Edge executable must be available');

  prepareTestDatabase();
  const createdSaveIds: string[] = [];
  let serverProc: ReturnType<typeof spawn> | null = null;
  let browser: Awaited<ReturnType<typeof puppeteer.launch>> | null = null;

  t.after(async () => {
    if (browser) await browser.close().catch(() => {});
    if (serverProc && !serverProc.killed) serverProc.kill('SIGTERM');
    for (const sid of createdSaveIds) {
      await worldRepository.deletePostMatchProcessing(sid).catch(() => {});
      await worldRepository.deleteMatchSessions(sid).catch(() => {});
      await worldRepository.deleteMatchSimulations(sid).catch(() => {});
      await worldRepository.deleteMatchPreparations(sid).catch(() => {});
      await worldRepository.deleteSaveGame(sid).catch(() => {});
    }
  });

  const clubs = await prisma.club.findMany({
    where: { competition: { format: 'LEAGUE', active: true } },
    take: 2,
    select: { id: true, name: true, competitionId: true },
  });
  assert.strictEqual(clubs.length, 2);

  const created = await CareerService.createCareer({
    managerName: 'Browser Phase7 Boss',
    nationality: 'England',
    tacticalPhilosophy: 'BALANCED',
    clubId: clubs[0].id,
  });
  const saveId = created.saveId;
  createdSaveIds.push(saveId);

  // Seed a vacancy at clubs[1] and boost reputation for browser negotiation test
  const { world, metadata, version } = await CareerService.loadCareerWorld(saveId);
  const cs = world.careerState!;
  cs.humanManager.reputation = 85;
  const targetClub = world.clubs.find((c) => c.id === clubs[1].id)!;
  const comp = world.competitions.find((c) => c.id === targetClub.competitionId);
  JobMarketEngine.openVacancy({
    vacancies: cs.jobMarket.vacancies,
    club: targetClub,
    competitionName: comp?.name || targetClub.competitionId,
    reason: 'SACKED',
    openedDate: world.currentDate.toISOString().slice(0, 10),
  });
  await CareerService.saveCareerWorld(saveId, world, metadata, version);

  // Start Next.js production server on isolated fbm_test.db
  const port = 3107;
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
  serverProc.stdout?.on('data', (c) => { serverLogs += c.toString(); });
  serverProc.stderr?.on('data', (c) => { serverLogs += c.toString(); });

  await waitForServer(`http://127.0.0.1:${port}/api/careers`, 45000, () => serverLogs);

  browser = await puppeteer.launch({
    executablePath: browserPath,
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox'],
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 900 });
  const pageErrors: string[] = [];
  page.on('pageerror', (err) => pageErrors.push(err instanceof Error ? err.message : String(err)));

  const base = `http://127.0.0.1:${port}/career/${saveId}`;

  // 1. Dashboard -> Board Room -> Resign
  await page.goto(`${base}/dashboard`, { waitUntil: 'networkidle0' });
  await waitForText(page, 'Board & Career Office', 15000);

  await page.goto(`${base}/board`, { waitUntil: 'networkidle0' });
  await waitForText(page, 'Board Confidence', 15000);
  await waitForText(page, 'Season Objectives', 15000);

  await page.evaluate(() => {
    const btn = Array.from(document.querySelectorAll('button')).find((b) => b.textContent?.includes('Resign From Club'));
    btn?.click();
  });
  await waitForText(page, 'Resign Now', 10000);
  await page.evaluate(() => {
    const btn = Array.from(document.querySelectorAll('button')).find((b) => b.textContent?.includes('Resign Now'));
    btn?.click();
  });
  await waitForText(page, 'Free Agent — Unemployed', 15000);

  // 2. Advance Day while Unemployed
  await page.evaluate(() => {
    const btn = Array.from(document.querySelectorAll('button')).find((b) => b.textContent?.trim() === 'Advance Day');
    btn?.click();
  });
  await waitForText(page, 'Day advanced', 15000);

  // 3. Job Centre -> Apply -> Negotiate -> Accept & Join
  await page.goto(`${base}/jobs`, { waitUntil: 'networkidle0' });
  await waitForText(page, targetClub.name, 15000);
  await page.evaluate((clubName: string) => {
    const btn = Array.from(document.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === 'Apply' && b.parentElement?.textContent?.includes(clubName)
    );
    btn?.click();
  }, targetClub.name);
  await waitForText(page, 'Accept & Join', 15000);
  await page.evaluate(() => {
    const btn = Array.from(document.querySelectorAll('button')).find((b) => b.textContent?.includes('Accept & Join'));
    btn?.click();
  });
  await waitForText(page, 'Board & Career Office', 15000);

  // 4. Inbox & Profile + Refresh Persistence + Retire
  await page.goto(`${base}/inbox`, { waitUntil: 'networkidle0' });
  await waitForText(page, 'Career Inbox', 15000);

  await page.goto(`${base}/profile`, { waitUntil: 'networkidle0' });
  await waitForText(page, 'Employment Stints', 15000);
  await page.reload({ waitUntil: 'networkidle0' });
  await waitForText(page, targetClub.name, 15000);

  await page.evaluate(() => {
    const btn = Array.from(document.querySelectorAll('button')).find((b) => b.textContent?.includes('Retire From Management'));
    btn?.click();
  });
  await waitForText(page, 'Retire Permanently', 10000);
  await page.evaluate(() => {
    const btn = Array.from(document.querySelectorAll('button')).find((b) => b.textContent?.includes('Retire Permanently'));
    btn?.click();
  });
  await waitForText(page, 'Retired', 15000);

  // 5. Mobile viewport & zero page errors
  await page.setViewport({ width: 390, height: 844 });
  await waitForText(page, 'Retired', 5000);
  assert.strictEqual(pageErrors.length, 0, `Expected 0 page errors, got: ${pageErrors.join('; ')}`);
});
