# src/view: working here

Read `.claude/rules/css-motion.md` before touching anything drawn per frame, and run the `profile-break` skill for any
rendering change (the pull request reports frame cost before and after). Colours, fonts, corner radii and font sizes
of the chrome come from `tokens.json` (AGENTS.md says how).

## Invariants

- The view imports no other layer at runtime, only types (`tests/boundaries.test.js`). Everything it shows arrives in
  the `Model`; if something is missing, the controller adds it.
- The view writes text, attributes and styles only; input owns every event handler.
- Each part keeps its own dirty tracking and writes a style only when its drawn value changes. A ball redraws only when
  its state differs from what it last drew.
- The table is drawn from the same geometry the physics collides with (`src/physics/table.js`), so what a ball hits is
  what the player sees.
- A tray shows only what the `Model`'s `trays` says: a ball spotted again or undone leaves it.

## Decisions

- Nothing on the table is a CSS animation: one `requestAnimationFrame` loop in `src/main.js` drives every frame.
- On an upright screen the table turns on its side when that fits the box better; aiming maps through the same
  turn (`tests/browser/player-mode.test.js`).
- The jump cue in hand shows on the dial and the pod by colour (the accent) and by the zone band, never by a word added to a readout: " jump" changed the angle readout's width and spilled off the pod's 7-radius side box on a phone (PR 57 review). The dial's fixed "jump" label and `aria-valuetext` carry the word.

- In full bleed the referee's messages show as a pill: the view sets `data-say` on `.game` when a new message
  arrives and clears it when the balls run; a tap clears it in `src/input/controls.js`. No timer hides it, so a slow
  reader is not rushed (docs/mobile-full-bleed.md section 3).

## Traps

- A changed gradient, custom property or text repaints its element; write at a step below what shows.
- A filter, blend, clip or mask on an ancestor of a moving ball repaints its whole box every frame.
- Browser tests cover this folder (`npm run test:browser`); `npm test` alone does not load it in a page.
