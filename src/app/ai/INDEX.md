# src/app/ai: the computer player

`node tools/check-context.js` fails when this list and the folder disagree; `src/app/CONTEXT.md` covers this folder too.

- `geometry.js`: cheap shot geometry with no simulation: ghost-ball pots, banks, combinations, kicks, clear paths, a make chance, the leave with shape for the ball after (`shapeSpots`), problem balls (`problemBalls`), straight pool's break ball and break shot (`breakBall`, `breakShot`, `freshRack`), one-pocket's push on a ball by a pocket (`moveLeave`), a ball hanging in the jaws and where it is sent (`hanging`, `aimPoint`).
- `evaluate.js`: simulates a candidate stroke to rest with the real physics, referees it with the real rules, scores it for the shooter, crediting only the pot it was played for, with the table valued zero-sum (`turnValue`).
- `plan.js`: the shot search: candidates from geometry, scored by `evaluate`, finalists kept varied (`finalists`), the best replayed with at least a real player's stroke error (`REAL`); levels and `HARD_BREAK`; pot or safety decided last by `choose`; break-outs of problem balls and straight pool's break shot (`breakoutTasks`); shots on and into a hanging ball (`hangerTasks`); one-pocket's break (`onePocketBreak`).
- `pool.js`: runs `evaluate` over a batch, on a pool of AI workers or in slices on this thread when none starts.
- `driver.js`: plays one seat through the controller's own commands, as a person would.
- `advisor.js`: Ask a pro: the shot the pro level would play for the person at the table, with its paths; reads the controller and never sets the stroke.
