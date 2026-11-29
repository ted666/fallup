// The 3D picture: a WebGL scene holding one mesh per chunk of the block grid, a dusk sky dome with
// stars and a moon, the camera on the player's eye (rolled over when gravity is up), and the
// outline of the block being aimed at. A staged screenshot may pull the camera back and show the
// traveler as a small blocky figure, which is the only time the game draws the player.
import { GROUND, SKY_LINE } from './config.js';
import { MODE_PLAY, MODE_TITLE } from './game.js';
import { buildChunkGeometry } from './mesher.js';
import { createBlockAtlas, createSkyTexture, createStarTexture } from './textures.js';

const CHUNK_MATERIALS = ['lit', 'glow'];

export function createRenderer(canvas, world) {
  const THREE = window.THREE;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  if (THREE.SRGBColorSpace !== undefined) {
    renderer.outputColorSpace = THREE.SRGBColorSpace;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x4a3a6b, 46, 150);
  const camera = new THREE.PerspectiveCamera(78, 1, 0.06, 600);

  // ---- sky ----
  const sky = createSkyTexture(THREE);
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(280, 32, 20),
    new THREE.MeshBasicMaterial({ map: sky, side: THREE.BackSide, depthWrite: false, fog: false }),
  );
  dome.renderOrder = -1;
  scene.add(dome);

  const stars = (() => {
    const count = 480;
    const positions = new Float32Array(count * 3);
    let seed = 1234567;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    for (let i = 0; i < count; i += 1) {
      const theta = rand() * Math.PI * 2;
      const phi = Math.acos(rand() * 2 - 1);
      const r = 250;
      positions[i * 3] = Math.sin(phi) * Math.cos(theta) * r;
      positions[i * 3 + 1] = Math.cos(phi) * r;
      positions[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * r;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    const points = new THREE.Points(geometry, new THREE.PointsMaterial({
      map: createStarTexture(THREE),
      size: 2.4,
      sizeAttenuation: false,
      transparent: true,
      depthWrite: false,
      fog: false,
    }));
    scene.add(points);
    return points;
  })();

  const moon = new THREE.Mesh(
    new THREE.SphereGeometry(9, 20, 14),
    new THREE.MeshBasicMaterial({ color: 0xfff2d2, fog: false }),
  );
  moon.position.set(-150, 130, -190);
  scene.add(moon);

  // The sky line: the altitude where gravity turns over. A ring of motes and a barely-there
  // membrane mark the crossing, so a player climbing toward it can see where up becomes down.
  const skyline = (() => {
    const star = createStarTexture(THREE);
    const count = 340;
    const positions = new Float32Array(count * 3);
    let seed = 424242;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    for (let i = 0; i < count; i += 1) {
      const theta = (i / count) * Math.PI * 2 + rand() * 0.01;
      const radius = 24 + (rand() - 0.5) * 0.7;
      positions[i * 3] = GROUND.center + Math.cos(theta) * radius;
      positions[i * 3 + 1] = SKY_LINE + (rand() - 0.5) * 0.35;
      positions[i * 3 + 2] = GROUND.center + Math.sin(theta) * radius;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    const points = new THREE.Points(geometry, new THREE.PointsMaterial({
      map: star,
      color: 0x8ff7e6,
      size: 2.6,
      sizeAttenuation: false,
      transparent: true,
      opacity: 0.8,
      depthWrite: false,
      fog: false,
    }));
    scene.add(points);
    return points;
  })();

  // The dusk light: a low warm sun, a cool sky fill and a faint teal glow from the sky beneath,
  // which is what lights the underside of the inverted island.
  const sun = new THREE.DirectionalLight(0xffd9b2, 1.45);
  sun.position.set(38, 62, 12);
  scene.add(sun);
  scene.add(new THREE.HemisphereLight(0x9db8ff, 0x4a3a5c, 1.05));
  scene.add(new THREE.AmbientLight(0x8f7ba8, 0.5));
  const underglow = new THREE.DirectionalLight(0x5fd8c8, 0.55);
  underglow.position.set(-24, -40, 30);
  scene.add(underglow);

  // ---- blocks ----
  const atlas = createBlockAtlas(THREE);
  const materials = {
    lit: new THREE.MeshLambertMaterial({ map: atlas, vertexColors: true }),
    glow: new THREE.MeshBasicMaterial({ map: atlas }),
  };
  const chunks = new Map();

  function dropChunk(key) {
    const entry = chunks.get(key);
    if (!entry) return;
    for (const kind of CHUNK_MATERIALS) {
      const mesh = entry[kind];
      if (!mesh) continue;
      scene.remove(mesh);
      mesh.geometry.dispose();
    }
    chunks.delete(key);
  }

  function syncChunks() {
    for (const key of world.takeDirty()) {
      const [cx, cy, cz] = key.split(',').map(Number);
      dropChunk(key);
      const geometry = buildChunkGeometry(world, cx, cy, cz, THREE);
      const entry = { lit: null, glow: null };
      for (const kind of CHUNK_MATERIALS) {
        if (!geometry[kind]) continue;
        const mesh = new THREE.Mesh(geometry[kind], materials[kind]);
        mesh.matrixAutoUpdate = false;
        scene.add(mesh);
        entry[kind] = mesh;
      }
      if (entry.lit || entry.glow) chunks.set(key, entry);
    }
  }

  // ---- the lit Beacon: a cyan light and a soft flare at the block that wins the run ----
  const beaconLight = new THREE.PointLight(0x7ef0dc, 0, 16, 2);
  scene.add(beaconLight);
  const beaconFlare = new THREE.Sprite(new THREE.SpriteMaterial({
    map: createStarTexture(THREE),
    color: 0x9dfbed,
    transparent: true,
    opacity: 0.65,
    depthWrite: false,
    fog: false,
    blending: THREE.AdditiveBlending,
  }));
  beaconFlare.scale.set(2.8, 2.8, 1);
  beaconFlare.visible = false;
  scene.add(beaconFlare);

  // ---- the traveler: only drawn for a staged cover shot, where the camera is pulled back ----
  const traveler = (() => {
    const group = new THREE.Group();
    const skin = new THREE.MeshLambertMaterial({ color: 0xd7a07a });
    const coat = new THREE.MeshLambertMaterial({ color: 0x54688f });
    const gold = new THREE.MeshLambertMaterial({ color: 0xe6b458 });
    const pack = new THREE.MeshLambertMaterial({ color: 0x6b4544 });
    const box = (w, h, d, material, x, y, z) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
      mesh.position.set(x, y, z);
      group.add(mesh);
    };
    box(0.21, 0.72, 0.24, coat, -0.13, 0.36, 0);
    box(0.21, 0.72, 0.24, coat, 0.13, 0.36, 0);
    box(0.5, 0.6, 0.28, coat, 0, 1.03, 0);
    box(0.54, 0.09, 0.3, gold, 0, 0.75, 0);
    box(0.3, 0.16, 0.3, pack, 0, 1.29, 0.06);
    box(0.38, 0.36, 0.18, pack, 0, 1.05, 0.22);
    box(0.15, 0.58, 0.18, coat, -0.33, 1.05, 0);
    box(0.15, 0.58, 0.18, coat, 0.33, 1.05, 0);
    box(0.36, 0.34, 0.34, skin, 0, 1.55, 0);
    box(0.4, 0.12, 0.38, gold, 0, 1.71, 0);
    group.visible = false;
    scene.add(group);
    return group;
  })();

  // ---- the aimed block ----
  const highlight = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.BoxGeometry(1.006, 1.006, 1.006)),
    new THREE.LineBasicMaterial({ color: 0xfff1c0, transparent: true, opacity: 0.85, fog: false }),
  );
  highlight.visible = false;
  scene.add(highlight);

  let lastWidth = 0;
  let lastHeight = 0;

  function resize() {
    const width = window.innerWidth;
    const height = window.innerHeight;
    if (width === lastWidth && height === lastHeight) return;
    lastWidth = width;
    lastHeight = height;
    renderer.setSize(width, height, false);
    camera.aspect = width / Math.max(1, height);
    camera.updateProjectionMatrix();
  }

  function updateCamera(game) {
    if (game.view) {
      camera.position.set(game.view.eye[0], game.view.eye[1], game.view.eye[2]);
      camera.up.set(0, 1, 0);
      camera.lookAt(game.view.look[0], game.view.look[1], game.view.look[2]);
      camera.fov = game.view.fov ?? 78;
      camera.updateProjectionMatrix();
      return;
    }
    if (camera.fov !== 78) {
      camera.fov = 78;
      camera.updateProjectionMatrix();
    }
    if (game.run.mode === MODE_TITLE) {
      const t = game.clock.time;
      const angle = t * 0.07 + 2.35;
      const radius = 44;
      camera.position.set(
        GROUND.center + Math.cos(angle) * radius,
        27 + Math.sin(t * 0.21) * 2.5,
        GROUND.center + Math.sin(angle) * radius,
      );
      camera.up.set(0, 1, 0);
      camera.lookAt(GROUND.center, SKY_LINE - 2, GROUND.center);
      return;
    }
    const player = game.player;
    camera.position.set(player.x, game.actor.eyeY(), player.z);
    camera.rotation.set(player.pitch * -player.gravity, player.yaw, player.gravity > 0 ? Math.PI : 0, 'YXZ');
    // A spent heart shakes the view for a moment, so the fall lands in the body as well as the HUD.
    if (game.run.hurt > 0) {
      const t = game.clock.time;
      const amount = game.run.hurt * 0.12;
      camera.position.x += Math.sin(t * 73) * amount;
      camera.position.y += Math.sin(t * 101 + 1.3) * amount;
    }
  }

  function draw(game) {
    syncChunks();
    resize();
    updateCamera(game);
    const player = game.player;
    traveler.visible = Boolean(game.view);
    if (traveler.visible) {
      traveler.position.set(player.x, player.y, player.z);
      traveler.rotation.set(0, player.yaw, player.gravity > 0 ? Math.PI : 0, 'YXZ');
    }
    dome.position.copy(camera.position);
    stars.position.copy(camera.position);
    skyline.visible = game.run.mode !== MODE_TITLE;
    moon.position.set(camera.position.x - 150, camera.position.y + 130, camera.position.z - 190);

    const target = game.run.mode === MODE_PLAY ? game.run.target : null;
    highlight.visible = target !== null;
    if (target) highlight.position.set(target.x + 0.5, target.y + 0.5, target.z + 0.5);

    const at = game.run.beaconAt;
    beaconFlare.visible = at !== null;
    beaconLight.intensity = at ? 9 : 0;
    if (at) {
      beaconLight.position.set(at.x, at.y, at.z);
      beaconFlare.position.set(at.x, at.y, at.z);
    }

    renderer.render(scene, camera);
  }

  return { draw, renderer, scene, camera };
}
