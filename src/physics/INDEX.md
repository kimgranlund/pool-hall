# src/physics: what each file holds

The why and the traps are in `CONTEXT.md` beside this file. `node tools/check-context.js` fails when this list and the
folder disagree.

- `index.js`: the public surface most callers use. Some reach a module directly: the app imports `shot.js`, the rules `ball.js`, the tools `events.js` and `shot.js`.
- `params.js`: the constants and presets (cloths, cues, tips, pockets, table sizes); `Params` are frozen, and `withCloth` and its siblings build a new value.
- `ball.js`: ball state, motion states (sliding, rolling, spinning, in the air) and free motion over a time step.
- `table.js`: table geometry: cushion noses, jaw facings with rounded tips, pocket drop zones.
- `collide.js`: the collision models (ball and ball, frozen clusters, ball and cushion) and the cue strike.
- `world.js`: the world (params, table, balls, event log) and the fixed-substep stepper `step`: the reference the event solver is tested against, and still run by `predict.js` and by `events.js` for a chattering burst.
- `events.js`: the event solver `advance`, which runs live play, shot links, the aim preview and the computer player's search.
- `shot.js`: a whole shot run to rest and sampled into flat arrays, for the shot worker; each chunk carries the events logged in its samples.
- `predict.js`: what the first ball contact of a stroke does (throw included), for the aim guide.
