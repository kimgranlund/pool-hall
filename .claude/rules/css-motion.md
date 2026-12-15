---
paths:
  - "index.html"
  - "src/view/**"
  - "src/main.js"
---
# CSS motion and rendering

The table is drawn by DOM and CSS from one `requestAnimationFrame` loop (`src/main.js`); nothing on the table is a CSS
animation. Every rule below came out of a measured break (the CSS motion audit, Dec 2026). Measure a change with
`node tools/perf-break.js base 3` (frame cost per variant) and `node tools/perf-paints.js` (which elements repaint).
`tests/css-motion.test.js` fails when the checkable rules here are broken.

## Per-frame writes

- Move things with `transform` (and `opacity`) on their own layer (`will-change: transform`). Never `left`, `top`,
  `width`, `height` or margins in the frame loop: they cost layout. Size an element once, then `scale` it, as the
  stripe caps do (`renderStripe` in `src/view/balls.js`). Known exceptions: the motion-blur rings and the cue.
- Write a style only when its drawn value changes, at a step below what shows (whole percent of a ball). A changed
  gradient, custom property or text repaints its element; see `lightBall` and `putText` in `src/view/hud.js`.
- Never read layout (`getBoundingClientRect`, `clientWidth`, `offset*`) inside the frame, or only while the thing
  that needs it shows (the pod). A read after a write forces layout mid-frame.

## Layers and effects

- No `filter`, `mix-blend-mode`, `backdrop-filter`, `clip-path` or `mask` on an ancestor of moving layers: the
  effect is redrawn over its whole box every frame. The table's drop shadow is a `box-shadow` on `.table::before`
  for this reason. The light map's blend groups are the one deliberate exception (see the write-up).
- Static effects (rails, cushions, pockets) may use filters and blends: they paint once.
- Keep `will-change` on what actually moves; each layer costs layerize and commit time every frame.

## Off-screen and reduced motion

- Content below the game (`#writeup`) keeps `content-visibility: auto`; without it every frame repaints the write-up.
- UI transitions and keyframes animate only `transform` and `opacity` (hover colour changes excepted).
- Under `prefers-reduced-motion: reduce`, decorative motion stops or becomes a fade (sink transition, thinking
  pulse, end card, tray roll-in, smooth scroll). Ball motion is the game and stays.
- Read a media query from one `matchMedia` object, not a new one per frame.
