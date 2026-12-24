---
paths:
  - "src/physics/**"
  - "src/app/shotcode.js"
  - "tests/golden.test.js"
  - "tests/fixtures/**"
---
# What a physics change owes

A physics change is any change that makes a shot play differently: a constant in `src/physics/params.js`, a model in
`src/physics/`, or the order the solver resolves events in. The golden tests (`tests/golden.test.js`) pin six
scenarios, a cushion impact, a miscue and the table geometry bit for bit (a ball's orientation, which only draws it, within `Q_TOL`), so most such changes fail them. They play
only the Simonis 860 and worn cloths, the standard cue, and the regulation and pro-tight pockets: a change to another
cloth, cue or pocket preset passes them, and still owes everything below.

## Sources

- Compare the new behaviour with a measured or published value, and say which one: the source (author, article,
  dataset, figure), the number, and how close the engine now comes. "Feels better" is not a source.
- In `doc.html`, mark the claim with the write-up's own scale: `known` (a cited source or a measurement the tests
  hold), `inferred` (worked out or tuned by eye) or `open` (a known gap). A tuned number is `inferred`, and the
  write-up says it is tuned.
- A figure the write-up quotes comes from `tools/figures.js`; after a deliberate change, `npm run docs` recomputes it.

## The golden fixture

- `tests/fixtures/physics-golden.json` changes only for a deliberate physics change. Re-record it with
  `GOLDEN_RECORD=1 node --test tests/golden.test.js` and name the change in the header comment of
  `tests/golden.test.js` (the "last:" line).

## Shared shots and replays

- A shot link carries the table at the strike and where each ball stopped, and opening it plays the shot again with
  the physics of the day. A physics change therefore moves where an old link's balls stop.
- Bump `VERSION` in `src/app/shotcode.js` in the same change, and add a line to its format comment saying what the
  previous version was recorded before. Older codes still open; when their balls stop elsewhere, the player is told
  the code came from earlier physics.
- Bump first, then re-record: the re-record refuses to write output that changed under an unchanged `VERSION`
  (`recordRefusal` in `tests/helpers.js`), and `tests/shotcode.test.js` fails when the fixture's `shotCodeVersion`
  and `VERSION` disagree. To re-record a second time on a branch that already bumped, restore the fixture from `main`
  first. A change the golden scenarios miss (see above) gets no such guard: bump by hand.
- The replay of the last shots plays recorded samples and runs no physics, so it does not shift.
- Say in the pull request that shot links recorded before it will replay differently.
