/**
 * Browser bootstrap and frame loop for Emberfall.
 *
 * This module wires together the major subsystems: config/constants, deterministic
 * RNG, world simulation, input, rendering, audio, and screenshot staging. It owns
 * screen transitions (title, play, paused, over, win) and the fixed-step update loop.
 *
 * Responsibilities include parsing URL params, persisting best score, converting
 * click positions into field actions, dispatching world event flags to sound/UI
 * announcements, and handling visibility changes by pausing active play.
 *
 * The simulation uses an accumulator with a capped frame delta so gameplay remains
 * stable across frame rates and avoids huge catch-up after stalls.
 */
import { BEST_KEY, FIELD, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_BUILD, EVENT_EAT, EVENT_GATHER, EVENT_HIT, EVENT_HOWL, EVENT_OVER, EVENT_TORCH, EVENT_WIN } from './world.js';
import { ACTION_BUILD_FIRE, ACTION_BUILD_SHELTER, ACTION_CONFIRM, ACTION_EAT, ACTION_GATHER, ACTION_PAUSE, ACTION_TORCH, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

/** The field point a canvas click names, or null when the click missed the field. */
function fieldPoint(click) {
  if (!click) return null;
  const rect = canvas.getBoundingClientRect();
  const scale = Math.min(rect.width / FIELD.width, rect.height / FIELD.height);
  const x = (click.x - (rect.width - FIELD.width * scale) / 2) / scale;
  const y = (click.y - (rect.height - FIELD.height * scale) / 2) / scale;
  if (x < 0 || x > FIELD.width || y < 0 || y > FIELD.height) return null;
  return { x, y };
}

/** A click during play does the sensible thing at that point, or walks Ash there. */
function clickAction(point, state) {
  if (!point) return { click: null };
  const near = (x, y, range) => Math.hypot(x - point.x, y - point.y) < range;
  for (const node of state.nodes) {
    if (node.hits > 0 && near(node.x, node.y, 44) && Math.hypot(node.x - state.player.x, node.y - state.player.y) < 104) return { click: null, gather: true };
  }
  for (const fire of state.fires) {
    if (fire.fuel > 0 && near(fire.x, fire.y, 44) && Math.hypot(fire.x - state.player.x, fire.y - state.player.y) < 104) return { click: null, gather: true };
  }
  for (const wolf of state.wolves) {
    if (wolf.flee <= 0 && near(wolf.x, wolf.y, 40) && Math.hypot(wolf.x - state.player.x, wolf.y - state.player.y) < 175) return { click: null, torch: true };
  }
  return { click: point };
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, world.objective());
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the screen changes and each hit.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    audio.unlock();
    announce('Playing. Gather wood and stone before dark.');
  }

  function endGame(won) {
    screen = won ? SCREEN_WIN : SCREEN_OVER;
    if (world.state.score > best) {
      best = world.state.score;
      saveBest(best);
    }
    if (won) {
      audio.win();
      announce(`Dawn breaks. You survived. Score ${world.state.score}. Best ${best}.`);
    } else {
      audio.lose();
      announce(`The night took Ash. Score ${world.state.score}. Best ${best}.`);
    }
  }

  /** One fixed step of the world, with its sounds and announcements. */
  function stepOnce(stepInput) {
    const events = world.step(STEP, stepInput);
    if (events & EVENT_GATHER) audio.gather();
    if (events & EVENT_BUILD) audio.build();
    if (events & EVENT_EAT) audio.eat();
    if (events & EVENT_TORCH) audio.torch();
    if (events & EVENT_HOWL) audio.howl();
    if (events & EVENT_HIT) {
      audio.hurt();
      announce(world.state.health <= 30 ? 'A wolf tore at Ash. Health is low.' : 'A wolf tore at Ash.');
    }
    if (events & EVENT_OVER) endGame(false);
    else if (events & EVENT_WIN) endGame(true);
  }

  const EMPTY_INPUT = { dx: 0, dy: 0, gather: false, buildFire: false, buildShelter: false, eat: false, torch: false, click: null };

  function handleActions(actions) {
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER || screen === SCREEN_WIN)) startGame();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    const actions = input.takeActions();
    const steer = input.steer();
    // One-shot presses apply to the first step of this frame only; held keys steer every step.
    const click = screen === SCREEN_PLAY ? clickAction(fieldPoint(input.takeClick()), world.state) : { click: null };
    if (screen !== SCREEN_PLAY) input.takeClick();
    const stepInput = {
      dx: steer.x,
      dy: steer.y,
      gather: Boolean(actions & ACTION_GATHER) || Boolean(click.gather),
      buildFire: Boolean(actions & ACTION_BUILD_FIRE),
      buildShelter: Boolean(actions & ACTION_BUILD_SHELTER),
      eat: Boolean(actions & ACTION_EAT),
      torch: Boolean(actions & ACTION_TORCH) || Boolean(click.torch),
      click: click.click,
    };
    handleActions(actions);
    if (screen === SCREEN_TITLE) {
      // A living island behind the title: the day drifts, and resets before dusk.
      if (world.state.elapsed > 60) world.reset();
      stepOnce(EMPTY_INPUT);
      accumulator = 0;
    } else if (screen === SCREEN_PLAY) {
      let first = true;
      while (accumulator >= STEP && screen === SCREEN_PLAY) {
        stepOnce(first ? stepInput : { ...stepInput, gather: false, buildFire: false, buildShelter: false, eat: false, torch: false, click: null });
        first = false;
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best, world.objective());
  }

  // Leaving the tab pauses a running game rather than letting wolves close in unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Emberfall. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
