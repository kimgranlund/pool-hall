# src/physics: working here

Read `.claude/rules/physics.md` before any change that makes a shot play differently: it says what such a change owes
(a measured or published source, the golden fixture, the shot-link `VERSION`). This file holds what that rule does not.

## Invariants

- Physics imports nothing outside `src/physics/` (`tests/boundaries.test.js`). Most callers use
  `src/physics/index.js`; `src/physics/INDEX.md` names the ones that import a module directly.
- SI units throughout. World frame: x along the table, y across it, z up toward the viewer (`src/physics/ball.js`).
- `Params` are frozen. A cloth or cue change builds a new value (a pocket change builds a new `Table`); nothing
  mutates one, so the play, preview and AI worlds can share it.
- The event solver and the stepper run the same collision functions (`src/physics/collide.js`); they differ only in how they find
  the next contact. `tests/events.test.js` holds their end positions together within a set tolerance, and `node tools/solver-compare.js`
  reports how far apart they end.
- The same strike gives the same table bit for bit whether it runs in the shot worker or in the page: both call
  `advance` every 2 ms (`src/physics/shot.js`, `src/app/sim-port.js`). Change the call pattern in one and the other must follow
  (`tests/shot.test.js`).

## Decisions

- The event solver plays every shot: it became the default only once it agreed with the 0.5 ms stepper and ran faster
  (`tools/solver-compare.js` says so). The stepper stays as the reference, and still runs in two places: the aim
  guide's first contact (`src/physics/predict.js`) and a chattering burst the event solver hands off (`BURST` in
  `src/physics/events.js`). A change to `step` can move both.
- Contact times are roots of polynomials of the closed-form paths (degree 4 for two balls or a jaw tip, degree 2 for a
  cushion line), so a motion change (slide to roll, roll to rest, landing) is an event too.

## Traps

- The golden tests pin only some presets (`.claude/rules/physics.md` lists them); a change to another cloth, cue or
  pocket passes them and still owes a source and a `VERSION` bump.
- `Math.sin`, `exp` and `atan2` need not round alike across browsers, so a long shot can end a little elsewhere in
  another browser. A shot link says so rather than failing.
- A figure `doc.html` quotes comes from `tools/figures.js`; `npm run verify` fails until `npm run docs` recomputes it.
