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
