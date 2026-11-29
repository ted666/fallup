// The player: a 1.78-block box in the voxel grid, walking with WASD in the direction the camera
// looks, jumping and falling. The twist lives here: gravity points down below SKY_LINE and up
// above it, so the box falls upward onto the inverted island and stands on its underside. The
// camera rolls with it, and the eye sits at the head end, which is the top of the box below the
// line and the bottom of it above.
import { PLAYER, SKY_LINE } from './config.js';

const SENSITIVITY = 0.0022;
const EPS = 1e-3;
const MAX_FALL = 34;

export function createPlayer(world) {
  const player = {
    x: 0, y: 0, z: 0,
    vx: 0, vy: 0, vz: 0,
    yaw: 0, pitch: -0.05,
    gravity: -1,
    onGround: false,
  };

  const radius = PLAYER.radius;
  const height = PLAYER.height;

  function placeAt(x, y, z) {
    player.x = x;
    player.y = y;
    player.z = z;
    player.vx = 0;
    player.vy = 0;
    player.vz = 0;
    player.onGround = false;
    player.gravity = -1;
  }

  function blocked() {
    const x0 = Math.floor(player.x - radius + EPS);
    const x1 = Math.floor(player.x + radius - EPS);
    const y0 = Math.floor(player.y + EPS);
    const y1 = Math.floor(player.y + height - EPS);
    const z0 = Math.floor(player.z - radius + EPS);
    const z1 = Math.floor(player.z + radius - EPS);
    for (let y = y0; y <= y1; y += 1) {
      for (let z = z0; z <= z1; z += 1) {
        for (let x = x0; x <= x1; x += 1) {
          if (world.solid(x, y, z)) return true;
        }
      }
    }
    return false;
  }

  function moveX(dx) {
    if (dx === 0) return;
    player.x += dx;
    if (!blocked()) return;
    player.x = dx > 0 ? Math.floor(player.x + radius) - radius - EPS : Math.floor(player.x - radius) + 1 + radius + EPS;
    player.vx = 0;
  }

  function moveZ(dz) {
    if (dz === 0) return;
    player.z += dz;
    if (!blocked()) return;
    player.z = dz > 0 ? Math.floor(player.z + radius) - radius - EPS : Math.floor(player.z - radius) + 1 + radius + EPS;
    player.vz = 0;
  }

  /** Move vertically; returns +1 when the head hit a block, -1 when the feet did, 0 when free. */
  function moveY(dy) {
    if (dy === 0) return 0;
    player.y += dy;
    if (!blocked()) return 0;
    if (dy > 0) player.y = Math.floor(player.y + height) - height - EPS;
    else player.y = Math.floor(player.y) + 1 + EPS;
    player.vy = 0;
    return dy > 0 ? 1 : -1;
  }

  /** The direction the camera looks, in world space (roll does not change it). */
  function look() {
    const rx = player.pitch * -player.gravity;
    const cp = Math.cos(rx);
    return {
      x: -Math.sin(player.yaw) * cp,
      y: Math.sin(rx),
      z: -Math.cos(player.yaw) * cp,
    };
  }

  function eyeY() {
    return player.gravity > 0 ? player.y + (height - PLAYER.eye) : player.y + PLAYER.eye;
  }

  function applyLook(lookX, lookY) {
    player.yaw += lookX * SENSITIVITY * player.gravity;
    player.pitch -= lookY * SENSITIVITY;
    const limit = Math.PI / 2 - 0.02;
    player.pitch = Math.max(-limit, Math.min(limit, player.pitch));
  }

  /** One fixed step: look, gravity, walking, jumping and collision, axis by axis. */
  function step(intent, dt) {
    applyLook(intent.lookX, intent.lookY);
    player.gravity = player.y + height / 2 > SKY_LINE ? 1 : -1;

    const sin = Math.sin(player.yaw);
    const cos = Math.cos(player.yaw);
    const strafe = intent.strafe * -player.gravity;
    let wx = -sin * intent.forward + cos * strafe;
    let wz = -cos * intent.forward - sin * strafe;
    const length = Math.hypot(wx, wz);
    if (length > 1) {
      wx /= length;
      wz /= length;
    }
    const speed = PLAYER.speed * (intent.sprint ? 1.45 : 1);
    const ease = 1 - Math.exp(-(length > 0.01 ? 14 : 18) * dt);
    player.vx += (wx * speed - player.vx) * ease;
    player.vz += (wz * speed - player.vz) * ease;

    if (intent.jump && player.onGround) {
      player.vy = -player.gravity * PLAYER.jump;
      player.onGround = false;
    }
    player.vy += player.gravity * PLAYER.gravity * dt;
    player.vy = Math.max(-MAX_FALL, Math.min(MAX_FALL, player.vy));

    moveX(player.vx * dt);
    moveZ(player.vz * dt);
    const hit = moveY(player.vy * dt);
    player.onGround = hit === player.gravity;
  }

  /** Stand on the ground of column (x, z) — the surface below `belowY`, not the island overhead. */
  function walkTo(x, z, yaw, belowY = 20) {
    const top = world.topBelow(Math.floor(x), Math.floor(z), belowY);
    placeAt(x, top < 0 ? 0 : top + 1 + EPS, z);
    if (yaw !== undefined) player.yaw = yaw;
  }

  /** The first solid block the eye can see within reach, with the empty neighbour to place into. */
  function aim() {
    const dir = look();
    const ox = player.x;
    const oy = eyeY();
    const oz = player.z;
    let x = Math.floor(ox);
    let y = Math.floor(oy);
    let z = Math.floor(oz);
    const stepX = dir.x > 0 ? 1 : dir.x < 0 ? -1 : 0;
    const stepY = dir.y > 0 ? 1 : dir.y < 0 ? -1 : 0;
    const stepZ = dir.z > 0 ? 1 : dir.z < 0 ? -1 : 0;
    const deltaX = stepX === 0 ? Infinity : Math.abs(1 / dir.x);
    const deltaY = stepY === 0 ? Infinity : Math.abs(1 / dir.y);
    const deltaZ = stepZ === 0 ? Infinity : Math.abs(1 / dir.z);
    let maxX = stepX === 0 ? Infinity : ((stepX > 0 ? x + 1 : x) - ox) / dir.x;
    let maxY = stepY === 0 ? Infinity : ((stepY > 0 ? y + 1 : y) - oy) / dir.y;
    let maxZ = stepZ === 0 ? Infinity : ((stepZ > 0 ? z + 1 : z) - oz) / dir.z;
    let nx = 0;
    let ny = 0;
    let nz = 0;
    let travelled = 0;
    for (let guard = 0; guard < 96 && travelled <= PLAYER.reach; guard += 1) {
      if (world.solid(x, y, z)) {
        return { x, y, z, nx, ny, nz, px: x + nx, py: y + ny, pz: z + nz };
      }
      if (maxX <= maxY && maxX <= maxZ) {
        x += stepX;
        travelled = maxX;
        maxX += deltaX;
        nx = -stepX;
        ny = 0;
        nz = 0;
      } else if (maxY <= maxZ) {
        y += stepY;
        travelled = maxY;
        maxY += deltaY;
        nx = 0;
        ny = -stepY;
        nz = 0;
      } else {
        z += stepZ;
        travelled = maxZ;
        maxZ += deltaZ;
        nx = 0;
        ny = 0;
        nz = -stepZ;
      }
    }
    return null;
  }

  /** Whether a block cell would cut into the player's box (no placing one inside yourself). */
  function overlapsCell(x, y, z) {
    return x + 1 > player.x - radius && x < player.x + radius
      && y + 1 > player.y && y < player.y + height
      && z + 1 > player.z - radius && z < player.z + radius;
  }

  return { player, placeAt, walkTo, step, look, eyeY, aim, overlapsCell };
}
