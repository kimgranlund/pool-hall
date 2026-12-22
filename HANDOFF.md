# Pool Hall handoff — 22 December 2026

Start from the latest `origin/main`. First, check the state of the [dialog draft](https://github.com/kimgranlund/pool-hall/pull/152) and coordinate with its owning session if it is still open. For independent validation, start with the iPhone and Android break in [#4](https://github.com/kimgranlund/pool-hall/issues/4) and record orientation, completion and visible frame drops. In a cloud thread run `tools/start-check.sh`. In a local checkout use `npm ci`, `npm run verify` and `npm run test:browser` with the project’s Chromium setup. GitHub CI provides the reference results for both suites.

## Shipped and verified

- #134 closed. Repository Actions policy 38643 allows the PR gate's two declared triggers on its specific workflow. Keep the workflow's scope narrow. The gate ran and enabled automatic merges.
- #2 closed after verifying the copied shot address against the published game. #150 also fixed game log replay URLs.
- #116 and #115 closed. #151 added Settings → Play → Lessons, and #153 added passing examples. The published game loaded all six lessons and played the Spin example without changing lesson progress, the table or shot history.
- #50 closed as an implementation tracker after #154 supplied the missing home-screen manifest. Its icon, standalone mode and launch address were verified on GitHub Pages. Phone-sized WebKit and Chromium opened the upright table, showed controls on tap and ran a break to rest.

The four PRs merged automatically. On main, GitHub CI passed and the local Chromium suite passed all 70 tests. Intel Node 22 on macOS passed all 799 tests and the figures and context checks. Apple Silicon Node 22 disagreed with one existing exact comparison in the `break8` fixture. The fixture also differs on the unchanged base.

## Pick up next

| GitHub item | Remaining acceptance |
| --- | --- |
| [#152](https://github.com/kimgranlund/pool-hall/pull/152) | The dialog branch is maintained in a separate thread. Finish the documented independent review on the current revision and resolve any findings before marking ready. Follow the deep-lane process in `docs/merging.md`. The lesson and Command-drag smoke checks passed in WebKit and Chromium on `ef0e731`. |
| [#3](https://github.com/kimgranlund/pool-hall/issues/3) | Try Command-drag in native Mac Safari and confirm the shot uses the dragged power, stays in one tab and leaves text unselected. Playwright WebKit passed. |
| [#4](https://github.com/kimgranlund/pool-hall/issues/4) | Play a full break on iPhone Safari and Android Chrome and record any visible frame drops. |
| [#6](https://github.com/kimgranlund/pool-hall/issues/6), [#42](https://github.com/kimgranlund/pool-hall/issues/42), [#52](https://github.com/kimgranlund/pool-hall/issues/52) | Check the Claude app viewer and iPhone Safari or home-screen launch on hardware. Record orientation, browser chrome, safe areas, visible controls, VoiceOver and break smoothness. |
| [#11](https://github.com/kimgranlund/pool-hall/issues/11) | Find or measure clearance at a 30° cue angle with known tip speed, centred contact and a standard playing cue. The issue records the simulation baseline. At 4 m/s it predicts 32.5 mm. |
| [#136](https://github.com/kimgranlund/pool-hall/issues/136) | Check iPhone silent switch behavior, Safari tab switching and audible timing. Compare the voices and break with a real table. For playback through the game’s audio processing, use the local design system’s `#sound` gallery. The two WAVs used the game's Web Audio processing and stayed below full scale. |

Use the linked GitHub issues to record physical observations and close each check when its acceptance criteria are met.

## Worktree closeout

All four implementation branches are pushed, with no staged, unstaged or untracked changes and no session stashes. Each PR's merged revision matches the recorded branch tip. The checkouts contain ignored preview files and installed dependencies, so they were retained. Inspect the ignored files and preserve anything needed before any later cleanup. Paths are relative to the primary checkout’s parent.

| Checkout | Branch | Tip | Local state | Merge |
| --- | --- | --- | --- | --- |
| `pool-hall.wt/published-replay` | `claude/published-replay` | `df7869b` | Clean, ignored files retained | [#150](https://github.com/kimgranlund/pool-hall/pull/150), `27326b7` |
| `pool-hall.wt/lesson-settings` | `claude/lesson-settings` | `c9669b0` | Clean, ignored files retained | [#151](https://github.com/kimgranlund/pool-hall/pull/151), `f1e196c` |
| `pool-hall.wt/lesson-demo` | `claude/lesson-demo` | `ad859d7` | Clean, ignored files retained | [#153](https://github.com/kimgranlund/pool-hall/pull/153), `1006269` |
| `pool-hall.wt/mobile-launch` | `claude/mobile-launch` | `a1a1bf1` | Clean, ignored files retained | [#154](https://github.com/kimgranlund/pool-hall/pull/154), `a622311` |
| `pool-hall.wt/pool-hall-handoff` | `claude/pool-hall-handoff` | The commit containing this file | Handoff only | Verify integration before removing |

The primary checkout and the separate dialog branch were excluded from closeout. Confirm task ownership before editing a branch, checkout, issue or PR. No worktrees were removed.
