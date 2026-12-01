/**
 * Input adapter for Emberfall.
 *
 * This module translates browser keyboard and pointer events into game-friendly
 * signals. Continuous movement is exposed as directional state, while discrete
 * actions are accumulated as bit flags and consumed once per frame.
 *
 * The design prevents missed or duplicated commands across variable frame timing:
 * keydown sets one-shot flags, takeActions() clears them atomically, and blur
 * resets held movement to avoid stuck keys after tab switches. Pointer clicks are
 * recorded as canvas-local points for the main loop to interpret contextually.
 */

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_GATHER = 4;
export const ACTION_BUILD_FIRE = 8;
export const ACTION_BUILD_SHELTER = 16;
export const ACTION_EAT = 32;
export const ACTION_TORCH = 64;

/**
 * Event-handling rules this adapter follows
 * -----------------------------------------
 * - Bindings are keyed on `event.code`, not `event.key`, so WASD keeps working on
 *   layouts where the letters sit elsewhere; the sets are the single place to add
 *   a binding, and each one is disjoint by construction (checked in a fixed order
 *   with early `return` on an unknown key, so an unrelated press is left alone).
 * - Held movement is level-triggered: keydown/keyup flip booleans and the loop
 *   samples them every step. That is why `steer()` can be read many times a frame
 *   without side effects, and why diagonal speed is squared by the caller's
 *   normalisation rather than corrected here.
 * - One-shot actions are edge-triggered and guarded by `event.repeat`, so the OS
 *   key-repeat storm a held key produces collapses to a single flag.
 * - `preventDefault()` runs only for keys the game actually consumed; browser
 *   shortcuts on everything else survive untouched.
 *
 * Note that ACTION_TORCH is exported but has no key here on purpose — the game
 * raises the torch by clicking a wolf (main.js sets the flag from the click). Keep
 * it exported so a keyboard binding can be added without touching callers.
 */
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

/**
 * Creates the adapter for one canvas. `target` receives pointer events and must be
 * the element whose bounding rect the click maths assumes; the returned object is
 * a pull API (nothing is pushed into the game) so the loop alone decides when a
 * frame's worth of input is consumed. Both `take*` methods are destructive and
 * atomic: whatever they return is cleared, so a tap arriving mid-frame is either
 * fully applied this frame or carried to the next, never both.
 */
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
