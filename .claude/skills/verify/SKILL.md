---
name: verify
description: Check a change to Pool Hall before calling it done - type check, headless tests, write-up figures and the vocabulary and AGENTS.md routes, plus the browser suite when the change touches the page, view or input.
---
# Verify a change

1. `npm run verify` (tsc strict, `npm test`, `node tools/doc-figures.js`, `node tools/check-context.js`). It must end with
   "figures match the code" and "match the repo" (the vocabulary and the routes in AGENTS.md, rules and skills).
2. If the change touches `index.html`, `src/view/`, `src/input/`, `src/main.js` or `src/app/`: `npm run test:browser`.
   The computer-player test (`tests/browser/ai.test.js`) can time out when the suites run together on a loaded machine;
   re-run that file alone before treating it as a failure, and say so in the report.
3. A figure the write-up quotes changed on purpose: `npm run docs`, then check the diff of `doc.html` reads right.
4. Report what ran, with the pass counts. A check that could not run is reported as NOT RUN, never as passed.
