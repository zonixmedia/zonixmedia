import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';

const ROOT = path.dirname(new URL(import.meta.url).pathname);
const FRAMES_DIR = path.join(ROOT, 'frames');
const PREVIEW_DIR = path.join(ROOT, 'previews');
const FPS = 24;
const DURATION = 120.0;
const TOTAL_FRAMES = Math.round(FPS * DURATION); // 2880

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
};

function startServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const urlPath = (req.url || '/').split('?')[0];
      const filePath = urlPath === '/' ? path.join(ROOT, 'public/index.html') : path.join(ROOT, urlPath);
      if (!filePath.startsWith(ROOT) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      const ext = path.extname(filePath);
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
      fs.createReadStream(filePath).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => {
      resolve({ server, port: server.address().port });
    });
  });
}

async function launchBrowser() {
  return chromium.launch({
    executablePath: '/usr/bin/google-chrome',
    headless: true,
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage',
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader',
      '--ignore-gpu-blocklist',
      '--disable-gpu-sandbox',
      '--window-size=720,1280',
    ],
  });
}

const args = process.argv.slice(2);
const isTest = args.includes('--test');
const workersArg = args.find((a) => a.startsWith('--workers='));
const WORKERS = workersArg ? Math.max(1, Math.min(6, parseInt(workersArg.split('=')[1], 10))) : 4;

async function main() {
  const { server, port } = await startServer();
  const url = `http://127.0.0.1:${port}/`;

  if (isTest) {
    fs.mkdirSync(PREVIEW_DIR, { recursive: true });
    const browser = await launchBrowser();
    const page = await browser.newPage({ viewport: { width: 720, height: 1280 }, deviceScaleFactor: 1 });
    page.on('console', (m) => { if (m.type() === 'error') console.error('[PAGE ERROR]', m.text()); });
    page.on('pageerror', (e) => console.error('[PAGE EXCEPTION]', e.message));
    await page.goto(url, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.READY === true, { timeout: 20000 });
    await page.evaluate(() => document.fonts.ready);

    // Sample keyframes across every scene + title/ending cards
    const times = [
      { t: 2.2, name: '01_title_opening.jpg' },
      { t: 10.5, name: '02_rubu_night_island.jpg' },
      { t: 14.8, name: '03_meteor_streak.jpg' },
      { t: 17.5, name: '04_crash_impact.jpg' },
      { t: 26.2, name: '05_sneeze_gag.jpg' },
      { t: 31.8, name: '06_heart_eyes.jpg' },
      { t: 45.6, name: '07_rainbow_bloom.jpg' },
      { t: 57.5, name: '08_storm_cloud.jpg' },
      { t: 69.2, name: '09_brave_shield.jpg' },
      { t: 84.5, name: '10_sacrifice_beam.jpg' },
      { t: 93.2, name: '11_aurora_miracle.jpg' },
      { t: 104.2, name: '12_revival_burst.jpg' },
      { t: 112.0, name: '13_finale_heart_sky.jpg' },
      { t: 116.5, name: '14_ending_card.jpg' },
    ];
    const t0 = Date.now();
    const client = await page.context().newCDPSession(page);
    for (const s of times) {
      await page.evaluate((tm) => window.renderAt(tm), s.t);
      await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
      const { data } = await client.send('Page.captureScreenshot', { format: 'jpeg', quality: 92 });
      fs.writeFileSync(path.join(PREVIEW_DIR, s.name), Buffer.from(data, 'base64'));
      console.log(`Captured ${s.name} (t=${s.t}s)`);
    }
    const elapsed = (Date.now() - t0) / 1000;
    console.log(`Captured ${times.length} previews in ${elapsed.toFixed(2)}s (${(elapsed / times.length).toFixed(3)}s/frame)`);
    await browser.close();
    server.close();
    return;
  }

  // Full parallel frame render!
  fs.mkdirSync(FRAMES_DIR, { recursive: true });
  const tStart = Date.now();
  const perWorker = Math.ceil(TOTAL_FRAMES / WORKERS);
  console.log(`Rendering ${TOTAL_FRAMES} frames (${DURATION}s @ ${FPS}fps) with ${WORKERS} parallel Chrome workers...`);

  let totalDone = 0;
  async function runWorker(id) {
    const startIdx = id * perWorker;
    const endIdx = Math.min(TOTAL_FRAMES, startIdx + perWorker);
    if (startIdx >= endIdx) return;
    const browser = await launchBrowser();
    const page = await browser.newPage({ viewport: { width: 720, height: 1280 }, deviceScaleFactor: 1 });
    await page.goto(url, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.READY === true, { timeout: 25000 });
    await page.evaluate(() => document.fonts.ready);
    const client = await page.context().newCDPSession(page);

    for (let i = startIdx; i < endIdx; i++) {
      const fName = `frame_${String(i).padStart(5, '0')}.jpg`;
      const fPath = path.join(FRAMES_DIR, fName);
      if (fs.existsSync(fPath)) {
        totalDone++;
        continue;
      }
      const tm = i / FPS;
      await page.evaluate((t) => window.renderAt(t), tm);
      const { data } = await client.send('Page.captureScreenshot', { format: 'jpeg', quality: 90 });
      fs.writeFileSync(fPath, Buffer.from(data, 'base64'));
      totalDone++;
      if (totalDone % 120 === 0 || totalDone === TOTAL_FRAMES) {
        const elapsed = (Date.now() - tStart) / 1000;
        const rate = totalDone / Math.max(0.1, elapsed);
        const eta = (TOTAL_FRAMES - totalDone) / Math.max(0.1, rate);
        console.log(`Progress: ${totalDone}/${TOTAL_FRAMES} (${((totalDone / TOTAL_FRAMES) * 100).toFixed(1)}%) — ${rate.toFixed(1)} fps — ETA ${eta.toFixed(0)}s`);
      }
    }
    await browser.close();
  }

  await Promise.all(Array.from({ length: WORKERS }, (_, i) => runWorker(i)));
  const totalSec = (Date.now() - tStart) / 1000;
  console.log(`DONE! Rendered ${TOTAL_FRAMES} frames in ${totalSec.toFixed(1)}s (${(TOTAL_FRAMES / totalSec).toFixed(2)} fps)`);
  server.close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
