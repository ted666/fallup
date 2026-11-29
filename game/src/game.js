// The rules of a run: the two islands, the player, the shard hunt, the hearts, and the ways a run
// ends — the Beacon placed, or the last heart spent on the void. One step advances the player, the
// aimed block, the dig or place the mouse asked for, and the fall into (or out of) the sky.
import { AIR, BEACON, HEARTS, HOTBAR, SHARD_TOTAL, SKY_LINE, SPAWN, SUNSHARD, VOID } from './config.js';
import { createPlayer } from './player.js';
import { createWorld } from './world.js';

export const MODE_TITLE = 'title';
export const MODE_PLAY = 'play';
export const MODE_PAUSED = 'paused';
export const MODE_WON = 'won';
export const MODE_LOST = 'lost';

const DIG_EVERY = 0.22;
const PLACE_EVERY = 0.26;

export function createGame(random) {
  const world = createWorld(random);
  const actor = createPlayer(world);
  const clock = { time: 0 };
  const run = {
    mode: MODE_TITLE,
    time: 0,
    shards: 0,
    hearts: HEARTS,
    slot: 0,
    beacon: false,
    beaconAt: null,
    dug: 0,
    placed: 0,
    message: '',
    messageFor: 0,
    target: null,
    hurt: 0,
  };
  let digClock = 0;
  let placeClock = 0;
  const events = [];

  /** Queue one sound cue for the frame loop to play; the rules stay free of any audio API. */
  function emit(name) {
    events.push(name);
  }

  /** The sound cues queued since the last call, in order. */
  function takeEvents() {
    return events.splice(0, events.length);
  }

  function hotbar() {
    return run.beacon ? [...HOTBAR, BEACON] : HOTBAR;
  }

  function say(text, seconds = 2.5) {
    run.message = text;
    run.messageFor = seconds;
  }

  function respawn() {
    actor.walkTo(SPAWN.x, SPAWN.z, 0.3);
    actor.player.pitch = -0.04;
  }

  function reset() {
    world.generate();
    Object.assign(run, {
      mode: MODE_TITLE,
      time: 0,
      shards: 0,
      hearts: HEARTS,
      slot: 0,
      beacon: false,
      beaconAt: null,
      dug: 0,
      placed: 0,
      message: '',
      messageFor: 0,
      target: null,
      hurt: 0,
    });
    digClock = 0;
    placeClock = 0;
    events.length = 0;
    respawn();
  }

  function begin() {
    reset();
    run.mode = MODE_PLAY;
  }

  function digBlock() {
    const target = run.target;
    if (!target) return false;
    const id = world.dig(target.x, target.y, target.z);
    if (id === AIR) return false;
    run.dug += 1;
    emit('break');
    if (id === SUNSHARD) {
      run.shards += 1;
      emit('pickup');
      if (run.shards >= SHARD_TOTAL && !run.beacon) {
        run.beacon = true;
        run.slot = HOTBAR.length;
        say('Six shards! Place the Beacon to burn a way home.', 6);
      } else {
        say(`Sunshard ${run.shards} of ${SHARD_TOTAL}`, 2);
      }
    }
    return true;
  }

  /** The Beacon only hangs beneath the island above the sky line, so the run has to climb for it. */
  function beaconHangs(target) {
    return target.py + 1 >= SKY_LINE && world.solid(target.px, target.py + 1, target.pz);
  }

  function placeBlock() {
    const target = run.target;
    if (!target) return false;
    const bar = hotbar();
    const id = bar[Math.min(run.slot, bar.length - 1)];
    if (id === undefined) return false;
    if (id === BEACON && !beaconHangs(target)) {
      say('The Beacon must hang under the island above the sky line.', 3.5);
      return false;
    }
    if (actor.overlapsCell(target.px, target.py, target.pz)) {
      if (id === BEACON) say('Step aside — the Beacon needs that space.', 3.5);
      return false;
    }
    if (!world.place(target.px, target.py, target.pz, id)) return false;
    run.placed += 1;
    emit('place');
    if (id === BEACON) {
      emit('win');
      run.mode = MODE_WON;
      run.target = null;
      run.beaconAt = { x: target.px + 0.5, y: target.py + 0.5, z: target.pz + 0.5 };
      say('The Beacon burns a way home.', 0);
    }
    return true;
  }

  function fallOut() {
    run.hearts -= 1;
    if (run.hearts <= 0) {
      run.hearts = 0;
      run.mode = MODE_LOST;
      run.target = null;
      emit('lose');
      return;
    }
    respawn();
    run.hurt = 0.6;
    emit('hurt');
    say('The sky spat you back — a heart lost.', 3);
  }

  /** One fixed step of play. */
  function step(dt, intent) {
    if (run.mode !== MODE_PLAY) return;
    run.time += dt;
    const gravityBefore = actor.player.gravity;
    actor.step(intent, dt);
    if (actor.player.gravity !== gravityBefore) emit('flip');
    run.target = actor.aim();
    digClock = Math.max(0, digClock - dt);
    placeClock = Math.max(0, placeClock - dt);
    if (intent.slot >= 0) run.slot = Math.min(intent.slot, hotbar().length - 1);
    if (intent.dig && digClock === 0) {
      digBlock();
      digClock = DIG_EVERY;
    }
    if (intent.place && placeClock === 0) {
      placeBlock();
      placeClock = PLACE_EVERY;
    }
    if (run.messageFor > 0) {
      run.messageFor -= dt;
      if (run.messageFor <= 0) run.message = '';
    }
    if (run.hurt > 0) run.hurt = Math.max(0, run.hurt - dt);
    if (run.mode === MODE_PLAY && (actor.player.y < VOID.below || actor.player.y > VOID.above)) fallOut();
  }

  reset();
  return {
    world,
    actor,
    player: actor.player,
    run,
    clock,
    begin,
    reset,
    step,
    digBlock,
    placeBlock,
    hotbar,
    say,
    respawn,
    takeEvents,
  };
}
