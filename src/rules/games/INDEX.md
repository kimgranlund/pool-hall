# src/rules/games: one module per game

`docs/add-a-game.md` lists every place a new game touches. `node tools/check-context.js` fails when this list and the
folder disagree.

- `index.js`: `GAMES`, the record from `GameKey` to `GameDef`; the drills register here as `drill`.
- `eight.js`: 8-ball (WPA): groups, call the pocket, the 8 last.
- `rotation.js`: the `rotation(n, callShot)` factory for 9-ball and 10-ball: lowest ball first, push out after the break.
- `straight.js`: 14.1 continuous: call ball and pocket, rerack at one ball.
- `onepocket.js`: one-pocket: each player owns one foot corner pocket.
- `bank.js`: bank pool: only a clean bank scores.
