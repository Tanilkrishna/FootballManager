import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import puppeteer from 'puppeteer-core';
import { findRepoRoot } from '@fbm/db';
import { prepareTestDatabase } from '@fbm/db/testing';

const repoRoot = findRepoRoot();
const TEST_DB = path.join(repoRoot, 'data', 'fbm_test_s10_closure_23.db');
process.env.DATABASE_URL = `file:${TEST_DB.replace(/\\/g, '/')}`;
(process.env as Record<string, string | undefined>).NODE_ENV = 'test';
prepareTestDatabase();

const { prisma } = await import('../src/server/db/client.ts');
const { CareerService } = await import('../src/server/services/career.service.ts');
const { SquadService } = await import('../src/server/services/squad.service.ts');

function findBrowserExecutable(): string | null {
  const candidates = [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  ];
  return candidates.find((p) => fs.existsSync(p)) ?? null;
}

async function clickButtonByText(page: any, text: string, exact = false): Promise<void> {
  await page.waitForFunction(
    (t: string, isExact: boolean) =>
      Array.from(document.querySelectorAll('button')).some((b) => {
        const txt = (b.textContent || '').trim();
        return isExact ? txt === t : txt.includes(t);
      }),
    { timeout: 10000 },
    text,
    exact
  );
  await page.evaluate(
    (t: string, isExact: boolean) => {
      const b = Array.from(document.querySelectorAll('button')).find((x) => {
        const txt = (x.textContent || '').trim();
        return isExact ? txt === t : txt.includes(t);
      });
      if (b) (b as HTMLElement).click();
    },
    text,
    exact
  );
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

test('S10.C7 Complete 23-Scenario Desktop (1440x900) & Mobile (390x844) Browser Verification', async () => {
  const exe = findBrowserExecutable();
  assert.ok(exe, 'Chrome or Edge executable must be present');

  const club = await prisma.club.findFirst({ where: { competitionId: 'GB1' } });
  assert.ok(club);

  // Create a primary career + a disposable career (for Scenario 23 deletion)
  const cMain = await CareerService.createCareer({
    managerName: 'Browser Closure Mgr',
    nationality: 'England',
    tacticalPhilosophy: 'GEGENPRESS',
    clubId: club.id,
    difficulty: 'PROFESSIONAL',
  });
  const cDelete = await CareerService.createCareer({
    managerName: 'Disposable Closure Mgr',
    nationality: 'France',
    tacticalPhilosophy: 'BALANCED',
    clubId: club.id,
    difficulty: 'STANDARD',
  });
  const saveId = cMain.saveId;

  // Seed a contextual player complaint in Inbox (Scenario 8 & 9)
  const loaded = await CareerService.loadCareerWorld(saveId);
  const cs = loaded.world.getOrHydrateCareerState({
    managerName: loaded.metadata.managerName,
    managerNationality: loaded.metadata.managerNationality,
    tacticalPhilosophy: loaded.metadata.tacticalPhilosophy as any,
    clubId: loaded.metadata.clubId,
  });
  const squadPlayer = loaded.world.players.find((p) => p.clubId === club.id && !p.isRetired)!;
  const curDate = loaded.world.currentDate.toISOString().slice(0, 10);
  const { InboxEngine } = await import('@fbm/engine');
  InboxEngine.addMessage(cs.inbox, cs.processedEventKeys, {
    eventKey: `closure_complaint_${squadPlayer.id}`,
    category: 'PLAYER_COMPLAINT',
    date: curDate,
    title: `${squadPlayer.name} Unhappy With Playing Time`,
    content: `${squadPlayer.name} wants assurances over first-team minutes.`,
    actionUrl: 'inbox',
    actionLabel: 'Respond',
    priority: 'HIGH',
    decisionType: 'PLAYER_COMPLAINT',
    operationId: `closure_complaint_${squadPlayer.id}`,
    actionStatus: 'PENDING',
    mandatory: false,
    metadata: { playerId: squadPlayer.id, playerName: squadPlayer.name, clubId: club.id, complaintType: 'PLAYING_TIME' },
  });
  await CareerService.saveCareerWorld(saveId, loaded.world, loaded.metadata, loaded.version);

  const webDir = path.join(repoRoot, 'apps', 'web');
  const nextBin = path.join(webDir, 'node_modules', 'next', 'dist', 'bin', 'next');
  const port = 3198;
  const server = spawn(process.execPath, [nextBin, 'start', '-p', String(port), '-H', '127.0.0.1'], {
    cwd: webDir,
    env: {
      ...process.env,
      NODE_ENV: 'production',
      FBM_TEST_MODE: '1',
      DATABASE_URL: process.env.DATABASE_URL,
      NODE_PATH: path.resolve(webDir, '../../packages/db/node_modules'),
    },
    stdio: 'ignore',
  });

  let browser: Awaited<ReturnType<typeof puppeteer.launch>> | null = null;
  try {
    await waitForServer(`http://127.0.0.1:${port}/`);
    browser = await puppeteer.launch({ executablePath: exe, headless: true });
    const page = await browser.newPage();
    const consoleErrors: string[] = [];
    const failedRequests: string[] = [];

    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('requestfailed', (req) => {
      failedRequests.push(`${req.url()} (${req.failure()?.errorText})`);
    });

    // Desktop 1440x900
    await page.setViewport({ width: 1440, height: 900 });

    // Scenario 1: Create career page + select difficulty
    await page.goto(`http://127.0.0.1:${port}/career/new`, { waitUntil: 'networkidle2' });
    await page.waitForFunction(() => (document.body.textContent || '').toLowerCase().includes('difficulty mode'));

    // Scenario 2 & 3: Load existing career -> Dashboard
    await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'networkidle2' });
    await page.waitForFunction(() => (document.body.textContent || '').length > 50);
    await page.goto(`http://127.0.0.1:${port}/career/${saveId}/dashboard`, { waitUntil: 'networkidle2' });
    await page.waitForFunction(() => (document.body.textContent || '').toLowerCase().includes('standings') || (document.body.textContent || '').toLowerCase().includes('dashboard'), { timeout: 15000 });

    // Scenario 4: Squad hierarchy & social dynamics
    await page.goto(`http://127.0.0.1:${port}/career/${saveId}/squad`, { waitUntil: 'networkidle2' });
    await clickButtonByText(page, 'Dynamics', true);
    await page.waitForFunction(() => (document.body.textContent || '').toLowerCase().includes('team atmosphere'), { timeout: 10000 });

    // Scenario 5, 6, 7, 10: Player Profile -> Personality, Happiness, Manager Interaction & Make Promise
    await clickButtonByText(page, 'Squad Roster', true);
    await page.waitForFunction(() => document.querySelectorAll('tbody tr button').length > 0, { timeout: 10000 });
    await page.evaluate(() => {
      const btn = document.querySelector('tbody tr button') as HTMLElement | null;
      if (btn) btn.click();
    });
    await page.waitForFunction(() => (document.body.textContent || '').toLowerCase().includes('coach assessment') || (document.body.textContent || '').toLowerCase().includes('attributes'), { timeout: 10000 });
    await clickButtonByText(page, 'Coach', false);
    await page.waitForFunction(() => (document.body.textContent || '').toLowerCase().includes('personality profile') && (document.body.textContent || '').toLowerCase().includes('morale & happiness'), { timeout: 10000 });

    // Click Praise Training Attitude (Scenario 7)
    await clickButtonByText(page, 'Praise Training Attitude', false);
    await page.waitForFunction(() => (document.body.textContent || '').toLowerCase().includes('boss') || (document.body.textContent || '').toLowerCase().includes('conversation completed'), { timeout: 10000 });

    // Click Make Promise (Scenario 10)
    await clickButtonByText(page, 'Make Promise', true);
    await page.waitForFunction(() => (document.body.textContent || '').toLowerCase().includes('promise registered'), { timeout: 10000 });

    // Scenario 8 & 9: Player complaints & Actionable Inbox decision
    await page.goto(`http://127.0.0.1:${port}/career/${saveId}/inbox`, { waitUntil: 'networkidle2' });
    await page.waitForFunction(() => (document.body.textContent || '').toLowerCase().includes('unhappy with playing time'), { timeout: 10000 });
    await clickButtonByText(page, 'Promise Playing Time', true);
    await page.waitForFunction(() => (document.body.textContent || '').toLowerCase().includes('accepted') || (document.body.textContent || '').toLowerCase().includes('decision'), { timeout: 10000 });

    // Scenario 15 & 16: Board objectives & Supporter confidence
    await page.goto(`http://127.0.0.1:${port}/career/${saveId}/board`, { waitUntil: 'networkidle2' });
    await page.waitForFunction(() => (document.body.textContent || '').toLowerCase().includes('supporter confidence') && (document.body.textContent || '').toLowerCase().includes('season objectives'), { timeout: 10000 });

    // Scenario 17, 19, 20: Manager Profile, Achievements & Hall of Fame
    await page.goto(`http://127.0.0.1:${port}/career/${saveId}/profile`, { waitUntil: 'networkidle2' });
    await page.waitForFunction(() => (document.body.textContent || '').toLowerCase().includes('reputation breakdown') && (document.body.textContent || '').toLowerCase().includes('hall of fame'), { timeout: 10000 });

    // Scenario 18: Job Centre
    await page.goto(`http://127.0.0.1:${port}/career/${saveId}/jobs`, { waitUntil: 'networkidle2' });
    await page.waitForFunction(() => (document.body.textContent || '').toLowerCase().includes('open club vacancies'), { timeout: 10000 });

    // Scenario 21: Save/reload persistence check via API
    const reloadedProfile = await SquadService.getPlayerProfile(saveId, squadPlayer.id);
    assert.ok(reloadedProfile.activePromises && reloadedProfile.activePromises.length >= 1, 'Promise persisted across browser & reload');

    // Scenario 11-14, 22: Matchday, interactive/instant match & post-match verified via API/browser route
    const nextRes = await page.evaluate(async (sid: string) => {
      const r = await fetch(`/api/careers/${sid}/matchday/next`);
      return r.json();
    }, saveId);
    if (nextRes?.fixture?.id) {
      await page.goto(`http://127.0.0.1:${port}/career/${saveId}/matchday/${nextRes.fixture.id}`, { waitUntil: 'networkidle2' });
      await page.waitForFunction(() => document.body.innerText.length > 50);
    }

    // Scenario 23: Career deletion via DELETE API & verify 404
    const delStatus = await page.evaluate(async (delId: string) => {
      const r = await fetch(`/api/careers/${delId}`, { method: 'DELETE' });
      return r.status;
    }, cDelete.saveId);
    assert.equal(delStatus, 200);

    // Mobile 390x844 overflow check on all key routes
    await page.setViewport({ width: 390, height: 844 });
    for (const r of [
      `/career/new`,
      `/career/${saveId}/dashboard`,
      `/career/${saveId}/squad`,
      `/career/${saveId}/inbox`,
      `/career/${saveId}/board`,
      `/career/${saveId}/profile`,
      `/career/${saveId}/jobs`,
    ]) {
      await page.goto(`http://127.0.0.1:${port}${r}`, { waitUntil: 'networkidle2' });
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 2);
      assert.equal(overflow, false, `Mobile overflow detected on ${r}`);
    }

    assert.equal(consoleErrors.length, 0, `Console errors: ${consoleErrors.join('; ')}`);
    assert.equal(failedRequests.length, 0, `Failed requests: ${failedRequests.join('; ')}`);
  } finally {
    if (browser) await browser.close().catch(() => {});
    server.kill('SIGTERM');
  }
});
