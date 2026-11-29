// Captures the four staged scenes into screenshots/ (JPEG, 1280x800) from a running `node serve.ts`.
// Usage: node tools/screenshots.mjs [baseUrl]
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';

const base = process.argv[2] ?? 'http://localhost:8080';
const scenes = [
  { name: '1-cover.jpg', shot: 'cover' },
  { name: '2-play.jpg', shot: 'play' },
  { name: '3-fall.jpg', shot: 'fall' },
  { name: '4-end.jpg', shot: 'end' },
];

mkdirSync('screenshots', { recursive: true });
const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
page.on('pageerror', (err) => console.error(`[pageerror] ${err.message}`));

for (const scene of scenes) {
  await page.goto(`${base}/?shot=${scene.shot}&seed=7`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__shotReady === true, null, { timeout: 30000 });
  await page.screenshot({ path: `screenshots/${scene.name}`, type: 'jpeg', quality: 88 });
  console.log(`wrote screenshots/${scene.name}`);
}
await browser.close();
