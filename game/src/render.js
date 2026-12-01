/**
 * Rendering notes for Emberfall
 * =============================
 *
 * Coordinate space and scaling
 * ----------------------------
 * The game is authored against a fixed logical field of 1280x720 units. The
 * renderer measures the browser window, computes a uniform scale that fits the
 * whole field, and centers it with letterbox margins. All drawing uses that
 * transformed space, so gameplay visuals stay proportional on any screen size.
 *
 * Scene composition
 * -----------------
 * Each frame paints back-to-front: sky, ground, resource nodes, shelters,
 * campfires, wolves, player, ambient embers, then night shading/light accents.
 * This order keeps characters readable over terrain while letting fire glow and
 * darkness overlays affect the final mood.
 *
 * Day/night presentation
 * ----------------------
 * The palette and gradients respond to world phase. Dawn, day, dusk, and night
 * use different sky color sets. A sun or moon travels across the upper band,
 * stars fade in during dusk/night, and ground tint shifts to reflect available
 * light. The `daylight()` value from world state drives the overall transition.
 *
 * World objects
 * -------------
 * Trees, rocks, and berry bushes are drawn from live node state, including
 * depletion/regrowth appearance. Campfires render stone rings, logs, and an
 * animated flame when fueled; their glow radius visually communicates safety.
 * Shelters are simple lean-to shapes placed in world coordinates. Wolves and
 * Ash are stylized canvas figures, with facing/damage cues.
 *
 * Lighting model
 * --------------
 * At night and dusk, a semi-transparent dark layer covers the field. Firelight
 * and Ash's lantern then punch lighter regions back in using additive blending.
 * This creates readable danger zones: lit areas feel safe, unlit areas feel risky.
 *
 * HUD and overlays
 * ----------------
 * The HUD shows hearts for health, a hunger bar, phase/day progress, score, and
 * inventory counts (wood, stone, berry). Objective/toast text provides immediate
 * guidance. Panel overlays handle title, paused, game-over, and dawn-victory
 * screens, while play mode keeps the world visible beneath status information.
 *
 * Determinism and assets
 * ----------------------
 * Decorative stars, grass tufts, and drifting embers are generated from fixed
 * seeds so they look stable across runs. All visuals are canvas primitives and
 * text; there are no external image assets or network dependencies.
 */
import { BUILD, DAY, FIELD, FONT, PALETTE, WOLF } from './config.js';
import { KIND_BUSH, KIND_ROCK, KIND_TREE, daylight, phaseName } from './world.js';
import { createRandom } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_WIN = 'win';

const PANEL = { width: 660, top: 150, line: 32, bottom: 76 };
const PHASE_LABEL = { dawn: 'Dawn', day: 'Daylight', dusk: 'Dusk', night: 'Night' };

// Linear interpolation helper used by color blending and gradient transitions.
function lerp(a, b, t) {
  return a + (b - a) * t;
}

// Converts a #rrggbb palette string into numeric RGB channels for mixing math.
function hexToRgb(hex) {
  const n = Number.parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

// Blends two hex colors by t, returning an rgb() string for canvas fill styles.
function mix(hexA, hexB, t) {
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  const r = Math.round(lerp(a[0], b[0], t));
  const g = Math.round(lerp(a[1], b[1], t));
  const bl = Math.round(lerp(a[2], b[2], t));
  return `rgb(${r}, ${g}, ${bl})`;
}

// Maps world state to the phase label used by visuals; victory renders as dawn.
function displayPhase(state) {
  return state.won ? 'dawn' : phaseName(state.elapsed);
}

function skyColors(phase, elapsed) {
  if (phase === 'day') return PALETTE.skyDay;
  if (phase === 'dawn') return PALETTE.skyDawn;
  if (phase === 'night') return PALETTE.skyNight;
  const t = (elapsed - DAY.dayEnd) / (DAY.duskEnd - DAY.dayEnd);
  return [
    mix(PALETTE.skyDay[0], PALETTE.skyDusk[0], t),
    mix(PALETTE.skyDay[1], PALETTE.skyDusk[1], t),
    mix(PALETTE.skyDay[2], PALETTE.skyDusk[2], t),
  ];
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };

  // Fixed seeds, so the stars, the grass and the drifting embers are the same every load.
  const starRandom = createRandom(11);
  const stars = [];
  for (let i = 0; i < 80; i += 1) {
    stars.push({
      x: starRandom() * FIELD.width,
      y: starRandom() * 150,
      r: 0.6 + starRandom() * 1.4,
      p: starRandom() * 6.28,
    });
  }

  const tuftRandom = createRandom(23);
  const tufts = [];
  for (let i = 0; i < 90; i += 1) {
    tufts.push({
      x: tuftRandom() * FIELD.width,
      y: 190 + tuftRandom() * 500,
      s: 0.7 + tuftRandom() * 0.9,
    });
  }

  const emberRandom = createRandom(47);
  const embers = [];
  for (let i = 0; i < 42; i += 1) {
    embers.push({
      x: emberRandom() * FIELD.width,
      y: emberRandom() * FIELD.height,
      s: 0.5 + emberRandom() * 1.6,
      v: 12 + emberRandom() * 22,
      p: emberRandom() * 6.28,
    });
  }

  // Recomputes canvas backing size and the logical-to-pixel transform.
  // Called on startup and window resize so the 1280x720 field stays centered.
  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  const fonts = new Map();
  // Draws a single canvas text run, caching font strings by size to avoid churn.
  function text(value, x, y, size, color, align) {
    if (!fonts.has(size)) fonts.set(size, `${size}px ${FONT}`);
    context.font = fonts.get(size);
    context.fillStyle = color;
    context.textAlign = align;
    context.fillText(value, x, y);
  }

  // Fills a circle path at the given position; shared by nodes, flames, and HUD dots.
  function circle(x, y, r) {
    context.beginPath();
    context.arc(x, y, r, 0, Math.PI * 2);
    context.fill();
  }

  // Paints the time-of-day backdrop: sky gradient, celestial body, stars,
  // ground tint, pond, and grass detail. It sets the atmosphere for the frame.
  function drawSky(state) {
    const phase = displayPhase(state);
    const colors = skyColors(phase, state.elapsed);
    const gradient = context.createLinearGradient(0, 0, 0, 170);
    gradient.addColorStop(0, colors[0]);
    gradient.addColorStop(0.6, colors[1]);
    gradient.addColorStop(1, colors[2]);
    context.fillStyle = gradient;
    context.fillRect(0, 0, FIELD.width, 170);

    const light = daylight(state.elapsed);
    // Sun by day, moon by night, both riding one arc across the sky band.
    const progress = Math.min(1, state.elapsed / DAY.seconds);
    const cx = 110 + progress * 1060;
    const cy = 125 - Math.sin(progress * Math.PI) * 85;
    if (phase !== 'night') {
      context.fillStyle = PALETTE.sun;
      circle(cx, cy, 30);
      context.fillStyle = 'rgba(255, 209, 102, 0.25)';
      circle(cx, cy, 46);
    } else {
      context.fillStyle = PALETTE.moon;
      circle(cx, cy, 24);
      context.fillStyle = PALETTE.skyNight[0];
      circle(cx + 10, cy - 6, 20);
    }

    if (phase === 'night' || phase === 'dusk') {
      const night = phase === 'night' ? 1 : 0.4;
      for (const star of stars) {
        const twinkle = 0.35 + 0.55 * Math.abs(Math.sin(state.elapsed * 0.7 + star.p));
        context.fillStyle = `rgba(255, 255, 255, ${twinkle * night})`;
        circle(star.x, star.y, star.r);
      }
    }

    // Ground below the sky band, its colour following the light, with a pond the island keeps.
    const ground =
      phase === 'day' ? PALETTE.groundDay : phase === 'night' ? PALETTE.groundNight : PALETTE.groundDawn;
    context.fillStyle = ground;
    context.fillRect(0, 170, FIELD.width, FIELD.height - 170);
    context.fillStyle = mix(ground, '#000000', 0.25);
    context.fillRect(0, 170, FIELD.width, 8);

    context.fillStyle = phase === 'night' ? PALETTE.pondNight : PALETTE.pond;
    context.beginPath();
    context.ellipse(180, 590, 150, 52, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = 'rgba(255, 255, 255, 0.18)';
    context.beginPath();
    context.ellipse(150, 578, 70, 14, -0.1, 0, Math.PI * 2);
    context.fill();

    // Grass tufts, darker than the ground, for texture.
    context.fillStyle = mix(ground, '#000000', 0.35);
    for (const tuft of tufts) {
      context.fillRect(tuft.x, tuft.y, 3 * tuft.s, 8 * tuft.s);
      context.fillRect(tuft.x + 5 * tuft.s, tuft.y + 2, 3 * tuft.s, 7 * tuft.s);
    }
    void light;
  }

  function drawNode(node) {
    if (node.kind === KIND_TREE) {
      context.fillStyle = PALETTE.treeTrunk;
      context.fillRect(node.x - 5, node.y - 6, 10, 26);
      context.fillStyle = node.hits > 0 ? PALETTE.treeLeaf : PALETTE.treeLeaf2;
      circle(node.x, node.y - 26, 24);
      circle(node.x - 18, node.y - 12, 16);
      circle(node.x + 18, node.y - 12, 16);
      if (node.hits === 0) {
        context.fillStyle = PALETTE.treeTrunk;
        context.fillRect(node.x - 8, node.y - 4, 16, 8);
      }
      return;
    }

    if (node.kind === KIND_ROCK) {
      context.fillStyle = PALETTE.rock;
      context.beginPath();
      context.moveTo(node.x - 22, node.y + 10);
      context.lineTo(node.x - 12, node.y - 14);
      context.lineTo(node.x + 10, node.y - 16);
      context.lineTo(node.x + 22, node.y + 10);
      context.closePath();
      context.fill();
      context.fillStyle = PALETTE.rockDark;
      context.beginPath();
      context.moveTo(node.x - 8, node.y + 10);
      context.lineTo(node.x - 2, node.y - 8);
      context.lineTo(node.x + 12, node.y + 10);
      context.closePath();
      context.fill();
      return;
    }

    context.fillStyle = PALETTE.berryBush;
    circle(node.x, node.y - 6, 22);
    circle(node.x - 16, node.y + 2, 14);
    circle(node.x + 16, node.y + 2, 14);
    context.fillStyle = PALETTE.berry;
    for (let i = 0; i < node.hits; i += 1) {
      circle(node.x - 12 + i * 12, node.y - 10, 4);
    }
  }

  function drawShelter(shelter) {
    context.fillStyle = PALETTE.shelterWood;
    context.beginPath();
    context.moveTo(shelter.x - 34, shelter.y + 22);
    context.lineTo(shelter.x, shelter.y - 30);
    context.lineTo(shelter.x + 34, shelter.y + 22);
    context.closePath();
    context.fill();
    context.fillStyle = PALETTE.shelterHide;
    context.beginPath();
    context.moveTo(shelter.x - 24, shelter.y + 22);
    context.lineTo(shelter.x, shelter.y - 16);
    context.lineTo(shelter.x + 24, shelter.y + 22);
    context.closePath();
    context.fill();
    context.fillStyle = PALETTE.shelterWood;
    context.fillRect(shelter.x - 38, shelter.y + 20, 76, 5);
  }

  function drawFire(fire, elapsed) {
    const lit = fire.fuel > 0;
    context.fillStyle = PALETTE.rockDark;
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2;
      circle(fire.x + Math.cos(a) * 26, fire.y + Math.sin(a) * 12, 5);
    }
    context.fillStyle = '#4a3220';
    context.fillRect(fire.x - 18, fire.y - 4, 36, 6);
    context.fillRect(fire.x - 18, fire.y + 2, 36, 6);
    if (!lit) return;

    const flicker = 1 + 0.18 * Math.sin(elapsed * 9) + 0.1 * Math.sin(elapsed * 23);
    const glow = context.createRadialGradient(
      fire.x,
      fire.y - 8,
      8,
      fire.x,
      fire.y - 8,
      BUILD.fireLightRadius,
    );
    glow.addColorStop(0, 'rgba(255, 209, 102, 0.34)');
    glow.addColorStop(0.5, 'rgba(244, 132, 95, 0.14)');
    glow.addColorStop(1, 'rgba(244, 132, 95, 0)');
    context.fillStyle = glow;
    context.fillRect(
      fire.x - BUILD.fireLightRadius,
      fire.y - BUILD.fireLightRadius,
      BUILD.fireLightRadius * 2,
      BUILD.fireLightRadius * 2,
    );

    context.fillStyle = PALETTE.fireEdge;
    context.beginPath();
    context.moveTo(fire.x - 14, fire.y + 4);
    context.quadraticCurveTo(fire.x - 16, fire.y - 26 * flicker, fire.x, fire.y - 34 * flicker);
    context.quadraticCurveTo(fire.x + 16, fire.y - 26 * flicker, fire.x + 14, fire.y + 4);
    context.closePath();
    context.fill();

    context.fillStyle = PALETTE.fireMid;
    context.beginPath();
    context.moveTo(fire.x - 9, fire.y + 4);
    context.quadraticCurveTo(fire.x - 10, fire.y - 16 * flicker, fire.x, fire.y - 22 * flicker);
    context.quadraticCurveTo(fire.x + 10, fire.y - 16 * flicker, fire.x + 9, fire.y + 4);
    context.closePath();
    context.fill();

    context.fillStyle = PALETTE.fireCore;
    circle(fire.x, fire.y - 2, 6 * flicker);
  }

  function drawWolf(wolf, elapsed) {
    const fleeing = wolf.flee > 0;
    context.fillStyle = 'rgba(0, 0, 0, 0.25)';
    context.beginPath();
    context.ellipse(wolf.x, wolf.y + 12, 20, 6, 0, 0, Math.PI * 2);
    context.fill();

    context.fillStyle = fleeing ? PALETTE.wolfDark : PALETTE.wolf;
    context.beginPath();
    context.ellipse(wolf.x, wolf.y, 22, 11, 0, 0, Math.PI * 2);
    context.fill();

    const dir = wolf.x < 640 ? 1 : -1;
    circle(wolf.x + dir * 20, wolf.y - 6, 9);
    context.beginPath();
    context.moveTo(wolf.x + dir * 16, wolf.y - 13);
    context.lineTo(wolf.x + dir * 13, wolf.y - 22);
    context.lineTo(wolf.x + dir * 21, wolf.y - 13);
    context.closePath();
    context.fill();

    context.beginPath();
    context.moveTo(wolf.x - dir * 20, wolf.y + 2);
    context.lineTo(wolf.x - dir * 34, wolf.y - 8 + Math.sin(elapsed * 6) * 3);
    context.lineTo(wolf.x - dir * 30, wolf.y + 6);
    context.closePath();
    context.fill();

    context.fillStyle = PALETTE.wolfEye;
    circle(wolf.x + dir * 24, wolf.y - 8, 2.4);
  }

  function drawPlayer(state, elapsed) {
    const p = state.player;
    const blink = p.invulnerable > 0 && Math.floor(p.invulnerable * 10) % 2 === 0;
    context.fillStyle = 'rgba(0, 0, 0, 0.3)';
    context.beginPath();
    context.ellipse(p.x, p.y + 16, 18, 6, 0, 0, Math.PI * 2);
    context.fill();
    if (blink) return;

    context.fillStyle = PALETTE.playerCloak;
    context.beginPath();
    context.moveTo(p.x - 14, p.y + 14);
    context.quadraticCurveTo(p.x - 16, p.y - 12, p.x, p.y - 16);
    context.quadraticCurveTo(p.x + 16, p.y - 12, p.x + 14, p.y + 14);
    context.closePath();
    context.fill();

    context.fillStyle = PALETTE.playerHood;
    circle(p.x, p.y - 14, 11);
    context.fillStyle = PALETTE.playerSkin;
    circle(p.x + p.facing * 4, p.y - 13, 5);

    // The lantern, held out on the facing side: Ash's own small light.
    const lx = p.x + p.facing * 22;
    const ly = p.y - 2;
    const glow = context.createRadialGradient(lx, ly, 2, lx, ly, 46);
    glow.addColorStop(0, 'rgba(255, 209, 102, 0.5)');
    glow.addColorStop(1, 'rgba(255, 209, 102, 0)');
    context.fillStyle = glow;
    circle(lx, ly, 46);
    context.fillStyle = '#3a2c14';
    context.fillRect(lx - 4, ly - 8, 8, 12);
    context.fillStyle = PALETTE.lantern;
    circle(lx, ly - 2, 4);
  }

  function drawEmbers(state) {
    const phase = displayPhase(state);
    const alpha = phase === 'night' ? 0.9 : phase === 'dusk' ? 0.6 : 0.35;
    for (const ember of embers) {
      const y = ((ember.y - state.elapsed * ember.v) % FIELD.height + FIELD.height) % FIELD.height;
      const x = ember.x + Math.sin(state.elapsed * 0.5 + ember.p) * 14;
      const a = alpha * (0.4 + 0.4 * Math.sin(state.elapsed * 2 + ember.p));
      context.fillStyle = `rgba(255, 170, 80, ${a})`;
      circle(x, y, ember.s);
    }
  }

  // Applies darkness during dusk/night and restores visibility around light
  // sources. This visual pass reinforces firelight safety and night danger.
  function drawNightShade(state) {
    if (state.won) return;
    const phase = displayPhase(state);
    if (phase !== 'night' && phase !== 'dusk') return;

    const darkness = phase === 'night' ? 0.42 : 0.2;
    context.fillStyle = `rgba(8, 12, 30, ${darkness})`;
    context.fillRect(0, 0, FIELD.width, FIELD.height);

    context.globalCompositeOperation = 'lighter';
    for (const fire of state.fires) {
      if (fire.fuel <= 0) continue;
      const glow = context.createRadialGradient(
        fire.x,
        fire.y,
        10,
        fire.x,
        fire.y,
        BUILD.fireLightRadius + 40,
      );
      glow.addColorStop(0, 'rgba(255, 190, 90, 0.22)');
      glow.addColorStop(1, 'rgba(255, 190, 90, 0)');
      context.fillStyle = glow;
      circle(fire.x, fire.y, BUILD.fireLightRadius + 40);
    }

    const p = state.player;
    const lamp = context.createRadialGradient(p.x, p.y, 4, p.x, p.y, 90);
    lamp.addColorStop(0, 'rgba(255, 209, 102, 0.16)');
    lamp.addColorStop(1, 'rgba(255, 209, 102, 0)');
    context.fillStyle = lamp;
    circle(p.x, p.y, 90);
    context.globalCompositeOperation = 'source-over';
  }

  function drawHud(state, objectiveText) {
    const phase = displayPhase(state);
    context.fillStyle = 'rgba(10, 13, 20, 0.72)';
    context.fillRect(0, 0, FIELD.width, 62);
    context.textBaseline = 'top';

    // Health as hearts, hunger as a bar: the two readouts the brief asks for.
    let hx = 24;
    for (let i = 0; i < 5; i += 1) {
      const filled = state.health > i * 20;
      text(filled ? '♥' : '♡', hx, 16, 26, filled ? PALETTE.heart : PALETTE.heartEmpty, 'left');
      hx += 30;
    }
    text('Hunger', 24, 42, 14, PALETTE.muted, 'left');
    context.fillStyle = PALETTE.hungerEmpty;
    context.fillRect(88, 44, 150, 12);
    context.fillStyle = PALETTE.hunger;
    context.fillRect(88, 44, Math.max(0, 150 * (state.hunger / 100)), 12);

    // The day dial in the middle: phase name and the march toward dawn.
    const dialX = FIELD.width / 2;
    text(phase === 'night' ? '☾' : '☀', dialX - 92, 14, 26, PALETTE.gold, 'left');
    text(`Day 1 · ${PHASE_LABEL[phase]}`, dialX - 58, 18, 22, PALETTE.text, 'left');
    const progress = Math.min(1, state.elapsed / DAY.seconds);
    context.fillStyle = 'rgba(255, 255, 255, 0.18)';
    context.fillRect(dialX - 58, 46, 220, 6);
    context.fillStyle = PALETTE.gold;
    context.fillRect(dialX - 58, 46, 220 * progress, 6);

    // Inventory on the right: wood, stone, berries — the small inventory.
    const items = [
      { label: 'Wood', value: state.wood, color: '#b08954' },
      { label: 'Stone', value: state.stone, color: '#9aa5b1' },
      { label: 'Berry', value: state.berry, color: '#e63946' },
    ];
    let ix = FIELD.width - 24;
    for (let i = items.length - 1; i >= 0; i -= 1) {
      const item = items[i];
      const label = `${item.label} ${item.value}`;
      text(label, ix, 20, 20, PALETTE.text, 'right');
      const width = context.measureText(label).width;
      context.fillStyle = item.color;
      context.fillRect(ix - width - 16, 24, 10, 10);
      ix -= width + 34;
    }
    text(`Score ${state.score}`, FIELD.width - 24, 42, 14, PALETTE.muted, 'right');

    // The objective and the toast, low on the screen where they do not cover play.
    if (objectiveText) {
      context.fillStyle = 'rgba(10, 13, 20, 0.66)';
      const w = context.measureText(objectiveText).width + 28;
      context.fillRect(24, FIELD.height - 52, w, 32);
      text(objectiveText, 38, FIELD.height - 44, 18, PALETTE.gold, 'left');
    }
    if (state.toastTimer > 0 && state.toast) {
      text(state.toast, FIELD.width / 2, 74, 20, PALETTE.gold, 'center');
    }
    text(
      'WASD move · E gather / feed fire · B campfire · L lean-to · Q eat · Space scare wolves',
      FIELD.width - 24,
      FIELD.height - 28,
      14,
      PALETTE.muted,
      'right',
    );
  }

  function drawPanel(title, lines, prompt) {
    const height = PANEL.top + lines.length * PANEL.line + PANEL.bottom;
    const x = (FIELD.width - PANEL.width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, PANEL.width, height);
    context.fillStyle = PALETTE.gold;
    context.fillRect(x, y, PANEL.width, 4);
    context.textBaseline = 'alphabetic';
    text(title, FIELD.width / 2, y + 78, 48, PALETTE.text, 'center');
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], FIELD.width / 2, y + PANEL.top + index * PANEL.line, 21, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 38, 23, PALETTE.gold, 'center');
  }

  const TITLE_LINES = [
    'One night on Cinder Isle. Gather by daylight,',
    'raise a campfire before dusk, and hold the dark',
    'until dawn — the ash-wolves fear the firelight.',
    '',
    'WASD / arrows move · E gather or feed the fire',
    'B campfire (5 wood, 3 stone) · L lean-to (8 wood)',
    'Q eat a berry · Space wave the lantern at wolves',
  ];

  /** Paint one frame: the island, then the HUD or a panel for the screen the game is on. */
  // Main frame compositor: clears margins, applies field transform, draws world
  // layers in order, then HUD/panels for the active screen state.
  function draw(state, screen, best, objectiveText) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);

    drawSky(state);
    for (const node of state.nodes) drawNode(node);
    for (const shelter of state.shelters) drawShelter(shelter);
    for (const fire of state.fires) drawFire(fire, state.elapsed);
    for (const wolf of state.wolves) drawWolf(wolf, state.elapsed);
    drawPlayer(state, state.elapsed);
    drawEmbers(state);
    drawNightShade(state);

    if (screen === SCREEN_TITLE) {
      const lines = [...TITLE_LINES];
      lines[3] = best > 0 ? `Best score ${best}` : 'Your first night starts at dawn.';
      drawPanel('EMBERFALL', lines, 'Press Space or click to begin');
      return;
    }

    drawHud(state, objectiveText);
    if (screen === SCREEN_PAUSED) {
      drawPanel('Paused', ['The wolves will wait. The fire will not.'], 'Press P to keep going');
    } else if (screen === SCREEN_OVER) {
      drawPanel(
        'The night took Ash',
        [`Score ${state.score}`, `Best ${best}`, 'The fire died, or the wolves closed in.'],
        'Press Space or click to try again',
      );
    } else if (screen === SCREEN_WIN) {
      drawPanel(
        'Dawn breaks — you survived',
        [`Score ${state.score}`, `Best ${best}`, 'The wolves are gone. The fire held. Ash lives.'],
        'Press Space or click to play again',
      );
    }

    // A low-health warning the player cannot miss.
    if (screen === SCREEN_PLAY && state.health > 0 && state.health < 30) {
      const pulse = 0.1 + 0.08 * Math.sin(state.elapsed * 5);
      context.fillStyle = `rgba(239, 71, 111, ${pulse})`;
      context.fillRect(0, 0, FIELD.width, 10);
      context.fillRect(0, FIELD.height - 10, FIELD.width, 10);
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
