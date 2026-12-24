# The Light Made Me Do It

A small game for the browser, made for day 24, "Dancing lights", of [Advent of AI Slop](https://advent-of-slop.quesma.com).

**Play it: https://bkotrys.github.io/advent-of-slop-24-dancing-lights/**

You are a UFO with one disco light above a sleeping town. Whoever the light touches has to dance: a cow in a tutu, a
grandmother on her head, a policeman, a burglar, a cook, the statue in the square, the bins, the street lamps, a small
car, the water in the fountain. When the light moves on, they stop, look around and pretend that nothing happened.

- Move the mouse, or a finger, to move the light. Go to the edge of the picture to fly along the street.
- Hold the button, or hold a finger still, to lift the dancers into the air.
- The arrow keys and the space bar do the same.
- Every dancer plays one instrument. Keep the light on them for a few seconds and they never stop again. When the whole
  town is awake, there is a party.
- Sound is on. Most browsers keep a page silent until the first click or key. The town waits until the music plays: one
  click, tap or key turns it on. M, or the button in the corner, mutes it, and the town waits again.

There are coloured lights that move and pulse with the music, twice a second.

## Sources

All scans are from [Poly Haven](https://polyhaven.com), [CC0](https://polyhaven.com/license).

- Surfaces: [cobblestone_floor_08](https://polyhaven.com/a/cobblestone_floor_08), [clay_roof_tiles_02](https://polyhaven.com/a/clay_roof_tiles_02),
  [castle_brick_07](https://polyhaven.com/a/castle_brick_07), [red_brick_03](https://polyhaven.com/a/red_brick_03),
  [painted_plaster_wall](https://polyhaven.com/a/painted_plaster_wall), [worn_plaster_wall](https://polyhaven.com/a/worn_plaster_wall),
  [stone_wall_04](https://polyhaven.com/a/stone_wall_04), [weathered_brown_planks](https://polyhaven.com/a/weathered_brown_planks),
  [green_metal_rust](https://polyhaven.com/a/green_metal_rust), [corrugated_iron_02](https://polyhaven.com/a/corrugated_iron_02),
  [leafy_grass](https://polyhaven.com/a/leafy_grass), [poly_wool_herringbone](https://polyhaven.com/a/poly_wool_herringbone),
  [rough_linen](https://polyhaven.com/a/rough_linen).
- Things and plants: [street_lamp_02](https://polyhaven.com/a/street_lamp_02), [wine_barrel_01](https://polyhaven.com/a/wine_barrel_01),
  [planter_pot_clay](https://polyhaven.com/a/planter_pot_clay), [painted_wooden_bench](https://polyhaven.com/a/painted_wooden_bench),
  [shrub_02](https://polyhaven.com/a/shrub_02), [shrub_03](https://polyhaven.com/a/shrub_03),
  [grass_medium_02](https://polyhaven.com/a/grass_medium_02), [dandelion_01](https://polyhaven.com/a/dandelion_01),
  [flower_gazania](https://polyhaven.com/a/flower_gazania).
- Leaves, twigs and bark: [fir_tree_01](https://polyhaven.com/a/fir_tree_01), [island_tree_02](https://polyhaven.com/a/island_tree_02). The trees themselves are grown by the code.
- Drawing: [three.js](https://threejs.org).

The town, the dancers, their steps, the music and every other sound are made by the code in `src/` and `bake/`.

## How it was made

Model: Claude Opus 5.6. Agent: Claude Code. Tokens: about 510,000 written and 1.6 million read, plus 33 million read from cache.

## Commands

```sh
pnpm install
pnpm dev      # http://localhost:5173/
pnpm build    # typecheck and build to dist/
pnpm bake     # makes the shapes and the music in public/a again; needs ffmpeg
bash bake/pack.sh <folder>   # packs downloaded scans into public/a; needs ffmpeg
```
