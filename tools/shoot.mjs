// Screenshot helper for the staged scenes: `node tools/shoot.mjs <url> <out.png> [width] [height]`
// opens the page in Chrome, waits for window.__shotReady, and saves a PNG. Development only.
import { chromium } from 'playwright';

const [url, out, width = '1280', height = '800'] = process.argv.slice(2);
if (!url || !out) {
  console.error('usage: node tools/shoot.mjs <url> <out.png> [width] [height]');
  process.exit(1);
}

const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage({ viewport: { width: Number(width), height: Number(height) } });
page.on('console', (msg) => {
  if (msg.type() === 'error' || msg.type() === 'warning') console.error(`[console.${msg.type()}] ${msg.text()}`);
});
page.on('pageerror', (err) => console.error(`[pageerror] ${err.message}`));
await page.goto(url, { waitUntil: 'load' });
await page.waitForFunction(() => window.__shotReady === true, null, { timeout: 30000 });
await page.screenshot({ path: out });
await browser.close();
console.log(`wrote ${out}`);
