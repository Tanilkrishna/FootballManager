import puppeteer from 'puppeteer-core';
import path from 'path';

const ARTIFACT_DIR = 'C:/Users/kohli/.gemini/antigravity/brain/8f83c928-e833-49d2-9230-d17a263a3cf5';
const EDGE_PATH = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function run() {
  const browser = await puppeteer.launch({
    executablePath: EDGE_PATH,
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-gpu'],
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 850 });

  console.log('Navigating to new career...');
  await page.goto('http://localhost:3000/career/new', { waitUntil: 'networkidle0' });

  // Type manager name
  await page.type('input[placeholder*="Alex Ferguson"]', 'Carlo Ancelotti');
  await page.select('select', 'Italy');
  await page.click('button[type="submit"]');
  await sleep(1500);

  // Search Real Madrid
  await page.type('input[placeholder*="Search by club name"]', 'Real Madrid');
  await page.click('button[type="submit"]');
  await sleep(1500);

  // Click Select Club on Real Madrid card
  await page.evaluate(() => {
    const btns = Array.from(document.querySelectorAll('button'));
    const selBtn = btns.find(b => b.textContent && b.textContent.includes('Select Club'));
    if (selBtn) selBtn.click();
  });
  await sleep(1000);

  // Click Proceed to Confirmation
  await page.evaluate(() => {
    const btns = Array.from(document.querySelectorAll('button'));
    const confirmBtn = btns.find(b => b.textContent && b.textContent.includes('Proceed to Confirmation'));
    if (confirmBtn) confirmBtn.click();
  });
  await sleep(1000);

  // Click Initialize Career Save
  await page.evaluate(() => {
    const btns = Array.from(document.querySelectorAll('button'));
    const initBtn = btns.find(b => b.textContent && b.textContent.includes('Initialize Career Save'));
    if (initBtn) initBtn.click();
  });

  // Poll for dashboard navigation
  for (let i = 0; i < 30; i++) {
    await sleep(1000);
    if (page.url().includes('dashboard')) break;
  }
  await sleep(2500);

  await page.screenshot({ path: path.join(ARTIFACT_DIR, '6b_real_madrid_dashboard_with_match.png') });
  console.log('Saved 6b_real_madrid_dashboard_with_match.png');

  await browser.close();
}

run().catch(console.error);
