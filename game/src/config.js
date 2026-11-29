// FALLUP's tuning numbers and block catalogue, all in one place. Lengths are blocks,
// times are seconds. One block is one world unit.

/** The fixed simulation step (s). */
export const STEP = 1 / 60;
/** How many blocks the world grid holds: x, y, z. */
export const WORLD = { sx: 48, sy: 72, sz: 48 };
/** The edge of one chunk, in blocks: edits rebuild only the chunks they touch. */
export const CHUNK = 16;
/** The altitude where gravity turns around: above it you fall up. */
export const SKY_LINE = 30;
/** The lower island: a disc of rock whose grass top sits at `surface`. */
export const GROUND = { center: 24, surface: 12, radius: 16.5 };
/** The inverted island: rock hanging above, its walkable side facing down. */
export const INVERTED = { center: 24, underside: 44, radius: 12.5 };
/** How far below the top of the world a fall has to go before it counts. */
export const VOID = { below: -24, above: WORLD.sy + 24 };

export const PLAYER = {
  radius: 0.32,
  height: 1.78,
  eye: 1.62,
  speed: 5.6,
  accel: 42,
  jump: 7.6,
  gravity: 22,
  reach: 5.6,
  fallLimit: 46,
};

export const SHARD_TOTAL = 6;
export const HEARTS = 3;
export const SPAWN = { x: GROUND.center + 0.5, y: GROUND.surface, z: GROUND.center + 0.5 };

/** Block ids. Air is 0; every solid id indexes BLOCKS. */
export const AIR = 0;
export const BLOOM = 1;
export const LOAM = 2;
export const SLATE = 3;
export const SAND = 4;
export const AMETHYST = 5;
export const SUNSHARD = 6;
export const IVY = 7;
export const CORE = 8;
export const BEACON = 9;

/**
 * Each block: its name for the HUD, the atlas tile for each face (top, side, bottom),
 * whether it blocks movement, and whether it is drawn unlit so it glows in the dusk.
 * Tiles are indices into the 4x4 procedural atlas in textures.js.
 */
export const BLOCKS = {
  [BLOOM]: { name: 'Bloomturf', solid: true, tiles: { top: 2, side: 1, bottom: 2 } },
  [LOAM]: { name: 'Loam', solid: true, tiles: { top: 0, side: 0, bottom: 0 } },
  [SLATE]: { name: 'Slate', solid: true, tiles: { top: 3, side: 3, bottom: 3 } },
  [SAND]: { name: 'Dusk Sand', solid: true, tiles: { top: 4, side: 4, bottom: 4 } },
  [AMETHYST]: { name: 'Amethyst', solid: true, tiles: { top: 5, side: 5, bottom: 5 }, glow: false },
  [SUNSHARD]: { name: 'Sunshard', solid: true, tiles: { top: 6, side: 6, bottom: 6 }, glow: true },
  [IVY]: { name: 'Hanging Ivy', solid: true, tiles: { top: 7, side: 7, bottom: 7 } },
  [CORE]: { name: 'Corestone', solid: true, tiles: { top: 8, side: 8, bottom: 8 } },
  [BEACON]: { name: 'Beacon', solid: true, tiles: { top: 10, side: 9, bottom: 9 }, glow: true },
};

/** The blocks the player may place, by number key. The Beacon joins once all shards are found. */
export const HOTBAR = [SLATE, SAND, IVY];

/** Block ids that glow (drawn by the unlit pass). */
export const GLOWING = new Set([SUNSHARD, BEACON]);

/** An offer of this many blocks or fewer is always a legal step up, so the player can climb. */
export const STEP_UP = 0.55;
