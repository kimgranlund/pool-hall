// What the first ball-ball contact of a stroke really does, from the same physics the shot runs:
// the cue ball is struck, slides, rolls, squirts and swerves to the object ball, and the contact
// throws it. The aim guide shows this, so a soft cut's throw is visible before the shot.

import { cloneBall } from './ball.js';
import { strike } from './collide.js';
import { createWorld, step, H } from './world.js';

/** @typedef {import('../contracts').Params} Params */
/** @typedef {import('../contracts').Table} Table */
/** @typedef {import('../contracts').BallState} BallState */
/** @typedef {import('../contracts').ShotInput} ShotInput */
/** @typedef {import('../contracts').ContactPrediction} ContactPrediction */

/** Longest run to the first contact, seconds of play: a soft shot the length of the table takes about 3. */
export const PREDICT_SECONDS = 6;

/**
 * Strike copies of the cue ball and one object ball (the others are left out: the guide only asks
 * about this pair) and step until they touch.
 * @param {Params} P @param {Table} table @param {BallState} cue @param {BallState} obj @param {ShotInput} shot
 * @returns {ContactPrediction | null} null when the cue ball never reaches the object ball (a cushion, or it stops)
 */
export function predictContact(P, table, cue, obj, shot) {
  if (!(shot.V > 0)) throw new Error(`predictContact needs a positive cue speed, got ${shot.V}`);
  const c = cloneBall(cue), o = cloneBall(obj);
  const w = createWorld({ params: P, table, balls: [c, o] });
  strike(P, c, shot);
  const n = Math.round(PREDICT_SECONDS/H);
  for (let i = 0; i < n; i++) {
    step(w);
    for (const e of w.events) {
      if (e.type === 'ball') {
        const s = Math.hypot(o.vx, o.vy); if (!s) return null;
        // the step ran on past the contact by up to a substep: back the cue ball up to where it touched
        // (at 6 m/s that is 3 mm, a few degrees of contact angle that jumped with where the contact fell)
        const back = w.time - e.t;
        return { at: { x: c.x - c.vx*back, y: c.y - c.vy*back }, objDir: [o.vx/s, o.vy/s], speed: s };
      }
      if (e.type === 'cushion' || e.type === 'jaw' || e.type === 'pocket' || e.type === 'off') return null;
    }
    if (!c.on || (!c.vx && !c.vy)) return null;
  }
  return null;
}
