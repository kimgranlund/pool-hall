# src/app/ai: the computer player

`node tools/check-context.js` fails when this list and the folder disagree; `src/app/CONTEXT.md` covers this folder too.

- `geometry.js`: cheap shot geometry with no simulation: ghost-ball pots, banks, combinations, kicks, clear paths, a make chance, the leave with shape for the ball after (`shapeSpots`), problem balls (`problemBalls`), straight pool's break ball and break shot (`breakBall`, `breakShot`, `freshRack`), one-pocket's push on a ball by a pocket (`moveLeave`), a ball hanging in the jaws and where it is sent (`hanging`, `aimPoint`).
- `evaluate.js`: simulates a candidate stroke to rest with the real physics, referees it with the real rules, scores it for the shooter, crediting only the pot it was played for, with the table valued zero-sum (`turnValue`).
- `plan.js`: the shot search: candidates from geometry, scored by `evaluate`, pots weighed by their make chance (`likely`), finalists kept varied (`finalists`), the best replayed with at least a real player's stroke error (`REAL`); levels and `HARD_BREAK`; pot or safety decided last by `choose`; break-outs of problem balls and straight pool's break shot (`breakoutTasks`); shots on and into a hanging ball (`hangerTasks`); one-pocket's break (`onePocketBreak`).
- `pool.js`: runs `evaluate` over a batch, on a pool of AI workers or in slices on this thread when none starts.
- `driver.js`: plays one seat through the controller's own commands, as a person would.
- `advisor.js`: Ask a pro: the plays the pro level offers the person at the table (its own first), each with its paths; reads the controller and never sets the stroke.
- `choices.js`: the plays Ask a pro offers beside its own (a safety, an easier pot, a pot to go for) and what was measured for each.
- `situation.js`: a confirmed photo layout plus the answers a photo cannot give, as a table to play from; refuses what does not fit.
- `playahead.js`: play-outs: one stroke, then both players' visits after it, struck with each one's error (`ERRORS`) and settled by the rules, from a seed; also a stroke aimed again for moved balls (`reaim`).
- `rates.js`: what is counted over play-outs (`EVENTS`) and the counting.
- `compare.js`: the play comparison: a plan for each strategy or why there is none, the one to play and its runner-up.
- `cautions.js`: what to avoid on the recommended shot: spins and speeds that fail, scratches, tight position, a simpler shot.
- `whatif.js`: a play the player asks about after the comparison, simulated the same way and held against the recommended plan.
- `trace.js`: proof that every number in a comparison or a what-if is simulated: counted and played again.
- `runout.js`: the run-out planner: the whole rack planned ball by ball for one player, with the angles, the cue ball's way and how often each shot is made (`planRunOut`).
- `runchance.js`: the chance to finish the rack from a table at rest, from geometry alone, which the planner scores strokes by.
