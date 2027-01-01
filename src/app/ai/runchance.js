// The chance to finish the rack from a table at rest, from its geometry alone: what the run-out planner (runout.js) scores a
// stroke by. `leave` (geometry.js) values a table for whoever shoots next, safeties included; this one asks only about running out.

import { potLines, shapeSpots } from './geometry.js';

/** @typedef {import('../../contracts').BallState} BallState */
/** What may be shot, as `leaveOpts` (evaluate.js) gives it. @typedef {{ pockets?: number[], banks?: boolean, directs?: boolean, next: (balls: readonly BallState[]) => number[] }} RunOpts */

/** Pots followed from each place, places the cue ball is sent that are looked at further, and how much of a pot's worth rests on what follows it. Chosen on one open 9-ball layout (src/app/CONTEXT.md). */
const LINES = 3, PLACES = 4, FOLLOW = 0.75;
/** What a run looks like past the last ball looked at. */
const BEYOND = 0.8;

/**
 * About how likely the shooter is to run out from here, 0 to 1: the best pot's chance, scaled by the best that can follow it from anywhere the cue ball can go.
 * @param {import('../../contracts').Params} P @param {import('../../contracts').Table} table @param {readonly BallState[]} balls @param {RunOpts} opt
 * @param {number} skill how much wider the player aims than `makeChance` assumes: its chance is raised to this power @param {number} [ahead] balls looked at after the next one
 */
export function runChance(P, table, balls, opt, skill, ahead = 2) {
  const cue = balls.find(b => b.id === 0); if (!cue?.on) return 0;
  const legal = (/** @type {readonly BallState[]} */ bs) => { const ids = opt.next(bs); return bs.filter(b => b.on && b.id !== 0 && ids.includes(b.id)); };
  const lines = (/** @type {readonly BallState[]} */ bs, /** @type {BallState[]} */ on, /** @type {number} */ x, /** @type {number} */ y) => on.flatMap(o => potLines(P, table, bs, x, y, o, opt));
  /** @param {readonly BallState[]} bs @param {number} x @param {number} y @param {number} deep @returns {number} */
  const from = (bs, x, y, deep) => {
    const on = legal(bs); if (!on.length) return 1;
    let best = 0;
    for (const l of lines(bs, on, x, y).sort((a, b) => b.p - a.p).slice(0, LINES)) {
      const p = l.p**skill; if (p <= best) break;
      const rest = bs.filter(b => b.id !== l.pot), after = legal(rest);
      let then = after.length ? deep ? 0 : BEYOND : 1;
      if (after.length && deep) {
        const seen = shapeSpots(P, rest, x, y, l).map(([sx, sy]) => ({ sx, sy, p: lines(rest, after, sx, sy).reduce((m, n) => Math.max(m, n.p), 0) })).filter(v => v.p).sort((a, b) => b.p - a.p);
        for (const v of seen.slice(0, deep > 1 ? PLACES : 1)) then = Math.max(then, deep > 1 ? from(rest.map(b => b.id === 0 ? { ...b, x: v.sx, y: v.sy } : b), v.sx, v.sy, deep - 1) : v.p**skill);
      }
      best = Math.max(best, p*(1 - FOLLOW + FOLLOW*then));
    }
    return best;
  };
  return from(balls, cue.x, cue.y, ahead);
}
