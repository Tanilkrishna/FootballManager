import puppeteer from 'puppeteer-core';
import fs from 'fs';
import path from 'path';

const ARTIFACT_DIR = 'C:/Users/kohli/.gemini/antigravity/brain/8f83c928-e833-49d2-9230-d17a263a3cf5';
const DOCS_SCREENSHOTS_DIR = 'C:/Projects/FBM_GAME/docs/reports/screenshots';
const EDGE_PATH = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function saveScreenshot(page, filename, clip = null) {
  const p1 = path.join(ARTIFACT_DIR, filename);
  const p2 = path.join(DOCS_SCREENSHOTS_DIR, filename);
  if (clip) {
    await page.screenshot({ path: p1, clip });
  } else {
    await page.screenshot({ path: p1, fullPage: false });
  }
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

  // Create fresh career save with Arsenal FC to load updated database records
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

  console.log(`Navigating to Arsenal squad page for save: ${saveId}...`);
  await page.goto(`http://localhost:3000/career/${saveId}/squad`, { waitUntil: 'networkidle0' });
  await sleep(2500);

  // 1. Screenshot 9: Squad Overview & Player Table
  console.log('Capturing 9_squad_overview.png...');
  await saveScreenshot(page, '9_squad_overview.png');

  // 2. Open Player Profile Modal for Viktor Gyökeres
  console.log('Opening player profile modal for Viktor Gyökeres...');
  await page.evaluate(() => {
    // Find row containing Gyökeres or fallback to first row
    const rows = Array.from(document.querySelectorAll('tbody tr'));
    const gyokeresRow = rows.find(r => r.textContent.includes('Gyökeres')) || rows[0];
    if (gyokeresRow) gyokeresRow.click();
  });
  await sleep(2500);

  // Screenshot 10: Player Profile Modal
  console.log('Capturing 10_player_profile_modal.png...');
  await saveScreenshot(page, '10_player_profile_modal.png');

  // Close modal by clicking close button
  await page.evaluate(() => {
    const closeBtn = document.querySelector('button[aria-label="Close modal"]') ||
      document.querySelector('.fixed.inset-0 button');
    if (closeBtn) closeBtn.click();
  });
  await sleep(1500);

  // 3. Navigate to Tactics page
  console.log('Navigating to Tactics page...');
  await page.goto(`http://localhost:3000/career/${saveId}/tactics`, { waitUntil: 'networkidle0' });
  await sleep(2500);

  // Screenshot 11: 2D Tactical Pitch Board
  console.log('Capturing 11_tactics_pitch.png...');
  await saveScreenshot(page, '11_tactics_pitch.png');

  // Screenshot 12: Tactical Instructions Panel
  console.log('Capturing 12_tactics_instructions.png...');
  await page.evaluate(() => {
    window.scrollTo({ top: document.body.scrollHeight, behavior: 'instant' });
  });
  await sleep(1500);

  const panelElement = await page.$('#tactical-instructions-panel');
  if (panelElement) {
    const p1 = path.join(ARTIFACT_DIR, '12_tactics_instructions.png');
    const p2 = path.join(DOCS_SCREENSHOTS_DIR, '12_tactics_instructions.png');
    await panelElement.screenshot({ path: p1 });
    fs.copyFileSync(p1, p2);
    console.log('Saved element screenshot: 12_tactics_instructions.png');
  } else {
    await saveScreenshot(page, '12_tactics_instructions.png');
  }

  // 4. Mobile Viewport Screenshot
  console.log('Switching to mobile viewport (375x812)...');
  await page.setViewport({ width: 375, height: 812, isMobile: true, hasTouch: true });
  await page.goto(`http://localhost:3000/career/${saveId}/tactics`, { waitUntil: 'networkidle0' });
  await sleep(2000);

  // Screenshot 13: Mobile Tactics / Squad
  console.log('Capturing 13_mobile_tactics.png...');
  await saveScreenshot(page, '13_mobile_tactics.png');

  await browser.close();
  console.log('All Phase 5.3 screenshots successfully captured!');
}

run().catch((err) => {
  console.error('Error capturing screenshots:', err);
  process.exit(1);
});
