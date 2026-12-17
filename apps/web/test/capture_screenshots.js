import puppeteer from 'puppeteer-core';
import path from 'path';

const ARTIFACT_DIR = 'C:/Users/kohli/.gemini/antigravity/brain/8f83c928-e833-49d2-9230-d17a263a3cf5';
const EDGE_PATH = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function run() {
  console.log('Launching Edge browser via puppeteer-core...');
  const browser = await puppeteer.launch({
    executablePath: EDGE_PATH,
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-gpu'],
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 850 });

  page.on('console', msg => console.log('BROWSER LOG:', msg.text()));
  page.on('pageerror', err => console.log('BROWSER ERROR:', err.message));

  console.log('1. Navigating to Home/Welcome Screen...');
  await page.goto('http://localhost:3000', { waitUntil: 'networkidle0' });
  await page.screenshot({ path: path.join(ARTIFACT_DIR, '1_welcome_screen.png') });
  console.log('Saved 1_welcome_screen.png');

  console.log('2. Navigating to Career Creation wizard...');
  await page.goto('http://localhost:3000/career/new', { waitUntil: 'networkidle0' });
  await page.screenshot({ path: path.join(ARTIFACT_DIR, '2_manager_profile.png') });
  console.log('Saved 2_manager_profile.png');

  console.log('3. Filling manager profile (Pep Guardiola / Spain / Tiki-Taka)...');
  await page.type('input[placeholder*="Alex Ferguson"]', 'Pep Guardiola');
  await page.select('select', 'Spain');
  // Click Tiki-Taka philosophy card
  const cards = await page.$$('div[class*="rounded-xl border cursor-pointer"]');
  if (cards.length >= 2) {
    await cards[1].click(); // Tiki-Taka card
  }
  await sleep(500);

  // Click Continue to Club Selection
  await page.click('button[type="submit"]');
  await sleep(1500);
  await page.screenshot({ path: path.join(ARTIFACT_DIR, '3_club_browser.png') });
  console.log('Saved 3_club_browser.png');

  console.log('4. Inspecting club details modal...');
  // Find and click the first "Inspect" button
  const inspectButtons = await page.$$('button');
  for (const btn of inspectButtons) {
    const text = await page.evaluate(el => el.textContent, btn);
    if (text && text.includes('Inspect')) {
      await btn.click();
      break;
    }
  }
  await sleep(1500);
  await page.screenshot({ path: path.join(ARTIFACT_DIR, '4_club_detail.png') });
  console.log('Saved 4_club_detail.png');

  console.log('5. Selecting club from modal...');
  await page.evaluate(() => {
    const modal = document.querySelector('div.fixed');
    if (modal) {
      const btns = Array.from(modal.querySelectorAll('button'));
      const selectBtn = btns.find((b) => b.textContent && b.textContent.includes('Select'));
      if (selectBtn) selectBtn.click();
    }
  });
  await sleep(1000);

  console.log('Clicking Proceed to Confirmation...');
  await page.evaluate(() => {
    const btns = Array.from(document.querySelectorAll('button'));
    const confirmBtn = btns.find(
      (b) =>
        b.textContent &&
        (b.textContent.includes('Proceed to Confirmation') || b.textContent.includes('Confirm'))
    );
    if (confirmBtn) confirmBtn.click();
  });
  await sleep(1000);
  await page.screenshot({ path: path.join(ARTIFACT_DIR, '5_career_confirmation.png') });
  console.log('Saved 5_career_confirmation.png');

  console.log('6. Initializing Career Save in SQLite...');
  await page.evaluate(() => {
    const btns = Array.from(document.querySelectorAll('button'));
    const initBtn = btns.find(
      (b) => b.textContent && b.textContent.includes('Initialize Career Save')
    );
    if (initBtn) initBtn.click();
  });

  // Poll for navigation
  for (let i = 0; i < 30; i++) {
    await sleep(1000);
    const curUrl = page.url();
    console.log(`[Second ${i + 1}] Current URL: ${curUrl}`);
    if (curUrl.includes('dashboard')) {
      break;
    }
  }

  await sleep(2500);
  await page.screenshot({ path: path.join(ARTIFACT_DIR, '6_main_dashboard.png') });
  console.log('Saved 6_main_dashboard.png');

  console.log('7. Capturing Mobile Dashboard View...');
  await page.setViewport({ width: 375, height: 812, isMobile: true });
  await sleep(1000);
  await page.screenshot({ path: path.join(ARTIFACT_DIR, '7_mobile_dashboard.png') });
  console.log('Saved 7_mobile_dashboard.png');

  console.log('8. Testing Advance Day action on desktop...');
  await page.setViewport({ width: 1280, height: 850 });
  await sleep(500);

  await page.evaluate(() => {
    const btns = Array.from(document.querySelectorAll('button'));
    const advBtn = btns.find((b) => b.textContent && b.textContent.includes('Advance Day'));
    if (advBtn) advBtn.click();
  });

  // Wait for advance day simulation and toast
  await sleep(5000);
  await page.screenshot({ path: path.join(ARTIFACT_DIR, '8_dashboard_after_advance.png') });
  console.log('Saved 8_dashboard_after_advance.png');

  await browser.close();
  console.log('All screenshots captured successfully!');
}

run().catch((err) => {
  console.error('Error during screenshot capture:', err);
  process.exit(1);
});
