# src/rules: what each file holds

The why and the traps are in `CONTEXT.md` beside this file. `node tools/check-context.js` fails when this list and the
folder disagree.

- `index.js`: the public surface the app imports.
- `match.js`: the match reducer: `newGame`, `nextRack`, `resolve` (referee a shot), `applyChoice`, races and match stats.
- `shot.js`: the shot boundary: `buildCall` fixes the call at the stroke, `shotRecord` folds the physics event log into a shot record.
- `outcome.js`: helpers the games share (`foul`, `keep`, `pass`, `win`, rerack), and `FOUL_TEXT`, the wording of every foul.
- `layout.js`: spots, the kitchen, rack shapes (`racks`) and placing a rack.
- `drills.js`: the practice drills and the first-run lessons (`LESSONS`), played under the `drill` game key.
- `daily.js`: the table of the day's layout: a fair one worked out from the date alone, and what fair means.
- `games/`: one `GameDef` per game, registered in `GAMES` (its own `INDEX.md`).
