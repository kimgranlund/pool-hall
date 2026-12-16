# Adding a game

A game is a `GameDef` (the type in `src/contracts.d.ts`) registered under a `GameKey`. Drills are not games: they
reuse the `drill` key and live in `src/rules/drills.js` (see the `drill` concept in `vocabulary.json`), which is why
there are seven `GameKey`s and six games. Each step below names the file and the check that fails when it is missed.

| Step | Where | Checked by |
|---|---|---|
| Add the key to `GameKey` | `src/contracts.d.ts` | `npm run check` (the `GAMES` record is typed by it) |
| Write the `GameDef`: `name`, `short`, `target`, `rack`, `call`, `legalFirst`, `resolve`, `hint`, plus optional flags (`placesCue`, `kickNeedsBall`, `showRacks`, `rackOutline`) | a new module in `src/rules/games/`, built from `src/rules/outcome.js` (`foul`, `keep`, `pass`, `win`) and `src/rules/layout.js` (spots) | `npm run check` |
| Register it | `GAMES` in `src/rules/games/index.js` | the real-break loop in `tests/rules.test.js` runs every key of `GAMES` |
| Its rack shape | `racks` in `src/rules/layout.js` | the same loop |
| A new foul, if it has one | `FoulKind` in `src/contracts.d.ts`, `FOUL_TEXT` in `src/rules/outcome.js`, a case in the foul taxonomy block of `tests/rules.test.js` | `npm run check`, `tests/rules.test.js` |
| Rules tests for what it enforces | `tests/rules.test.js` | `npm test` |
| The game menu | the `#game` select in `index.html` | `tests/browser/smoke.test.js`: add the key to its list of games |
| Which playing cue it uses | `slotFor` in `src/app/cues.js` (only 14.1 has its own) | `tests/controller.test.js` cue rack cases |
| The computer player, if it needs game-specific choices (pockets, banks only) | `gameOpts` in `src/app/ai/plan.js`, `src/app/ai/evaluate.js` | `tests/ai.test.js` |
| HUD fields only one game shows (points goal) | `renderBoard` in `src/view/hud.js` | browser tests |
| New pool terms | `vocabulary.json`, with evidence | `node tools/check-context.js` |
| The write-up: the games table, its rules source, and "six games" | `doc.html` (`#games`), `README.md` first line | `node tools/doc-figures.js` (test counts) and review |
