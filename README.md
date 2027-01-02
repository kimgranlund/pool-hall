# Pool Hall

A pool table drawn with DOM and CSS, with one WebGL canvas for its shadows, on a physics engine and a rules engine for six games, plus practice drills and a table of the day that is the same for everyone.

**Play it:** https://pool-hall.xyz/ (a mouse and keyboard or a phone; the first visit starts with
short lessons). **How it works:** https://pool-hall.xyz/doc.html, the write-up on the physics, the
rules, the computer opponent and how sure we are of each claim. **Design system:**
https://pool-hall.xyz/design-system/. The site is published from `main` after CI passes
(`docs/merging.md`, The public page).

The write-up is `doc.html` (a page of its own; under the table, `index.html` has a short page for players); the rest of this file says how to work on the code.
AGENTS.md says where each kind of fact is defined (types, terms, fouls, figures); `vocabulary.json` fixes which word to use for each pool term; `tokens.json` holds the design tokens (colours, fonts, corners, text sizes) the page's CSS uses. `icon.svg` is the favicon, the two-disc mark on an ink tile, and `social-preview.png` the link preview and the picture on claude.ai (`docs/brand.md`).

## Layout

`src/`, each layer under it, `tests/`, `tools/` and `docs/` carry an `INDEX.md` (what each file holds) and a `CONTEXT.md`
(the invariants, decisions and traps for working there); `node tools/check-context.js` fails when an `INDEX.md` and its
folder disagree.

```
src/                 the game's code, one folder per layer
src/contracts.d.ts   every type that crosses a module boundary
src/physics/         the engine: params, balls, table, collisions, the strike, the stepper and the event solver
src/rules/           the reducer: games, drills, racks, the shot record and the call
src/app/             the controller (modes, shot lifecycle, undo/redo), the SimPorts, preview, replay, shot links,
                     the cue rack, experience points and the saved profile, and the computer player (src/app/ai/)
src/view/            the DOM writer: table, balls, overlays, the score line, trays, the shot controls' display
src/input/           pointer, keys, shot controls and settings turned into controller commands; the bindings table
src/audio/           the table's sounds: synthesized voices scheduled on the Web Audio clock from the frame's sound events
server/coach/        the coach's server for the public page: a Cloudflare Worker that holds the model key and the spending limits
src/main.js          wiring and the frame loop
src/writeup.js       the page script of doc.html
src/rng.js           the seeded random source
tests/               node --test suites; tests/browser/ needs Chromium (Playwright)
tools/               the checks npm run verify runs, the merge gate, and the benches and profilers
docs/                guides AGENTS.md routes to (adding a game, merging, the brand, the Thumb geometry, the phone layout)
styles/              game.css for game layout and the write-up, shared.css for game and guide components
design-system/       published brand and product reference, live table example and token inventory
.github/             CI, the PR gate, CI-on-main, Pages and stale workflows, the PR template, the ruleset for main
.claude/             rules (css-motion.md, physics.md), skills (verify, profile-break) and the reviewer agent; CLAUDE.md loads AGENTS.md
```

Imports run one way: rules may import physics, app may import both, and view, input and audio import no
other layer at runtime (they take what they need from the controller); main.js wires them.
`tests/boundaries.test.js` enforces it.

## Commands

```
npm ci                 TypeScript, Node's types and the linter (checks only), and Playwright (browser tests)
npm run check          tsc --checkJs, strict, over src/ and the headless tests that tests/tsconfig.json does not leave out
npm run lint           oxlint, the short rule list in .oxlintrc.json, over src/, tests/ and tools/
npm test               every tests/*.test.js, headless (no browser)
npm run test:browser   every tests/browser/*.test.js in Chromium (doc.html, Validation, says what they cover)
npm run docs           recompute the figures in doc.html and index.html
npm run verify         check + lint + test + fail if doc.html, index.html, vocabulary.json, the folder indexes or the paths AGENTS.md, rules, skills and folder docs name disagree with the code
```

Serve the folder over HTTP to play (ES modules do not load from `file://`), for example `npx serve .`.
Open `/design-system/` on the same server for the [design reference](design-system/INDEX.md) and its [research plan](design-system/PLAN.md).

`tests/fixtures/physics-golden.json` holds the output of the pre-module engine; the golden tests
require the physics to reproduce it bit for bit (a ball's orientation, which only draws it, within a rounding
tolerance). Change it only for a deliberate physics change;
`.claude/rules/physics.md` says what such a change owes (its source, the write-up, the shot-link version).

## Licence

MIT; see `LICENSE`.
