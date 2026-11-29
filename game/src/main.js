// Boot and the one loop: input is read once a frame, play advances in fixed 1/60 s steps, and the
// renderer and HUD paint what is there. ?seed=N fixes the world. ?shot=start|play|end stages that
// scene instead of running the loop, paints it, and sets window.__shotReady for a screenshot.
import { STEP } from './config.js';
import { createAudio } from './audio.js';
import { createGame, MODE_LOST, MODE_PAUSED, MODE_PLAY, MODE_TITLE, MODE_WON } from './game.js';
import { createHud } from './hud.js';
import { ACTION_CONFIRM, ACTION_PAUSE, createInput } from './input.js';
import { createRandom } from './random.js';
import { createRenderer } from './render.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.1;
const canvas = document.getElementById('game');
const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

if (!window.THREE) {
  document.getElementById('screen').innerHTML = '<div class="card"><h2>Three.js did not load</h2><p class="tag">game/vendor/three.min.js is missing or blocked.</p></div>';
} else {
  boot();
}

function boot() {
  const game = createGame(createRandom(seed));
  const audio = createAudio();
  if (params.get('debug') === '1') {
    window.__fallup = game;
    window.__fallupAudio = audio;
  }
  const renderer = createRenderer(canvas, game.world);
  const hud = createHud();
  const input = createInput(canvas);

  // Browsers only start an audio context inside a gesture, so the first click or key begins it.
  const wake = () => audio.unlock();
  window.addEventListener('pointerdown', wake);
  window.addEventListener('keydown', wake);

  hud.setMuted(audio.muted);
  window.addEventListener('keydown', (event) => {
    if (event.code !== 'KeyM' || event.repeat) return;
    audio.toggleMuted();
    hud.setMuted(audio.muted);
    if (game.run.mode === MODE_PLAY) game.say(audio.muted ? 'Sound off — M toggles it' : 'Sound on', 1.8);
  });

  hud.onAction((action) => {
    audio.unlock();
    if (action === 'resume') {
      if (game.run.mode === MODE_PAUSED) game.run.mode = MODE_PLAY;
      input.lock();
      return;
    }
    game.begin();
    input.lock();
  });

  function pause() {
    if (game.run.mode === MODE_PLAY) {
      game.run.mode = MODE_PAUSED;
      if (document.pointerLockElement) document.exitPointerLock();
    } else if (game.run.mode === MODE_PAUSED) {
      game.run.mode = MODE_PLAY;
      input.lock();
    }
  }

  function takeActions(actions) {
    if (actions & ACTION_PAUSE) pause();
    if (actions & ACTION_CONFIRM) {
      const mode = game.run.mode;
      if (mode === MODE_TITLE || mode === MODE_WON || mode === MODE_LOST) {
        game.begin();
        input.lock();
      } else if (mode === MODE_PAUSED) {
        game.run.mode = MODE_PLAY;
        input.lock();
      }
    }
  }

  document.addEventListener('pointerlockchange', () => {
    if (!input.locked() && game.run.mode === MODE_PLAY) game.run.mode = MODE_PAUSED;
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && game.run.mode === MODE_PLAY) pause();
  });

  if (shot) {
    stageShot(shot, game);
    game.clock.time = 2.2;
    let painted = 0;
    function paint() {
      renderer.draw(game);
      hud.update(game);
      painted += 1;
      if (painted < 2) requestAnimationFrame(paint);
      else window.__shotReady = true;
    }
    requestAnimationFrame(paint);
  } else {
    runLoop();
  }

  function runLoop() {
    let accumulator = 0;
    let last = performance.now();
    function frame(now) {
      requestAnimationFrame(frame);
      const dt = Math.min((now - last) / 1000, MAX_FRAME);
      last = now;
      game.clock.time += dt;
      takeActions(input.takeActions());
      // A run that has ended hands the mouse back, so the card's button can be clicked.
      if (game.run.mode !== MODE_PLAY && document.pointerLockElement) document.exitPointerLock();
      accumulator += dt;
      if (game.run.mode === MODE_PLAY) {
        let intent = input.sample();
        while (accumulator >= STEP) {
          game.step(STEP, intent);
          accumulator -= STEP;
          intent = { ...intent, lookX: 0, lookY: 0, slot: -1 };
          if (game.run.mode !== MODE_PLAY) {
            accumulator = 0;
            break;
          }
        }
      } else {
        accumulator = 0;
      }
      for (const cue of game.takeEvents()) audio.play(cue);
      renderer.draw(game);
      hud.update(game);
    }
    requestAnimationFrame(frame);
  }
}
