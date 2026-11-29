// Turns one chunk of the block grid into two meshes: the lit blocks and the unlit, glowing ones.
// A face is only written when the block beside it is empty, so the world is drawn as its surface,
// not as millions of hidden cubes. Each face takes its tile from the block's top/side/bottom art,
// and each vertex is darkened by the solid neighbours beside it (ambient occlusion), which is what
// gives corners, steps and the island rims their shadowed depth.
import { AIR, BLOCKS, CHUNK, GLOWING } from './config.js';
import { tileUV } from './textures.js';

/** The six cube faces: outward normal, four corners in counter-clockwise order, and which tile they use. */
const FACES = [
  { nx: 1, ny: 0, nz: 0, kind: 'side', corners: [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]] },
  { nx: -1, ny: 0, nz: 0, kind: 'side', corners: [[0, 0, 1], [0, 1, 1], [0, 1, 0], [0, 0, 0]] },
  { nx: 0, ny: 1, nz: 0, kind: 'top', corners: [[0, 1, 0], [0, 1, 1], [1, 1, 1], [1, 1, 0]] },
  { nx: 0, ny: -1, nz: 0, kind: 'bottom', corners: [[0, 0, 1], [0, 0, 0], [1, 0, 0], [1, 0, 1]] },
  { nx: 0, ny: 0, nz: 1, kind: 'side', corners: [[1, 0, 1], [1, 1, 1], [0, 1, 1], [0, 0, 1]] },
  { nx: 0, ny: 0, nz: -1, kind: 'side', corners: [[0, 0, 0], [0, 1, 0], [1, 1, 0], [1, 0, 0]] },
];

const CORNER_UV = [[0, 0], [0, 1], [1, 1], [1, 0]];
const AO_LIGHT = [0.5, 0.68, 0.85, 1];

function empty() {
  return { position: [], normal: [], uv: [], color: [], index: [] };
}

function toGeometry(THREE, mesh) {
  if (mesh.index.length === 0) return null;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(mesh.position, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(mesh.normal, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(mesh.uv, 2));
  if (mesh.color.length > 0) geometry.setAttribute('color', new THREE.Float32BufferAttribute(mesh.color, 3));
  geometry.setIndex(mesh.index);
  geometry.computeBoundingSphere();
  return geometry;
}

/**
 * How bright a face's corner is, from the three solid blocks that could crowd it: the two beside
 * the corner and the one on the diagonal. Two touching neighbours close it off completely.
 */
function cornerLight(world, x, y, z, face, corner) {
  const normal = [face.nx, face.ny, face.nz];
  const axes = [0, 1, 2].filter((axis) => normal[axis] === 0);
  const a = axes[0];
  const b = axes[1];
  const da = corner[a] === 0 ? -1 : 1;
  const db = corner[b] === 0 ? -1 : 1;
  const base = [x + face.nx, y + face.ny, z + face.nz];
  const at = (offsetA, offsetB) => {
    const p = [...base];
    p[a] += offsetA;
    p[b] += offsetB;
    return world.solid(p[0], p[1], p[2]) ? 1 : 0;
  };
  const s1 = at(da, 0);
  const s2 = at(0, db);
  const sc = at(da, db);
  const level = s1 && s2 ? 0 : 3 - (s1 + s2 + sc);
  return AO_LIGHT[level];
}

/**
 * Build the geometry for the chunk holding block (cx, cy, cz), as `{ lit, glow }`; either may be
 * null when the chunk is empty of that kind.
 */
export function buildChunkGeometry(world, cx, cy, cz, THREE) {
  const lit = empty();
  const glow = empty();
  const x0 = cx * CHUNK;
  const y0 = cy * CHUNK;
  const z0 = cz * CHUNK;
  const x1 = Math.min(world.size.sx, x0 + CHUNK);
  const y1 = Math.min(world.size.sy, y0 + CHUNK);
  const z1 = Math.min(world.size.sz, z0 + CHUNK);

  for (let y = y0; y < y1; y += 1) {
    for (let z = z0; z < z1; z += 1) {
      for (let x = x0; x < x1; x += 1) {
        const id = world.get(x, y, z);
        if (id === AIR) continue;
        const block = BLOCKS[id];
        const glowing = GLOWING.has(id);
        const target = glowing ? glow : lit;
        for (const face of FACES) {
          if (world.solid(x + face.nx, y + face.ny, z + face.nz)) continue;
          const tile = tileUV(block.tiles[face.kind]);
          const base = target.position.length / 3;
          for (let i = 0; i < 4; i += 1) {
            const corner = face.corners[i];
            target.position.push(x + corner[0], y + corner[1], z + corner[2]);
            target.normal.push(face.nx, face.ny, face.nz);
            const cuv = CORNER_UV[i];
            target.uv.push(cuv[0] === 0 ? tile.u0 : tile.u1, cuv[1] === 0 ? tile.v0 : tile.v1);
            // Glowing blocks stay flat-bright; only the lit world takes the occlusion.
            const light = glowing ? 1 : cornerLight(world, x, y, z, face, corner);
            target.color.push(light, light, light);
          }
          target.index.push(base, base + 1, base + 2, base, base + 2, base + 3);
        }
      }
    }
  }
  return { lit: toGeometry(THREE, lit), glow: toGeometry(THREE, glow) };
}
