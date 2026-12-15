---
paths:
  - "src/physics/**"
  - "src/app/shotcode.js"
  - "tests/golden.test.js"
  - "tests/fixtures/**"
---
# What a physics change owes

A physics change is any change that makes a shot play differently: a constant in `src/physics/params.js`, a model in
`src/physics/`, or the order the solver resolves events in. The golden tests (`tests/golden.test.js`) fail on any such
change, bit for bit, so none goes in by accident.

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
  previous version was recorded before. Older codes still open, and the player is told they came from earlier physics.
  `tests/golden.test.js` refuses to re-record a changed fixture under an unchanged `VERSION`, and fails when the
  fixture's `shotCodeVersion` and `VERSION` disagree.
- The replay of the last shots plays recorded samples and runs no physics, so it does not shift.
- Say in the pull request that shot links recorded before it will replay differently.
