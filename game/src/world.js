// Emberfall's rules and state, with no drawing and no browser in it: Ash the
// lantern-keeper, the island's trees, stones and berry bushes, the campfires and
// lean-tos Ash builds, the ash-wolves that come at dusk, and the day that turns
// into a night Ash must survive. step() advances one fixed step and returns what
// happened as bit flags, so the caller can react without the world knowing about
// screens or sound. Nothing here allocates after createWorld returns.

import { BUILD, DAY, NODE, PLAYER, SCORE, VITALS, WOLF } from './config.js';

export const KIND_TREE = 'tree';
export const KIND_ROCK = 'rock';
export const KIND_BUSH = 'bush';

export const EVENT_GATHER = 1;
export const EVENT_BUILD = 2;
export const EVENT_EAT = 4;
export const EVENT_TORCH = 8;
export const EVENT_HIT = 16;
export const EVENT_HOWL = 32;
export const EVENT_FIRE_OUT = 64;
export const EVENT_OVER = 128;
export const EVENT_WIN = 256;

const PHASES = [
  { name: 'dawn', until: DAY.dawnEnd },
  { name: 'day', until: DAY.dayEnd },
  { name: 'dusk', until: DAY.duskEnd },
  { name: 'night', until: DAY.seconds },
];

export function phaseName(elapsed) {
  for (const phase of PHASES) {
    if (elapsed < phase.until) return phase.name;
  }
  return 'night';
}

/** 0..1 light for the renderer: full sun at midday, a low ember glow at night. */
export function daylight(elapsed) {
  const phase = phaseName(elapsed);
  if (phase === 'day') return 1;
  if (phase === 'dawn') return 0.55 + 0.45 * (elapsed / DAY.dawnEnd);
  if (phase === 'dusk') {
    return 1 - 0.45 * ((elapsed - DAY.dayEnd) / (DAY.duskEnd - DAY.dayEnd));
  }
  return 0.55 - 0.3 * ((elapsed - DAY.duskEnd) / (DAY.seconds - DAY.duskEnd));
}

function distance(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

export function createWorld(random) {
  const player = {
    x: 640,
    y: 430,
    invulnerable: 0,
    gatherCooldown: 0,
    torchCooldown: 0,
    facing: 1,
  };
  const nodes = [];
  const fires = [];
  const shelters = [];
  const wolves = [];
  const state = {
    player,
    nodes,
    fires,
    shelters,
    wolves,
    health: VITALS.healthMax,
    hunger: VITALS.hungerMax,
    wood: 0,
    stone: 0,
    berry: 0,
    elapsed: 0,
    score: 0,
    wolfTimer: 8,
    moveTarget: null,
    toast: '',
    toastTimer: 0,
    over: false,
    won: false,
  };

  function scatter(count, kind, minGap) {
    const placed = [];
    let guard = 0;
    while (placed.length < count && guard < 400) {
      guard += 1;
      const x = 70 + random() * 1140;
      const y = 200 + random() * 460;
      if (distance(x, y, 640, 430) < 170) continue;
      // Keep the pond clear: nothing grows in the water.
      const pondX = (x - 180) / 170;
      const pondY = (y - 590) / 70;
      if (pondX * pondX + pondY * pondY < 1) continue;
      if (placed.some((p) => distance(x, y, p.x, p.y) < minGap)) continue;
      placed.push({ kind, x, y, hits: NODE.hits, regrow: 0 });
    }
    return placed;
  }

  function reset() {
    player.x = 640;
    player.y = 430;
    player.invulnerable = 0;
    player.gatherCooldown = 0;
    player.torchCooldown = 0;
    player.facing = 1;

    nodes.length = 0;
    nodes.push(...scatter(NODE.treeCount, KIND_TREE, 110));
    nodes.push(...scatter(NODE.rockCount, KIND_ROCK, 100));
    nodes.push(...scatter(NODE.bushCount, KIND_BUSH, 100));

    fires.length = 0;
    shelters.length = 0;
    wolves.length = 0;

    state.health = VITALS.healthMax;
    state.hunger = VITALS.hungerMax;
    state.wood = 0;
    state.stone = 0;
    state.berry = 0;
    state.elapsed = 0;
    state.score = 0;
    state.wolfTimer = 8;
    state.moveTarget = null;
    state.toast = '';
    state.toastTimer = 0;
    state.over = false;
    state.won = false;
  }

  function say(text) {
    state.toast = text;
    state.toastTimer = 3;
  }

  function nearestNode(range) {
    let best = null;
    let bestDistance = range;
    for (const node of nodes) {
      if (node.hits <= 0) continue;
      const d = distance(player.x, player.y, node.x, node.y);
      if (d < bestDistance) {
        bestDistance = d;
        best = node;
      }
    }
    return best;
  }

  function nearestFire(range) {
    let best = null;
    let bestDistance = range;
    for (const fire of fires) {
      // A dead fire counts too: feeding it rekindles it.
      const d = distance(player.x, player.y, fire.x, fire.y);
      if (d < bestDistance) {
        bestDistance = d;
        best = fire;
      }
    }
    return best;
  }

  function nearestWolf(range) {
    let best = null;
    let bestDistance = range;
    for (const wolf of wolves) {
      if (wolf.flee > 0) continue;
      const d = distance(player.x, player.y, wolf.x, wolf.y);
      if (d < bestDistance) {
        bestDistance = d;
        best = wolf;
      }
    }
    return best;
  }

  /** E near a node gathers it; E near a low fire feeds it a stick of wood first. */
  function gather() {
    if (player.gatherCooldown > 0) return 0;

    const fire = nearestFire(PLAYER.gatherRange);
    if (fire !== null && fire.fuel < 25 && state.wood > 0) {
      player.gatherCooldown = PLAYER.gatherCooldown;
      state.wood -= 1;
      fire.fuel = Math.min(BUILD.fireFuelMax, fire.fuel + BUILD.feedWoodSeconds);
      say(fire.fuel <= BUILD.feedWoodSeconds ? 'Rekindled the fire.' : 'Fed the fire. It burns brighter.');
      return EVENT_GATHER;
    }

    const node = nearestNode(PLAYER.gatherRange);
    if (node !== null) {
      player.gatherCooldown = PLAYER.gatherCooldown;
      node.hits -= 1;
      if (node.kind === KIND_TREE) state.wood += 1;
      else if (node.kind === KIND_ROCK) state.stone += 1;
      else state.berry += 1;
      state.score += SCORE.gather;
      if (node.hits === 0) node.regrow = NODE.regrowSeconds;
      return EVENT_GATHER;
    }

    if (fire !== null && state.wood > 0 && fire.fuel < BUILD.fireFuelMax) {
      player.gatherCooldown = PLAYER.gatherCooldown;
      state.wood -= 1;
      fire.fuel = Math.min(BUILD.fireFuelMax, fire.fuel + BUILD.feedWoodSeconds);
      say('Fed the fire. It burns brighter.');
      return EVENT_GATHER;
    }

    return 0;
  }

  function buildFire() {
    if (state.wood < BUILD.fireWood || state.stone < BUILD.fireStone) {
      say(`A campfire needs ${BUILD.fireWood} wood and ${BUILD.fireStone} stone.`);
      return 0;
    }
    for (const fire of fires) {
      if (distance(player.x, player.y, fire.x, fire.y) < 90) {
        say('Too close to the other fire.');
        return 0;
      }
    }
    state.wood -= BUILD.fireWood;
    state.stone -= BUILD.fireStone;
    fires.push({
      x: player.x + player.facing * 44,
      y: player.y + 26,
      fuel: BUILD.fireFuelSeconds,
    });
    state.score += SCORE.buildFire;
    say('Campfire built. The dark keeps its distance — while it burns.');
    return EVENT_BUILD;
  }

  function buildShelter() {
    if (state.wood < BUILD.shelterWood) {
      say(`A lean-to needs ${BUILD.shelterWood} wood.`);
      return 0;
    }
    for (const shelter of shelters) {
      if (distance(player.x, player.y, shelter.x, shelter.y) < 110) {
        say('Too close to the other lean-to.');
        return 0;
      }
    }
    state.wood -= BUILD.shelterWood;
    shelters.push({ x: player.x, y: player.y - 10 });
    state.score += SCORE.buildShelter;
    say('Lean-to raised. Rest inside it and your strength returns.');
    return EVENT_BUILD;
  }

  function eat() {
    if (state.berry <= 0) {
      say('No emberberries. The bushes carry them.');
      return 0;
    }
    if (state.hunger >= VITALS.hungerMax) {
      say('Already full.');
      return 0;
    }
    state.berry -= 1;
    state.hunger = Math.min(VITALS.hungerMax, state.hunger + VITALS.berryFood);
    return EVENT_EAT;
  }

  /** Wave the lantern: wolves close by turn tail, at the price of one stick of wood. */
  function torch() {
    if (player.torchCooldown > 0) return 0;
    if (state.wood < WOLF.torchWood) {
      say('A torch wave needs 1 wood.');
      return 0;
    }

    const scared = [];
    for (const wolf of wolves) {
      if (wolf.flee <= 0 && distance(player.x, player.y, wolf.x, wolf.y) < WOLF.torchRange) {
        scared.push(wolf);
      }
    }
    if (scared.length === 0) return 0;

    player.torchCooldown = WOLF.torchCooldown;
    state.wood -= WOLF.torchWood;
    for (const wolf of scared) {
      wolf.flee = WOLF.fleeSeconds;
      state.score += SCORE.scare;
    }
    return EVENT_TORCH;
  }

  function spawnWolf() {
    // Wolves come from the island's edges — never out of the sky.
    const edge = [0, 1, 3][Math.floor(random() * 3)];
    const x = edge === 0 ? -20 : edge === 1 ? 1300 : 40 + random() * 1200;
    const y = edge === 3 ? 740 : 200 + random() * 440;
    wolves.push({ x, y, flee: 0, howled: false });
  }

  function inFirelight(x, y) {
    for (const fire of fires) {
      if (fire.fuel > 0 && distance(x, y, fire.x, fire.y) < BUILD.fireLightRadius) return true;
    }
    return false;
  }

  /** The one line the HUD shows under the clock: what Ash must do next. */
  function objective() {
    if (state.won) return 'Dawn breaks. You lived.';
    if (state.over) return 'The night took Ash.';
    const phase = phaseName(state.elapsed);

    if (fires.length === 0) {
      if (state.wood < BUILD.fireWood || state.stone < BUILD.fireStone) {
        return `Gather wood and stone — ${state.wood}/${BUILD.fireWood} wood, ${state.stone}/${BUILD.fireStone} stone`;
      }
      return 'Press B: build a campfire before dark';
    }

    const fire = fires[0];
    if (phase === 'night' || phase === 'dusk') {
      if (fire.fuel < 15 && state.wood > 0) return 'Feed the fire (E) — it is burning low';
      if (fire.fuel <= 0) return 'The fire is out. Gather wood, build again, and run';
      return 'Stay in the firelight. Dawn is coming.';
    }

    if (state.wood < 4) return 'Gather more wood — the fire eats all night';
    return 'Eat berries (Q) if hungry. Dusk is coming.';
  }

  /**
   * One fixed step. `input` is { dx, dy, gather, buildFire, buildShelter, eat,
   * torch, click } — click is a field point the player walks toward. Returns events.
   */
  function step(dt, input) {
    if (state.over || state.won) return 0;

    let events = 0;
    state.elapsed += dt;
    if (state.toastTimer > 0) state.toastTimer -= dt;
    if (player.gatherCooldown > 0) player.gatherCooldown -= dt;
    if (player.torchCooldown > 0) player.torchCooldown -= dt;
    if (player.invulnerable > 0) player.invulnerable -= dt;

    if (input.click) state.moveTarget = { x: input.click.x, y: input.click.y };
    let dx = input.dx;
    let dy = input.dy;
    if ((dx !== 0 || dy !== 0) && state.moveTarget) state.moveTarget = null;
    if (dx === 0 && dy === 0 && state.moveTarget) {
      const d = distance(player.x, player.y, state.moveTarget.x, state.moveTarget.y);
      if (d < 10) {
        state.moveTarget = null;
      } else {
        dx = (state.moveTarget.x - player.x) / d;
        dy = (state.moveTarget.y - player.y) / d;
      }
    }
    if (dx !== 0 || dy !== 0) {
      const len = Math.hypot(dx, dy);
      player.x = Math.min(1256, Math.max(24, player.x + (dx / len) * PLAYER.speed * dt));
      player.y = Math.min(696, Math.max(190, player.y + (dy / len) * PLAYER.speed * dt));
      if (dx !== 0) player.facing = dx > 0 ? 1 : -1;
    }

    if (input.gather) events |= gather();
    if (input.buildFire) events |= buildFire();
    if (input.buildShelter) events |= buildShelter();
    if (input.eat) events |= eat();
    if (input.torch) events |= torch();

    // Hunger, starvation, the night cold, and the lean-to's slow mend.
    state.hunger = Math.max(0, state.hunger - VITALS.hungerDrain * dt);
    if (state.hunger <= 0) state.health -= VITALS.starveDrain * dt;

    const phase = phaseName(state.elapsed);
    if (phase === 'night' && !inFirelight(player.x, player.y)) {
      state.health -= VITALS.freezeDrain * dt;
    }
    for (const shelter of shelters) {
      if (distance(player.x, player.y, shelter.x, shelter.y) < BUILD.shelterHealRadius) {
        state.health = Math.min(VITALS.healthMax, state.health + VITALS.shelterHeal * dt);
      }
    }
    state.health = Math.max(0, Math.min(VITALS.healthMax, state.health));

    // Campfires burn down; a dead fire leaves Ash alone in the dark.
    for (const fire of fires) {
      if (fire.fuel > 0) {
        fire.fuel -= dt;
        if (fire.fuel <= 0) {
          fire.fuel = 0;
          events |= EVENT_FIRE_OUT;
          say('The fire died. The dark is hungry.');
        }
      }
    }

    // Nodes grow back; wolves arrive at dusk and leave at dawn.
    for (const node of nodes) {
      if (node.hits === 0) {
        node.regrow -= dt;
        if (node.regrow <= 0) node.hits = NODE.hits;
      }
    }

    if (phase === 'dusk' || phase === 'night') {
      state.wolfTimer -= dt;
      if (state.wolfTimer <= 0 && wolves.length < WOLF.maxNight) {
        spawnWolf();
        state.wolfTimer = 12;
        events |= EVENT_HOWL;
        say('A howl, close by. The ash-wolves are out.');
      }
    }

    for (let i = wolves.length - 1; i >= 0; i -= 1) {
      const wolf = wolves[i];
      if (wolf.flee > 0) {
        wolf.flee -= dt;
        const d = distance(wolf.x, wolf.y, player.x, player.y) || 1;
        wolf.x += ((wolf.x - player.x) / d) * WOLF.speed * 1.4 * dt;
        wolf.y += ((wolf.y - player.y) / d) * WOLF.speed * 1.4 * dt;
        if (wolf.x < -60 || wolf.x > 1340 || wolf.y < -60 || wolf.y > 780) {
          wolves.splice(i, 1);
        }
        continue;
      }

      const d = distance(wolf.x, wolf.y, player.x, player.y) || 1;
      const lit = inFirelight(wolf.x, wolf.y);
      if (lit && inFirelight(player.x, player.y)) {
        // The fire holds them: they circle its edge, waiting for it to die.
        const fire = fires.find(
          (f) => f.fuel > 0 && distance(wolf.x, wolf.y, f.x, f.y) < BUILD.fireLightRadius + 30,
        );
        if (fire) {
          const angle = Math.atan2(wolf.y - fire.y, wolf.x - fire.x) + dt * 0.5;
          const r = BUILD.fireLightRadius + 12;
          wolf.x = fire.x + Math.cos(angle) * r;
          wolf.y = fire.y + Math.sin(angle) * r;
        }
      } else {
        wolf.x += ((player.x - wolf.x) / d) * WOLF.speed * dt;
        wolf.y += ((player.y - wolf.y) / d) * WOLF.speed * dt;
      }

      if (d < PLAYER.radius + 14 && player.invulnerable <= 0) {
        state.health -= WOLF.damage;
        player.invulnerable = PLAYER.invulnerable;
        const kx = (player.x - wolf.x) / d;
        const ky = (player.y - wolf.y) / d;
        player.x = Math.min(1256, Math.max(24, player.x + kx * WOLF.knockback));
        player.y = Math.min(696, Math.max(190, player.y + ky * WOLF.knockback));
        events |= EVENT_HIT;
        say('A wolf tore at Ash!');
      }
    }

    if (state.health <= 0) {
      state.health = 0;
      state.over = true;
      events |= EVENT_OVER;
    } else if (state.elapsed >= DAY.seconds) {
      state.won = true;
      state.score += SCORE.survive;
      events |= EVENT_WIN;
    }

    return events;
  }

  reset();
  return { state, reset, step, objective, phaseName: () => phaseName(state.elapsed) };
}
