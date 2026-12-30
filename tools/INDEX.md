# tools: what each script does

The why and the traps are in `CONTEXT.md` beside this file. `node tools/check-context.js` fails when this list and the
folder disagree.

Checks `npm run verify` runs
- `check-context.js`: the vocabulary, the routes in AGENTS.md, rules, skills, guides and folder docs, every `INDEX.md` against its folder, README's Layout, and that every guide in `docs/` is routed from AGENTS.md, against the repo.
- `doc-figures.js`: checks (or with `--write`, rewrites) the figures and charts in `doc.html` and `index.html` against `figures.js`.
- `figures.js`: every engine figure and chart the write-up quotes, computed from the engine.
- `charts.js`: draws a write-up chart as static SVG from its spec, and fills or checks the `<svg data-chart>` charts in `doc.html` (used by `doc-figures.js`).

The merge gate (a Kim path)
- `pr-gate.js`: lane, paths, labels and approval evidence to auto-merge, wait or needs Kim (`docs/merging.md`).

Setup
- `start-check.sh`: a fresh checkout's start check: `npm ci`, a Chromium launch, the type check. It runs no tests; CI ran them on that commit.

Benches and comparisons
- `solver-compare.js`: the stepper and the event solver on the same shots: how far apart they end and how long each took.
- `rail-matrix.js`: the engine against OpenBilliards' measured angled-rail matrix, read as the footage was.
- `ai-bench.js`: computer against computer, headless, per level: `node tools/ai-bench.js nine 4 pro strong 4`.
- `ai-compare.js`: two versions of the computer player on the same saved tables: the shot each chooses, what it claims, what it is worth over 32 strokes with the level's planning error.
- `ai-runout.js`: run-out test: from saved tables the computer shoots alone with a real stroke error; paired across checkouts.
- `ai-straight-run.js`: straight pool's end of rack: balls run, and how often a run goes on past the rerack, for a paired comparison of two checkouts.
- `ai-daily.js`: how hard the tables of the day are: the computer player clears each day's table alone and prints its visits: `node tools/ai-daily.js 2027-01-01 14 club 4 2`.
- `ai-node-worker.js`: the AI worker for Node, used by `ai-bench.js`.
- `ai-node-pool.js`: a pool of those workers, for tools and tests.
- `compare-plays.js`: the play comparison on the fixed layouts of `tests/compare-layouts.js`, with rates and times; `--pro` checks the skill levels against professional run-outs.

Rendering
- `perf-break.js`: frame cost of a break under phone emulation, per CSS variant: `node tools/perf-break.js base,cv 3`.
- `perf-paints.js`: which elements repaint during a break.
- `social-preview.js`: draws `social-preview.png`, the link preview and claude.ai thumbnail: the speed-gram run of white and the eight ball colours, the lock-up and the line; needs the network for the fonts.
- `style-diff.js`: computed styles and screenshots of two checkouts, view by view: `node tools/style-diff.js <before> <after>`.

Sound
- `sound-render.js`: measure the generated voices and a 9-ball break in memory with `node tools/sound-render.js`.
- `sound-spectrum.js`: a recorded impact's resonances (frequency, decay, weight), ready for a recipe in `src/audio/voices.js`: `node tools/sound-spectrum.js <recording.wav>`.

History
- `golden-from-v1.cjs`: recorded the golden fixture from the pre-module engine; kept for the record, not run.
