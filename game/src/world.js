// The voxel grid: block ids in a WORLD-sized box, grown from a seed into FALLUP's two islands —
// a turf-topped disc of rock below and the inverted island hanging above it, walkable on its
// underside — plus the six buried shards, dig and place, and the chunks that changed, so the
// renderer knows which meshes to rebuild.
import {
  AIR, AMETHYST, BLOOM, BLOCKS, CHUNK, CORE, GROUND, INVERTED, IVY, LOAM, SAND,
  SHARD_TOTAL, SKY_LINE, SLATE, SUNSHARD, WORLD,
} from './config.js';

export function createWorld(random) {
  const { sx, sy, sz } = WORLD;
  const cells = new Uint8Array(sx * sy * sz);
  const state = { shards: [] };
  const dirty = new Set();
  const chunksX = Math.ceil(sx / CHUNK);
  const chunksY = Math.ceil(sy / CHUNK);
  const chunksZ = Math.ceil(sz / CHUNK);

  const index = (x, y, z) => (y * sz + z) * sx + x;
  const inside = (x, y, z) => x >= 0 && y >= 0 && z >= 0 && x < sx && y < sy && z < sz;

  function get(x, y, z) {
    return inside(x, y, z) ? cells[index(x, y, z)] : AIR;
  }

  function solid(x, y, z) {
    const id = get(x, y, z);
    return id !== AIR && BLOCKS[id].solid;
  }

  // ---- chunks: an edit marks its chunk and any neighbour it sits on the edge of ----

  function mark(cx, cy, cz) {
    if (cx >= 0 && cy >= 0 && cz >= 0 && cx < chunksX && cy < chunksY && cz < chunksZ) {
      dirty.add(`${cx},${cy},${cz}`);
    }
  }

  function touch(x, y, z) {
    const cx = Math.floor(x / CHUNK);
    const cy = Math.floor(y / CHUNK);
    const cz = Math.floor(z / CHUNK);
    mark(cx, cy, cz);
    const lx = x % CHUNK;
    const ly = y % CHUNK;
    const lz = z % CHUNK;
    if (lx === 0) mark(cx - 1, cy, cz);
    if (lx === CHUNK - 1) mark(cx + 1, cy, cz);
    if (ly === 0) mark(cx, cy - 1, cz);
    if (ly === CHUNK - 1) mark(cx, cy + 1, cz);
    if (lz === 0) mark(cx, cy, cz - 1);
    if (lz === CHUNK - 1) mark(cx, cy, cz + 1);
  }

  function set(x, y, z, id) {
    if (!inside(x, y, z)) return;
    cells[index(x, y, z)] = id;
    touch(x, y, z);
  }

  /** The topmost solid block of column (x, z), or -1 when the column is empty. */
  function topAt(x, z) {
    return topBelow(x, z, sy - 1);
  }

  /** The highest solid block of column (x, z) at or below `fromY`, or -1. */
  function topBelow(x, z, fromY) {
    for (let y = Math.min(sy - 1, Math.floor(fromY)); y >= 0; y -= 1) if (solid(x, y, z)) return y;
    return -1;
  }

  /** The first solid block at or above `fromY`, or -1. */
  function firstSolid(x, z, fromY) {
    for (let y = Math.max(0, fromY); y < sy; y += 1) if (solid(x, y, z)) return y;
    return -1;
  }

  // ---- generation ----

  function growLowerIsland() {
    const { center, radius, surface } = GROUND;
    for (let z = 0; z < sz; z += 1) {
      for (let x = 0; x < sx; x += 1) {
        const d = Math.hypot(x + 0.5 - center, z + 0.5 - center);
        if (d > radius) continue;
        const edge = 1 - d / radius;
        const roll = (Math.sin(x * 0.41 + z * 0.29) + Math.cos(z * 0.53 - x * 0.17)) * 0.5;
        const top = Math.round(surface - 1 + roll * 1.15 * edge);
        const depth = 2 + Math.round(9 * Math.pow(edge, 0.7));
        for (let y = Math.max(0, top - depth + 1); y <= top; y += 1) {
          const into = top - y;
          let id = into === 0 ? BLOOM : into <= 2 ? LOAM : SLATE;
          if (into >= depth - 2 && edge > 0.62) id = CORE;
          if (into === 0 && edge < 0.3 && random() < 0.06) id = SAND;
          set(x, y, z, id);
        }
      }
    }
    // Amethyst pockets and sand flats break up the turf, and a low slate shelf gives the rim shape.
    for (let i = 0; i < 22; i += 1) {
      const angle = random() * Math.PI * 2;
      const r = random() * radius * 0.85;
      const x = Math.round(center + Math.cos(angle) * r);
      const z = Math.round(center + Math.sin(angle) * r);
      const top = topAt(x, z);
      if (top < 0) continue;
      const geode = random() < 0.6;
      for (let dy = 0; dy < (geode ? 3 : 1); dy += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          for (let dz = -1; dz <= 1; dz += 1) {
            const y = top - 3 - dy;
            if (random() < (geode ? 0.45 : 0.7) && get(x + dx, y, z + dz) === SLATE) {
              set(x + dx, y, z + dz, geode ? AMETHYST : SAND);
            }
          }
        }
      }
    }
  }

  function growInvertedIsland() {
    const { center, underside, radius } = INVERTED;
    for (let z = 0; z < sz; z += 1) {
      for (let x = 0; x < sx; x += 1) {
        const d = Math.hypot(x + 0.5 - center, z + 0.5 - center);
        if (d > radius) continue;
        const edge = 1 - d / radius;
        const roll = (Math.sin(x * 0.37 - z * 0.43) + Math.cos(z * 0.31 + x * 0.23)) * 0.5;
        const bottom = Math.round(underside + roll * 1.3 * edge);
        const depth = 2 + Math.round(9 * Math.pow(edge, 0.8));
        for (let y = bottom; y < Math.min(sy, bottom + depth); y += 1) {
          const into = y - bottom;
          let id = into === 0 ? BLOOM : into <= 2 ? LOAM : SLATE;
          if (into >= depth - 2 && edge > 0.62) id = CORE;
          set(x, y, z, id);
        }
        // Ivy dangling from the rim, the island's own little garden.
        if (edge > 0.04 && edge < 0.42 && random() < 0.16) {
          const length = 1 + Math.floor(random() * 3);
          for (let k = 1; k <= length; k += 1) {
            if (bottom - k >= 0 && get(x, bottom - k, z) === AIR) set(x, bottom - k, z, IVY);
          }
        }
      }
    }
  }

  /** Bury the six shards: three in the lower rock, three in the underside of the inverted island. */
  function hideShards() {
    state.shards.length = 0;
    const half = Math.ceil(SHARD_TOTAL / 2);
    for (let i = 0; i < SHARD_TOTAL; i += 1) {
      const upper = i >= half;
      const island = upper ? INVERTED : GROUND;
      for (let attempt = 0; attempt < 80; attempt += 1) {
        const angle = random() * Math.PI * 2;
        const r = island.radius * (0.12 + random() * 0.62);
        const x = Math.round(island.center + Math.cos(angle) * r);
        const z = Math.round(island.center + Math.sin(angle) * r);
        if (x < 1 || z < 1 || x >= sx - 1 || z >= sz - 1) continue;
        if (upper) {
          const bottom = firstSolid(x, z, INVERTED.underside - 3);
          if (bottom < 0 || get(x, bottom, z) !== BLOOM) continue;
          const y = bottom + Math.floor(random() * 2);
          if (get(x, y, z) === AIR) continue;
          set(x, y, z, SUNSHARD);
          state.shards.push({ x, y, z, upper: true });
          break;
        }
        const top = topBelow(x, z, SKY_LINE - 8);
        if (top < 0) continue;
        const y = top - 4 - Math.floor(random() * 4);
        if (y < 2 || get(x, y, z) !== SLATE) continue;
        set(x, y, z, SUNSHARD);
        state.shards.push({ x, y, z, upper: false });
        break;
      }
    }
  }

  /**
   * Cut a stair from the surface down to each buried lower shard, so mining one out is a walk back
   * up, not a pit to be stuck in. The steps run inward from the shard's column, one block down and
   * one block toward the middle per step, each with three blocks of headroom.
   */
  function carveSeams() {
    const { center } = GROUND;
    for (const shard of state.shards) {
      if (shard.upper) continue;
      const { x, y, z } = shard;
      const top = topBelow(x, z, SKY_LINE - 8);
      if (top <= y) continue;
      const steps = Math.min(8, top - y);
      const towardX = center - x;
      const towardZ = center - z;
      const dx = Math.abs(towardX) > Math.abs(towardZ) ? Math.sign(towardX) : 0;
      const dz = dx === 0 ? Math.sign(towardZ) : 0;
      let open = dx !== 0 || dz !== 0;
      for (let i = 0; i < steps && open; i += 1) {
        const floor = top - i;
        const cx = x + dx * (steps - i);
        const cz = z + dz * (steps - i);
        if (!solid(cx, floor, cz)) open = false;
        for (let up = 1; up <= 3; up += 1) if (get(cx, floor + up, cz) === SUNSHARD) open = false;
      }
      if (!open) continue;
      for (let i = 0; i < steps; i += 1) {
        const floor = top - i;
        const cx = x + dx * (steps - i);
        const cz = z + dz * (steps - i);
        for (let up = 1; up <= 3; up += 1) set(cx, floor + up, cz, AIR);
      }
      for (let up = 1; up <= 3; up += 1) set(x, y + up, z, AIR);
    }
  }

  function generate() {
    cells.fill(AIR);
    growLowerIsland();
    growInvertedIsland();
    hideShards();
    carveSeams();
    for (let cy = 0; cy < chunksY; cy += 1) {
      for (let cx = 0; cx < chunksX; cx += 1) {
        for (let cz = 0; cz < chunksZ; cz += 1) mark(cx, cy, cz);
      }
    }
  }

  // ---- play ----

  /** Dig the block at (x, y, z); returns its id, or AIR when there was nothing to dig. */
  function dig(x, y, z) {
    const id = get(x, y, z);
    if (id === AIR) return AIR;
    set(x, y, z, AIR);
    const at = state.shards.findIndex((shard) => shard.x === x && shard.y === y && shard.z === z);
    if (at >= 0) state.shards.splice(at, 1);
    return id;
  }

  /** Place `id` in an empty cell; false when the cell is taken or outside the world. */
  function place(x, y, z, id) {
    if (!inside(x, y, z) || get(x, y, z) !== AIR) return false;
    set(x, y, z, id);
    return true;
  }

  /** The chunk keys edited since the last call, so the renderer can rebuild just those. */
  function takeDirty() {
    const keys = [...dirty];
    dirty.clear();
    return keys;
  }

  generate();
  return { state, get, set, solid, dig, place, generate, topAt, topBelow, firstSolid, takeDirty, size: WORLD, chunks: { x: chunksX, y: chunksY, z: chunksZ } };
}
