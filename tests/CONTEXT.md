# tests: working here

## Invariants

- The CSS architecture check applies the new selector conventions to layered sheets. Existing game and guide rules are reported in the [inventory](../design-system/architecture.html) so migration can happen one component at a time. Keep the unlayered exception list short and remove each sheet when migrated.

- Every run is identical: each file seeds its own random source (`seeded` in `src/rng.js`), never `Math.random`.
- A check that guards a rule proves it can fail: the repo's own checks plant a fault in a copy and expect a finding
  (`tests/check-context.test.js`, `tests/css-motion.test.js`, `tests/tokens.test.js`, `tests/pr-gate.test.js`), and a feature test keeps a
  control that turns the feature off (`tests/ai-shots.test.js`).
- A physics check names its source, a measured or published value, next to the number it holds.
- Never skip, loosen or delete a test to get a pull request green (`docs/merging.md`).

## Decisions

- `npm run check` holds the headless tests to the types in `src/` (2026-12-26), so a test that builds a record the code
  no longer uses fails there. `match.test.js` had been building shot records without two fields the rules read. The
  files not typed yet are the `exclude` list in `tests/tsconfig.json`: a new test is typed from the start, and a file
  leaves the list once `npm run check` is clean on it. Never add one. Build shot records and matches with `builders.js`,
  and play a controller's shot to rest with its `playOut`, not a copy in the test.

- In [Welcome and Resume](browser/onboarding.test.js), wait for the shot to settle in the browser before checking the restored actions. A synchronous loop of controller ticks blocks delivery of the simulation worker’s samples. A delayed worker can leave the shot in motion for the entire loop.

- [The computer player](browser/ai.test.js) judges "the search stays off the main thread" by each main-thread task's
  CPU time (`tdur` in a Chrome trace), not the Long Tasks API's clock time. On a shared runner the renderer is put off
  the CPU mid-task, so an ordinary frame's clock time grows with the other suites' load: CI logged 51 to 59 ms tasks
  twice on one head (2026-12-23), and locally six busy loops stretched a 7 ms CPU task to 43 ms on the clock, while
  the longest CPU time stayed 8 to 15 ms with or without load. A search on the main thread runs tasks of 50 to 400 ms
  on the CPU; the test's control blocks the AI worker and expects the measure to catch that.
  The trace covers every page in the browser, so the control closes the first page and the test takes the renderer that
  ran longest. It took the one with the most tasks before, and CI once read no task over 50 ms in the control (2026-12-23).

- Wait for the render that follows the last input, by text only that render can show. In [the spin control](browser/spin-control.test.js)
  the wait for "top 0.005 R" also matched the render after Shift+ArrowUp alone, so a loaded runner read the tip before
  ArrowRight reached it (CI, 2026-12-23).

- Test Undo from both sides of a result. Reversing the last shot changes the outcome, while reversing Next rack must restore the original ruling alongside the score.

- Compare toolbar icons to the nearest opaque background. Selected tools have their own ivory face. Resting icons inherit the surface behind the transparent button.

- Use consecutive presses to exercise aim, placement and calls. Assert the resulting table state and wait for the next render before reading a highlight. Exercise active controls in each layout since a change in panel height can also change the table orientation.

- Node's own runner (`node --test`), no framework, so `npm ci` installs only the checkers (TypeScript, Node's types, the linter) and Playwright.
- The golden fixture is re-recorded only for a deliberate physics change, after the shot-link `VERSION` bump
  (`.claude/rules/physics.md`); `recordRefusal` in `tests/helpers.js` refuses a re-record under an unchanged `VERSION`.
- The golden tests allow a ball's orientation, and nothing else, a rounding tolerance (Kim, 2026-12-23, issue #174): Apple chips
  round `Math.sin` and `cos` differently, and orientation only draws the ball. Re-record on x64, as CI runs.
- The headless suites cover physics, rules, the controller, the pure input rules and the worker protocol (driven
  through `handle`); anything that needs a page (the DOM, real workers, the frame loop) is a browser suite.

- [Table cuts](browser/table-cut.test.js) checks the rendered paths through browser hit testing. Probe
  both sides of the slate edge and both cushion layers so a circle covering an uncut bed fails. Check the
  wood and metal against the bed scale independently of the mapping used to check ball positions.

## Traps

- The write-up is fetched after the page's load event, and until it arrives a 375 × 667 page can scroll only 67 px. Before scrolling in
  a browser test, wait for the page to be tall enough, as [onboarding](browser/onboarding.test.js) does (issue 189).
- A route handler that calls `route.fetch` fails with "Request context disposed" if the browser closes first. The page is ready
  before its write-up and workers finish loading, so end with `page.unrouteAll({ behavior: 'wait' })`, in a `finally`, as
  [the shot link](browser/shotcode.test.js) does (issue 158).
- Test placement with a real touch release. Verify the final position and that the returning button stayed unpressed. For copy feedback use a legal break with Push out available, since a replay alone hides the competing action.
- For the end of a rack, inspect opacity when Next rack receives focus. An eventual visibility check misses the interval when Enter could advance a hidden result. For toolbar changes, resize the same page with More open and hit-test the inline actions. A fresh page skips the transition.

- The design reference uses the same server as the game tests. Serve SVG as an image or Chromium rejects the icon even when the request succeeds.
- A restored match can change the pocket size without a select event. `browser/settings-tabs.test.js` checks that the symbol follows both the picker and a restored model.

- Kim paths (`docs/merging.md`): `tests/fixtures/`, `tests/golden.test.js`, `tests/shotcode.test.js`, `tests/helpers.js` and
  `tests/pr-gate.test.js`. A pull request touching one waits for Kim.
- `tests/browser/ai.test.js` can time out on a loaded machine; the `verify` skill says what to do.
- Chromium can keep `:hover` matched after a tap. Test the resulting paint on a touch page after the dial settles.
- Check the opacity of the phone spin panel as well as the controls inside it. A child with explicit
  visibility can still take taps inside a fully transparent parent.
- Check a cancelled drag after release as well as at Escape. A native range can still emit input while
  the pointer is down. Compare the controller values to the snapshot, including the untouched spin axis.
- For interrupted touch drags, wait for the DOM `pointercancel` event before inspecting rollback.
  Chromium can acknowledge a CDP `touchCancel` command before the renderer handles it.
- Use Playwright’s ControlOrMeta for strokes, spin and undo. CI runs Linux, while local macOS uses Command for those actions.
