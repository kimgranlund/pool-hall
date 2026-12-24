# tools: working here

## Invariants

- The checks `npm run verify` runs exit 1 listing every finding, not only the first. A new check gets a test that
  plants each fault it claims to catch (`tests/check-context.test.js`, `tests/pr-gate.test.js`). A check that cannot fail is not a check.
- A new script gets its row in `tools/INDEX.md` in the same change, or `npm run verify` fails.
- `tools/figures.js` is the one home of every number `doc.html` quotes about the engine; the page marks each with
  `data-fig` and `tools/doc-figures.js` fills or checks it. A chart is the same: `charts()` in `tools/figures.js`
  gives its spec from the engine, the page holds `<svg data-chart="key">`, and `tools/charts.js` draws it, so a chart
  whose engine series moves fails `npm run verify` until `npm run docs` redraws it. Measured values a chart shows
  beside the engine (such as `OB_RAIL`) sit in `tools/figures.js` too, with the table in `doc.html` that quotes them; the rail-matrix charts read theirs
  from `MATRIX` in `tools/rail-matrix.js`, and that run (about 5 s) is shared with the rail-matrix figures. Timings are written but never checked, since they depend
  on the machine.
- Browser tools use the preinstalled Chromium through Playwright and serve the page with `tests/browser/serve.js`.

## Decisions

- No check uses the network, so each runs the same in a thread, on a laptop and in CI. `tools/check-context.js` only
  reads files; `tools/doc-figures.js` also runs the engine, and reads how many checks each counted test file ran from
  the record `npm test` leaves (`tools/test-counts.js`). Browser tests
  are counted from their source instead (`browserTests`: top-level `test(` calls), because running them needs
  Chromium; that count, `n-browser`, stays out of `n-total`, which is the headless checks only.
- `npm run verify` runs each headless test file once. `tools/doc-figures.js` used to run nine of them again to count
  their checks, about 65 of its 80 s (2026-12-23). It reads the record instead, and runs the nine itself when the
  record cannot stand for a run now: the hash of `src/`, `tests/`, `tools/` and the package files differs, a counted
  file failed, did not run or held no checks, or a Node option could have left checks out. A counted test that starts reading another
  folder needs that folder in `INPUTS`, or an edit there leaves a stale record in use.
- `tools/check-context.js` treats a backticked token as a repo path only when its first segment is a top-level entry
  of the repo, or when it is a bare file name with one of the extensions in `BARE` (not `.js`); that keeps prose such as `origin/main`
  or `Node.js` from failing the check. Write repo paths from the root in any routed file so the check covers them.
- `tools/check-context.js` looks for retired labels in the CSS under `styles/` as well as in `index.html`, `doc.html`,
  `src/` and the docs. The page's CSS and its comments are read as part of `index.html` only while they are inline
  there, so CSS that moves out of the page would otherwise take its retired-label check with it. The stylesheets do
  not count as a use of a concept: `stroke`, `.kick` and `[data-variant=power]` spell a label without meaning the term.
  The guide under `design-system/` (Markdown, HTML, JS and CSS) is read the same way, for retired labels only, because
  it describes the game's words and does not prove the game uses them (issue 167, 2026-12-23). Its `INDEX.md` and
  `CONTEXT.md` are folder docs like any other, so a label there does count as a use.
- Which folders must carry an `INDEX.md` and a `CONTEXT.md` is `FOLDERS` in `tools/check-context.js`; subfolders that
  must carry an `INDEX.md` only are `SUBFOLDERS`. The checker walks the working tree, skipping dot entries and
  `node_modules`, so a stray untracked file in an indexed folder fails it locally.

- The sound tools take the recording as a file and fetch nothing (this repo's threads have no route to the sound
  libraries). `tools/sound-spectrum.js` reads the strongest onset in a file, so give it one impact per file.
  `tools/sound-render.js` measures dry peaks in memory using the game’s contact generator. Use the
  [sound gallery](../design-system/index.html#sound) for playback through the room response and compressor.

## Traps

- `tools/pr-gate.js` is a Kim path, and the workflow runs it from `main`, not from the pull request
  (`docs/merging.md`): a change to the gate takes effect only after it merges.
- The gate dates an approval against the head by CI's `pull_request` run on that commit from the pull request's own
  branch and by force-push, reopen and base-change events, not by commit dates (a client sets those) and not only by
  the label coming off on a push (a label event right after a push can cancel that gate run before it removes
  anything); each run also takes off approvals dated before the head (`staleApprovals`). It trusts `kim-approved`
  only while `TRUST_KIM_APPROVED` is true (on by Kim's decision, 2026-12-23), even though an agent with Kim's
  personal token is indistinguishable from Kim, and only when added by hand or through an `APPROVAL_APPS` app (the
  Claude app, which threads use to record Kim's approval in the project; Kim, 2026-12-24). `docs/merging.md`, Kim's
  approval, has the rules a thread follows.
- `tools/golden-from-v1.cjs` needs the pre-module engine, which is no longer in the repo; do not run it.
- `tools/perf-break.js` numbers vary from run to run; compare before and after on the same machine, a few runs each
  (the `profile-break` skill).
