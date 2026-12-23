# Front-end testing and ownership

Use this inventory to choose checks during development. Run commands from the repository root with Node 22, installed dependencies and preinstalled Chromium. The current [project rules](../AGENTS.md) and [guide checks](CONTEXT.md#checks) still govern completion. The proposed schedule below changes no merge gate.

## Start a session

1. Confirm the task, branch and checkout with `git status -sb` and the session assignment. Check the current tip and concurrent work. Read the relevant folder’s index and context.
2. Check `node --version` (22) and `npm ls --depth=0`. In a fresh checkout, or if dependencies are missing or stale, run `npm ci --no-audit --no-fund` once. Reuse a working install.
3. Reproduce the issue or inspect the affected example. For a browser task, the first focused run also checks Chromium startup. Use the preinstalled browser. Report setup failures separately from product failures.
4. Iterate with the narrowest relevant command below. Expand when behavior crosses screens or layers. For context edits, start with `node tools/check-context.js`. Before completion follow [AGENTS.md](../AGENTS.md) and report what passed, failed or was left untested.

## Choose the smallest useful check

| Change | First check | Expand when |
| --- | --- | --- |
| Tokens, CSS layers, motion | Run the CSS checks below. Inspect contrast, focus, disabled and pressed states on the affected component. | Shared styles affect several controls. Check the live gallery and a real game screen. |
| Guide copy, navigation or examples | Open the affected guide route, check its links and reset the example. | A recipe, selector or frame changed. Use the guide inventory below. |
| Onboarding or dialogs | Run the affected browser file. Check focus, dismissal, background interaction and return to play. | Changes affect more than one screen. Add the smoke check and relevant state recipes. |
| Responsive layout | Check the changed screen at 1280, 390 and 320 px. Exercise both keyboard and touch where applicable. | A shared layout or orientation changed. Add phone and toolbar suites. |
| Rendering | Check the affected visual in the game and guide. Follow the [motion rules](../.claude/rules/css-motion.md) for rendering changes. | A change affects per-frame work. Profile a break before and after. |
| Gesture or controller boundary | Run the focused pointer or keyboard case and the smoke check. | A command, saved state, worker or simulation result changes. Coordinate with Claude and expand to integration tests. |

### CSS checks

```sh
node --test tests/tokens.test.js tests/css-architecture.test.js tests/css-motion.test.js
```

These cover token use, cascade conventions and motion rules. Visual quality and real-device behavior still need inspection.

### UI smoke check

```sh
node --test --test-name-pattern='^(Welcome and Resume block table gestures|toolbar: every button|keyboard only:|upright phone:)' \
  tests/browser/onboarding.test.js tests/browser/toolbar.test.js \
  tests/browser/keyboard.test.js tests/browser/player-mode.test.js
```

Expect four passing cases covering Welcome and Resume, toolbar labels and targets, keyboard play, and phone rotation and aiming. The first case requires the #156 regression in this checkout. Node can exit successfully with missing matches. Check the four names before accepting the result. Keep the all-game break test separate.

For a single area use `node --test tests/browser/onboarding.test.js` or substitute a file below. Narrow by name during iteration. A shared stylesheet, input contract or uncertain dependency warrants wider checks.

## Browser inventory

Each row names an existing file under [tests/browser](../tests/browser/INDEX.md). The lead below triages failures under the [project ownership rules](../AGENTS.md#working-together). It grants no ownership of another session's branch. Codex handles presentation and browser interactions. Claude handles command semantics, data and engine results. For mixed cases, preserve the end-to-end assertion and route the defect to the layer that failed.

| File | Run for | Lead |
| --- | --- | --- |
| `toolbar.test.js` | Control names, sizes, More, choices and scoring layout | Codex |
| `settings-tabs.test.js` | Tab focus, phone gestures, lock states, clipboard feedback | Codex |
| `onboarding.test.js` | Entry cards, lesson controls and progress recovery | Codex |
| `end-of-rack.test.js` | Result dialogs, choice focus and return to play | Codex |
| `bleed.test.js` | Phone crop, gestures, overlays and placement | Codex |
| `player-mode.test.js` | Rotation, player mode and key legend | Codex |
| `spin-control.test.js` | Dial, presets, touch cancellation and tip | Codex |
| `keyboard.test.js` | Keyboard play, layouts and generated help | Codex |
| `controls.test.js` | Modifier drags, undo and settings | Codex |
| `trays.test.js` | Tray positioning, pot animation and undo | Codex |
| `table-cut.test.js` | Pocket and cushion hit geometry | Codex |
| `preview-draw.test.js` | Preview visibility and drawn paths | Codex |
| `player2.test.js` | Opponent picker and thinking indicator | Codex |
| `cue-rack.test.js` | Cue picker, unlocks, jump display and applied cue | Shared |
| `replay.test.js` | Playback controls, cancellation and copy fallback | Shared |
| `replay-keys.test.js` | Shortcut isolation and live history | Shared |
| `sound.test.js` | Gesture gating, controls and persisted volume | Shared |
| `gamelog.test.js` | Shot log, links and clipboard | Shared |
| `shotcode.test.js` | Shared replay fidelity and tab teardown | Shared |
| `stale-call.test.js` | Current aim and called ball with guide off | Shared |
| `preview.test.js` | Worker path lifecycle and shot transitions | Claude |
| `preview-accuracy.test.js` | Predicted endpoints against actual shots | Claude |
| `drills.test.js` | Drill progression through a complete set | Claude |
| `ai.test.js` | Opponent workers, placement and responsiveness | Claude |
| `worker.test.js` | Worker and fallback agreement, frame timing | Claude |
| `smoke.test.js` | Every game's break, referee and settled table | Claude |

## Focused standalone controls

Run `node design-system/check.js --component button --width 390` for one control at one width. Omit the width for all three layouts (1280, 390 and 320). Available controls include button, link, checkbox, switch, segmented, tabs, select, input, stepper, table, dial, menu, dialog. These cases check selected standalone behaviors. Keep the default run for shared geometry, resets across controls, navigation and live game examples.

## Design-system inventory

The first four rows describe parts of `node design-system/check.js`. They currently share a page within each viewport. Use the listed control names for focused runs. The other guide functions still run together.

| Existing coverage | Keep | Consolidate or defer |
| --- | --- | --- |
| Navigation, architecture, overview, tokenCheck, typographyCheck, colourCheck, uiColourCheck | Route, asset, production style and legibility checks | Group by foundation. Compare static manifest data once and keep responsive measurements per viewport. |
| standaloneCheck, componentCheck, liveComponents, layoutChecks, interfaceCheck, fieldCheck, glassCheck | Interactive states, focus, zoom, geometry and material parity | Split by component with explicit setup. Reserve unfiltered `--all-components` for gallery-wide changes and comprehensive runs. |
| iconCheck, rackCheck, capOverruns | Glyph geometry, catalogue controls and live links | Move pure geometry assertions outside the viewport loop. Keep hit target and label checks per layout. |
| shotCheck, materialsCheck, materialPlayCheck, sound-check.js, interaction-check.js | Live examples, playback, reset, isolation and interaction feedback | Separate by guide route. Preserve a cross-route preference isolation check. The two helper modules run through check.js. |
| `node design-system/icons-check.js` | Real game placement, label and visibility on both layouts | Trigger on glyph, placement or recipe changes. Share placement metadata with the gallery. |
| `node design-system/states-check.js` | Dialog agreement, inspector targeting, typography and control coverage | Run after recipe or viewport changes. Share device setup and readiness helpers with the action audit. |
| `node design-system/interaction-audit.js` | Action links, state coverage and frame loading | Run after action directory, recipe or embedding changes. Preserve all action-to-state links even when actions share a state. |

The two catalogues answer different questions. A frame can load successfully while the wrong dialog supplies its controls. A correct dialog can still have a broken action bookmark. Keep independent assertions and fresh state for mutating examples.

## Rollout and handoff

1. **Codex** — Use focused checks during iteration. Continue extracting the remaining component groups one at a time. Give each group its own navigation and fixtures. Preserve the current unfiltered run. Compare old and new results at all supported widths before retiring an assertion.
2. **Claude** — Change [figure counting](../tools/doc-figures.js) to stop re-running nine suites after the headless run. Remove public test totals or use the same run's results. Keep numerical claims, fixture checks and charts verified. Separate environment readiness from installation and full verification.
3. **Coordinate** — Agree on names and ownership before changing shared scripts or CI. Keep current required checks active. Trial path-based selection alongside full checks, compare misses and timings, then seek Kim's approval for gate changes.
4. **Proposed steady state** — During editing run focused cases. Before review run affected suites and UI smoke for front-end changes. In CI include shared contracts and impacted integration checks. Fall back to full coverage for unknown impact. Run exhaustive catalogues and all suites on schedule and before release. Keep physical device and spoken-feedback checks separate.

Do not delete a test on timing alone. Record the surviving assertion, prove it catches the same fault, and preserve distinct input types, layouts and recovery paths.
