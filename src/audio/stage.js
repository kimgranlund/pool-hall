// Where a sound sits for the listener: its place on the table as drawn, turned into a direction and a distance.

/** A place on the table, as SoundEvent and RollingBall give it. @typedef {{ x: number, y: number }} Place */

/**
 * Where a place on the table lies on screen: `side` from -1 (the table's left edge) to 1 (its right), `far` from 0
 * (its bottom edge, nearest the player) to 1 (its top). Flat, the length runs left to right. Turned, the head rail is
 * at the bottom and world y runs right to left, as in `screenToWorldStep` (src/input/gestures.js).
 * @param {Place} p @param {boolean} turned
 */
export const onScreen = (p, turned) => turned ? { side: 1 - 2*p.y, far: p.x } : { side: 2*p.x - 1, far: p.y };

/** The listener stands at the bottom edge of the screen: the angle to the table's left and right edges, degrees. */
export const AZIMUTH = 60;
/**
 * The pan added after the head model at the left and right edges (-1 to 1 is the full field). A head hardly shadows low
 * notes, so without it a cushion or a pocket at one end is nearly centred on a phone's own speakers.
 */
export const LEAN = 0.3;
/** How far below the ears a sound lies at the bottom edge and at the top, degrees. */
export const DIP = [45, 20];
/** Its distance at the bottom edge and at the top, in units of the nearest: the sound falls as 1/distance. */
export const NEAR = 1, FAR = 2;
/** What the distance takes off a sound in the middle of the table, given back so the middle stays at its own level. */
export const MAKEUP = (NEAR + FAR)/2/NEAR;
const distance = (/** @type {number} */ far) => NEAR + (FAR - NEAR)*far;

/**
 * Where a sound at that place on screen sits around the listener, for a PannerNode: x right, y up, -z ahead.
 * @param {{ side: number, far: number }} at @returns {[number, number, number]}
 */
export function around({ side, far }) {
  const az = side*AZIMUTH*Math.PI/180, dip = (DIP[0] + (DIP[1] - DIP[0])*far)*Math.PI/180, d = distance(far);
  return [d*Math.cos(dip)*Math.sin(az), -d*Math.sin(dip), -d*Math.cos(dip)*Math.cos(az)];
}

/**
 * The rolling noise's gain on the left and right, 1 at full in the middle of the table. Each ball splits its share
 * between the two by where it is.
 * The sides play different noise, so their shares add as power and the loudness follows the balls' summed speed
 * (full at `full` m/s) and how near they are, as a contact's does.
 * @param {readonly import('../contracts').RollingBall[]} balls @param {boolean} turned @param {number} full
 * @returns {[number, number]}
 */
export function rollSides(balls, turned, full) {
  let sum = 0, heard = 0, right = 0;
  for (const b of balls) {
    const { side, far } = onScreen(b, turned), loud = b.speed*MAKEUP*NEAR/distance(far);
    sum += b.speed; heard += loud; right += loud*(1 + side)/2;
  }
  if (!heard) return [0, 0];
  const level = Math.min(1, sum/full)*heard/sum;
  return [level*Math.sqrt(Math.max(0, 1 - right/heard)), level*Math.sqrt(right/heard)];
}
