[![make.fun · best-survival-game-20261130-2200](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/aan192/best-survival-game-20261130-2200/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/aan192/best-survival-game-20261130-2200/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)

# Emberfall — One Night on Cinder Isle

A complete, original survival game for make.fun's "Make the best survival game"
bounty. It runs in a desktop browser from static files, with no network request.

**The game, in one line:** Ash the lantern-keeper is stranded on Cinder Isle —
gather emberwood by day, build a campfire before dark, and keep the ash-wolves
at bay until dawn.

- A character on a world with day and night: one full day lasts 150 seconds —
  dawn, day, dusk, then a starlit night. The sky, the light and the ground all
  follow the hour; embers drift through the air.
- Health and hunger readouts: hearts and a hunger bar in the HUD. Hunger drains
  all day; at zero, health drains. Berries restore hunger.
- A small inventory: wood, stone and berries, shown top-right.
- Something gathered: emberwood trees, stones and emberberry bushes — E (or a
  click) gathers them; a spent node regrows.
- Something built: a campfire (5 wood, 3 stone) whose light holds the wolves
  off, and a lean-to (8 wood) that slowly restores health. Wood is both fuel
  and building material — feed the fire (E) or save the wood, but not both.
- A threat on screen: ash-wolves come at dusk, circle the firelight, and tear
  at Ash outside it. Wave the lantern (Space, 1 wood) to send them running.
  Survive to dawn and you win.

**Controls:** WASD / arrows move · E gather or feed the fire · B campfire ·
L lean-to · Q eat a berry · Space scare wolves · P pause. Mouse: click a node
to gather it, a fire to feed it, a wolf to scare it, or anywhere to walk there.

**Play it:** `node serve.ts`, then open http://localhost:8080.

**Screenshots:** `screenshots/` holds four real renders of the game's own code,
staged by `game/src/shots.js` (`?shot=day|dusk|night|dawn&seed=1`, see
`shots.json`): day gathering, the campfire at dusk, wolves circling the fire
at night, and dawn breaking on a survived night. The first by name is the cover.

**Hand in:** `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts` writes
`game/`, `screenshots/` and `dossier.json` to `out/`.

**Source, one job per file:** `game/src/config.js` (tuning and palette),
`world.js` (rules and state), `render.js` (drawing), `input.js` (keyboard and
pointer), `audio.js` (synthesised sounds), `shots.js` (screenshot scenes),
`main.js` (boot and the one loop), `random.js` (seeded island).
