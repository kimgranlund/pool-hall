# Adding a game

A game is a `GameDef` (the type in `src/contracts.d.ts`) registered under a `GameKey`. Drills are not games: they
reuse the `drill` key and live in `src/rules/drills.js` (see the `drill` concept in `vocabulary.json`), which is why
there are seven `GameKey`s and six games. Each step below names the file and the check that fails when it is missed.

| Step | Where | Checked by |
|---|---|---|
| Add the key to `GameKey` | `src/contracts.d.ts` | `npm run check` (the `GAMES` record is typed by it) |
| Write the `GameDef`: `name`, `short`, `target`, `rack`, `call`, `legalFirst`, `resolve`, `scoreLine`, `points`, `hint`, `showRacks`, `rackOutline`, and the optional `placesCue` and `kickNeedsBall` | a new module in `src/rules/games/`, built from `src/rules/outcome.js` (`foul`, `keep`, `pass`, `win`) and `src/rules/layout.js` (spots). A rotation game (lowest ball first, like 9- and 10-ball) widens the `rotation(n, callShot)` factory in `src/rules/games/rotation.js` instead | `npm run check` |
| Register it | `GAMES` in `src/rules/games/index.js` | the real-break loop in `tests/rules.test.js` runs every key of `GAMES` |
| Its rack shape | `racks` in `src/rules/layout.js`, and the key union in its type annotation | `npm run check`, the same loop |
| Its default points goal and race | `goalFor` and `raceFor` in `src/rules/match.js` (anything unnamed gets goal 1 and race 1) | `tests/match.test.js`: add the key to its list of games; nothing else notices a wrong default |
| A new foul, if it has one | `FoulKind` in `src/contracts.d.ts`, `FOUL_TEXT` in `src/rules/outcome.js`, a case in the foul taxonomy block of `tests/rules.test.js` | `npm run check`, `tests/rules.test.js` |
| Rules tests for what it enforces | `tests/rules.test.js` | `npm test` |
| The game menu | the `#game` select in `index.html` | `tests/browser/smoke.test.js`: add the key to its list of games |
| Which playing cue it uses | `slotFor` in `src/app/cues.js` (only 14.1 has its own) | `tests/controller.test.js` cue rack cases |
| The computer player: whether it breaks hard (`HARD_BREAK`), any game-specific choices (pockets, banks only), and any shot kind or leave of its own (one-pocket's moves are judged as safeties by `kindOf`, its leave by `moveLeave`, its break by `onePocketBreak`; `src/app/CONTEXT.md` says why) | `HARD_BREAK`, `gameOpts`, `kindOf` and `onePocketBreak` in `src/app/ai/plan.js`; the same options in `evaluate` in `src/app/ai/evaluate.js`; leave terms in `src/app/ai/geometry.js` | `tests/ai-shots.test.js` (one-pocket cases); nothing checks `HARD_BREAK` |
| The first-run setup shelf | In `index.html`, give the new `data-game` tile in `#obsetup` a name and an empty `.rack` span. Add the icon under the game key in `src/view/icons.js`. | `tests/browser/onboarding.test.js` checks every game on the shelf against `GAMES`. |
| HUD fields only one game shows (points goal) | `renderBoard` in `src/view/hud.js` | browser tests |
| New pool terms | `vocabulary.json`, with evidence | `node tools/check-context.js` |
| The write-up: the games table, its rules source, and every "six games" | `doc.html` (`#games`), the opening sentence of `README.md`, the `claude:search` meta text in `index.html` and `doc.html` (the tiles under the game copy the setup shelf) | review |
