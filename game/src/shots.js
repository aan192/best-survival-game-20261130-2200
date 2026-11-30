// The screenshot scenes behind ?shot=day|dusk|night|dawn. Each one plays the real
// rules forward from a fresh island for a fixed stretch of game time, steered by a
// simple autopilot — walk to the nearest useful node and gather it, build a
// campfire before dusk, feed it through the night, wave the lantern when a wolf
// closes in — so every frame is what a short game really looks like, and the same
// seed always gives the same frame. The dawn scene plays all the way to the win.
import { BUILD, DAY, STEP, WOLF } from './config.js';
import { EVENT_OVER, EVENT_WIN, phaseName } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';

const SAMPLE = STEP;
const KIND_ORDER = ['tree', 'rock', 'bush'];

function nearestNodeOf(state, kinds) {
  const p = state.player;
  let best = null;
  let bestDistance = Infinity;
  for (const node of state.nodes) {
    if (node.hits <= 0 || !kinds.includes(node.kind)) continue;
    const d = Math.hypot(node.x - p.x, node.y - p.y);
    if (d < bestDistance) {
      bestDistance = d;
      best = node;
    }
  }
  return best === null ? null : { node: best, distance: bestDistance };
}

/** What the autopilot wants next: gather, build, feed, or hold the firelight. */
function autopilot(state) {
  const input = { dx: 0, dy: 0, gather: false, buildFire: false, buildShelter: false, eat: false, torch: false, click: null };
  const p = state.player;
  const phase = phaseName(state.elapsed);
  const fire = state.fires[0];
  const wolfNear = state.wolves.some((w) => w.flee <= 0 && Math.hypot(w.x - p.x, w.y - p.y) < 70);
  if (wolfNear && state.wood >= WOLF.torchWood) {
    input.torch = true;
    return input;
  }
  if (state.hunger < 45 && state.berry > 0) {
    input.eat = true;
    return input;
  }
  if (fire && fire.fuel < 35 && state.wood > 0 && Math.hypot(fire.x - p.x, fire.y - p.y) < 104) {
    input.gather = true;
    return input;
  }
  // Never let the fire starve while Ash is out gathering: walk back and feed it.
  if (fire && fire.fuel < 35 && state.wood > 0) {
    const d = Math.hypot(fire.x - p.x, fire.y - p.y);
    input.dx = (fire.x - p.x) / d;
    input.dy = (fire.y - p.y) / d;
    return input;
  }
  if (!fire) {
    if (state.wood >= BUILD.fireWood && state.stone >= BUILD.fireStone) {
      // Build near the middle of the clearing, where the shots look best.
      const d = Math.hypot(640 - p.x, 470 - p.y);
      if (d < 60) {
        input.buildFire = true;
        return input;
      }
      input.dx = (640 - p.x) / d;
      input.dy = (470 - p.y) / d;
      return input;
    }
    const need = state.wood < BUILD.fireWood ? ['tree'] : state.stone < BUILD.fireStone ? ['rock'] : ['tree', 'rock', 'bush'];
    const found = nearestNodeOf(state, need);
    if (found) {
      if (found.distance < 90) {
        input.gather = true;
        return input;
      }
      input.dx = (found.node.x - p.x) / found.distance;
      input.dy = (found.node.y - p.y) / found.distance;
      return input;
    }
    return input;
  }
  // The fire is built: keep its belly full, then stand in its light.
  if ((phase === 'dusk' || phase === 'night') && fire.fuel < 30 && state.wood > 0) {
    const d = Math.hypot(fire.x - p.x, fire.y - p.y);
    if (d < 104) {
      input.gather = true;
      return input;
    }
    input.dx = (fire.x - p.x) / d;
    input.dy = (fire.y - p.y) / d;
    return input;
  }
  // The fire is built: raise a lean-to while there is daylight and wood to spare.
  if (fire && state.shelters.length === 0 && state.wood >= BUILD.shelterWood && (phase === 'day' || phase === 'dusk')) {
    input.buildShelter = true;
    return input;
  }
  if (phase === 'day' && state.wood < 18) {
    const found = nearestNodeOf(state, KIND_ORDER);
    if (found) {
      if (found.distance < 90) {
        input.gather = true;
        return input;
      }
      input.dx = (found.node.x - p.x) / found.distance;
      input.dy = (found.node.y - p.y) / found.distance;
      return input;
    }
  }
  if (phase === 'night' || phase === 'dusk') {
    const d = Math.hypot(fire.x - p.x, fire.y - p.y);
    if (d > 60) {
      input.dx = (fire.x - p.x) / d;
      input.dy = (fire.y - p.y) / d;
    }
    return input;
  }
  return input;
}

function runFor(world, seconds) {
  let events = 0;
  for (let t = 0; t < seconds; t += SAMPLE) {
    events |= world.step(SAMPLE, autopilot(world.state));
    if (events & (EVENT_OVER | EVENT_WIN)) break;
  }
  return events;
}

/**
 * Set `world` to the named scene (day, dusk, night or dawn; any other name is
 * the title) and return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name === 'day') {
    runFor(world, 40);
    // Compose the cover: walk Ash to the fire's side, so the frame holds the
    // keeper, the lit campfire and a tree together in daylight.
    const fire = world.state.fires[0];
    if (fire) {
      const tx = fire.x + 72;
      const ty = fire.y + 34;
      for (let t = 0; t < 4; t += SAMPLE) {
        const p = world.state.player;
        const d = Math.hypot(tx - p.x, ty - p.y);
        if (d < 12) break;
        world.step(SAMPLE, { dx: (tx - p.x) / d, dy: (ty - p.y) / d, gather: false, buildFire: false, buildShelter: false, eat: false, torch: false, click: null });
      }
    }
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'dusk') {
    runFor(world, 100);
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'night') {
    runFor(world, 128);
    return { screen: world.state.over ? SCREEN_OVER : SCREEN_PLAY, best: 0 };
  }
  if (name === 'dawn') {
    const events = runFor(world, DAY.seconds + 1);
    if (events & EVENT_WIN) return { screen: SCREEN_WIN, best: world.state.score };
    return { screen: world.state.over ? SCREEN_OVER : SCREEN_PLAY, best: world.state.score };
  }
  runFor(world, 5);
  return { screen: SCREEN_TITLE, best: 0 };
}
