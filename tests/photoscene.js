// A made-up photo of a table for the photo tests: the marks a camera would give, and a plain picture that shows them. The
// camera is written apart from the solver's own, so a shared slip shows.
import { seeded } from '../src/rng.js';

/** @typedef {import('../src/contracts').PhotoMarks} PhotoMarks */
/** @typedef {number[]} V */

const R = 0.028575;
export const w = 1920, h = 1080;
/** Id, and place along and across as shares of the bed. */
export const BALLS = [[0, 0.3, 0.2], [1, 0.5, 0.5], [8, 0.75, 0.25], [9, 0.9, 0.85], [15, 0.12, 0.7]];
/** Marks as a camera at `eye` (m) looking at the table's middle would give them. @param {number} L @param {number[]} eye @param {number} [slip] px @param {number} [off] @param {number} [bend] of the lens @returns {PhotoMarks} */
export function photo(L, eye, slip = 0, off = 0.09, bend = 0, f = 1500) {
  const W = L/2, rnd = seeded(5), at = [L/2, W/2, 0], sub = (/** @type {V} */ a, /** @type {V} */ b) => a.map((v, i) => v - b[i]);
  const dot = (/** @type {V} */ a, /** @type {V} */ b) => a.reduce((s, v, i) => s + v*b[i], 0);
  const cross = (/** @type {V} */ a, /** @type {V} */ b) => [a[1]*b[2] - a[2]*b[1], a[2]*b[0] - a[0]*b[2], a[0]*b[1] - a[1]*b[0]], unit = (/** @type {V} */ a) => a.map(v => v/Math.hypot(...a));
  const fwd = unit(sub(at, eye)), right = unit(cross(fwd, [0, 0, 1])), down = cross(fwd, right);
  const px = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ z) => { const d = sub([x, y, z], eye), far = dot(d, fwd), u = dot(d, right)/far, v = dot(d, down)/far, k = f*(1 + bend*(u*u + v*v)); return { x: w/2 + k*u + (rnd() - 0.5)*2*slip, y: h/2 + k*v + (rnd() - 0.5)*2*slip, far }; };
  const sights = [], nose = [];
  for (const i of [1, 2, 3]) sights.push(px(-off, W*i/4, 0.0405), px(L + off, W*i/4, 0.0405));
  for (const i of [1, 2, 3, 5, 6, 7]) sights.push(px(L*i/8, -off, 0.0405), px(L*i/8, W + off, 0.0405));
  for (const u of [0.3, 0.7]) nose.push(px(L*u, 0, 0.0363), px(L*u, W, 0.0363), px(0, W*u, 0.0363), px(L, W*u, 0.0363));
  const pockets = /** @type {['corner' | 'side', number, number][]} */ ([['corner', -0.03, -0.03], ['corner', -0.03, W + 0.03], ['corner', L + 0.03, W + 0.03], ['corner', L + 0.03, -0.03], ['side', L/2, -0.055], ['side', L/2, W + 0.055]])
    .map(([kind, x, y]) => ({ kind, ...px(x, y, 0.0405) }));
  return { w, h, pockets, sights, nose, balls: BALLS.map(([id, u, v]) => { const p = px(u*L, v*W, R); return { id, x: p.x, y: p.y, d: 2*R*f/p.far, sure: 0.9 }; }) };
}
/** The marks inside the picture alone, as a reader gives them. @param {PhotoMarks} m @returns {PhotoMarks} */
export function shown(m) {
  const inside = (/** @type {{ x: number, y: number }} */ p) => p.x > 0 && p.y > 0 && p.x < m.w && p.y < m.h;
  return { ...m, pockets: m.pockets.filter(inside), sights: m.sights.filter(inside), nose: m.nose.filter(inside), balls: m.balls.filter(inside) };
}
export const VIEWS = { 'from an end': [-1.6, 0.6, 1.5], 'from a side': [1.2, -1.9, 1.6], 'from a corner': [-1.2, -1.2, 1.7], 'from above': [1.3, 0.55, 3.4] };

/** The picture itself, as plain as it can be: light discs for the sights and balls on a dark ground. @param {PhotoMarks} m */
export function picture(m) {
  const data = new Uint8Array(w*h).fill(60);
  /** @param {{ x: number, y: number }} c @param {number} r @param {number} v */
  const disc = (c, r, v) => { for (let y = Math.ceil(c.y - r); y <= c.y + r; y++) for (let x = Math.ceil(c.x - r); x <= c.x + r; x++) if (x >= 0 && y >= 0 && x < w && y < h && Math.hypot(x - c.x, y - c.y) <= r) data[y*w + x] = v; };
  for (const s of m.sights) disc(s, 4, 190); for (const b of m.balls) disc(b, b.d/2, 220);
  return { data, w, h };
}
