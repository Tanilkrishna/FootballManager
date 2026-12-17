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

function findBrowserExecutable(): string | null {
  const candidates = [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  ];
  return candidates.find((p) => fs.existsSync(p)) ?? null;
}

async function waitForServer(url: string, timeoutMs: number = 45000): Promise<void> {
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
  throw new Error(`Timed out waiting for server at ${url}`);
}

async function waitForText(
  page: Awaited<ReturnType<Awaited<ReturnType<typeof puppeteer.launch>>['newPage']>>,
  needle: string,
  timeoutMs: number = 15000
): Promise<void> {
  await page.waitForFunction(
    (t: string) => (document.body.textContent || '').toLowerCase().includes(t.toLowerCase()),
    { timeout: timeoutMs },
    needle
  );
}

test('PHASE 8 — Production Browser E2E (Desktop & Mobile: Finances -> Staff -> Training -> Academy -> Infrastructure)', async (t) => {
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

  const club = await prisma.club.findFirst({
    orderBy: { reputation: 'desc' },
    select: { id: true, name: true },
  });
  assert.ok(club);

  const created = await CareerService.createCareer({
    clubId: club.id,
    managerName: 'Browser E2E Mgr',
    nationality: 'England',
    tacticalPhilosophy: 'BALANCED',
  });
  createdSaveIds.push(created.saveId);

  const port = 3108;
  const webRoot = process.cwd();
  const nextBin = path.resolve(webRoot, 'node_modules', 'next', 'dist', 'bin', 'next');

  serverProc = spawn(process.execPath, [nextBin, 'start', '-p', String(port), '-H', '127.0.0.1'], {
    cwd: webRoot,
    env: {
      ...process.env,
      DATABASE_URL: process.env.DATABASE_URL || 'file:./data/fbm_test.db',
      FBM_TEST_MODE: '1',
      NODE_ENV: 'production',
      NODE_PATH: path.resolve(webRoot, '../../packages/db/node_modules'),
    },
    stdio: 'pipe',
  });

  const baseUrl = `http://127.0.0.1:${port}`;
  await waitForServer(baseUrl, 45000);

  browser = await puppeteer.launch({
    executablePath: browserPath,
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox'],
  });

  const page = await browser.newPage();
  const pageErrors: string[] = [];
  page.on('pageerror', (err: any) => pageErrors.push(err?.message || String(err)));

  await page.setViewport({ width: 1280, height: 800 });

  // 1. Finances
  await page.goto(`${baseUrl}/career/${created.saveId}/finances`, { waitUntil: 'networkidle2' });
  await waitForText(page, 'Club Finances & Cash Flow');
  await waitForText(page, '30-Day Cash-Flow Forecast');
  await page.click('button[type="submit"]');
  await waitForText(page, 'Matchday ticket price updated');

  // 2. Staff
  await page.goto(`${baseUrl}/career/${created.saveId}/staff`, { waitUntil: 'networkidle2' });
  await waitForText(page, 'Backroom Staff & Recruitment');
  await waitForText(page, 'Scouting Department');

  // 3. Training
  await page.goto(`${baseUrl}/career/${created.saveId}/training`, { waitUntil: 'networkidle2' });
  await waitForText(page, 'Training & Player Development');
  await waitForText(page, 'Tactical Familiarity');

  // 4. Academy
  await page.goto(`${baseUrl}/career/${created.saveId}/academy`, { waitUntil: 'networkidle2' });
  await waitForText(page, 'Youth Academy');
  await waitForText(page, 'Active Academy Squad');

  // 5. Infrastructure
  await page.goto(`${baseUrl}/career/${created.saveId}/infrastructure`, { waitUntil: 'networkidle2' });
  await waitForText(page, 'Club Facilities & Stadium Operations');
  await waitForText(page, 'Effective Capacity');

  // 6. Mobile viewport check (390x844)
  await page.setViewport({ width: 390, height: 844 });
  await page.goto(`${baseUrl}/career/${created.saveId}/finances`, { waitUntil: 'networkidle2' });
  await waitForText(page, 'Club Finances & Cash Flow');
  const hasHorizontalOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth + 2
  );
  assert.equal(hasHorizontalOverflow, false, 'Mobile finances page must not overflow horizontally');

  assert.equal(pageErrors.length, 0, `Expected 0 uncaught pageerrors, got: ${pageErrors.join('; ')}`);
});
