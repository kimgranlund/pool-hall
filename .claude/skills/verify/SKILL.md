---
name: verify
description: Check a change to Pool Hall before calling it done - type check, headless tests, write-up figures and the vocabulary and AGENTS.md routes, plus the browser suite when the change touches the page, view or input.
---
# Verify a change

1. `npm run verify` (tsc strict, `npm run lint`, `npm test`, `node tools/doc-figures.js`, `node tools/check-context.js`). It must end with
   "figures match the code" and "match the repo" (the vocabulary and the routes in AGENTS.md, rules and skills).
2. If the change touches `index.html`, `styles/`, `src/view/`, `src/input/`, `src/main.js` or `src/app/`: `npm run test:browser`.
   The computer-player test (`tests/browser/ai.test.js`) can time out when the suites run together on a loaded machine;
   re-run that file alone before treating it as a failure, and say so in the report.
3. If the change adds, removes or renames a game control, icon, dialog or shared style, or touches `design-system/`:
   `node design-system/check.js`. CI runs it on every pull request, and it fails on a game control the guide does not
   list. "Working together" in AGENTS.md says who fixes what.
4. A figure the write-up quotes changed on purpose: `npm run docs`, then check the diff of `doc.html` reads right.
5. Report what ran, with the pass counts. A check that could not run is reported as NOT RUN, never as passed.
