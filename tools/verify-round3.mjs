// Round 3 verification in real Chrome: the title card, the synthesized cues (forced out through
// actual dig/place/shard/flip/beacon actions), three falls off the island edge to Game Over with
// one heart lost per fall, and Restart returning the run to spawn with clean counters. Reads state
// through ?debug=1 only to drive and to assert. Usage: node tools/verify-round3.mjs [outDir]
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';

const out = process.argv[2] ?? 'verify/round3';
mkdirSync(out, { recursive: true });

const browser = await chromium.launch({ channel: 'chrome', headless: false });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on('pageerror', (err) => errors.push(err.message));
page.on('console', (msg) => { if (msg.type() === 'error') errors.push(msg.text()); });

const log = (...parts) => console.log(...parts);
const sleep = (ms) => page.waitForTimeout(ms);
const shot = (name) => page.screenshot({ path: `${out}/${name}.png` });

await page.goto('http://localhost:8080/?debug=1&seed=7', { waitUntil: 'load' });
await page.waitForFunction(() => window.__fallup !== undefined);
await sleep(600);
await shot('round3-0-title');
log('title card:', await page.evaluate(() => document.getElementById('screen').innerText.replace(/\s+/g, ' ').trim()));
log('audio before any gesture: running =', await page.evaluate(() => window.__fallupAudio.running));

const read = () => page.evaluate(() => {
  const g = window.__fallup;
  const p = g.player;
  return {
    mode: g.run.mode, shards: g.run.shards, hearts: g.run.hearts, time: g.run.time,
    x: p.x, y: p.y, z: p.z, gravity: p.gravity, onGround: p.onGround,
    dug: g.run.dug, placed: g.run.placed, slot: g.run.slot, beacon: g.run.beacon,
    message: g.run.message, bar: g.hotbar().length, target: g.run.target,
    shardSpots: g.world.state.shards.map((s) => ({ ...s })),
    audio: [...window.__fallupAudio.history],
    audioRunning: window.__fallupAudio.running,
    locked: document.pointerLockElement === document.getElementById('game'),
    card: document.getElementById('screen').innerText.replace(/\s+/g, ' ').trim(),
  };
});

const shots = [];
function check(label, ok, detail = '') {
  shots.push({ label, ok });
  log(`${ok ? 'PASS' : 'FAIL'}  ${label}${detail ? ` — ${detail}` : ''}`);
}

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

async function hop() {
  await page.keyboard.down('Space');
  await sleep(100);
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
    if (Math.hypot(dx, dz) < tolerance) break;
    await page.evaluate(([yaw]) => { window.__fallup.player.yaw = yaw; }, [Math.atan2(-dx, -dz)]);
    if (Math.hypot(dx, dz) < best - 0.05) { best = Math.hypot(dx, dz); stalled = 0; }
    else { stalled += 1; if (s.onGround && stalled % 4 === 0) await hop(); }
    await sleep(90);
  }
  await page.keyboard.up('KeyW');
  return read();
}

/** Hold W toward +z until a heart is spent (or the run ends); one walk off the island rim. */
async function walkOffEdge() {
  const before = await read();
  await page.evaluate(() => { window.__fallup.player.yaw = Math.PI; });
  await page.keyboard.down('KeyW');
  const deadline = Date.now() + 22000;
  let s = before;
  let furthest = before.z;
  let stalled = 0;
  while (Date.now() < deadline) {
    s = await read();
    if (s.hearts < before.hearts || s.mode !== 'play') break;
    if (s.z > furthest + 0.2) { furthest = s.z; stalled = 0; }
    else { stalled += 1; if (stalled % 3 === 0) await hop(); }
    await sleep(80);
  }
  await page.keyboard.up('KeyW');
  await sleep(350);
  return read();
}

// ---- start the run ----

await page.click('#screen button[data-action="start"]');
await page.waitForFunction(() => document.pointerLockElement !== null, null, { timeout: 10000 });
await sleep(500);
const started = await read();
await shot('round3-1-spawn');
check('start begins play with 3 hearts and pointer lock',
  started.mode === 'play' && started.hearts === 3 && started.locked,
  `mode ${started.mode}, hearts ${started.hearts}, locked ${started.locked}`);
check('audio context runs after the click gesture', started.audioRunning === true);

// ---- the synthesized cues: break and place, through real clicks ----

// Look down and ahead at the turf, not at your own feet (a block in your feet cell is refused).
await page.evaluate(() => {
  window.__fallup.player.yaw = 0;
  window.__fallup.player.pitch = -0.85;
});
await sleep(220);
const aim = await page.evaluate(() => {
  const t = window.__fallup.run.target;
  return t ? { px: t.px, py: t.py, pz: t.pz, cell: window.__fallup.world.get(t.px, t.py, t.pz) } : null;
});
let mark = (await read()).audio.length;
await page.mouse.down({ button: 'right' });
await sleep(130);
await page.mouse.up({ button: 'right' });
await sleep(300);
const afterPlace = await read();
const placeCues = afterPlace.audio.slice(mark);
const placeCell = aim && await page.evaluate(([c]) => window.__fallup.world.get(c.px, c.py, c.pz), [aim]);
check('building a block cues place and fills the aimed cell',
  aim !== null && afterPlace.placed === 1 && placeCues.includes('place') && placeCell === 3,
  `cell ${aim ? `${aim.px},${aim.py},${aim.pz}` : 'none'} now ${placeCell}, placed ${afterPlace.placed}, cues ${placeCues.join(',')}`);

await aimAt(aim.px + 0.5, aim.py + 0.5, aim.pz + 0.5);
await sleep(220);
mark = (await read()).audio.length;
await page.mouse.down({ button: 'left' });
await sleep(130);
await page.mouse.up({ button: 'left' });
await sleep(300);
const afterDig = await read();
const dugCues = afterDig.audio.slice(mark);
const dugCell = await page.evaluate(([c]) => window.__fallup.world.get(c.px, c.py, c.pz), [aim]);
check('mining a block cues break and clears the aimed cell',
  afterDig.dug === 1 && dugCues.includes('break') && dugCell === 0,
  `cell now ${dugCell}, dug ${afterDig.dug}, cues ${dugCues.join(',')}`);

// ---- the pickup cue: walk to a buried lower sunshard and mine it out ----

const lower = (await read()).shardSpots.filter((s) => !s.upper);
const shardSpot = lower[0];
log('lower shard target:', shardSpot ? `${shardSpot.x},${shardSpot.y},${shardSpot.z}` : 'none');
const atShard = await walkTo(shardSpot.x + 0.5, shardSpot.z + 0.5);
log('  reached shard column at', atShard.x.toFixed(2), atShard.y.toFixed(2), atShard.z.toFixed(2));
await page.evaluate(() => { window.__fallup.player.pitch = -1.54; });
await page.mouse.down({ button: 'left' });
const shaftDeadline = Date.now() + 20000;
let mined = await read();
while (Date.now() < shaftDeadline) {
  await sleep(160);
  mined = await read();
  if (mined.shards > 0 || mined.y < shardSpot.y - 0.6) break;
}
await page.mouse.up({ button: 'left' });
await sleep(200);
check('sunshard pickup cues pickup and raises the count',
  mined.shards >= 1 && mined.audio.includes('pickup'),
  `shards ${mined.shards}, cues ${[...new Set(mined.audio)].join(',')}`);

// ---- the flip cue: step across the sky line ----

await page.evaluate(() => {
  const g = window.__fallup;
  g.actor.placeAt(24.5, 32, 24.5);
});
await sleep(600);
const flipped = await read();
await page.evaluate(() => { window.__fallup.actor.walkTo(24.5, 24.5, 0); });
await sleep(400);
check('crossing the sky line flips gravity and cues flip',
  flipped.gravity === 1 && flipped.audio.includes('flip'),
  `gravity ${flipped.gravity}, cues ${[...new Set(flipped.audio)].join(',')}`);

// ---- the win cue: hang the Beacon under the island with all six shards ----

await page.evaluate(() => {
  const g = window.__fallup;
  g.run.shards = 6;
  g.run.beacon = true;
  g.run.slot = g.hotbar().length - 1;
  const bottom = g.world.firstSolid(24, 29, 30);
  g.actor.placeAt(24.5, bottom - 1.782, 29.5);
});
await sleep(500);
const spot = await page.evaluate(() => {
  const g = window.__fallup;
  const p = g.player;
  for (const [dx, dz] of [[2, 0], [-2, 0], [0, 2], [0, -2], [3, 0], [0, 3]]) {
    const tx = Math.floor(p.x + dx);
    const tz = Math.floor(p.z + dz);
    const b = g.world.firstSolid(tx, tz, 30);
    if (b > 0 && g.world.get(tx, b - 1, tz) === 0) return { tx, tz, b };
  }
  return null;
});
log('beacon spot aloft:', JSON.stringify(spot));
let won = await read();
for (let tries = 0; tries < 10 && won.mode === 'play' && spot; tries += 1) {
  await aimAt(spot.tx + 0.5, spot.b + 0.2, spot.tz + 0.5);
  await sleep(180);
  await page.mouse.down({ button: 'right' });
  await sleep(400);
  await page.mouse.up({ button: 'right' });
  won = await read();
}
check('lighting the Beacon cues win and ends the run',
  won.mode === 'won' && won.audio.includes('win'),
  `mode ${won.mode}, cues ${[...new Set(won.audio)].join(',')}`);
log('win card:', won.card);
await shot('round3-2-beacon-lit');

// ---- back to play for the three-fall Game Over run ----

await page.click('#screen button[data-action="start"]');
await page.waitForFunction(() => document.pointerLockElement !== null, null, { timeout: 10000 });
await sleep(400);
const cleanStart = await read();
const spawn = { x: cleanStart.x, z: cleanStart.z };
log('second run from', cleanStart.x.toFixed(2), cleanStart.z.toFixed(2), 'hearts', cleanStart.hearts);

const falls = [];
for (let i = 1; i <= 3; i += 1) {
  const was = await read();
  const after = await walkOffEdge();
  falls.push(after);
  log(`fall ${i}: hearts ${was.hearts} -> ${after.hearts}, mode ${after.mode}, at ${after.x.toFixed(2)},${after.y.toFixed(2)},${after.z.toFixed(2)}`);
  if (i === 1) await shot('round3-3-heart-lost');
  if (i < 3) {
    check(`fall ${i} costs one heart and respawns at the spawn`,
      after.hearts === was.hearts - 1 && after.mode === 'play'
        && Math.hypot(after.x - spawn.x, after.z - spawn.z) < 2.5,
      `hearts ${after.hearts}, offset ${Math.hypot(after.x - spawn.x, after.z - spawn.z).toFixed(2)}`);
  }
}
const gameOver = await read();
await shot('round3-4-game-over');
check('the third fall reaches Game Over with no hearts left',
  gameOver.mode === 'lost' && gameOver.hearts === 0,
  `mode ${gameOver.mode}, hearts ${gameOver.hearts}`);
check('Game Over releases the mouse so Restart is clickable',
  gameOver.locked === false, `card "${gameOver.card}"`);
check('the lose cue fired on the last heart', gameOver.audio.includes('lose'),
  `cues ${[...new Set(gameOver.audio)].join(',')}`);
check('the Game Over card offers Restart', /Game Over/.test(gameOver.card) && /Restart/.test(gameOver.card));

// ---- Restart: click the card's button and expect spawn with clean state ----

await page.click('#screen button[data-action="start"]');
await page.waitForFunction(() => document.pointerLockElement !== null, null, { timeout: 10000 });
await sleep(500);
const restarted = await read();
await shot('round3-5-restarted');
const floorSolid = await page.evaluate(() => {
  const g = window.__fallup;
  return g.world.solid(Math.floor(g.player.x), Math.floor(g.player.y) - 1, Math.floor(g.player.z));
});
check('Restart returns to play at the spawn',
  restarted.mode === 'play'
    && Math.hypot(restarted.x - spawn.x, restarted.z - spawn.z) < 1.5,
  `mode ${restarted.mode}, pos ${restarted.x.toFixed(2)},${restarted.y.toFixed(2)},${restarted.z.toFixed(2)}`);
check('Restart restores all three hearts',
  restarted.hearts === 3, `hearts ${restarted.hearts}`);
check('Restart clears shards, beacon, mining and building counters',
  restarted.shards === 0 && restarted.beacon === false && restarted.dug === 0 && restarted.placed === 0,
  `shards ${restarted.shards}, beacon ${restarted.beacon}, dug ${restarted.dug}, placed ${restarted.placed}`);
check('Restart resets the clock and the message line',
  restarted.time < 2 && restarted.message === '',
  `time ${restarted.time.toFixed(2)}, message "${restarted.message}"`);
check('Restart strips the Beacon from the hotbar',
  restarted.bar === 3 && restarted.slot === 0, `hotbar ${restarted.bar} slots, slot ${restarted.slot}`);
check('Restart regenerates solid ground under the spawn',
  floorSolid === true);
check('the run is playable after Restart', await page.evaluate(() => document.pointerLockElement !== null));

const final = await read();
log('\nfinal state:', JSON.stringify({
  mode: final.mode, hearts: final.hearts, shards: final.shards, time: Number(final.time.toFixed(2)),
  pos: [final.x, final.y, final.z].map((v) => Number(v.toFixed(2))), audioRunning: final.audioRunning,
  cues: [...new Set(final.audio)],
}));
log('errors:', errors.length ? errors : 'none');
const failed = shots.filter((s) => !s.ok);
log(`\n${shots.length - failed.length}/${shots.length} checks passed${failed.length ? `; failed: ${failed.map((f) => f.label).join(' | ')}` : ''}`);
if (errors.length) process.exitCode = 1;
if (failed.length) process.exitCode = 1;
await sleep(400);
await browser.close();
