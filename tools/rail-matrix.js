// The engine against OpenBilliards' measured angled-rail matrix (Set A: 30 and 50 deg, slow and fast, no english,
// running and reverse english at about 0.4 R), read the way the footage was read.
//
// The footage gives the rebound angle and speed from a robust quadratic fit to the ball's track over at most 0.7 s
// after the first rail contact, skipping 0.05 s next to it (pool_9ft_measured_a_matrix.json, metadata.method). A slow
// rolling ball kept sliding for about 0.07 s after the rail in the engine before issue #15, so that fit saw mostly the
// rolling path, not the speed the ball had the instant it left the rubber. The engine is therefore read both ways: `now` is the velocity just
// after the rail, `fit` is the same quadratic fit over the engine's own track, extrapolated back to the contact.
// `fit` is the closest to the measured cells. Where on the fitted leg the footage took its velocity is not stated; the
// fit's slope at the contact is the reading used here (read at the 0.05 s guard edge or mid-window, the engine misses
// the measured speeds by more, and slow roll pickup helps under every reading).
//
// The protocol: struck at the cue's 0.4 R side offset (or centre), 0.9 m of run-up (OpenBilliards' model of the
// unrecorded run-up for its english cells), the stroke speed bisected so the ball reaches the rail at the cell's
// measured speed, and the aim turned so the fitted incoming track meets the rail at the measured angle (squirt
// takes an english ball about 2 deg off its aim line).
//
// node tools/rail-matrix.js            prints the table
import * as PP from '../src/physics/index.js';

const DEG = Math.PI/180, RUN_UP = 0.9, FPS = 240, GUARD = 0.05, LEG = 0.7;

/** Measured cells: [incidence deg, speed at the rail m/s, out angle deg (mean, sd), speed ratio (mean, sd)], by block and english. */
export const MATRIX = Object.freeze({
  '30-slow': { none: [31.754, 0.795, 36.757, 5.287, 0.564, 0.015], run: [31.281, 0.850, 44.610, 4.661, 0.691, 0.032], rev: [31.374, 0.878, 28.634, 2.093, 0.485, 0.032] },
  '30-fast': { none: [33.226, 3.699, 26.670, 1.500, 0.654, 0.028], run: [34.637, 2.799, 48.174, 3.086, 0.870, 0.054], rev: [32.943, 2.989, 17.203, 3.670, 0.564, 0.048] },
  '50-slow': { none: [49.918, 0.834, 55.156, 3.468, 0.634, 0.022], run: [50.596, 0.893, 62.281, 1.617, 0.835, 0.037], rev: [49.889, 0.962, 54.710, 2.702, 0.536, 0.039] },
  '50-fast': { none: [48.691, 3.411, 44.641, 1.958, 0.658, 0.034], run: [49.102, 3.168, 56.838, 1.572, 0.757, 0.150], rev: [48.935, 2.492, 44.276, 1.806, 0.569, 0.029] },
});

/** Least-squares quadratic through (t, x); returns [c0, c1, c2] of c0 + c1 t + c2 t^2. @param {number[]} t @param {number[]} x */
function quad(t, x) {
  const S = Array(5).fill(0), B = [0, 0, 0];
  t.forEach((ti, i) => { let p = 1; for (let k = 0; k < 5; k++) { S[k] += p; if (k < 3) B[k] += p*x[i]; p *= ti; } });
  const A = [[S[0], S[1], S[2]], [S[1], S[2], S[3]], [S[2], S[3], S[4]]];
  const det = (/** @type {number[][]} */ m) => m[0][0]*(m[1][1]*m[2][2]-m[1][2]*m[2][1]) - m[0][1]*(m[1][0]*m[2][2]-m[1][2]*m[2][0]) + m[0][2]*(m[1][0]*m[2][1]-m[1][1]*m[2][0]);
  const D = det(A); return [0, 1, 2].map(j => det(A.map((r, i) => r.map((v, k) => k === j ? B[i] : v)))/D);
}

/**
 * One shot of the protocol. The rail is the long rail at y = 0 (normal +y); the ball arrives moving +x along it.
 * @param {import('../src/contracts').Params} P @param {number} thDeg @param {number} V stroke speed @param {number} side 0, +1 running, -1 reverse
 */
function shoot(P, thDeg, V, side) {
  const th = thDeg*DEG, dir = [Math.sin(th), -Math.cos(th)], cx = P.L/2 - 0.3, cy = P.R;
  const b = PP.makeBall(0, cx - dir[0]*RUN_UP, cy - dir[1]*RUN_UP), w = PP.createWorld({ params: P, balls: [b] });
  // running english turns the ball the way it would roll along this rail: wz < 0 when it moves +x with the rail below
  PP.strike(P, b, { phi: Math.atan2(dir[1], dir[0]), theta: 0, a: 0.4*side*runSign(P), b: 0, V });
  /** @type {number[][]} */ const track = []; let tc = null, tEnd = Infinity, pre = null, post = null, n = 0;
  const every = Math.round(1/FPS/PP.H);
  while (PP.anyMoving(w) && n < 20/PP.H) {
    const v0 = [b.vx, b.vy], ne = w.events.length; PP.step(w); n++;
    const hits = w.events.slice(ne).filter(e => e.type === 'cushion' || e.type === 'jaw');
    if (hits.length) { if (tc == null) { tc = hits[0].t; pre = v0; post = [b.vx, b.vy]; } else { tEnd = hits[0].t; break; } }
    if (n % every === 0) track.push([w.time, b.x, b.y]);
    if (tc != null && w.time > tc + LEG) break;
  }
  if (tc == null || !pre || !post) return null;
  const leg = (/** @type {number} */ a, /** @type {number} */ z) => { const s = track.filter(([t]) => t >= a && t <= z);
    const t = s.map(r => r[0] - tc); return [quad(t, s.map(r => r[1]))[1], quad(t, s.map(r => r[2]))[1]]; };
  const fin = leg(tc - LEG, tc - GUARD), fout = leg(tc + GUARD, Math.min(tc + LEG, tEnd - GUARD));
  const ang = (/** @type {number[]} */ v, /** @type {boolean} */ toward) => Math.atan2(v[0], toward ? -v[1] : v[1])/DEG;
  return { vIn: Math.hypot(...pre), thIn: ang(pre, true),
    now: { th: ang(post, false), ratio: Math.hypot(...post)/Math.hypot(...pre), en: post[1]/-pre[1] },
    fit: { th: ang(fout, false), ratio: Math.hypot(...fout)/Math.hypot(...fin), en: fout[1]/-fin[1], thIn: ang(fin, true) } };
}
/** Sign of the tip offset a that gives running english on the rail at y = 0 for a ball moving +x. @param {import('../src/contracts').Params} P */
function runSign(P) { const b = PP.makeBall(0, 1, 0.6); PP.strike(P, b, { phi: 0, theta: 0, a: 0.4, b: 0, V: 1 }); return b.wz < 0 ? 1 : -1; }

/** The protocol shot that reaches the rail at vIn. @param {import('../src/contracts').Params} P @param {number} thDeg @param {number} vIn @param {number} side */
export function cell(P, thDeg, vIn, side) {
  let aim = thDeg, V = 1;
  for (let k = 0; k < 4; k++) {
    let lo = 0.2, hi = 10;
    for (let i = 0; i < 30; i++) { const mid = (lo + hi)/2, r = shoot(P, aim, mid, side); if (!r || r.vIn < vIn) lo = mid; else hi = mid; }
    V = (lo + hi)/2; const r = shoot(P, aim, V, side); if (!r) break;
    aim += thDeg - r.fit.thIn;
  }
  return shoot(P, aim, V, side);
}

const SIDES = /** @type {const} */ ({ none: 0, run: 1, rev: -1 });
/** Each matrix by its constants: one takes seconds and the same constants give the same rows. @type {Map<string, ReturnType<typeof compute>>} */
const done = new Map();
/** Every cell, engine against measurement. Computed once per set of constants, so callers share the rows. @param {import('../src/contracts').Params} [P] */
export function matrix(P = PP.DEFAULT_PARAMS) {
  const key = JSON.stringify(P);
  let rows = done.get(key);
  if (!rows) done.set(key, rows = compute(P));
  return rows;
}
/** @param {import('../src/contracts').Params} P */
function compute(P) {
  return Object.entries(MATRIX).flatMap(([block, row]) => Object.entries(row).map(([eng, m]) => {
    const r = cell(P, m[0], m[1], SIDES[/** @type {keyof typeof SIDES} */ (eng)]);
    return { block, eng, m, r };
  }));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const rows = matrix();
  console.log('cell          meas out (sd)   fit out  now out | meas ratio (sd)  fit    now');
  let z2 = 0, r2 = 0;
  for (const { block, eng, m, r } of rows) {
    if (!r) { console.log(block, eng, 'no rail hit'); continue; }
    const zt = (r.fit.th - m[2])/m[3], zr = (r.fit.ratio - m[4])/m[5]; z2 += zt*zt; r2 += zr*zr;
    console.log(`${block} ${eng.padEnd(4)}  ${m[2].toFixed(1).padStart(5)} (${m[3].toFixed(1)})   ${r.fit.th.toFixed(1).padStart(5)}  ${r.now.th.toFixed(1).padStart(5)}   |  ${m[4].toFixed(3)} (${m[5].toFixed(3)})   ${r.fit.ratio.toFixed(3)}  ${r.now.ratio.toFixed(3)}   z ${zt.toFixed(1).padStart(5)} ${zr.toFixed(1).padStart(5)}`);
  }
  console.log(`rms z: angle ${Math.sqrt(z2/rows.length).toFixed(2)}, speed ratio ${Math.sqrt(r2/rows.length).toFixed(2)}`);
}
