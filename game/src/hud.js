// The DOM layer over the WebGL view: shard count, hearts and clock, the hotbar of carried block
// kinds, the crosshair, a short message line, and the title, pause, win and lost cards.
import { BLOCKS, HEARTS, SHARD_TOTAL } from './config.js';
import { MODE_PAUSED, MODE_PLAY, MODE_TITLE, MODE_WON } from './game.js';

const SWATCH = {
  1: '#5ca98a',
  2: '#6b4544',
  3: '#686d88',
  4: '#e5c7b2',
  5: '#a273e0',
  6: '#ffd166',
  7: '#4f8a85',
  8: '#3a304f',
  9: '#66f0dd',
};

function formatTime(seconds) {
  const s = Math.floor(seconds);
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export function createHud() {
  const root = document.getElementById('hud');
  const screen = document.getElementById('screen');
  const shards = document.getElementById('shards');
  const hearts = document.getElementById('hearts');
  const clock = document.getElementById('clock');
  const message = document.getElementById('message');
  const hotbar = document.getElementById('hotbar');
  const crosshair = document.getElementById('crosshair');
  let slotsFor = -1;
  let screenMode = null;
  let handler = () => {};

  screen.addEventListener('click', (event) => {
    const button = event.target.closest('[data-action]');
    handler(button ? button.dataset.action : screenMode === MODE_PAUSED ? 'resume' : 'start');
  });

  function buildHotbar(bar) {
    if (bar.length === slotsFor) return;
    slotsFor = bar.length;
    hotbar.innerHTML = bar
      .map((id, i) => `<div class="slot"><span class="key">${i + 1}</span><i style="background:${SWATCH[id] ?? '#fff'}"></i><span>${BLOCKS[id].name}</span></div>`)
      .join('');
  }

  function renderScreen(game) {
    const { run } = game;
    if (run.mode === MODE_TITLE) {
      screen.innerHTML = `
        <div class="card">
          <p class="eyebrow">a voxel sandbox with the sky underneath</p>
          <h1>FALLUP</h1>
          <p class="tag">Gravity turns over at the sky line. Stack blocks, climb past it, and the sky drops you onto the island hanging above — then bring six sunshards home.</p>
          <p class="controls">WASD walk · Space jump · mouse look · left click mine · right click build · 1–4 pick a block</p>
          <button data-action="start">Step off the ground</button>
        </div>`;
    } else if (run.mode === MODE_PAUSED) {
      screen.innerHTML = `
        <div class="card small">
          <h2>Paused</h2>
          <p class="tag">${run.shards} of ${SHARD_TOTAL} sunshards · ${formatTime(run.time)}</p>
          <button data-action="resume">Keep falling</button>
        </div>`;
    } else if (run.mode === MODE_WON) {
      screen.innerHTML = `
        <div class="card small">
          <p class="eyebrow">the beacon is lit</p>
          <h2>A way home</h2>
          <p class="tag">${run.shards} of ${SHARD_TOTAL} sunshards · ${formatTime(run.time)} · ${run.dug} blocks mined, ${run.placed} placed</p>
          <button data-action="start">Fall again</button>
        </div>`;
    } else {
      screen.innerHTML = `
        <div class="card small">
          <p class="eyebrow">the sky kept you</p>
          <h2>Out of hearts</h2>
          <p class="tag">${run.shards} of ${SHARD_TOTAL} sunshards · ${formatTime(run.time)}</p>
          <button data-action="start">Try again</button>
        </div>`;
    }
  }

  function update(game) {
    const { run } = game;
    const inGame = run.mode === MODE_PLAY || run.mode === MODE_PAUSED;
    root.classList.toggle('hidden', !inGame);
    if (inGame) {
      buildHotbar(game.hotbar());
      shards.textContent = `${run.shards} / ${SHARD_TOTAL} sunshards`;
      hearts.textContent = '♥'.repeat(run.hearts) + '♡'.repeat(Math.max(0, HEARTS - run.hearts));
      clock.textContent = formatTime(run.time);
      message.textContent = run.message;
      message.classList.toggle('show', Boolean(run.message));
      crosshair.classList.toggle('hidden', run.mode !== MODE_PLAY);
      const bar = hotbar.children;
      for (let i = 0; i < bar.length; i += 1) bar[i].classList.toggle('on', i === run.slot);
    }
    if (run.mode !== screenMode) {
      renderScreen(game);
      screenMode = run.mode;
      screen.classList.toggle('hidden', screenMode === MODE_PLAY);
    }
  }

  return {
    update,
    onAction(fn) {
      handler = fn;
    },
  };
}
