// Where a sound sits for the listener: its place on the table as drawn, turned into left and right.

/** A place on the table, as SoundEvent and RollingBall give it. @typedef {{ x: number, y: number }} Place */

/** How far a sound pans left or right at the screen edges of the table (-1 to 1 is the full field). */
export const PAN = 0.6;

/**
 * Where a place on the table lies on screen: `side` from -1 (the table's left edge) to 1 (its right), `far` from 0
 * (its bottom edge, nearest the player) to 1 (its top). Flat, the length runs left to right. Turned, the head rail is
 * at the bottom and world y runs right to left, as in `screenToWorldStep` (src/input/gestures.js).
 * @param {Place} p @param {boolean} turned
 */
export const onScreen = (p, turned) => turned ? { side: 1 - 2*p.y, far: p.x } : { side: 2*p.x - 1, far: p.y };

/** A contact's stereo pan. @param {Place} p @param {boolean} turned */
export const panOf = (p, turned) => onScreen(p, turned).side*PAN;

/**
 * The rolling noise's gain on the left and right, 0 to 1. Each ball splits its share between the two by where it is.
 * The sides play different noise, so their shares add as power and the loudness follows the balls' summed speed
 * (full at `full` m/s) wherever they are.
 * @param {readonly import('../contracts').RollingBall[]} balls @param {boolean} turned @param {number} full
 * @returns {[number, number]}
 */
export function rollSides(balls, turned, full) {
  let sum = 0, right = 0;
  for (const b of balls) { sum += b.speed; right += b.speed*(1 + onScreen(b, turned).side)/2; }
  if (!sum) return [0, 0];
  const level = Math.min(1, sum/full);
  return [level*Math.sqrt(Math.max(0, 1 - right/sum)), level*Math.sqrt(right/sum)];
}
