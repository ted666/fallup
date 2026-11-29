// Keyboard and mouse for a first-person game: WASD or the arrow keys walk, Space jumps, Shift
// sprints, 1 to 4 pick a block, the mouse looks around once the pointer is locked, and the left
// and right buttons dig and place. Enter, Space and clicks are queued as one-shot actions.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;

export function createInput(canvas) {
  const held = new Set();
  const buttons = { dig: false, place: false };
  let lookX = 0;
  let lookY = 0;
  let slot = -1;
  let actions = 0;

  const locked = () => document.pointerLockElement === canvas;

  function lock() {
    if (!locked() && canvas.requestPointerLock) canvas.requestPointerLock();
  }

  window.addEventListener('keydown', (event) => {
    if (event.code === 'Space' || event.code === 'Enter') {
      if (!event.repeat) actions |= ACTION_CONFIRM;
      event.preventDefault();
    }
    if ((event.code === 'KeyP' || event.code === 'Escape') && !event.repeat) actions |= ACTION_PAUSE;
    if (/^Digit[1-4]$/.test(event.code)) slot = Number(event.code.slice(5)) - 1;
    held.add(event.code);
  });
  window.addEventListener('keyup', (event) => held.delete(event.code));
  window.addEventListener('blur', () => {
    held.clear();
    buttons.dig = false;
    buttons.place = false;
  });

  document.addEventListener('mousemove', (event) => {
    if (!locked()) return;
    lookX += event.movementX;
    lookY += event.movementY;
  });

  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  canvas.addEventListener('mousedown', (event) => {
    if (!locked()) {
      lock();
      return;
    }
    if (event.button === 0) buttons.dig = true;
    if (event.button === 2) buttons.place = true;
  });
  window.addEventListener('mouseup', (event) => {
    if (event.button === 0) buttons.dig = false;
    if (event.button === 2) buttons.place = false;
  });

  return {
    lock,
    locked,
    sample() {
      const intent = {
        forward: (held.has('KeyW') || held.has('ArrowUp') ? 1 : 0) - (held.has('KeyS') || held.has('ArrowDown') ? 1 : 0),
        strafe: (held.has('KeyD') || held.has('ArrowRight') ? 1 : 0) - (held.has('KeyA') || held.has('ArrowLeft') ? 1 : 0),
        jump: held.has('Space'),
        sprint: held.has('ShiftLeft') || held.has('ShiftRight'),
        lookX,
        lookY,
        dig: buttons.dig && locked(),
        place: buttons.place && locked(),
        slot,
      };
      lookX = 0;
      lookY = 0;
      slot = -1;
      return intent;
    },
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
