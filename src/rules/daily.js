// The table of the day's layout: the same balls in the same places for everyone who plays that day, worked out from
// the date alone. Only + - * / and comparisons on the seeded random source, which every browser computes alike:
// no Math.hypot, sin or cos, which engines may round differently (src/rules/CONTEXT.md).

import { seeded } from '../rng.js';

/** @typedef {import('../contracts').Params} Params */

/** Object balls on the table of the day. */
export const DAILY_BALLS = 9;
/**
 * What makes a layout fair, in ball radii: centres this far inside the cushions, this far apart (so the cue ball fits
 * behind any ball, and between any two), and this far from a pocket (so none hangs in one).
 */
const INSET = 3, GAP = 4.2, CLEAR = 6;
/** Layouts drawn before giving up. About 1 in 3 is fair, so running out means the rule or the table changed. */
const DRAWS = 1000;

/** Whether `day` is a real calendar day written YYYY-MM-DD. @param {unknown} day @returns {day is string} */
export function isDay(day) {
  if (typeof day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
  const t = new Date(`${day}T00:00:00Z`);
  return !Number.isNaN(t.getTime()) && t.toISOString().slice(0, 10) === day;
}

/** A corner pocket's mouth centre is this far in from both cushion lines, in ball radii: 1.4 on the regulation table (`buildTable`). */
const MOUTH = 1.4;
/** Pocket mouths as [x, y, side pocket]: the same for every pocket cut, so the player's pockets never change the day. @param {Params} P @returns {[number, number, boolean][]} */
const mouths = P => {
  const m = MOUTH*P.R;
  return [[m, m, false], [P.L - m, m, false], [m, P.W - m, false], [P.L - m, P.W - m, false], [P.L/2, 0, true], [P.L/2, P.W, true]];
};

/**
 * Whether ball `i` has a pocket it can be sent straight into: no other object ball touches its path (the cue ball is in
 * hand, so it never blocks), and a side pocket is met at 45° or less. @param {readonly [number, number, number][]} balls @param {number} i @param {Params} P
 */
function open(balls, i, P) {
  const [, x, y] = balls[i], reach = 4*P.R*P.R;
  return mouths(P).some(([px, py, side]) => {
    const dx = px - x, dy = py - y, len2 = dx*dx + dy*dy;
    if (side && dx*dx > dy*dy) return false;
    return balls.every(([id, bx, by], j) => {
      const along = (bx - x)*dx + (by - y)*dy, off = (bx - x)*dy - (by - y)*dx;
      return id === 0 || j === i || along <= 0 || off*off >= reach*len2;
    });
  });
}

/** Whether every object ball of a layout has a pocket open from the start, and no ball sits against another, a cushion or a pocket. @param {readonly [number, number, number][]} balls @param {Params} P */
export function isFair(balls, P) {
  const far = (/** @type {number} */ dx, /** @type {number} */ dy, /** @type {number} */ radii) => dx*dx + dy*dy >= radii*radii*P.R*P.R;
  return balls.every(([, x, y], i) => x >= INSET*P.R && x <= P.L - INSET*P.R && y >= INSET*P.R && y <= P.W - INSET*P.R
    && mouths(P).every(([px, py]) => far(px - x, py - y, CLEAR))
    && balls.every(([, bx, by], j) => j <= i || far(bx - x, by - y, GAP))
    && (balls[i][0] === 0 || open(balls, i, P)));
}

/**
 * A day's table as [id, x, y], the cue ball first, near the head rail: the first fair layout its date draws. Changing anything here, or the
 * random source, changes every past and future table, so `tests/daily.test.js` pins some days.
 * @param {string} day YYYY-MM-DD @param {Params} P @returns {[number, number, number][]}
 */
export function dailyLayout(day, P) {
  if (!isDay(day)) throw new Error(`the table of the day needs a day as YYYY-MM-DD, not ${day}`);
  const rng = seeded(Number(day.replaceAll('-', ''))), lo = INSET*P.R;
  for (let t = 0; t < DRAWS; t++) {
    /** @type {[number, number, number][]} */ const balls = [[0, P.L/8, P.W/4]];
    for (let id = 1; id <= DAILY_BALLS; id++) balls.push([id, lo + (P.L - 2*lo)*rng(), lo + (P.W - 2*lo)*rng()]);
    if (isFair(balls, P)) return balls;
  }
  throw new Error(`no fair layout for ${day} in ${DRAWS} draws`);
}
