// Emberfall — every tuning number and colour in one place. The playfield is a fixed
// 1280x720 logical area; the renderer scales it to the window, so no rule below
// depends on the screen size. One full day on Cinder Isle lasts DAY_SECONDS:
// gather by daylight, raise a fire before dusk, and hold the dark until dawn.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Dawn 0-10, day 10-90, dusk 90-110, night 110-150, then dawn breaks and you win. */
export const DAY = { seconds: 150, dawnEnd: 10, dayEnd: 90, duskEnd: 110 };

export const PLAYER = {
  radius: 16,
  speed: 265,
  invulnerable: 1.5,
  gatherRange: 104,
  gatherCooldown: 0.35,
};

/** Health and hunger: hunger drains slowly all day; at 0 hunger, health drains. */
export const VITALS = {
  healthMax: 100,
  hungerMax: 100,
  hungerDrain: 0.42,
  starveDrain: 2.0,
  freezeDrain: 1.6,
  shelterHeal: 2.0,
  berryFood: 30,
};

/** What a node gives, and how many hits it takes before it is spent. */
export const NODE = {
  hits: 3,
  regrowSeconds: 45,
  treeCount: 8,
  rockCount: 6,
  bushCount: 6,
};

/** Building costs and what they do. Wood is both fuel and building material: the trade-off. */
export const BUILD = {
  fireWood: 5,
  fireStone: 3,
  fireFuelSeconds: 30,
  feedWoodSeconds: 15,
  fireFuelMax: 60,
  fireLightRadius: 150,
  shelterWood: 8,
  shelterRadius: 78,
  shelterHealRadius: 70,
};

/** Ash-wolves: they come at dusk, fear firelight, and leave at dawn. */
export const WOLF = {
  speed: 118,
  maxNight: 4,
  damage: 12,
  knockback: 170,
  torchRange: 175,
  torchWood: 1,
  torchCooldown: 2.0,
  fleeSeconds: 5,
};

export const SCORE = { gather: 10, buildFire: 50, buildShelter: 40, scare: 15, survive: 500 };

export const PALETTE = {
  backdrop: '#0d0f14',
  skyDawn: ['#f7b267', '#e07a5f', '#7d5a80'],
  skyDay: ['#7ec8e3', '#a8d8ea', '#d8ecf3'],
  skyDusk: ['#f4845f', '#b56576', '#5d4a7a'],
  skyNight: ['#0b1026', '#141b3d', '#1e2a52'],
  sun: '#ffd166',
  moon: '#f4f1de',
  star: '#ffffff',
  groundDay: '#5d7a45',
  groundNight: '#2c3a2a',
  groundDawn: '#6b7a4a',
  pond: '#4a90b8',
  pondNight: '#1d3a52',
  treeTrunk: '#6b4a2f',
  treeLeaf: '#e07b39',
  treeLeaf2: '#c85a2e',
  rock: '#8d99ae',
  rockDark: '#6c757d',
  berryBush: '#3d6b35',
  berry: '#e63946',
  playerCloak: '#2a6f6b',
  playerHood: '#1d4e4a',
  playerSkin: '#f2c9a0',
  lantern: '#ffd166',
  wolf: '#7a7568',
  wolfDark: '#57534a',
  wolfEye: '#ff5d5d',
  fireCore: '#ffd166',
  fireMid: '#f4845f',
  fireEdge: '#e4572e',
  shelterWood: '#8a5a33',
  shelterHide: '#c9a86a',
  heart: '#ef476f',
  heartEmpty: '#3a3f4a',
  hunger: '#ffb703',
  hungerEmpty: '#3a3f4a',
  panel: 'rgba(16, 20, 28, 0.88)',
  text: '#f4f1de',
  muted: '#b8b8a8',
  gold: '#ffd166',
  danger: '#ef476f',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'emberfall.best';
