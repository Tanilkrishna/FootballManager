import puppeteer from 'puppeteer-core';
import fs from 'fs';
import path from 'path';

const ARTIFACT_DIR = 'C:/Users/kohli/.gemini/antigravity/brain/8f83c928-e833-49d2-9230-d17a263a3cf5';
const DOCS_SCREENSHOTS_DIR = 'C:/Projects/FBM_GAME/docs/reports/screenshots';
const EDGE_PATH = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function saveScreenshot(page, filename) {
  const p1 = path.join(ARTIFACT_DIR, filename);
  const p2 = path.join(DOCS_SCREENSHOTS_DIR, filename);
  await page.screenshot({ path: p1, fullPage: false });
  fs.copyFileSync(p1, p2);
  console.log(`Saved screenshot: ${filename} to artifact dir and docs/reports/screenshots/`);
}

async function run() {
  if (!fs.existsSync(DOCS_SCREENSHOTS_DIR)) {
    fs.mkdirSync(DOCS_SCREENSHOTS_DIR, { recursive: true });
  }

  const browser = await puppeteer.launch({
    executablePath: EDGE_PATH,
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-gpu'],
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });

  // 1. Create fresh career save for Arsenal FC (Club 11)
  console.log('Creating fresh career save for Arsenal FC...');
  const createRes = await fetch('http://localhost:3000/api/careers', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      managerName: 'Mikel Arteta',
      nationality: 'Spain',
      tacticalPhilosophy: 'GEGENPRESS',
      clubId: '11',
    }),
  });
  const careerData = await createRes.json();
  const saveId = careerData.saveId;
  console.log(`Created fresh career save: ${saveId}`);

  // Populate some initial scouting data:
  // Shortlist a couple of players
  const playersRes = await fetch(`http://localhost:3000/api/careers/${saveId}/scouting?pageSize=15`);
  const playersData = await playersRes.json();
  const externalPlayers = playersData.players.filter(p => !p.isOwnPlayer);

  if (externalPlayers.length >= 2) {
    console.log(`Adding ${externalPlayers[0].name} and ${externalPlayers[1].name} to shortlist...`);
    await fetch(`http://localhost:3000/api/careers/${saveId}/scouting/shortlist`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        playerId: externalPlayers[0].id,
        priority: 'HIGH',
        notes: 'Primary transfer target to reinforce forward line',
      }),
    });
    await fetch(`http://localhost:3000/api/careers/${saveId}/scouting/shortlist`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        playerId: externalPlayers[1].id,
        priority: 'MEDIUM',
        notes: 'Alternative tactical option for rotation',
      }),
    });

    // Assign a scout to player 0
    const networkRes = await fetch(`http://localhost:3000/api/careers/${saveId}/scouting/network`);
    const networkData = await networkRes.json();
    if (networkData.scouts && networkData.scouts.length > 0) {
      console.log(`Assigning scout ${networkData.scouts[0].name} to ${externalPlayers[0].name}...`);
      await fetch(`http://localhost:3000/api/careers/${saveId}/scouting/assign`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          scoutId: networkData.scouts[0].id,
          targetPlayerId: externalPlayers[0].id,
          durationDays: 14,
        }),
      });
    }

    // Find an affordable player within Arsenal's €4M budget to submit a transfer bid
    const budgetSearchRes = await fetch(`http://localhost:3000/api/careers/${saveId}/scouting?maxValuation=2000000&pageSize=10`);
    const budgetData = await budgetSearchRes.json();
    const affordableTarget = budgetData.players.find(p => !p.isOwnPlayer && p.clubId);

    if (affordableTarget) {
      console.log(`Submitting initial transfer offer on affordable target ${affordableTarget.name}...`);
      await fetch(`http://localhost:3000/api/careers/${saveId}/transfers/offers`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          playerId: affordableTarget.id,
          type: 'PERMANENT',
          offeredFeeEur: affordableTarget.estimatedMarketValueRangeEur.min,
        }),
      });
    }
  }

  // --------------------------------------------------------------------------
  // Screenshot 14: Scouting Player Search & Fog of War Table
  // --------------------------------------------------------------------------
  console.log('Navigating to Scouting page...');
  await page.goto(`http://localhost:3000/career/${saveId}/scouting`, { waitUntil: 'networkidle0' });
  await sleep(2000);

  console.log('Capturing 14_scouting_player_search.png...');
  await saveScreenshot(page, '14_scouting_player_search.png');

  // --------------------------------------------------------------------------
  // Screenshot 15: Player Detail / Scouting Assessment Modal
  // --------------------------------------------------------------------------
  console.log('Opening player scouting modal...');
  const firstRow = await page.$('tbody tr:first-child');
  if (firstRow) {
    await firstRow.click();
    await sleep(1500);
    console.log('Capturing 15_scouting_player_report.png...');
    await saveScreenshot(page, '15_scouting_player_report.png');

    // Close modal by clicking Close button or clicking backdrop
    await page.evaluate(() => {
      const btns = Array.from(document.querySelectorAll('button'));
      const close = btns.find(b => b.textContent && b.textContent.includes('Close'));
      if (close) close.click();
    });
    await sleep(800);
  }

  // --------------------------------------------------------------------------
  // Screenshot 16: Shortlist View
  // --------------------------------------------------------------------------
  console.log('Navigating to Shortlist tab...');
  await page.evaluate(() => {
    const btns = Array.from(document.querySelectorAll('button'));
    const tab = btns.find(b => b.textContent && b.textContent.includes('Shortlist'));
    if (tab) tab.click();
  });
  await sleep(1500);
  console.log('Capturing 16_scouting_shortlist.png...');
  await saveScreenshot(page, '16_scouting_shortlist.png');

  // --------------------------------------------------------------------------
  // Screenshot 17: Scouting Network & Staff
  // --------------------------------------------------------------------------
  console.log('Navigating to Scout Staff tab...');
  await page.evaluate(() => {
    const btns = Array.from(document.querySelectorAll('button'));
    const tab = btns.find(b => b.textContent && b.textContent.includes('Scouting Staff'));
    if (tab) tab.click();
  });
  await sleep(1500);
  console.log('Capturing 17_scouting_network.png...');
  await saveScreenshot(page, '17_scouting_network.png');

  // --------------------------------------------------------------------------
  // Screenshot 18: Transfer Hub & Negotiation Centre
  // --------------------------------------------------------------------------
  console.log('Navigating to Transfer Centre...');
  await page.goto(`http://localhost:3000/career/${saveId}/transfers`, { waitUntil: 'networkidle0' });
  await sleep(2000);

  console.log('Capturing 18_transfer_hub_negotiations.png...');
  await saveScreenshot(page, '18_transfer_hub_negotiations.png');

  // --------------------------------------------------------------------------
  // Screenshot 19: Transfer Feed & History
  // --------------------------------------------------------------------------
  console.log('Navigating to Transfer Feed tab...');
  await page.evaluate(() => {
    const btns = Array.from(document.querySelectorAll('button'));
    const tab = btns.find(b => b.textContent && b.textContent.includes('Transfer Feed'));
    if (tab) tab.click();
  });
  await sleep(1500);
  console.log('Capturing 19_transfer_feed_history.png...');
  await saveScreenshot(page, '19_transfer_feed_history.png');

  // --------------------------------------------------------------------------
  // Screenshot 20: Mobile Responsive Scouting View (390 x 844 iPhone 12)
  // --------------------------------------------------------------------------
  console.log('Resizing to mobile viewport (390x844)...');
  await page.setViewport({ width: 390, height: 844 });
  await page.goto(`http://localhost:3000/career/${saveId}/scouting`, { waitUntil: 'networkidle0' });
  await sleep(2000);

  console.log('Capturing 20_mobile_scouting.png...');
  await saveScreenshot(page, '20_mobile_scouting.png');

  await browser.close();
  console.log('All screenshots captured successfully!');
}

run().catch(err => {
  console.error('Screenshot capture failed:', err);
  process.exit(1);
});
