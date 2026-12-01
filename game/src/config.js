// Emberfall — every tuning number and colour in one place. The playfield is a fixed
// 1280x720 logical area; the renderer scales it to the window, so no rule below
// depends on the screen size. One full day on Cinder Isle lasts DAY_SECONDS:
// gather by daylight, raise a fire before dusk, and hold the dark until dawn.

/**
 * How these numbers interact (read this before retuning anything)
 * ---------------------------------------------------------------
 * The constants are tuned as a budget, not individually. The economy closes like
 * this: a tree yields `NODE.hits` logs per regrow cycle, a campfire consumes
 * `BUILD.fireWood` logs to raise and `BUILD.feedWoodSeconds` of burn per log fed,
 * and a night of any real length needs roughly `fireFuelSeconds` plus several
 * feeds. Spend the same logs on a lean-to or on torches and the fire will not
 * reach dawn — that tension is the game, so moving one cost silently moves the
 * difficulty of all three options at once.
 *
 * Time is expressed in seconds of real play throughout (no frame counts), so
 * `PLAYER.gatherCooldown`, `WOLF.torchCooldown`, `VITALS.*Drain` and the fuel
 * fields are all comparable, and the fixed `STEP` keeps them frame-rate free.
 *
 * Colour keys are add-only by convention: render.js reads them by name, so
 * removing a key breaks drawing while changing a value only restyles. The sky
 * triples (`skyDawn` … `skyNight`) are ordered top-to-bottom gradients.
 */
export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

// DAY tuning:
// - `seconds` is the full match length; reaching it alive is the victory condition.
// - `dawnEnd`, `dayEnd`, and `duskEnd` partition that timeline into named phases.
// - Pushing dusk earlier increases pressure; extending day gives more gathering time.
// - Phase boundaries also drive sky color, wolf spawning window, and objective text.
export const DAY = { seconds: 150, dawnEnd: 10, dayEnd: 90, duskEnd: 110 };

// PLAYER tuning:
// - `radius` affects collision feel against wolves and spacing around objects.
// - `speed` sets traversal pace; higher values make the island feel smaller.
// - `invulnerable` gives post-hit grace time to prevent rapid repeated damage.
// - `gatherRange` controls how close Ash must be to interact with nodes/fires.
// - `gatherCooldown` rate-limits harvesting and feeding actions.
export const PLAYER = {
  radius: 16,
  speed: 265,
  invulnerable: 1.5,
  gatherRange: 104,
  gatherCooldown: 0.35,
};

// VITALS tuning:
// - `healthMax`/`hungerMax` define the HUD scale and upper clamps for recovery.
// - `hungerDrain` is the baseline survival tax; `starveDrain` applies at zero hunger.
// - `freezeDrain` punishes being outside firelight during night.
// - `shelterHeal` is the lean-to regeneration rate when standing nearby.
// - `berryFood` determines how valuable foraging bushes are for sustain.
export const VITALS = {
  healthMax: 100,
  hungerMax: 100,
  hungerDrain: 0.42,
  starveDrain: 2.0,
  freezeDrain: 1.6,
  shelterHeal: 2.0,
  berryFood: 30,
};

// NODE tuning:
// - `hits` is the number of successful gathers before a resource node is depleted.
// - `regrowSeconds` controls replenishment cadence after depletion.
// - Count values shape island density and route planning: trees/rocks/bushes
//   influence wood economy, building pace, and food availability.
export const NODE = {
  hits: 3,
  regrowSeconds: 45,
  treeCount: 8,
  rockCount: 6,
  bushCount: 6,
};

// BUILD tuning:
// - Campfire costs (`fireWood`, `fireStone`) gate the first major safety milestone.
// - `fireFuelSeconds`, `feedWoodSeconds`, `fireFuelMax` define burn economy.
// - `fireLightRadius` is both safety radius against wolves and cold protection area.
// - Lean-to cost/radii (`shelterWood`, `shelterRadius`, `shelterHealRadius`)
//   control how much investment healing infrastructure requires.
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

// WOLF tuning:
// - `speed` and `maxNight` set chase pressure and crowding during the night.
// - `damage` and `knockback` determine how punishing a contact hit is.
// - Torch fields (`torchRange`, `torchWood`, `torchCooldown`, `fleeSeconds`)
//   price the active defense option against saving wood for fuel/building.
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

// SCORE tuning:
// - Small rewards encourage routine actions (gather/scare) during play.
// - Build bonuses reward preparation milestones.
// - The large `survive` award makes reaching dawn the dominant objective.
export const SCORE = { gather: 10, buildFire: 50, buildShelter: 40, scare: 15, survive: 500 };

// Deliberately one flat palette rather than per-module colour choices: the HUD,
// the world and the end screens must agree on what "danger" or "gold" looks like.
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
