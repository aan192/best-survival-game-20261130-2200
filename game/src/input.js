// Keyboard and pointer input for Emberfall. Held keys steer in four directions;
// one-shot presses (start, pause, gather, build, eat, torch) are queued as bit
// flags and taken once by the loop, so a press between two frames is never lost
// and never counted twice. A mouse click steers the same actions: the loop turns
// the click point into the nearest sensible target (a node, a wolf, a fire).

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_GATHER = 4;
export const ACTION_BUILD_FIRE = 8;
export const ACTION_BUILD_SHELTER = 16;
export const ACTION_EAT = 32;
export const ACTION_TORCH = 64;

const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const GATHER = new Set(['KeyE']);
const BUILD_FIRE = new Set(['KeyB']);
const BUILD_SHELTER = new Set(['KeyL']);
const EAT = new Set(['KeyQ']);

export function createInput(target) {
  let up = false;
  let down = false;
  let left = false;
  let right = false;
  let actions = 0;
  let click = null;

  window.addEventListener('keydown', (event) => {
    if (UP.has(event.code)) up = true;
    else if (DOWN.has(event.code)) down = true;
    else if (LEFT.has(event.code)) left = true;
    else if (RIGHT.has(event.code)) right = true;
    else if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (GATHER.has(event.code)) {
      if (!event.repeat) actions |= ACTION_GATHER;
    } else if (BUILD_FIRE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_BUILD_FIRE;
    } else if (BUILD_SHELTER.has(event.code)) {
      if (!event.repeat) actions |= ACTION_BUILD_SHELTER;
    } else if (EAT.has(event.code)) {
      if (!event.repeat) actions |= ACTION_EAT;
    } else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (UP.has(event.code)) up = false;
    else if (DOWN.has(event.code)) down = false;
    else if (LEFT.has(event.code)) left = false;
    else if (RIGHT.has(event.code)) right = false;
  });
  // A key released while the tab is hidden never sends keyup: let go of everything on blur.
  window.addEventListener('blur', () => {
    up = false;
    down = false;
    left = false;
    right = false;
  });
  // A click is both a confirm on the panels and an action in the world: the loop
  // reads the point (in field coordinates, set by main.js) and decides the target.
  target.addEventListener('pointerdown', (event) => {
    actions |= ACTION_CONFIRM;
    const rect = target.getBoundingClientRect();
    click = { x: event.clientX - rect.left, y: event.clientY - rect.top };
  });

  return {
    /** Steering as {x, y}, each -1, 0 or 1, normalised by the loop. */
    steer() {
      return { x: (right ? 1 : 0) - (left ? 1 : 0), y: (down ? 1 : 0) - (up ? 1 : 0) };
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** The last click point in canvas pixels since the last call, or null. */
    takeClick() {
      const taken = click;
      click = null;
      return taken;
    },
  };
}
