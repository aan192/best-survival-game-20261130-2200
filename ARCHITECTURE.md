# Emberfall Architecture

This document explains how the repository is organized, how the game executes at runtime, and where to make changes safely. It is descriptive documentation only; it does not change gameplay.

## Repository map

| Path | Purpose |
| --- | --- |
| `game/` | The playable browser game. Everything under this directory is what a player or screenshot harness loads. |
| `game/index.html` | Minimal HTML shell: canvas, hidden status line, and module entry point. |
| `game/src/` | Game implementation, split by responsibility. |
| `main.ts` | Packaging entry for make.fun. Copies deliverables into the output directory and builds `dossier.json`. |
| `serve.ts` | Small local static server for development; serves only `game/`. |
| `vendor/makefun-game.ts` | Vendored dossier builder used by `main.ts`. Treat as third-party kit code. |
| `screenshots/` | Real renders captured from the game. The first file by name is the cover image. |
| `shots.json` | Screenshot manifest mapping output names to deterministic shot queries. |

## Runtime flow

1. **Boot (`game/src/main.js`)**  
   The browser loads `index.html`, which imports `main.js`. Boot code reads URL params, creates the seeded random source, constructs world/render/input/audio systems, and chooses either normal play or screenshot staging.

2. **Input (`game/src/input.js`)**  
   Keyboard and pointer events are translated into two forms: continuous steering (`steer()`) and one-shot action flags (`takeActions()`). One-shot actions are consumed once so a press cannot be applied twice.

3. **Simulation (`game/src/world.js`)**  
   `createWorld()` owns mutable game state. `step(dt, input)` advances the simulation by a fixed timestep and returns event flags. The world is authoritative for rules: movement bounds, gathering, crafting/building, hunger/health, fire fuel, wolf behavior, win/loss conditions, and score.

4. **Presentation (`game/src/render.js`)**  
   The renderer draws the current world state to a fixed logical canvas. It does not mutate rules. Visual details such as sky color, darkness overlay, HUD, and panels are derived from state.

5. **Audio (`game/src/audio.js`)**  
   Audio is synthesized with WebAudio. Calls are best-effort and guarded so missing audio support or suspended contexts do not affect gameplay.

6. **Screenshot staging (`game/src/shots.js`)**  
   Shot mode runs deterministic autopilot steps against the real world rules, then paints the requested scene. This keeps screenshots representative of actual gameplay.

## Fixed-step loop

The main loop uses an accumulator:

- `requestAnimationFrame` provides wall-clock time.
- Elapsed time is clamped by `MAX_FRAME` to avoid replaying long stalls.
- While accumulated time is at least `STEP`, the world advances by `STEP`.
- One-shot inputs are applied to the first simulation step in a frame; later catch-up steps keep steering but clear one-shot actions.

This keeps simulation stable across frame rates while preserving responsive input.

## State and event boundaries

`world.js` exposes event bit flags (`EVENT_GATHER`, `EVENT_BUILD`, etc.). `main.js` interprets them as side effects:

- play sounds,
- announce important changes for screen readers,
- transition screens on win/loss.

This separation keeps rule logic testable and avoids coupling simulation to browser APIs.

## Determinism

Determinism matters for screenshots and debugging:

- `random.js` provides a seeded PRNG.
- `?seed=N` selects the island seed.
- `?shot=...&seed=...` stages a repeatable scene.
- Renderer background elements (stars, tufts, embers) use fixed internal seeds so visuals are stable.

## Extension points

When adding features, prefer the existing boundaries:

- **New tuning value or color:** `game/src/config.js`.
- **New rule/state behavior:** `game/src/world.js`, with event flags if UI/audio needs to react.
- **New control:** `game/src/input.js`, then map it in `main.js`.
- **New visual:** `game/src/render.js`, driven by state.
- **New sound cue:** `game/src/audio.js`, triggered from `main.js` event handling.
- **New screenshot scene:** `game/src/shots.js` and `shots.json`.

## Packaging and dossier

`main.ts` is the make.fun packaging path. It copies `game/` and `screenshots/` into `MAKEFUN_OUTPUT_DIR` (or `/output`), then writes `dossier.json` through the vendored builder. The builder enforces caps and emits detailed refusal diagnostics on stderr when packaging cannot produce a valid dossier.

For local packaging:

```bash
mkdir -p out
MAKEFUN_OUTPUT_DIR=out node main.ts
```

For local play:

```bash
node serve.ts
# open http://localhost:8080
```

## Player's strategy guide for Emberfall

This section is written from the rules in `config.js` and `world.js`. It is a player-facing guide, not a code contract, but every number here matches the current tuning.

### The opening minute: what to gather first and why

The first minute of the 150-second day is your only low-pressure window. Dawn runs from 0s to 10s and day continues until 90s, so early movement should be spent building the resource base for your first campfire, not wandering.

- **Gather wood first, then stone.** A campfire costs **5 wood + 3 stone** (`BUILD.fireWood`, `BUILD.fireStone`). Trees and rocks both take 3 hits and regrow after 45 seconds, so you cannot rely on one perfect node forever.
- **Pick a fire site while harvesting.** You need room to work: the build fails if you are within 90 units of another fire. Building the fire places it slightly ahead of Ash (`player.facing * 44, +26`), so face the spot you want.
- **Do not over-harvest berries before the fire exists.** Berries restore **30 hunger** each, but hunger drains slowly at 0.42/s and your max is 100. Early berries are useful insurance; early fire materials are survival-critical.
- **Target a simple opening budget:** 5 wood and 3 stone as fast as possible, with a small wood reserve afterward. The objective text in-game nudges this exact priority: gather until you can press `B`.

### The fire economy: your real clock

The campfire is not just warmth; it is the timer that decides whether night is survivable.

- **Build cost:** 5 wood + 3 stone. The fire starts with **30 seconds of fuel**.
- **Feeding:** pressing `E` near a fire spends **1 wood** and adds **15 seconds** of fuel, capped at **60 fuel**. A dead fire can also be rekindled by feeding it, which is why keeping at least one spare log matters.
- **Why you never let it die at night:** night begins at 110s and runs to 150s. If Ash is outside firelight during night, cold drains **1.6 health per second** (`VITALS.freezeDrain`). A dead fire also removes the main wolf deterrent: wolves circle firelight when both they and Ash are in it, but they will chase through darkness.
- **Practical rule:** treat fire fuel as a budgeted resource, not an emergency button. Feed before it dips dangerously low, especially when you expect to be harvesting nearby. The world even prioritizes feeding a low fire (<25 fuel) over gathering a nearby node when you press `E`.

### The lean-to decision: healing versus fuel

The lean-to costs **8 wood** and creates a healing aura with a **70-unit heal radius**. While standing inside that radius, Ash heals at **2.0 health per second**, up to 100 health.

- **When it is worth it:** build a lean-to after your fire is stable and you have enough wood to keep it fed through night. It is strongest when you expect chip damage from wolves, starvation recovery mistakes, or risky foraging runs.
- **When to skip it:** if buying the lean-to would leave the fire unfed, do not build it. Healing is irrelevant if the fire dies and cold starts ticking. Eight wood is more than half a fresh fire's build wood cost and represents multiple night feeds.
- **Placement tip:** put it close enough to your fire route that you can rest between gathers, but not so close that building space becomes awkward. Shelters cannot be placed within 110 units of another shelter.

### Berry management: food is steady, not urgent

Emberberries are the hunger solution. Eating one berry restores **30 hunger** (`VITALS.berryFood`), and hunger drains at **0.42 per second**. Starvation starts at 0 hunger and deals **2.0 health per second**.

- **When to eat:** eat when hunger has dropped enough that a 30-point refill is not wasted. Eating at 100 hunger does nothing. A good habit is to eat around 60-70 hunger or before a risky night phase where you cannot afford starvation on top of other damage.
- **When not to eat:** do not spend movement during a wolf chase just to top off hunger. Survive the hit window first; berries can wait.
- **Bush rhythm:** bushes have 3 hits and regrow after 45 seconds. Grab berries during safe daylight routes, not as a panic night detour. A small berry stockpile gives you flexibility if you take damage and need to focus on fire.

### Wolf tactics: wood, light, and space

Ash-wolves define dusk and night. They spawn around dusk/night, up to **4 wolves at night** (`WOLF.maxNight`), move at **118 speed**, and deal **12 damage** on contact with **170 knockback**. After being hit, Ash gets **1.5 seconds of invulnerability**.

- **Torch is a panic tool, not a plan.** Waving the torch costs **1 wood** (`WOLF.torchWood`), has a **175 range** (`WOLF.torchRange`), a **2.0s cooldown**, and makes affected wolves flee for **5 seconds** (`WOLF.fleeSeconds`). Use it when a wolf closes inside your safe space or when you are caught away from fire.
- **Firelight is the shield.** If a wolf is in firelight and Ash is also in firelight, the wolf circles the fire edge instead of pressing the attack. This makes a burning campfire more reliable than repeated torch waves.
- **Respect the 12-damage hit.** One hit is survivable; two quick hits without grace would be deadly. The 1.5s invulnerability gives breathing room, but knockback can push you out of position, sometimes away from firelight.
- **Do not fight every wolf.** Scaring gives 15 score, but spending wood on torches can starve the fire. In night, preserving fuel usually beats chasing score.

### Score breakdown and a realistic path to 1600+

The score system rewards preparation and survival, but the biggest prize is simply reaching dawn.

| Action | Score | Notes |
| --- | ---: | --- |
| Gather | 10 | Each successful node gather: wood, stone, or berry. |
| Build fire | 50 | One-time milestone per fire built. |
| Build shelter | 40 | One-time milestone per lean-to built. |
| Scare wolf | 15 | Per wolf affected by a torch wave. |
| Survive | 500 | Awarded on victory at 150 seconds. |

**A realistic 1600+ route** looks like disciplined daylight harvesting plus a clean night:

1. **Daylight gathering (about 70-90 points worth of actions):** gather roughly 70-90 times across the day while rotating through trees, rocks, and bushes. At 10 points each, 80 gathers is 800 score. This is plausible if you keep moving and avoid idle time.
2. **Build the essentials:** one campfire (+50) and one lean-to (+40) gives +90. If you build a second fire only when truly needed, that's another +50, but do not force it.
3. **Controlled wolf scares:** scare 8 wolves over dusk/night at 15 each for +120. Use torches only when wolves are actually in range; random waving wastes wood.
4. **Survive to dawn:** +500. This is the largest single award and should be treated as mandatory.

Putting that together: 800 (gathers) + 50 (fire) + 40 (lean-to) + 120 (8 scares) + 500 (survive) = **1610**. The path is not about perfect combat; it is about efficient gathering early, a stable fire economy all night, and using the torch only when it protects both Ash and your fuel plan. If you have extra wood late, a few more scares or gathers can push the score higher, but never at the cost of letting the fire hit zero.

## Reading the HUD and controls

This section describes what the on-screen interface tells you during a run and how each input maps to an in-game action. It is meant as a player-facing reading guide; the underlying rules and values live in the simulation and config.

### HUD elements

**Five hearts (health).**  
The row of hearts represents Ash's current health. The game tracks health on a 0-100 scale, and the hearts are a visual summary of that pool. A direct wolf hit costs **12 health**, so a single encounter is noticeable but not immediately fatal. Because health can also be lost to cold or starvation, the hearts are your overall safety margin, not just a combat meter.

**Hunger bar.**  
The hunger bar shows how much food reserve Ash has left. Hunger drains over time at a steady pace, so the bar is always moving slowly downward during normal play. Letting it empty is dangerous because starvation begins dealing health damage. Eating a berry refills a chunk of hunger, making the bar the main indicator for when to spend food.

**Wood, stone, and berry counters.**  
These counters show the resources currently in your inventory. Wood is the flexible survival currency: it is needed for campfires, lean-tos, fire feeding, and torch waves. Stone is primarily a campfire building material. Berries are your food supply for restoring hunger. Watching these counters together helps you decide whether you can afford to build, feed, scare, or eat.

**Phase banner and progress bar.**  
The phase banner names the current part of the survival cycle, such as dawn, day, dusk, or night. The progress bar gives a sense of how far the run has advanced through the full timed session. Together they answer the strategic question "how much time do I have left?" — a stable camp before night is very different from being caught unprepared when the banner shifts.

**Score and best score.**  
The score display tracks points earned in the current run through actions like gathering, building, scaring wolves, and surviving to dawn. The best score records the strongest result you have achieved, giving you a target to beat across attempts. Score is useful feedback, but it should usually follow survival decisions rather than replace them.

