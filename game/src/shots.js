// The four staged frames behind ?shot=start|play|fall|end, each a real render of a real world.
// start: the title over both islands. play: first person at the lower rim with a tower climbing
// toward the sky line, the inverted island overhead. fall: standing on the underside of that
// island, gravity up, the lower island hanging in the sky beneath your feet. end: the lit Beacon.
import { BEACON, INVERTED, PLAYER, SLATE } from './config.js';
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

  if (name === 'play') {
    // A tower climbing toward the sky line to the left, and the inverted island overhead.
    pillar(game, 14, 29, 10, SLATE);
    pillar(game, 15, 30, 5, SLATE);
    game.actor.walkTo(24.5, 38.5, 0);
    game.player.yaw = 0.24;
    game.player.pitch = 0.3;
    game.run.time = 96;
    game.run.dug = 23;
    game.run.placed = 18;
    settle(game);
    return;
  }

  if (name === 'fall') {
    // Stand on the underside of the inverted island: gravity is up here, so the island is
    // underfoot and the lower island hangs in the sky above.
    const x = 24;
    const z = 29;
    const bottom = game.world.firstSolid(x, z, INVERTED.underside - 3);
    game.actor.placeAt(x + 0.5, bottom - PLAYER.height - 0.002, z + 0.5);
    game.player.gravity = 1;
    settle(game);
    aimAt(game, 24, 24, 2);
    game.run.time = 148;
    game.run.shards = 1;
    game.run.dug = 32;
    game.run.placed = 24;
    return;
  }

  // end: a pedestal with the lit Beacon on it, framed to the side of the win card.
  game.world.place(25, 12, 29, SLATE);
  game.world.place(25, 13, 29, SLATE);
  game.world.place(25, 14, 29, BEACON);
  game.actor.walkTo(23.5, 33.5, 0);
  game.player.yaw = 0.03;
  game.player.pitch = 0.12;
  game.run.beaconAt = { x: 25.5, y: 14.5, z: 29.5 };
  game.run.shards = 6;
  game.run.beacon = true;
  game.run.time = 214;
  game.run.dug = 41;
  game.run.placed = 26;
  settle(game, 1);
  game.run.mode = MODE_WON;
}
