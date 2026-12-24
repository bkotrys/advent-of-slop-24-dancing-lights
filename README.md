# The Light Made Me Do It

A small game for the browser, made for day 24, "Dancing lights", of [Advent of AI Slop](https://advent-of-slop.quesma.com).

**Play it: https://bkotrys.github.io/advent-of-slop-24-dancing-lights/**

You are a UFO with one disco light above a sleeping town. Whoever the light touches has to dance: a cow in a tutu, a
grandmother on her head, a policeman, a burglar, the statue in the square, the bins, the street lamps. When the light
moves on, they stop, look around and pretend that nothing happened.

- Move the mouse, or a finger, to move the light. Go to the edge of the picture to fly along the street.
- Hold the button, or hold a finger still, to lift the dancers into the air.
- The arrow keys and the space bar do the same.
- Every dancer plays one instrument. Keep the light on them for a few seconds and they never stop again. When the whole
  town is awake, there is a party.
- Sound is on. Most browsers keep a page silent until the first click or key, and the page tells you when that is so.
  M, or the button in the corner, mutes it.

There are coloured lights that move and pulse with the music, twice a second.

## Sources

- Plaster, plank and linen surfaces: scans from [Poly Haven](https://polyhaven.com),
  [CC0](https://polyhaven.com/license): [clay_plaster](https://polyhaven.com/a/clay_plaster),
  [raw_plank_wall](https://polyhaven.com/a/raw_plank_wall), [rough_linen](https://polyhaven.com/a/rough_linen).
- Drawing: [three.js](https://threejs.org).

The town, the dancers, their steps, the music and every other sound are made by the code in `src/` and `bake/`.

## How it was made

Model: Claude Opus 5.6. Agent: Claude Code. Tokens: about 330,000 written and 1.0 million read, plus 20 million read from cache.

## Commands

```sh
pnpm install
pnpm dev      # http://localhost:5173/
pnpm build    # typecheck and build to dist/
pnpm bake     # makes the shapes and the music in public/a again; needs ffmpeg
```
