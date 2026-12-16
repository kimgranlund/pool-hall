# Pool Hall

A pool table drawn with DOM and CSS only, on a physics engine and a rules engine for six games.
The write-up is `doc.html` (the page loads it under the table); this file only says how to work on the code.
AGENTS.md says where each kind of fact is defined (types, terms, fouls, figures); `vocabulary.json` fixes which word to use for each pool term; `tokens.json` holds the design tokens (colours, fonts, corners, text sizes) the page's CSS uses.

## Layout

```
src/contracts.d.ts   every type that crosses a module boundary
src/physics/         engine: params, balls, table, collisions, strike, world step, aimQuery,
                     shot.js (a whole shot run to rest and sampled, for the worker)
src/rules/           reducer: games, racks, shot record, call
src/app/             controller (modes, shot lifecycle, undo/redo); SimPorts: in-thread (sim-port.js)
                     and worker (worker-sim.js plays back what sim-worker.js simulates ahead)
                     cues.js (the cue rack, the jump zone, unlock points); progress.js (experience points and
                     the profile saved on the device: what earns points, the saved cue racks)
src/app/ai/          computer player: geometry (pots, banks, combos, 1- and 2-rail kicks, leave), evaluate (simulate + referee +
                     score), plan (search and levels), pool (AI workers, ai-worker.js), driver (plays a seat)
src/view/            DOM writer: table (turned on its side when that fits a tall box better), balls, overlays and
                     the on-table pod, the score line, the shot controls
src/input/           table drags by held modifier, keys, shot controls, settings -> controller commands;
                     player.js: full-screen player mode, the Keys legend, the toolbar's spin and speed buttons, the replay controls
src/main.js          wiring and the frame loop
tests/               node --test suites; tests/browser/ needs Chromium (Playwright)
tools/figures.js     every engine figure the write-up quotes, computed
tools/doc-figures.js checks (or with --write, rewrites) the figures and test counts in doc.html against tools/figures.js
tools/check-context.js the vocabulary, the routes in AGENTS.md, rules and skills, and this Layout's tools list, against the repo
tools/solver-compare.js the stepper and the event solver on the same shots: node tools/solver-compare.js
tools/golden-from-v1.cjs recorded tests/fixtures/physics-golden.json from the pre-module engine (history; not run)
tools/ai-node-worker.js the AI worker for Node, used by tools/ai-bench.js
tools/rail-matrix.js the engine against OpenBilliards' measured angled-rail matrix, read as the footage was: node tools/rail-matrix.js
tools/ai-bench.js    computer against computer, headless: node tools/ai-bench.js nine 4 pro strong 4
tools/perf-break.js  frame cost of a break under phone emulation, per CSS variant: node tools/perf-break.js base,cv 3
tools/perf-paints.js which elements repaint during a break
tools/style-diff.js  computed styles and screenshots of two checkouts, view by view: node tools/style-diff.js <before> <after>
tools/start-check.sh fresh checkout: npm ci, Chromium launch, npm run verify
tools/pr-gate.js     the merge gate: lane, paths and labels -> auto-merge, wait or needs Kim (docs/merging.md)
.github/             CI, the PR gate and stale workflows, the PR template, the ruleset for main
.claude/              rules (css-motion.md, physics.md), skills (verify, profile-break) and the reviewer agent; CLAUDE.md loads AGENTS.md
```

Imports run one way: rules may import physics, app may import both, and view and input import no
other layer at runtime (they take what they need from the controller); main.js wires them.
`tests/boundaries.test.js` enforces it.

## Commands

```
npm ci                 TypeScript (type check only) and Playwright (browser tests)
npm run check          tsc --checkJs, strict, over src/
npm test               every tests/*.test.js, headless (no browser)
npm run test:browser   every tests/browser/*.test.js in Chromium (doc.html, Validation, says what they cover)
npm run docs           recompute the figures and check counts in doc.html
npm run verify         check + test + fail if doc.html, vocabulary.json or the paths AGENTS.md, rules and skills name disagree with the code
```

Serve the folder over HTTP to play (ES modules do not load from `file://`), for example `npx serve .`.

`tests/fixtures/physics-golden.json` holds the output of the pre-module engine; the golden tests
require the physics to reproduce it bit for bit. Change it only for a deliberate physics change;
`.claude/rules/physics.md` says what such a change owes (its source, the write-up, the shot-link version).
