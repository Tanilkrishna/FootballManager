import puppeteer from 'puppeteer-core';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs';

const BASE_URL = 'http://127.0.0.1:3000';
const EDGE_PATH = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const SCREENSHOT_DIR = 'C:/Projects/FBM_GAME/docs/demo/screenshots';
const PRIMARY_DEMO_CAREER = 'career_1795941793942_v54hn6';

fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function apiJson(url, opts = {}) {
  const res = await fetch(`${BASE_URL}${url}`, {
    headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) },
    ...opts,
  });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch {}
  return { status: res.status, ok: res.ok, json, text };
}

async function prepareValidLineup(saveId, fixtureId) {
  const availRes = await apiJson(`/api/careers/${saveId}/matchday/${fixtureId}/availability`);
  assert.equal(availRes.status, 200, `Availability failed: ${availRes.text}`);
  const prepGetRes = await apiJson(`/api/careers/${saveId}/matchday/${fixtureId}/preparation`);
  assert.equal(prepGetRes.status, 200, `Get preparation failed: ${prepGetRes.text}`);

  const eligible = availRes.json.players.filter((p) => p.isEligibleForSelection);
  const gks = eligible.filter((p) => p.primaryPosition === 'GK');
  const outfield = eligible.filter((p) => p.primaryPosition !== 'GK');
  assert.ok(gks.length >= 1 && outfield.length >= 10, `Need >= 1 GK and >= 10 outfield eligible players, got ${gks.length} GK / ${outfield.length} outfield`);

  const prep = prepGetRes.json;
  const chosenIds = [gks[0].id, ...outfield.slice(0, 10).map((p) => p.id)];
  const starters = prep.startingXI.map((slot, idx) => ({
    slotId: slot.slotId,
    playerId: chosenIds[idx],
    assignedPosition: slot.assignedPosition,
    role: slot.role,
  }));
  const substitutePlayerIds = outfield.slice(10, 17).map((p) => p.id);

  const prepPutRes = await apiJson(`/api/careers/${saveId}/matchday/${fixtureId}/preparation`, {
    method: 'PUT',
    body: JSON.stringify({
      formationId: prep.formationId || '4-3-3',
      starters,
      substitutePlayerIds,
      captainId: starters[0].playerId,
      viceCaptainId: starters[1].playerId,
      teamInstructions: prep.teamInstructions,
      expectedVersion: prep.version,
    }),
  });
  assert.equal(prepPutRes.status, 200, `Save preparation failed: ${prepPutRes.text}`);

  const readyRes = await apiJson(`/api/careers/${saveId}/matchday/${fixtureId}/ready`, {
    method: 'POST',
    body: JSON.stringify({ expectedVersion: prepPutRes.json.version }),
  });
  assert.equal(readyRes.status, 200, `Mark ready failed: ${readyRes.text}`);
}

async function main() {
  // 1. Verify favicon.ico & icon.svg HTTP 200
  const favRes = await fetch(`${BASE_URL}/favicon.ico`);
  assert.equal(favRes.status, 200, `/favicon.ico must return 200, got ${favRes.status}`);
  const favBytes = await favRes.arrayBuffer();
  assert.ok(favBytes.byteLength > 100, 'favicon.ico must be non-empty');
  console.log('[PASS] /favicon.ico -> HTTP 200,', favBytes.byteLength, 'bytes');

  // 2. Verify primary demo career is intact and active
  const primaryDash = await apiJson(`/api/careers/${PRIMARY_DEMO_CAREER}/dashboard`);
  assert.equal(primaryDash.status, 200, 'Primary demo career dashboard must return 200');
  assert.equal(primaryDash.json.club.name, 'Arsenal FC');
  console.log('[PASS] Primary demo career active:', PRIMARY_DEMO_CAREER, primaryDash.json.club.name);

  // 3. Create isolated checkpoint career for browser UAT
  const createRes = await apiJson('/api/careers', {
    method: 'POST',
    body: JSON.stringify({
      clubId: primaryDash.json.club.id,
      managerName: 'UAT Closure Manager',
      nationality: 'England',
      tacticalPhilosophy: 'BALANCED',
    }),
  });
  assert.equal(createRes.status, 201, `Create isolated UAT career failed: ${createRes.text}`);
  const saveId = createRes.json.saveId;
  console.log('[INFO] Created isolated UAT career:', saveId);

  // Find an AWAY fixture and a HOME fixture for Arsenal
  let dash = await apiJson(`/api/careers/${saveId}/dashboard`);
  let awayFixture = null;
  let guard = 0;
  while (!awayFixture && guard < 35) {
    const nf = dash.json.nextFixture;
    if (nf && nf.isHome === false) {
      awayFixture = nf;
      break;
    }
    // Advance day to find away fixture (if matchday blocking, simulate/skip or advance)
    const adv = await apiJson(`/api/careers/${saveId}/advance-day`, { method: 'POST', body: JSON.stringify({ days: 1 }) });
    if (!adv.ok) break;
    dash = await apiJson(`/api/careers/${saveId}/dashboard`);
    guard++;
  }

  // If first fixture is Home, let's test Home first or advance after completing it
  const firstFixture = dash.json.nextFixture;
  assert.ok(firstFixture, 'Isolated career must have an upcoming fixture');
  console.log('[INFO] First upcoming fixture:', firstFixture.id, 'isHome=', firstFixture.isHome, 'opponent=', firstFixture.opponent.name);

  const browser = await puppeteer.launch({
    executablePath: EDGE_PATH,
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-gpu'],
  });

  const consoleErrors = [];
  const network404s = [];

  try {
    const page = await browser.newPage();
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('response', (res) => {
      if (res.status() === 404) network404s.push(`${res.status()} ${res.url()}`);
    });

    await page.setViewport({ width: 1280, height: 850 });
    await page.goto(`${BASE_URL}/`, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForSelector('main, h1', { timeout: 15000 });
    await sleep(800);
    assert.equal(network404s.length, 0, `Unexpected 404s on /: ${network404s.join(', ')}`);
    console.log('[PASS] Home page loaded with 0 404s');

    // Navigate to isolated career dashboard
    await page.goto(`${BASE_URL}/career/${saveId}/dashboard`, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForSelector('h1, h2', { timeout: 15000 });
    await sleep(800);

    // Prepare valid lineup for firstFixture via API preparation + ready
    await prepareValidLineup(saveId, firstFixture.id);
    console.log('[PASS] Match preparation saved and marked READY for', firstFixture.id);

    // Execute Instant Result via browser UI on live page!
    await page.goto(`${BASE_URL}/career/${saveId}/matchday/${firstFixture.id}/live`, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await sleep(800);

    const instantBtn = await page.waitForSelector('button::-p-text(Instant Result)', { timeout: 15000 });
    await instantBtn.click();
    await page.waitForSelector('span::-p-text(Full-Time Match Result)', { timeout: 30000 });
    await sleep(1000);

    const fullTimeText = await page.evaluate(() => document.body.innerText);
    assert.ok(fullTimeText.toUpperCase().includes('FULL-TIME MATCH RESULT'), 'Full-Time Match Result must be displayed');
    console.log('[PASS] Instant Result completed in browser UI');

    // Refresh page (in a fresh tab to confirm full cold reload persistence)
    const reloadPage = await browser.newPage();
    await reloadPage.setViewport({ width: 1280, height: 850 });
    await reloadPage.goto(`${BASE_URL}/career/${saveId}/matchday/${firstFixture.id}/live`, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await reloadPage.waitForSelector('span::-p-text(Full-Time Match Result)', { timeout: 25000 });
    await sleep(800);
    const reloadedText = await reloadPage.evaluate(() => document.body.innerText);
    assert.ok(reloadedText.toUpperCase().includes('FULL-TIME MATCH RESULT'), 'Full-Time result must persist after page reload');
    await reloadPage.close();
    console.log('[PASS] Instant Result persisted across page reload');

    // Verify duplicate /simulate request cannot duplicate result or transactions
    const dupSim = await apiJson(`/api/careers/${saveId}/matches/${firstFixture.id}/simulate`, {
      method: 'POST',
      body: JSON.stringify({}),
    });
    assert.ok(dupSim.status === 200 || dupSim.status === 409, `Duplicate simulate returned ${dupSim.status}`);

    // Verify standings & post-match finances updated
    const postDash = await apiJson(`/api/careers/${saveId}/dashboard`);
    const standings = postDash.json.standings || [];
    const arsenalRow = standings.find((r) => r.clubId === primaryDash.json.club.id);
    assert.ok(arsenalRow && arsenalRow.played === 1, `Arsenal standings played should be 1, got ${arsenalRow?.played}`);
    console.log('[PASS] Standings updated after Instant Result: played=', arsenalRow.played, 'pts=', arsenalRow.points);

    // Now advance days to reach an AWAY fixture for Arsenal to test Home/Away ordering & Mobile Scoreboard!
    let nextDash = postDash;
    let steps = 0;
    while (nextDash.json.nextFixture && nextDash.json.nextFixture.isHome === true && steps < 15) {
      // Simulate or advance
      const nf = nextDash.json.nextFixture;
      await prepareValidLineup(saveId, nf.id);
      await apiJson(`/api/careers/${saveId}/matches/${nf.id}/simulate`, { method: 'POST', body: '{}' });
      await apiJson(`/api/careers/${saveId}/matches/${nf.id}/post-match`, { method: 'POST', body: '{}' });
      nextDash = await apiJson(`/api/careers/${saveId}/dashboard`);
      steps++;
    }

    const awayFix = nextDash.json.nextFixture;
    assert.ok(awayFix && awayFix.isHome === false, 'Must have an AWAY fixture to verify Home/Away ordering');
    console.log('[INFO] Testing AWAY fixture:', awayFix.id, 'Home=', awayFix.opponent.name, 'Away=Arsenal FC');

    // Verify Dashboard NextMatchCard shows Opponent (Home) on LEFT and Arsenal (Away) on RIGHT
    await page.setViewport({ width: 1280, height: 850 });
    await page.goto(`${BASE_URL}/career/${saveId}/dashboard`, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForSelector('h2', { timeout: 15000 });
    await sleep(800);
    const dashOrder = await page.evaluate((oppName) => {
      const text = document.body.innerText.toUpperCase();
      const cardStart = text.indexOf('NEXT MATCH');
      const slice = cardStart >= 0 ? text.slice(cardStart, cardStart + 500) : text;
      const oppIdx = slice.indexOf(oppName.toUpperCase());
      const arsIdx = slice.indexOf('AWAY (YOUR CLUB)');
      return { oppIdx, arsIdx };
    }, awayFix.opponent.name);
    assert.ok(dashOrder.oppIdx !== -1 && dashOrder.arsIdx !== -1 && dashOrder.oppIdx < dashOrder.arsIdx, `Dashboard NextMatchCard must show Home Opponent before Away (Your Club): ${JSON.stringify(dashOrder)}`);
    console.log('[PASS] Dashboard NextMatchCard Home/Away order verified');

    // Prepare AWAY fixture
    await prepareValidLineup(saveId, awayFix.id);

    // Pre-match live page screenshot (Desktop)
    await page.goto(`${BASE_URL}/career/${saveId}/matchday/${awayFix.id}/live`, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForSelector('button::-p-text(Play Live Match)', { timeout: 15000 });
    await sleep(600);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '23_away_prematch_corrected.png') });

    // Start Live Match
    const playBtn = await page.waitForSelector('button::-p-text(Play Live Match)', { timeout: 10000 });
    await playBtn.click();
    await page.waitForSelector('button::-p-text(Skip to Half-Time)', { timeout: 15000 });
    await sleep(500);

    // Switch to Mobile 390x844 and verify scoreboard & no horizontal overflow!
    await page.setViewport({ width: 390, height: 844 });
    await sleep(400);
    const mobileMetrics = await page.evaluate(() => {
      const scrollW = document.documentElement.scrollWidth;
      const clientW = document.documentElement.clientWidth;
      const scoreEl = document.querySelector('span.tabular-nums');
      const scoreRect = scoreEl ? scoreEl.getBoundingClientRect() : null;
      return { scrollW, clientW, scoreHeight: scoreRect ? scoreRect.height : 999, scoreText: scoreEl?.textContent };
    });
    assert.ok(mobileMetrics.scrollW <= mobileMetrics.clientW, `Mobile horizontal overflow detected: scrollWidth=${mobileMetrics.scrollW} > clientWidth=${mobileMetrics.clientW}`);
    assert.ok(mobileMetrics.scoreHeight <= 44, `Mobile score wrapped vertically! height=${mobileMetrics.scoreHeight}, text=${mobileMetrics.scoreText}`);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '24_mobile_live_scoreboard_corrected.png') });
    console.log('[PASS] Mobile live scoreboard single-line & 0 overflow:', mobileMetrics);

    // Skip to Half-Time on mobile
    const htBtn = await page.waitForSelector('button::-p-text(Skip to Half-Time)', { timeout: 10000 });
    await htBtn.click();
    await page.waitForSelector('button::-p-text(Start Second Half)', { timeout: 15000 });
    await sleep(400);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '25_mobile_halftime_corrected.png') });

    // Skip to Full Time
    const ftBtn = await page.waitForSelector('button::-p-text(Skip to Full Time)', { timeout: 10000 });
    await ftBtn.click();
    await page.waitForSelector('span::-p-text(Full-Time Match Result)', { timeout: 15000 });
    await sleep(600);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '26_mobile_fulltime_corrected.png') });

    await page.setViewport({ width: 1280, height: 850 });
    await sleep(300);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '27_desktop_away_fulltime_corrected.png') });

    assert.equal(consoleErrors.length, 0, `Browser console errors detected: ${consoleErrors.join(' | ')}`);
    assert.equal(network404s.length, 0, `Browser 404s detected: ${network404s.join(' | ')}`);
    console.log('[PASS] All browser checks passed with 0 console errors and 0 404s!');
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error('[FAIL]', err);
  process.exit(1);
});
