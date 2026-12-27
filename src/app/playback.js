// What a frame shows of a shot already simulated: the balls at the exact time asked for, between two of the shot's
// 2 ms samples. A frame rarely lands on a sample, and showing the sample before it makes the balls move unevenly: at
// 60 Hz they step 16, 16 then 18 ms, at 120 Hz 8 then 10, and in slow motion they stop and start. The worker port and
// the replay both draw through here, so a replay shows what live play showed.

import { unpack, STRIDE } from '../physics/shot.js';

/** @typedef {import('../contracts').BallState} BallState */
/** Samples and the index of one in them. @typedef {readonly [Float32Array, number]} SampleAt */

/**
 * Write into `into` the balls a fraction `f` of the way from sample `a` to the next sample `b` (null: there is none
 * yet, or the shot ends at `a`). Position, height and orientation are in between; speeds, spin and the pocket are `a`'s.
 * A ball that drops between the two stays at `a` until `b`. At f = 0, and for a ball at rest, the result is `a` exactly.
 * A contact inside the 2 ms is cut across, which is closer to the true path than waiting at `a`.
 * @param {SampleAt} a @param {SampleAt | null} b @param {number} f 0 to 1 @param {BallState[]} into same order as when sampled
 */
export function showBetween(a, b, f, into) {
  unpack(a[0], a[1], into);
  if (!b || f <= 0) return;
  const d = a[0], e = b[0], n = into.length*STRIDE;
  let o = a[1]*n, p = b[1]*n;
  for (const s of into) {
    if (s.on && e[p+16] === 1) {
      s.x += (e[p] - s.x)*f; s.y += (e[p+1] - s.y)*f; s.z += (e[p+18] - s.z)*f;
      if (turned(d, o + 7, e, p + 7)) turnBetween(d, o + 7, e, p + 7, f, s.Q);
    }
    o += STRIDE; p += STRIDE;
  }
}

/** @param {Float32Array} d @param {number} o @param {Float32Array} e @param {number} p */
function turned(d, o, e, p) {
  for (let k = 0; k < 9; k++) if (d[o+k] !== e[p+k]) return true;
  return false;
}

/**
 * The orientation between two (row-major): their blend, with its rows made square and unit length again, since a plain
 * blend of two rotations shrinks (by 4% halfway through the 0.56 rad a ball at 280 rad/s turns in 2 ms).
 * @param {Float32Array} d @param {number} o @param {Float32Array} e @param {number} p @param {number} f @param {number[]} Q
 */
function turnBetween(d, o, e, p, f, Q) {
  for (let k = 0; k < 9; k++) Q[k] = d[o+k] + (e[p+k] - d[o+k])*f;
  const n = Math.hypot(Q[0], Q[1], Q[2]); Q[0] /= n; Q[1] /= n; Q[2] /= n;
  const c = Q[0]*Q[3] + Q[1]*Q[4] + Q[2]*Q[5]; Q[3] -= c*Q[0]; Q[4] -= c*Q[1]; Q[5] -= c*Q[2];
  const m = Math.hypot(Q[3], Q[4], Q[5]); Q[3] /= m; Q[4] /= m; Q[5] /= m;
  Q[6] = Q[1]*Q[5] - Q[2]*Q[4]; Q[7] = Q[2]*Q[3] - Q[0]*Q[5]; Q[8] = Q[0]*Q[4] - Q[1]*Q[3];
}
