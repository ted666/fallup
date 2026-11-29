// The four staged frames behind ?shot=cover|play|fall|end, each a real render of a real world.
// cover: the traveler on a tower between the islands, the inverted one hanging overhead. play: first
// person at the lower rim with a tower climbing toward the sky line. fall: the traveler standing on
// the underside of that island, gravity up, hanging upside down beneath its grass — the camera pulled
// back so the inversion is unmistakable. end: the lit Beacon, hung under the sky island where the run
// has to carry it, framed above the win card.
import { BEACON, INVERTED, PLAYER, SAND, SLATE } from './config.js';
import { MODE_TITLE, MODE_WON } from './game.js';

function settle(game, steps = 8) {
  for (let i = 0; i < steps; i += 1) {
    game.step(1 / 60, { forward: 0, strafe: 0, jump: false, lookX: 0, lookY: 0, dig: false, place: false, slot: -1 });
  }
}

/** Stack `height` blocks on the column's ground, up to the sky line at most. */
function pillar(game, x, z, height, id) {
  const top = game.world.topBelow(x, z, 20);
  if (top < 0) return;
  for (let y = top + 1; y <= top + height; y += 1) game.world.place(x, y, z, id);
}

/** Point the player's head at a world position, respecting which way their gravity pulls. */
function aimAt(game, x, y, z) {
  const dx = x - game.player.x;
  const dy = y - game.actor.eyeY();
  const dz = z - game.player.z;
  game.player.yaw = Math.atan2(-dx, -dz);
  game.player.pitch = -game.player.gravity * Math.atan2(dy, Math.hypot(dx, dz));
}

/** Put `game` in the named scene (start, play, fall or end; anything else is the title). */
export function stageShot(name, game) {
  game.begin();
  if (name === 'start') {
    game.run.mode = MODE_TITLE;
    return;
  }

  if (name === 'cover') {
    // The traveler halfway up a tower of slate, standing in the gap between the lower island and
    // the one overhead, with the camera pulled back and level so both islands and the HUD are in
    // one frame: the inverted island above, the traveler and their climb at the center, the turf
    // below.
    const x = 24;
    const z = 34;
    const top = game.world.topBelow(x, z, 20);
    for (let y = top + 1; y <= top + 11; y += 1) game.world.place(x, y, z, SLATE);
    game.world.place(x, top + 12, z, SAND);
    game.world.place(x + 1, top + 1, z, SLATE);
    game.world.place(x + 1, top + 2, z, SLATE);
    game.actor.placeAt(x + 0.5, top + 13.002, z + 0.5);
    game.player.yaw = Math.PI * 0.84;
    game.player.pitch = 0.5;
    game.player.gravity = -1;
    game.run.shards = 2;
    game.run.time = 63;
    game.run.dug = 19;
    game.run.placed = 22;
    game.view = { eye: [33, 24, 55], look: [24, 24.5, 33], fov: 105 };
    settle(game, 4);
    return;
  }

  if (name === 'play') {
    // A tower climbing toward the sky line to the left, and the inverted island overhead.
    pillar(game, 14, 29, 10, SLATE);
    pillar(game, 15, 30, 5, SLATE);
    game.actor.walkTo(24.5, 38.5, 0);
    game.player.yaw = 0.24;
    game.player.pitch = 0.34;
    game.run.time = 96;
    game.run.dug = 23;
    game.run.placed = 18;
    settle(game);
    return;
  }

  if (name === 'fall') {
    // The traveler stands on the underside of the inverted island, gravity up, so the body hangs
    // down from the grass overhead; the camera is pulled below the island to show the inversion.
    const x = 24;
    const z = 29;
    const bottom = game.world.firstSolid(x, z, INVERTED.underside - 3);
    game.actor.placeAt(x + 0.5, bottom - PLAYER.height - 0.002, z + 0.5);
    game.player.gravity = 1;
    game.player.yaw = Math.PI;
    settle(game, 10);
    game.view = { eye: [26, 37, 37.5], look: [24.5, 42.8, 29.5], fov: 66 };
    game.run.time = 148;
    game.run.shards = 1;
    game.run.dug = 32;
    game.run.placed = 24;
    return;
  }

  // end: the Beacon hung under the inverted island, the traveler beneath it with gravity up.
  const x = 21;
  const z = 29;
  const bottom = game.world.firstSolid(x, z, INVERTED.underside - 3);
  const bx = 27;
  const bz = 29;
  const bBottom = game.world.firstSolid(bx, bz, INVERTED.underside - 3);
  game.world.place(bx, bBottom - 1, bz, BEACON);
  game.actor.placeAt(x + 0.5, bottom - PLAYER.height - 0.002, z + 0.5);
  game.player.gravity = 1;
  game.player.yaw = 2.5;
  settle(game, 2);
  game.run.beaconAt = { x: bx + 0.5, y: bBottom - 0.5, z: bz + 0.5 };
  game.view = { eye: [24, 34, 42], look: [27.5, 37.8, 29.5], fov: 60 };
  game.run.shards = 6;
  game.run.beacon = true;
  game.run.time = 214;
  game.run.dug = 41;
  game.run.placed = 26;
  settle(game, 1);
  game.run.mode = MODE_WON;
}
