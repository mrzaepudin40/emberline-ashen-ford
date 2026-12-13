# Emberline — Wardens of the Ashen Ford

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/mrzaepudin40/emberline-ashen-ford/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/mrzaepudin40/emberline-ashen-ford/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

A complete, original turn-based tactics game for the make.fun
"Make the best turn-based tactics game" bounty
([bounty page](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)).

Five wardens hold a volcanic river ford against the cinder-spawn across
three encounters. Every unit acts in a visible speed-based turn order:
move over terrain that matters — basalt high ground, ash thickets, the
slow ford, lantern shrines, and ember vents that erupt every third round
with a flashing warning — then strike with a full damage forecast that
names every modifier (cover, flanking, lantern aura, blindness) before
you commit. Kael the Warden shoves foes onto vents and stuns them; Sera
rains burning embers over a 3x3; Mira mends and slows; Orin blinds with
Dawnflare and shields allies; Nyx shadowsteps into flanks. Enemy AI
weighs expected damage, kills, cover and vent danger. Win an encounter,
choose one of three boons, and face the Herald of Cinders. All art is
drawn in code, all sound is synthesised with WebAudio, and the game runs
offline from static files with no build step.

## Play

Serve it locally, then open http://127.0.0.1:8099:

```sh
node serve.ts
```

Or just open `game/index.html` in desktop Chrome.

- **Mouse:** click blue dots to move, red-bracketed foes to attack;
  hover any foe for its forecast
- **Keys:** arrows/WASD cursor · Enter confirm · 1 ability ·
  Space end turn · Esc cancel · H help · M mute
- **Goal:** clear all three encounters; lose if all five wardens fall

## Structure

- `game/src/config.js` — terrain, classes, encounters, boons (data only)
- `game/src/engine.js` — initiative, movement, forecasts, abilities, AI
- `game/src/render.js` — board, silhouettes, overlays, panel, overlays UI
- `game/src/main.js` — input and screen flow
- `game/src/audio.js` — synthesised sound effects
- `game/src/shots.js` — staged screenshot scenes from real game states
- `main.ts` — hand-in program writing the dossier via `vendor/makefun-game.ts`

MIT licensed. Seeded battles replay from `?seed=N` (default 7).
