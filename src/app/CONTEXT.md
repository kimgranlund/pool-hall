# src/app: working here

## Invariants

- No DOM here. Input calls the controller's commands; the view reads `model()` each frame. A new thing to show goes
  into the `Model`, never into a view import of app code (`tests/boundaries.test.js`).
- The controller runs a shot only through a `SimPort` (`src/contracts.d.ts`) and never reaches into a world. The two
  ports, `src/app/sim-port.js` and `src/app/worker-sim.js`, take the same four calls and end bit for bit alike (`tests/shot.test.js`).
- Shot lifecycle: aim at rest, `shoot()` fixes the call on the resting balls, the port runs the shot, and when it stops
  the rules reducer referees the event log and returns the next resting table.
- A replay plays recorded samples and runs no physics, so a physics change never moves a replay. A shot link runs the
  physics again, so it does move.
- The computer player decides with the same physics and rules a person's shot gets (`src/app/ai/evaluate.js`); geometry only
  proposes candidates.

## Decisions

- Shots run ahead in a worker and are played back on the frame clock (option C), so the break's cluster solves never
  land inside a frame. The in-thread port stays for tests and for a page where no worker starts.
- The aim preview is a real simulation of the stroke as set, cut short or run to rest, not a geometric guess
  (`tests/browser/preview-accuracy.test.js` holds its end to where the balls really stop).

## Traps

- `src/app/shotcode.js` is a Kim path (`docs/merging.md`). Anything that moves where a link's balls stop needs a
  bump of `VERSION` in that file; `.claude/rules/physics.md` says how.
- The driver drops its plan when `key()` in `src/app/ai/driver.js` changes (turn, message, ball in hand, ball positions,
  pockets, cloth, cue). A new setting that changes how a shot plays must enter that key, or the computer strikes a
  plan made for the old table.
- The profile (`progress.js`) stores counts, never points, under `poolhall.profile` with a version `v`. A change to its
  shape bumps `PROFILE_VERSION`; an unreadable profile is backed up to `poolhall.profile.bak`, never just overwritten.
  Who earns is fixed at the stroke (`progress.earning()`), so the computer seat never earns, even if Player 2 changes mid-shot.
- The computer player's browser test can time out on a loaded machine; the `verify` skill says what to do.
