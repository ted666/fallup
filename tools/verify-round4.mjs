// Round 4 verification in Chrome: the M mute toggle (state, HUD label, message) and the hurt
// feedback of a lost heart (red flash class, heart pulse, camera-shake timer, hurt cue) — plus the
// four staged screenshots and the HUD's clock/compass layout. Usage: node tools/verify-round4.mjs
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';

const out = 'verify/round4';
mkdirSync(out, { recursive: true });

const browser = await chromium.launch({ channel: 'chrome', headless: false });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on('pageerror', (err) => errors.push(err.message));
page.on('console', (msg) => { if (msg.type() === 'error') errors.push(msg.text()); });

const log = (...parts) => console.log(...parts);
const sleep = (ms) => page.waitForTimeout(ms);
const results = [];
function check(label, ok, detail = '') {
  results.push(ok);
  log(`${ok ? 'PASS' : 'FAIL'}  ${label}${detail ? ` — ${detail}` : ''}`);
}

await page.goto('http://localhost:8080/?debug=1&seed=7', { waitUntil: 'load' });
await page.waitForFunction(() => window.__fallup !== undefined);
await page.click('#screen button[data-action="start"]');
await page.waitForFunction(() => document.pointerLockElement !== null, null, { timeout: 10000 });
await sleep(450);

const read = () => page.evaluate(() => {
  const g = window.__fallup;
  return {
    mode: g.run.mode, hearts: g.run.hearts, hurt: g.run.hurt,
    message: g.run.message,
    muted: window.__fallupAudio.muted,
    soundLabel: document.getElementById('sound').textContent,
    soundOff: document.getElementById('sound').classList.contains('off'),
    hurtClass: document.getElementById('hurt').classList.contains('hit'),
    heartClass: document.getElementById('hearts').classList.contains('hit'),
    heartsText: document.getElementById('hearts').textContent,
    cues: [...window.__fallupAudio.history],
    clock: document.getElementById('clock').textContent,
    compass: document.getElementById('compassText').textContent,
  };
});

const before = await read();
check('sound starts on in the HUD', before.muted === false && /sound on/.test(before.soundLabel),
  `label "${before.soundLabel}"`);
await page.keyboard.press('KeyM');
await sleep(180);
const muted = await read();
check('M mutes the audio and the HUD says so',
  muted.muted === true && /sound off/.test(muted.soundLabel) && muted.soundOff,
  `muted ${muted.muted}, label "${muted.soundLabel}"`);
check('muting reports itself in the message line', /Sound off/.test(muted.message), `message "${muted.message}"`);
await page.screenshot({ path: `${out}/round4-1-muted.png` });
await page.keyboard.press('KeyM');
await sleep(180);
const unmuted = await read();
check('M unmutes again', unmuted.muted === false && /sound on/.test(unmuted.soundLabel),
  `muted ${unmuted.muted}, label "${unmuted.soundLabel}"`);

// A real fall out of the sky, driven by the game's own void limit.
await page.evaluate(() => {
  window.__fallup.actor.placeAt(24.5, -30, 24.5);
});
await sleep(140);
const hurt = await read();
await page.screenshot({ path: `${out}/round4-2-hurt.png` });
check('a fall costs a heart and starts the hurt feedback',
  hurt.hearts === 2 && hurt.hurt > 0,
  `hearts ${hurt.hearts}, hurt timer ${hurt.hurt.toFixed(2)}`);
check('the lost heart shows in the HUD',
  hurt.heartsText === '♥♥♡', `hearts "${hurt.heartsText}"`);
check('the red flash and heart pulse play',
  hurt.hurtClass && hurt.heartClass, `flash ${hurt.hurtClass}, pulse ${hurt.heartClass}`);
check('the hurt cue is scheduled', hurt.cues.includes('hurt'),
  `cues ${[...new Set(hurt.cues)].join(',')}`);
await sleep(900);
const settled = await read();
check('the hurt timer runs out and play continues',
  settled.hurt === 0 && settled.mode === 'play' && settled.hearts === 2,
  `hurt ${settled.hurt}, mode ${settled.mode}`);

// The HUD layout: the clock and the compass must not collide (the clock is in the right column now).
const boxes = await page.evaluate(() => {
  const r = (id) => {
    const b = document.getElementById(id).getBoundingClientRect();
    return { left: b.left, right: b.right, top: b.top, bottom: b.bottom };
  };
  return { clock: r('clock'), compass: r('compass'), hearts: r('hearts'), sound: r('sound') };
});
const overlap = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
check('the clock no longer overlaps the compass', !overlap(boxes.clock, boxes.compass),
  `clock ${JSON.stringify(boxes.clock)}, compass ${JSON.stringify(boxes.compass)}`);
check('the HUD reads its goal, clock, hearts and sound', /^\d\d:\d\d$/.test(before.clock) && /m (above|below|level)/i.test(before.compass),
  `clock "${before.clock}", compass "${before.compass}"`);

log('errors:', errors.length ? errors : 'none');
const failed = results.filter((ok) => !ok).length;
log(`\n${results.length - failed}/${results.length} checks passed`);
if (errors.length || failed) process.exitCode = 1;
await sleep(250);
await browser.close();
