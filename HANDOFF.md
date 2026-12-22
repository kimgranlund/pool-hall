# Pool Hall handoff — 22 December 2026

Start from the latest `origin/main` of `kimgranlund/pool-hall`. First reproduce [#156](https://github.com/kimgranlund/pool-hall/issues/156). On a fresh visit, drag on exposed cloth with Cmd or Ctrl held. On a phone, tap the 1. Repeat on Resume. Neither the aim nor the table should change until the player leaves the card. Test the controls again after starting a lesson.

Read [AGENTS.md](AGENTS.md) first. Confirm ownership of the checkout and topic branch before editing. Leave other sessions’ worktrees, branches, issues and PRs alone. In a fresh clone with Node 22 and the project’s Chromium available, run the following from the repository root.

```sh
tools/start-check.sh
npm run test:browser
node design-system/check.js
node design-system/states-check.js
node design-system/interaction-audit.js
```

The start check installs the pinned dependencies, launches Chromium and runs `npm run verify`. Expect each step to report `ok`. Use the preinstalled browser. Serve the repository with `python3 -m http.server 54119 --bind 127.0.0.1` to try the [game](http://127.0.0.1:54119/) and [paired dialog previews](http://127.0.0.1:54119/design-system/patterns.html#dialogs).

## Shipped and verified

- #134 closed. Repository Actions policy 38643 allows the PR gate's two declared triggers on its specific workflow. Keep the workflow's scope narrow. The gate ran and enabled automatic merges.
- #2 closed after verifying the copied shot address against the published game. #150 also fixed game log replay URLs.
- #116 and #115 closed. #151 added Settings → Play → Lessons, and #153 added passing examples. The published game loaded all six lessons and played the Spin example without changing lesson progress, the table or shot history.
- #50 closed as an implementation tracker after #154 supplied the missing home-screen manifest. Its icon, standalone mode and launch address were verified on GitHub Pages. Phone-sized WebKit and Chromium opened the upright table, showed controls on tap and ran a break to rest.

### Game dialogs and lessons

[PR #152](https://github.com/kimgranlund/pool-hall/pull/152) merged after independent review and green CI. The tree at [9d1e999](https://github.com/kimgranlund/pool-hall/commit/9d1e999356acf5e6e9592364532e452fcb1b31ea) matches the reviewed `claude/dialog-language` tip `619854d`.

- The 13 findings covered 43 dialog moments. Two further fixes were specific to the guide. The [dialog review](design-system/dialog-review.js) covers the original 74 moments and the separate Lessons picker from #151. The inspector follows the top dialog so that covered Settings controls cannot supply the measurements.
- Keep result actions on a single line. Put score consequences in the shared description. See [the result and Settings view](src/view/hud.js) and [the view decisions](src/view/CONTEXT.md).
- The [controller](src/app/controller.js) records the Power verdict before the shot reaches the log. Undo stays in the current guided lesson because a table snapshot cannot restore its instructions. A live game change closes the lesson. Welcome and Resume keep their saved state and focus while a shot is moving. See [the input decisions](src/input/CONTEXT.md).
- Local verification passed 802 tests, 111 figures, 4 charts, context checks and 71 Chromium tests. The guide passed at 1280, 390 and 320 px. The state check covered 338 game views. The interaction audit loaded 140 actions, 169 states and 658 frames. The simulated phone break ran at a median 60 fps over three runs. Physical devices and spoken output remain unverified.
- An earlier timing check in `events.test.js` exceeded its limit under concurrent load. Verification passed separately with the original limit. The earlier [release handoff](https://github.com/kimgranlund/pool-hall/pull/155) also records an existing Apple Silicon difference in the `break8` fixture. Use x64 Node 22 or CI for comparison before considering fixture changes.

### Next checks for dialogs

The handoff CI run exposed a timing failure in the Resume test. Delaying the simulation worker reproduced it. The browser test now waits for the shot to settle before checking the restored actions. See [the test decisions](tests/CONTEXT.md).

1. Open [the dialog guide](design-system/patterns.html#dialogs) and compare the desktop and phone previews. Check that each result action fits on one line and that the sentence above the buttons explains which score carries over.
2. [#157](https://github.com/kimgranlund/pool-hall/issues/157) · Use VoiceOver on iPhone and TalkBack on Android. Check that Welcome and Resume announce the wait once if a shot is moving, keep focus on the chosen action and allow it again at rest. Check the reading order of Match stats and the retry message when copying a game log fails.
3. [#156](https://github.com/kimgranlund/pool-hall/issues/156) · Reproduce the [remaining interaction issues](design-system/interaction-audit.md#open-issues) in the live game. Start with pointer input behind Welcome. Try a modifier drag on exposed cloth and a tap on the 1. The wait message protects saved progress. The remaining goal is to prevent the underlying shot or aim change.
4. [#158](https://github.com/kimgranlund/pool-hall/issues/158) · If the share test reports a disposed request again, check for a pending Playwright route when the replay tab closes in [shotcode.test.js](tests/browser/shotcode.test.js). The isolated tests and the full browser suite passed on rerun. Keep the published address and replay assertions intact.
5. [#159](https://github.com/kimgranlund/pool-hall/issues/159) · Compare disabled hover and press feedback in the optional [glass preview](design-system/glass.css) with the [shared Button](styles/components/button.css). The game passed a separate Chromium check for hover, press, Enter and forced colours.

## Existing device and measurement checks

| GitHub item | Remaining acceptance |
| --- | --- |
| [#3](https://github.com/kimgranlund/pool-hall/issues/3) | Try Command-drag in native Mac Safari and confirm the shot uses the dragged power, stays in one tab and leaves text unselected. Playwright WebKit passed. |
| [#4](https://github.com/kimgranlund/pool-hall/issues/4) | Play a full break on iPhone Safari and Android Chrome and record any visible frame drops. |
| [#6](https://github.com/kimgranlund/pool-hall/issues/6), [#42](https://github.com/kimgranlund/pool-hall/issues/42), [#52](https://github.com/kimgranlund/pool-hall/issues/52) | Check the Claude app viewer and iPhone Safari or home-screen launch on hardware. Record orientation, browser chrome, safe areas, visible controls, VoiceOver and break smoothness. |
| [#11](https://github.com/kimgranlund/pool-hall/issues/11) | Find or measure clearance at a 30° cue angle with known tip speed, centred contact and a standard playing cue. The issue records the simulation baseline. At 4 m/s it predicts 32.5 mm. |
| [#136](https://github.com/kimgranlund/pool-hall/issues/136) | Check iPhone silent switch behavior, Safari tab switching and audible timing. Compare the voices and break with a real table. For playback through the game’s audio processing, use the local design system’s `#sound` gallery. The two WAVs used the game's Web Audio processing and stayed below full scale. |

Use the linked GitHub issues to record physical observations and close each check when its acceptance criteria are met.

## Worktree closeout

Only the primary checkout belongs to this dialog session. No worktrees were removed and no session stashes or local-only implementation changes remain. The ignored preview and dependencies are local conveniences. Neither is needed to recover the source.

| Checkout | Branch | Tip | Changes and upstream | Retention and next use |
| --- | --- | --- | --- | --- |
| `pool-hall/` | `claude/dialog-closeout` | Base `9d1e999` plus [PR #160](https://github.com/kimgranlund/pool-hall/pull/160) | Handoff, Resume browser test and test context pushed to `origin/claude/dialog-closeout`. Ignored `.look/trays.png` and `node_modules/` retained. | Keep the primary checkout. Use a fresh clone of `origin/main` for #156. |

Resolve the handoff commit with `git ls-remote origin refs/heads/claude/dialog-closeout`. If the handoff is pending, read it in a fresh clone with `git show origin/claude/dialog-closeout:HANDOFF.md`. The dialog implementation is already on main.

Skipped five other registered worktrees under `pool-hall.wt/` because they were outside this session’s scope. No files or branches in them were inspected or changed.
