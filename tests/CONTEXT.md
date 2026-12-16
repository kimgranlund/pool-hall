# tests: working here

## Invariants

- Every run is identical: each file seeds its own random source (`seeded` in `src/rng.js`), never `Math.random`.
- A check that guards a rule proves it can fail: the repo's own checks plant a fault in a copy and expect a finding
  (`tests/check-context.test.js`, `tests/css-motion.test.js`, `tests/tokens.test.js`, `tests/pr-gate.test.js`), and a feature test keeps a
  control that turns the feature off (`tests/ai-shots.test.js`).
- A physics check names its source, a measured or published value, next to the number it holds.
- Never skip, loosen or delete a test to get a pull request green (`docs/merging.md`).

## Decisions

- Node's own runner (`node --test`), no framework, so `npm ci` installs only TypeScript and Playwright.
- The golden fixture is re-recorded only for a deliberate physics change, after the shot-link `VERSION` bump
  (`.claude/rules/physics.md`); `recordRefusal` in `tests/helpers.js` refuses a re-record under an unchanged `VERSION`.
- The headless suites cover physics, rules, the controller, the pure input rules and the worker protocol (driven
  through `handle`); anything that needs a page (the DOM, real workers, the frame loop) is a browser suite.

## Traps

- Kim paths (`docs/merging.md`): `tests/fixtures/`, `tests/golden.test.js`, `tests/shotcode.test.js`, `tests/helpers.js` and
  `tests/pr-gate.test.js`. A pull request touching one waits for Kim.
- `tests/browser/ai.test.js` can time out on a loaded machine; the `verify` skill says what to do.
- Browser suites run on Linux, so a stroke is a Ctrl-drag (`tests/browser/ui.js`).
- `doc.html` quotes the check counts of the files `tools/doc-figures.js` counts (`boundaries` among them, so a new
  `src/` file moves one); `npm run docs` rewrites them.
