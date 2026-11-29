// Every pixel of FALLUP's art is painted here, at load, onto canvases: one 4x4 atlas of
// 16x16 block tiles plus the sky gradient and the starfield. No image files are loaded.
// Each tile is built from a few calm, coherent shapes with only a handful of accent pixels, so a
// wall of blocks reads as turf, stone or sand up close instead of as per-pixel static.
import { createRandom } from './random.js';

export const ATLAS_COLS = 4;
export const ATLAS_TILE = 16;
const ATLAS_SIZE = ATLAS_COLS * ATLAS_TILE;

const TILES = {
  loam: 0,
  bloomSide: 1,
  bloomTop: 2,
  slate: 3,
  sand: 4,
  amethyst: 5,
  sunshard: 6,
  ivy: 7,
  core: 8,
  beaconSide: 9,
  beaconTop: 10,
};

function paintTile(ctx, index, draw) {
  const tx = (index % ATLAS_COLS) * ATLAS_TILE;
  const ty = Math.floor(index / ATLAS_COLS) * ATLAS_TILE;
  const rand = createRandom(9001 + index * 137);
  const put = (x, y, color) => {
    if (x < 0 || y < 0 || x >= ATLAS_TILE || y >= ATLAS_TILE) return;
    ctx.fillStyle = color;
    ctx.fillRect(tx + x, ty + y, 1, 1);
  };
  const fill = (color) => {
    ctx.fillStyle = color;
    ctx.fillRect(tx, ty, ATLAS_TILE, ATLAS_TILE);
  };
  /** Sparse, near-neighbour shades only: enough to break a flat fill, not enough to sparkle. */
  const shade = (palette, chance) => {
    for (let y = 0; y < ATLAS_TILE; y += 1) {
      for (let x = 0; x < ATLAS_TILE; x += 1) {
        if (rand() < chance) put(x, y, palette[Math.floor(rand() * palette.length)]);
      }
    }
  };
  const speck = (color, count) => {
    for (let i = 0; i < count; i += 1) put(Math.floor(rand() * 16), Math.floor(rand() * 16), color);
  };
  const blob = (cx, cy, r, palette) => {
    for (let y = -r; y <= r; y += 1) {
      for (let x = -r; x <= r; x += 1) {
        if (x * x + y * y <= r * r + 0.6) put(cx + x, cy + y, palette[Math.floor(rand() * palette.length)]);
      }
    }
  };
  const line = (x0, y0, x1, y1, color) => {
    let x = x0;
    let y = y0;
    const dx = Math.abs(x1 - x0);
    const dy = -Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1;
    const sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    for (let guard = 0; guard < 64; guard += 1) {
      put(x, y, color);
      if (x === x1 && y === y1) return;
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; x += sx; }
      if (e2 <= dx) { err += dx; y += sy; }
    }
  };
  /** A short blade or tuft: a lit tip with a shadow under it. */
  const tuft = (x, y, lit, dark) => {
    put(x, y, lit);
    put(x, y + 1, dark);
  };
  draw({ put, fill, shade, speck, blob, line, tuft, rand });
}

/** Paint the 4x4 block atlas and wrap it in a nearest-filtered THREE texture. */
export function createBlockAtlas(THREE) {
  const canvas = document.createElement('canvas');
  canvas.width = ATLAS_SIZE;
  canvas.height = ATLAS_SIZE;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;

  paintTile(ctx, TILES.loam, ({ fill, shade, blob, put, rand }) => {
    fill('#46322f');
    shade(['#4b3733', '#412e2c', '#4f3a34'], 0.16);
    blob(4, 5, 2, ['#503b35', '#4a3531']);
    blob(11, 11, 2, ['#3d2b2a', '#443030']);
    blob(12, 3, 1, ['#533d36']);
    for (let i = 0; i < 6; i += 1) {
      const x = 1 + Math.floor(rand() * 13);
      const y = 1 + Math.floor(rand() * 13);
      put(x, y, '#6d5445');
      put(x + 1, y, '#5b4439');
    }
  });

  paintTile(ctx, TILES.bloomTop, ({ fill, shade, blob, tuft, put, rand }) => {
    fill('#44714f');
    shade(['#487654', '#3f6b4a', '#4b7b58'], 0.18);
    blob(4, 5, 3, ['#4d8259', '#4a7e55']);
    blob(12, 11, 3, ['#3b6646', '#3f6b4a']);
    blob(12, 3, 2, ['#528a5e', '#4c8258']);
    for (let i = 0; i < 9; i += 1) {
      tuft(Math.floor(rand() * 16), Math.floor(rand() * 15), '#5d9967', '#39633f');
    }
    // One darker clump and one pale blade keep the turf from being a flat green without
    // turning every tile into confetti.
    for (let i = 0; i < 4; i += 1) put(3 + i, 12, '#39633f');
    put(12, 8, '#6aa873');
    put(13, 8, '#578c60');
  });

  paintTile(ctx, TILES.bloomSide, ({ fill, shade, put, speck, rand }) => {
    fill('#46322f');
    shade(['#4b3733', '#412e2c', '#4f3a34'], 0.14);
    speck('#6d5445', 4);
    // A ragged moss cap, one column at a time: a lit lip on top and a shadow at its hem.
    for (let x = 0; x < 16; x += 1) {
      const depth = 4 + Math.floor(rand() * 2) + (rand() < 0.3 ? 1 : 0);
      const base = ['#44714f', '#487654', '#3f6b4a'][Math.floor(rand() * 3)];
      for (let y = 0; y < depth; y += 1) put(x, y, base);
      put(x, 0, '#548a60');
      put(x, depth - 1, '#38613f');
      if (rand() < 0.3) put(x, depth, '#3c6747');
    }
    for (let i = 0; i < 3; i += 1) put(Math.floor(rand() * 16), 15, '#6d5445');
  });

  paintTile(ctx, TILES.slate, ({ fill, shade, put, line, speck, rand }) => {
    fill('#565c73');
    shade(['#5b617a', '#515768', '#5f657d'], 0.18);
    // Bedding planes, broken at random, make stone read as layered rather than speckled.
    for (const base of [3, 8, 13]) {
      for (let x = 0; x < 16; x += 1) {
        if (rand() < 0.22) continue;
        put(x, base + (rand() < 0.25 ? 1 : 0), '#484e61');
      }
      for (let x = 0; x < 16; x += 1) {
        if (rand() < 0.55) put(x, base - 1, '#636981');
      }
    }
    for (let i = 0; i < 3; i += 1) {
      const x = 2 + Math.floor(rand() * 12);
      const y = 1 + Math.floor(rand() * 10);
      line(x, y, x + (rand() < 0.5 ? 1 : 0), y + 2, '#41465a');
    }
    speck('#6d7390', 4);
  });

  paintTile(ctx, TILES.sand, ({ fill, shade, put, speck, rand }) => {
    fill('#bd9f8e');
    shade(['#c2a493', '#b8998a', '#c6a998'], 0.12);
    // Wind ripples: shallow, broken crests only a shade apart, so the dune reads as sand and
    // not as planks.
    for (const base of [4, 10]) {
      for (let x = 0; x < 16; x += 1) {
        if (rand() < 0.25) continue;
        const y = base + (Math.sin((x / 16) * Math.PI * 2 + base) > 0.15 ? 1 : 0);
        put(x, y, '#cfb19f');
        if (rand() < 0.55) put(x, y + 1, '#ab8b7e');
      }
    }
    speck('#d6baa7', 4);
    speck('#a08278', 3);
  });

  paintTile(ctx, TILES.amethyst, ({ fill, shade, put, speck, rand }) => {
    fill('#483a60');
    shade(['#4d3e67', '#433556', '#52406c'], 0.14);
    // Thin blades, not jelly: a lit edge, a cold shadow, and one pale point.
    for (let i = 0; i < 3; i += 1) {
      const cx = 3 + Math.floor(rand() * 10);
      const cy = 7 + Math.floor(rand() * 6);
      const h = 3 + Math.floor(rand() * 3);
      for (let dy = 0; dy < h; dy += 1) {
        put(cx, cy - dy, dy > h - 2 ? '#c9aef5' : '#8f6bcf');
        if (dy < h - 1) put(cx - 1, cy - dy, '#6a4d9e');
      }
      put(cx, cy - h, '#e7d7ff');
    }
    speck('#bfa1f0', 2);
  });

  paintTile(ctx, TILES.sunshard, ({ fill, shade, put, line, speck, rand }) => {
    fill('#4a2f26');
    shade(['#503429', '#452b23', '#56392c'], 0.16);
    // Amber spires growing out of the bronze rock: narrow, lit on the left, dim on the right, with
    // a pale tip — the only warm light down in the deep.
    for (let i = 0; i < 3; i += 1) {
      const cx = 3 + Math.floor(rand() * 9);
      const cy = 8 + Math.floor(rand() * 6);
      const h = 4 + Math.floor(rand() * 3);
      for (let dy = 0; dy < h; dy += 1) {
        const tip = dy > h - 3;
        put(cx, cy - dy, tip ? '#ffe6a3' : '#ffbf4f');
        put(cx + 1, cy - dy, tip ? '#f4b845' : '#c9872a');
      }
      put(cx, cy - h, '#fffbe4');
      put(cx + 1, cy - h + 1, '#ffeeb0');
    }
    line(1, 14, 4, 11, '#33201b');
    line(14, 3, 11, 6, '#33201b');
    speck('#ffd98a', 3);
  });

  paintTile(ctx, TILES.ivy, ({ fill, shade, blob, put, line, speck, rand }) => {
    fill('#2c494d');
    shade(['#304e52', '#284448', '#345456'], 0.18);
    blob(4, 3, 3, ['#3f6f60', '#447464']);
    blob(12, 6, 2, ['#42745f', '#3a6a59']);
    blob(7, 12, 3, ['#3b6a5a', '#366253']);
    // Dangling strands with pale tips.
    for (let i = 0; i < 5; i += 1) {
      const x = 1 + Math.floor(rand() * 14);
      const y = Math.floor(rand() * 8);
      const len = 3 + Math.floor(rand() * 5);
      line(x, y, x + (rand() < 0.4 ? 1 : 0), Math.min(15, y + len), '#1e353a');
      put(x, Math.min(15, y + len), '#9ed7b6');
    }
    speck('#a67ad6', 2);
    speck('#7fb89e', 3);
  });

  paintTile(ctx, TILES.core, ({ fill, shade, put, speck, rand }) => {
    fill('#242030');
    shade(['#292437', '#1f1a2b', '#2d2740'], 0.2);
    // Thin violet veins through near-black basalt: the dark heart of the islands.
    for (let i = 0; i < 3; i += 1) {
      let x = Math.floor(rand() * 12) + 1;
      let y = 1 + Math.floor(rand() * 6);
      for (let k = 0; k < 5; k += 1) {
        put(x, y, k === 2 ? '#8f74c4' : '#584484');
        x += rand() < 0.5 ? 1 : 0;
        y += 1;
      }
    }
    speck('#6b5895', 2);
  });

  paintTile(ctx, TILES.beaconSide, ({ fill, put, rand }) => {
    fill('#152630');
    for (let x = 0; x < 16; x += 1) {
      for (let y = 0; y < 16; y += 1) {
        if ((x + y) % 8 === 0) put(x, y, '#1a2f3a');
      }
    }
    // Metal frame around a tall cyan core.
    for (let x = 0; x < 16; x += 1) {
      put(x, 0, '#2b4450');
      put(x, 15, '#2b4450');
      if (x % 5 === 0) for (let y = 0; y < 16; y += 1) put(x, y, '#243a44');
    }
    for (let y = 2; y < 14; y += 1) {
      put(6, y, '#4fe3d8');
      put(7, y, '#b9fff5');
      put(8, y, y % 4 === 0 ? '#f2fffd' : '#8dfced');
      put(9, y, '#45cec4');
    }
    for (let y = 3; y < 13; y += 3) put(7 + (rand() < 0.5 ? 0 : 1), y, '#ffffff');
  });

  paintTile(ctx, TILES.beaconTop, ({ put, rand }) => {
    for (let y = 0; y < 16; y += 1) {
      for (let x = 0; x < 16; x += 1) {
        const d = Math.hypot(x - 7.5, y - 7.5);
        const color = d < 2.4 ? '#fff6d5' : d < 4.6 ? '#a8f7e8' : d < 6.6 ? '#3fb6ab' : d < 7.6 ? '#1d4a52' : '#15323c';
        put(x, y, rand() < 0.08 ? '#ffffff' : color);
      }
    }
  });

  const texture = new THREE.CanvasTexture(canvas);
  texture.magFilter = THREE.NearestFilter;
  // Mipmapped nearest keeps pixels crisp close up and calm far away; without it a field of
  // blocks shimmers like television static.
  texture.minFilter = THREE.NearestMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

/** The UV rectangle of one atlas tile, in texture space (v up), inset half a texel inside the tile. */
export function tileUV(tile) {
  const col = tile % ATLAS_COLS;
  const row = Math.floor(tile / ATLAS_COLS);
  const pad = 0.5 / ATLAS_SIZE;
  const u0 = col / ATLAS_COLS + pad;
  const u1 = (col + 1) / ATLAS_COLS - pad;
  const vTop = 1 - row / ATLAS_COLS;
  const vBottom = 1 - (row + 1) / ATLAS_COLS;
  return { u0, u1, v0: vBottom + pad, v1: vTop - pad };
}

/** The dusk sky as a vertical gradient texture, painted once: violet night above, rose horizon, teal below. */
export function createSkyTexture(THREE) {
  const canvas = document.createElement('canvas');
  canvas.width = 8;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createLinearGradient(0, 0, 0, 512);
  gradient.addColorStop(0, '#150d2c');
  gradient.addColorStop(0.2, '#251545');
  gradient.addColorStop(0.4, '#3f2360');
  gradient.addColorStop(0.55, '#6b3475');
  gradient.addColorStop(0.65, '#a8527f');
  gradient.addColorStop(0.72, '#d07d88');
  gradient.addColorStop(0.8, '#5fa79f');
  gradient.addColorStop(0.9, '#266b74');
  gradient.addColorStop(1, '#0d2e3a');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 8, 512);
  // A soft band of horizon glow where the two islands sit.
  const glow = ctx.createRadialGradient(4, 300, 0, 4, 300, 210);
  glow.addColorStop(0, 'rgba(255, 196, 150, 0.22)');
  glow.addColorStop(0.5, 'rgba(220, 130, 150, 0.08)');
  glow.addColorStop(1, 'rgba(120, 90, 160, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 8, 512);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** A few dozen faint stars on a transparent canvas, used as a point sprite. */
export function createStarTexture(THREE) {
  const canvas = document.createElement('canvas');
  canvas.width = 32;
  canvas.height = 32;
  const ctx = canvas.getContext('2d');
  const glow = ctx.createRadialGradient(16, 16, 0, 16, 16, 15);
  glow.addColorStop(0, 'rgba(255,255,255,1)');
  glow.addColorStop(0.35, 'rgba(220,235,255,0.75)');
  glow.addColorStop(1, 'rgba(160,190,255,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 32, 32);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
