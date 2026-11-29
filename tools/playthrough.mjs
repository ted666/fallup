// Plays FALLUP in Chrome from spawn to the Beacon with real key and mouse input, reading the
// game state through ?debug=1 only to aim and to know what to do next. Saves a screenshot at each
// milestone. Usage: node tools/playthrough.mjs [outDir]
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';

const out = process.argv[2] ?? 'C:/Users/Ted66/AppData/Local/Temp';
mkdirSync(out, { recursive: true });

const browser = await chromium.launch({ channel: 'chrome', headless: false });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on('pageerror', (err) => errors.push(err.message));
page.on('console', (msg) => { if (msg.type() === 'error') errors.push(msg.text()); });

const log = (...parts) => console.log(...parts);
const sleep = (ms) => page.waitForTimeout(ms);

await page.goto('http://localhost:8080/?debug=1&seed=7', { waitUntil: 'load' });
await page.waitForFunction(() => window.__fallup !== undefined);
await page.screenshot({ path: `${out}/round2-0-title.png` });

// ---- state and control helpers ----

const read = () => page.evaluate(() => {
  const g = window.__fallup;
  const p = g.player;
  return {
    mode: g.run.mode, shards: g.run.shards, hearts: g.run.hearts,
    x: p.x, y: p.y, z: p.z, vy: p.vy, gravity: p.gravity, onGround: p.onGround,
    dug: g.run.dug, placed: g.run.placed,
    shardSpots: g.world.state.shards.map((s) => ({ ...s })),
    target: g.run.target,
    eye: g.actor.eyeY(),
  };
});

const shot = (name) => page.screenshot({ path: `${out}/${name}.png` });

async function aimAt(tx, ty, tz) {
  await page.evaluate(([x, y, z]) => {
    const g = window.__fallup;
    const p = g.player;
    const dx = x - p.x;
    const dy = y - g.actor.eyeY();
    const dz = z - p.z;
    p.yaw = Math.atan2(-dx, -dz);
    p.pitch = -Math.atan2(dy, Math.hypot(dx, dz)) / p.gravity;
  }, [tx, ty, tz]);
}

// Pitch is screen-space: the camera rolls over with gravity, so -1.54 is always the player's feet.
const aimDown = () => page.evaluate(() => {
  window.__fallup.player.pitch = -1.54;
});

const mouse = (action, button = 'left') => page.mouse[action]({ button });

/** A tap long enough for the fixed 1/60 s loop to sample the jump. */
async function hop() {
  await page.keyboard.down('Space');
  await sleep(110);
  await page.keyboard.up('Space');
}

async function walkTo(tx, tz, { tolerance = 0.45, timeout = 25000 } = {}) {
  const deadline = Date.now() + timeout;
  let best = Infinity;
  let stalled = 0;
  await page.keyboard.down('KeyW');
  while (Date.now() < deadline) {
    const s = await read();
    if (s.mode !== 'play') break;
    const dx = tx - s.x;
    const dz = tz - s.z;
    const dist = Math.hypot(dx, dz);
    if (dist < tolerance) break;
    await page.evaluate(([yaw]) => { window.__fallup.player.yaw = yaw; }, [Math.atan2(-dx, -dz)]);
    if (dist < best - 0.05) {
      best = dist;
      stalled = 0;
    } else {
      stalled += 1;
      if (s.onGround && stalled % 4 === 0) await hop();
    }
    await sleep(90);
  }
  await page.keyboard.up('KeyW');
  return read();
}

/** Mine straight down under the player until the shard is collected or the shaft passes its depth. */
async function shaftForShard(shardY, timeout = 20000) {
  const start = await read();
  log(`  shaft from ${start.x.toFixed(2)},${start.y.toFixed(2)},${start.z.toFixed(2)} toward shard y=${shardY}`);
  await aimDown();
  await mouse('down');
  const deadline = Date.now() + timeout;
  let last = start;
  while (Date.now() < deadline) {
    await sleep(150);
    const s = await read();
    last = s;
    if (s.shards > start.shards) break;
    if (s.y < shardY - 0.6) break;
  }
  await mouse('up');
  return last;
}

/** Jump-and-place straight up: raises the player one block per jump. */
async function pillarTo(targetY, { timeout = 40000 } = {}) {
  const deadline = Date.now() + timeout;
  let best = -Infinity;
  let stalled = 0;
  for (let jumps = 0; Date.now() < deadline; jumps += 1) {
    const s = await read();
    if (s.mode !== 'play' || s.gravity > 0 || s.y >= targetY) return s;
    if (s.y > best + 0.4) {
      best = s.y;
      stalled = 0;
      if (jumps % 4 === 0) log(`  climbing: y ${s.y.toFixed(1)}`);
    } else {
      stalled += 1;
      if (stalled > 10) {
        log(`  climb stalled at y ${s.y.toFixed(1)}`);
        return s;
      }
    }
    await aimDown();
    await page.keyboard.down('Space');
    await sleep(90);
    await page.keyboard.up('Space');
    await sleep(150);
    await mouse('down', 'right');
    await sleep(200);
    await mouse('up', 'right');
    await sleep(250);
  }
  return read();
}

// ---- run ----

const start = await read();
log('spawn:', start.x.toFixed(1), start.y.toFixed(1), start.z.toFixed(1), 'shards', start.shards, 'mode', start.mode);

await page.click('#screen button[data-action="start"]');
await page.waitForFunction(() => document.pointerLockElement !== null, null, { timeout: 10000 });
await sleep(400);
log('started: mode', (await read()).mode, 'shards', (await read()).shards);
await shot('round2-1-spawn');

// The three lower shards, dug out one shaft at a time, climbing back out between them.
const lower = (await read()).shardSpots.filter((s) => !s.upper);
log('lower shards:', lower.map((s) => `${s.x},${s.y},${s.z}`).join(' | '));
for (let attempt = 0; attempt < 6; attempt += 1) {
  const here = await read();
  if (here.shards >= 3) break;
  const left = here.shardSpots.filter((s) => !s.upper);
  if (!left.length) break;
  const s = left[0];
  if (Math.hypot(here.x - (s.x + 0.5), here.z - (s.z + 0.5)) > 0.6) {
    await walkTo(s.x + 0.5, s.z + 0.5);
  }
  const got = await shaftForShard(s.y);
  log(`  after shaft: shards ${got.shards}, y ${got.y.toFixed(1)}, pos ${got.x.toFixed(1)},${got.z.toFixed(1)}`);
  if (got.shards < 3) await pillarTo(13.5);
}
const afterLower = await read();
log('lower shards done:', afterLower.shards, 'y', afterLower.y.toFixed(1));
await shot('round2-2-lower-shards');

// Climb the spawn column past the sky line, then let the sky drop the player onto the island above.
const climbed = await walkTo(24.5, 24.5, { tolerance: 0.6 });
log('at the climb column:', climbed.x.toFixed(1), climbed.y.toFixed(1), climbed.z.toFixed(1));
const climb = await pillarTo(31);
log('climb reached y', climb.y.toFixed(1), 'gravity', climb.gravity);
await sleep(1200);
const aloft = await read();
log('aloft: y', aloft.y.toFixed(1), 'gravity', aloft.gravity, 'onGround', aloft.onGround);

// The three upper shards, dug out of the island's underside.
const uppers = (await read()).shardSpots.filter((s) => s.upper);
log('upper shards:', uppers.map((s) => `${s.x},${s.y},${s.z}`).join(' | '));
for (const s of uppers) {
  for (let approach = 0; approach < 2; approach += 1) {
    const here = await read();
    if (Math.hypot(here.x - (s.x + 0.5), here.z - (s.z + 0.5)) > 1.2) {
      await walkTo(s.x + 0.5, s.z + 0.5, { timeout: 45000 });
    }
  }
  const before = await read();
  log(`upper ${s.x},${s.z} from ${before.x.toFixed(1)},${before.y.toFixed(1)},${before.z.toFixed(1)}`);
  // Look up at the ceiling block and dig it out.
  for (let tries = 0; tries < 16; tries += 1) {
    const now = await read();
    if (now.shards > before.shards) break;
    await aimAt(s.x + 0.5, s.y + 0.5, s.z + 0.5);
    await sleep(100);
    const target = await page.evaluate(() => window.__fallup.run.target);
    if (tries % 4 === 0) {
      log(`  try ${tries}: at ${now.x.toFixed(1)},${now.y.toFixed(1)},${now.z.toFixed(1)} target ${target ? `${target.x},${target.y},${target.z}` : 'none'}`);
    }
    await mouse('down');
    await sleep(260);
    await mouse('up');
    await sleep(120);
    const after = await read();
    if (after.shards > before.shards) break;
  }
  const got = await read();
  log(`uppers: ${s.x},${s.z} -> shards ${got.shards}`);
}
const six = await read();
log('after upper shards:', six.shards, 'beacon ready', six.shards === 6);
await shot('round2-3-upper-shards');

// Stand under a ceiling exactly two cells above the feet, so aiming straight up offers the player's
// own head cell: the game has to explain that instead of failing silently.
let ownColumn = null;
for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [2, 0], [-2, 0], [0, 2], [0, -2]]) {
  const s = await read();
  const tx = Math.floor(s.x) + dx;
  const tz = Math.floor(s.z) + dz;
  const b = await page.evaluate(([x, z]) => window.__fallup.world.firstSolid(x, z, 30), [tx, tz]);
  const head = Math.floor(s.y + 1.78);
  if (b === head + 1) {
    await walkTo(tx + 0.5, tz + 0.5, { tolerance: 0.35, timeout: 12000 });
    ownColumn = { tx, tz, b };
    break;
  }
}
if (ownColumn) {
  await aimAt(ownColumn.tx + 0.5, ownColumn.b + 0.5, ownColumn.tz + 0.5);
  await sleep(150);
  const head = await page.evaluate(() => {
    const g = window.__fallup;
    const t = g.run.target;
    return t
      ? { place: `${t.px},${t.py},${t.pz}`, overlaps: g.actor.overlapsCell(t.px, t.py, t.pz), placedBefore: g.run.placed, modeBefore: g.run.mode }
      : null;
  });
  await mouse('down', 'right');
  await sleep(420);
  await mouse('up', 'right');
  const after = await page.evaluate(() => ({ message: window.__fallup.run.message, placed: window.__fallup.run.placed, mode: window.__fallup.run.mode }));
  const ok = after.message.startsWith('Step aside') && after.placed === head?.placedBefore && after.mode === head?.modeBefore;
  log('own-column place:', JSON.stringify(head), '-> message', JSON.stringify(after.message), 'placed', after.placed, 'mode', after.mode, ok ? 'OK' : 'NO MESSAGE');
} else {
  log('own-column place: no 2-cell ceiling column found');
}

// Hang the Beacon under the island above the sky line, at a ceiling block two or three blocks
// from where the player stands so the block does not land inside them.
const spot = await page.evaluate(() => {
  const g = window.__fallup;
  const p = g.player;
  for (const [dx, dz] of [[2, 0], [-2, 0], [0, 2], [0, -2], [2, 2], [-2, -2], [2, -2], [-2, 2], [3, 0], [0, 3]]) {
    const tx = Math.floor(p.x + dx);
    const tz = Math.floor(p.z + dz);
    const b = g.world.firstSolid(tx, tz, 30);
    if (b > 0 && g.world.get(tx, b - 1, tz) === 0) return { tx, tz, b };
  }
  return null;
});
log('beacon spot:', JSON.stringify(spot));
let lit = await read();
for (let tries = 0; tries < 12 && lit.mode === 'play' && spot; tries += 1) {
  await aimAt(spot.tx + 0.5, spot.b + 0.2, spot.tz + 0.5);
  await sleep(150);
  const aim = await page.evaluate(() => window.__fallup.run.target);
  const held = await page.evaluate(() => {
    const g = window.__fallup;
    const t = g.run.target;
    return {
      slot: g.run.slot,
      beaconSlot: g.hotbar().indexOf(9),
      bar: g.hotbar().length,
      locked: document.pointerLockElement === document.getElementById('game'),
      overlaps: t ? g.actor.overlapsCell(t.px, t.py, t.pz) : null,
      placeCell: t ? g.world.get(t.px, t.py, t.pz) : null,
      hangs: t ? t.py + 1 >= 30 && g.world.solid(t.px, t.py + 1, t.pz) : null,
      message: g.run.message,
    };
  });
  log('aimed at', aim ? `${aim.x},${aim.y},${aim.z} place ${aim.px},${aim.py},${aim.pz}` : 'nothing', JSON.stringify(held));
  await mouse('down', 'right');
  await sleep(420);
  await mouse('up', 'right');
  lit = await read();
  log('  after place: mode', lit.mode, 'placed', lit.placed, 'message', JSON.stringify(lit.message));
}
const finalState = await page.evaluate(() => ({
  mode: window.__fallup.run.mode,
  shards: window.__fallup.run.shards,
  time: window.__fallup.run.time,
  beacon: window.__fallup.run.beacon,
  beaconAt: window.__fallup.run.beaconAt,
  card: document.getElementById('screen').innerText.replace(/\s+/g, ' ').trim(),
}));
log('final:', JSON.stringify(finalState));
log('errors:', errors.length ? errors : 'none');
await sleep(500);
await shot('round2-4-beacon-lit');
await browser.close();
