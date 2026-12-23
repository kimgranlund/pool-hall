---
paths:
  - "index.html"
  - "styles/**"
  - "src/view/**"
  - "src/main.js"
---
# CSS motion and rendering

The table is drawn by DOM and CSS from one `requestAnimationFrame` loop (`src/main.js`); nothing on the table is a CSS
animation. Every rule below came out of a measured break (the CSS motion audit, Dec 2026). Measure a change with
`node tools/perf-break.js base 3` (frame cost per variant) and `node tools/perf-paints.js` (which elements repaint).
Each rule below is marked **tested** (naming its case in `tests/css-motion.test.js`, which also plants a fault per
case to prove it can fail) or **review only** (checked by reading the diff and by `perf-break`).

## Per-frame writes

- Move things with `transform` (and `opacity`) on their own layer (`will-change: transform`). Never `left`, `top`,
  `width`, `height` or margins in the frame loop: they cost layout. Size an element once, then `scale` it, as the
  stripe caps do (`renderStripe` in `src/view/balls.js`). Known exceptions: the motion-blur rings and the cue.
  Tested for the stripe caps' size writes only ("stripe caps turn by transform only", "stripe caps are sized only when
  the radius changes"); `left`/`top` and every other element are review only.
- Write a style only when its drawn value changes, at a step below what shows (whole percent of a ball). A changed
  gradient, custom property or text repaints its element; see `lightBall` and `putText` in `src/view/hud.js`. Review only.
- Never read layout (`getBoundingClientRect`, `clientWidth`, `offset*`) inside the frame, or only while the thing
  that needs it shows (the pod). A read after a write forces layout mid-frame. Review only.

## Layers and effects

- No `filter`, `mix-blend-mode`, `backdrop-filter`, `clip-path` or `mask` on an ancestor of moving layers: the
  effect is redrawn over its whole box every frame. The table's drop shadow is a `box-shadow` on `.table::before`
  for this reason. The light map's blend groups are the one deliberate exception (see the write-up). Tested on
  `.table` ("no filter, blend or mask on .table, which holds the moving balls", "the table shadow stays a box-shadow on
  .table::before"); other ancestors are review only.
- Static effects (rails, cushions, pockets) may use filters and blends: they paint once. (A permission, nothing to test.)
- Keep `will-change` on what actually moves; each layer costs layerize and commit time every frame. Review only.

## Off-screen and reduced motion

- Content below the game (`#writeup`) keeps `content-visibility: auto`; without it every frame repaints the write-up. Tested
  ("the write-up is skipped while off screen").
- UI transitions and keyframes animate only `transform` and `opacity` (hover colour changes excepted). Keyframes tested
  ("keyframes animate only transform and opacity"); transitions review only.
- Under `prefers-reduced-motion: reduce`, decorative motion stops or becomes a fade (sink transition, thinking
  pulse, end card, tray roll-in, smooth scroll). Ball motion is the game and stays. Review only.
- Read a media query from one `matchMedia` object, not a new one per frame. Review only.
