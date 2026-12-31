# src/physics: working here

Read `.claude/rules/physics.md` before any change that makes a shot play differently: it says what such a change owes
(a measured or published source, the golden fixture, the shot-link `VERSION`). This file holds what that rule does not.

## Invariants

- Physics imports nothing outside `src/physics/` (`tests/boundaries.test.js`). Most callers use
  `src/physics/index.js`; `src/physics/INDEX.md` names the ones that import a module directly.
- SI units throughout. World frame: x along the table, y across it, z up toward the viewer (`src/physics/ball.js`).
- `Params` are frozen. A cloth, table size or cue change builds a new value (a pocket change builds a new `Table`); nothing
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
- The jump cues' `jumpKeep` lives in `src/app/cues.js` (`JUMP_KEEP`, with its source); the playing cue's, here, is two thirds
  of it. Change them together: a playing cue left behind jumps as high as a jump cue. The solver tests that need a contact
  at one exact height hold `jumpKeep` at 0.6 (`PJ` in `tests/physics.test.js`), so a retune does not move them (issue #11).

## Traps

- `runShot` flushes a full chunk only after the next 2 ms advance has run, so the log already holds events past the
  chunk's last sample. A chunk's `events` stop at the count logged when its last sample was packed (`seen`), or a
  contact would arrive one chunk early (`tests/shot.test.js` runs 3-sample chunks to catch it).
- The golden tests pin only some presets (`.claude/rules/physics.md` lists them); a change to another cloth, cue or
  pocket passes them and still owes a source and a `VERSION` bump.
- The 0.5 ms stepper is not the reference in a chatter (one ball catching another again and again inside a substep): its
  contact search holds velocities fixed over the substep, so a re-contact the balls' acceleration brings inside one is
  found only at the next substep. Compare a chatter with `step(world, H/32)`, which converges to the event solver
  (`tests/events.test.js`, issue #58). `step` also stops after 64 contacts in one substep and does not move the balls for
  the rest of it, so a contact found again and again at one instant freezes the table for that long.
- Both solvers ignore a ball-ball contact closing slower than `V_TOUCH`, as they do a rail's (issue #58, #44): rounding
  leaves touching pairs closing at about 1e-14 m/s, and `resolveBallBall` can read that speed the other way and do
  nothing, so the same contact was found at the same instant until the burst handoff. The event solver hits a touching
  pair that keeps closing when it closes at 2 `V_TOUCH` (`firstHit`).
  A ball pushing another in steady contact is then hit every few microseconds, so it still reaches the burst handoff, and
  with a third ball within `CLUSTER_TOL` each hit is a compliant cluster solve (about 250 ms per 0.2 s of such a push in
  Node). A touching pair closing between `V_TOUCH` and 2 `V_TOUCH` is hit at once by a fresh search and at 2 `V_TOUCH`
  otherwise, so 2 ms calls with and without the next-event memo could part there under a very slow relative pull.
- `Math.sin`, `cos`, `exp`, `atan`, `atan2` and `pow` need not round alike across browsers or chips, so a long shot can end
  a little elsewhere on another machine. A shot link says so rather than failing. V8 compiles them with fused multiply-add on
  arm64 and without it on x64, so Node on an Apple chip Mac differs from CI in the last bit (issue #174). Measured with links
  made on x64 Node 22: none of 1,550 ended over 1 mm off on arm64 Node 22, 3 of 1,050 did in Chromium 159 (worst 52 mm),
  and no ball was potted in one and not the other.
- A ball's orientation `Q` only draws it: no physics may read it (`tests/golden.test.js` checks), because the golden tests allow it
  a rounding tolerance (`Q_TOL`) and hold everything else bit for bit. That the rest also matches on arm64 is observed for the
  recorded scenarios, not guaranteed: a new scenario or a re-record can differ there in a position too.
- A figure `doc.html` quotes comes from `tools/figures.js`; `npm run verify` fails until `npm run docs` recomputes it.
- Table sizes (`TABLE_SIZES`, Kim, 2026-12-31) change only `L` and `W`; code reads those from its params, never 2.54 or 1.27 (`src/app/photosolve.js` still keeps lengths of its own, until photos learn the 8 ft table).
  Rails, pockets and cloth stay the 9 ft table's, because no bar table's were found measured. "7 ft" is a class, not a
  length: makers' beds run from 74 to 78 in, so 76 in is a choice. 8 ft is the 88 in home table, not the WPA's 92 in one.
