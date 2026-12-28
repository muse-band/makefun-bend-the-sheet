# Bend the Sheet — sweep-carved ice curling

![make.fun](https://make.fun/badge/best-curling-game-20261228-2125.svg)
![rank](https://make.fun/badge/best-curling-game-20261228-2125/muse-band/makefun-bend-the-sheet/rank.svg)
![reward](https://make.fun/badge/best-curling-game-20261228-2125/muse-band/makefun-bend-the-sheet/reward.svg)

Entry for the [make.fun best curling game bounty](https://make.fun/c/best-curling-game-20261228-2125).

**Every sweep carves the ice.** Brushing does not just save one stone: it melts
a glossy lane into the sheet, and later stones that enter the lane slide
further and get tugged along its direction. Carve a road to the button — or
accidentally pave one for your opponent.

## The game

- Complete curling: 4 ends (2/4/6 selectable), 12 stones an end, alternating
  throws, hammer (last-stone advantage) rotating to the team that did not
  score, blank ends keep the hammer.
- Real rules in play: hog-line violations remove the stone, the free-guard
  zone protects early guards from takeouts, only stones closer than the
  opponent's best count.
- Aim with the mouse, set handle/curl with A/D, hold Space (or mouse) for
  weight on a Guard/Draw/Takeout meter, release to throw, then scrub to sweep.
  Sweeping cuts friction, straightens curl, and carves the melt lane.
- The AZURE skip reads the house: draws, guards a lead, freezes, and takes
  out counting stones, at Club/Pro/World difficulty. It sweeps its own stones
  — and its lanes stay on the ice too.
- Broadcast HUD: arena scoreboard grid, end/hammer/stones, house close-up
  inset with counting stones ringed in gold, weight/curl/sweep meters,
  skip's-call commentary. Parametric WebAudio: granite rumble, stone clack,
  brush swish, crowd swell. No assets, no network, no libraries.

## Run it

Open `game/index.html` in a desktop browser, or serve it:

```
node serve.ts        # http://localhost:8080
```

Hand-in (copies `game/` + `screenshots/` to `/output`, writes `dossier.json`):

```
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Structure

- `game/src/config.js` — sheet geometry, physics constants, weight zones
- `game/src/physics.js` — friction, curl, melt-lane effects, collisions
- `game/src/scoring.js` — house scoring, hammer, hog/free-guard rules
- `game/src/ai.js` — the opposing skip's shot selection
- `game/src/render.js` — arena, sheet from above, stones, brush trail, HUD
- `game/src/audio.js` — synthesized rink sounds
- `game/src/main.js` — match flow, input, sweeping, screenshot scenes

MIT licensed. Original names, art and sounds.
