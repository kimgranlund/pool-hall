// Finds the sights in the picture itself: a reader misses many of them or puts them on the wrong mark, but a pose from
// the pockets and noses says nearly where each must be, and there it is a small spot on a plain rail (src/app/CONTEXT.md).

import { RAIL_TOP, flat, see, sightsOn, turn } from './photosolve.js';

/** @typedef {{ x: number, y: number }} Px */
/** @typedef {{ data: Uint8Array | Uint8ClampedArray, w: number, h: number }} Gray  one byte a pixel */
/** @typedef {{ x: number, y: number, j: number, s: number }} Spot  a spot by sight j; s: how much it stands out, 0 to 1 */

/** Half widths of the ring a spot must stand out from, m, along and across the rail: a dot or a short diamond, and a
 *  long one, whose points (40 mm apart on a bar's 9 ft table) reach past the smaller ring. */
const RING_A = 0.022, RINGS_B = [0.016, 0.026];
const STEP = 0.004;
/** How many of 255 grey levels a spot must stand out by to count at all, and to count in full. Set on the test pictures. */
const FAINT = 4.5, PLAIN = 37;
/** How far behind the nose sights are looked for, m. */
const NEAR = 0.035, FAR = 0.125;
const DIRS = Array.from({ length: 8 }, (_, i) => [Math.cos(i*Math.PI/4), Math.sin(i*Math.PI/4)]);

/** Brightness at a place between pixels: the mean over a 3 px box, slid to it. @param {Gray} g @param {number} x @param {number} y */
function light(g, x, y) {
  const i = Math.floor(x), j = Math.floor(y); if (i < 1 || j < 1 || i > g.w - 3 || j > g.h - 3) return NaN;
  const u = x - i, v = y - j, d = g.data, k = j*g.w + i;
  const row = (/** @type {number} */ o) => (1 - u)*d[o - 1] + d[o] + d[o + 1] + u*d[o + 2];
  return ((1 - v)*row(k - g.w) + row(k) + row(k + g.w) + v*row(k + 2*g.w))/9;
}

/**
 * What can be measured in one picture. @param {Gray} gray @param {readonly Px[]} marked  the reader's own sights
 * @param {() => number} rnd @returns {import('./photosolve.js').Look}
 */
export function lookIn(gray, marked, rnd) {
  const { w, h } = gray, scale = 1920/Math.max(w, h);
  /** @type {import('./photosolve.js').Look['sights']} */
  const sights = (pose, L, reach) => {
    const M = turn(pose), off = pose[8];
    const at = (/** @type {number} */ x, /** @type {number} */ y) => { const p = see(pose, w, [x, y, RAIL_TOP], M); return { x: p.x + w/2, y: p.y + h/2 }; };
    const places = sightsOn(L, off).map(([x, y]) => at(x, y));
    /** @type {Spot[]} */ const spots = [];
    sightsOn(L, 0).forEach(([x0, y0], j) => {
      // along the rail (a) and out from its nose (b)
      const end = j < 6, out = end ? (x0 > 0 ? 1 : -1) : (y0 > 0 ? 1 : -1), P = (/** @type {number} */ a, /** @type {number} */ b) => end ? at(x0 + out*b, y0 + a) : at(x0 + a, y0 + out*b);
      const c = P(0, off), e = P(0.05, off), mm = Math.hypot(e.x - c.x, e.y - c.y)/0.05, span = Math.min(0.42*L/8, reach/scale/mm), n = Math.ceil(span/STEP);
      /** @type {{ a: number, b: number, s: number, ring: number }[]} */ const found = [];
      for (let i = -n; i <= n; i++) for (let b = NEAR; b <= FAR; b += STEP) {
        const p = P(i*STEP, b); if (Math.hypot(p.x - places[j].x, p.y - places[j].y)*scale > reach*1.5) continue;
        const mid = light(gray, p.x, p.y);
        for (const ring of RINGS_B) {
          let up = Infinity;
          for (const [u, v] of DIRS) { const q = P(i*STEP + u*RING_A, b + v*ring); up = Math.min(up, mid - light(gray, q.x, q.y)); if (!(up > FAINT)) break; }
          if (up > FAINT) found.push({ a: i*STEP, b, s: Math.min(1, up/PLAIN), ring });
        }
      }
      found.sort((p, q) => q.s - p.s);
      /** @type {{ a: number, b: number, s: number, ring: number }[]} */
      const kept = [];
      for (const f of found) if (kept.length < 4 && kept.every(k => Math.hypot(k.a - f.a, k.b - f.b) > 0.015)) kept.push(f);
      for (const f of kept) {   // the middle of the spot, weighed by how far each place around stands out
        let t = 0, sa = 0, sb = 0; const base = f.s*PLAIN/2, top = light(gray, ...xy(P(f.a, f.b))), far = f.ring - STEP;
        for (let u = -0.012; u <= 0.0121; u += STEP) for (let v = -far; v < far + STEP/2; v += STEP) { const g = Math.max(0, light(gray, ...xy(P(f.a + u, f.b + v))) - top + base); t += g; sa += g*u; sb += g*v; }
        spots.push({ ...P(f.a + (t ? sa/t : 0), f.b + (t ? sb/t : 0)), j, s: f.s });
      }
      for (const m of marked) if (Math.hypot(m.x - places[j].x, m.y - places[j].y)*scale < reach) spots.push({ x: m.x, y: m.y, j, s: 0.3 });
    });
    return agree(spots, places, rnd, reach/scale, 4/scale).map(q => ({ x: q.x - w/2, y: q.y - h/2, j: q.j }));
  };
  /** The width at which the brightness steps most, over the upper half of all the balls together: below are their shadows.
   *  @param {Px[]} balls @param {number[]} want */
  const width = (balls, want) => {
    const px = (/** @type {number} */ x, /** @type {number} */ y) => { const i = Math.round(x), j = Math.round(y); return i < 0 || j < 0 || i >= w || j >= h ? 0 : gray.data[j*w + i]; };
    let best = null, top = 0.05;   // under a tenth of a clear edge there is nothing to measure
    for (let k = 0.8; k < 1.5; k += 0.02) {
      let sum = 0;
      balls.forEach((b, i) => {
        const r = want[i]*k/2, d = Math.max(1, r*0.08); let step = 0;
        for (let t = 0; t < 32; t++) { const c = Math.cos(Math.PI*t/31), s = -Math.sin(Math.PI*t/31); step += px(b.x + c*(r - d), b.y + s*(r - d)) - px(b.x + c*(r + d), b.y + s*(r + d)); }
        sum += Math.min(1, Math.abs(step)/32/40);
      });
      if (sum > top) { top = sum; best = k; }
    }
    return best;
  };
  return { w, h, sights, width };
}
/** @param {Px} p @returns {[number, number]} */
const xy = p => [p.x, p.y];

/** The spots that move together: all sights lie in one plane, so one flat map takes every true one from where the pose
 *  put it to where it is. @param {Spot[]} spots @param {Px[]} places @param {() => number} rnd @param {number} reach @param {number} slack */
function agree(spots, places, rnd, reach, slack) {
  /** @type {Spot[]} */ let best = []; let top = 0;
  const by = places.map((_, j) => spots.filter(s => s.j === j)), sets = [[0, 2, 4], [1, 3, 5], [6, 8, 10, 12, 14, 16], [7, 9, 11, 13, 15, 17]].map(js => js.filter(j => by[j].length)).filter(js => js.length);
  if (sets.flat().length < 5) return [];
  /** @template T @param {readonly T[]} a @returns {T} */
  const one = a => a[Math.floor(rnd()*a.length)];
  for (let k = 0; k < 1500; k++) {
    const js = [...new Set(k % 2 && sets.length === 4 ? sets.map(one) : [0, 0, 0, 0].map(() => one(one(sets))))]; if (js.length < 4) continue;
    const pick = js.map(j => one(by[j])), H = flat(js.map(j => places[j]), pick); if (!H) continue;
    /** @type {Spot[]} */ const got = []; let sum = 0, wild = false;
    for (let j = 0; j < places.length && !wild; j++) {
      const p = places[j], d = H[6]*p.x + H[7]*p.y + 1, x = (H[0]*p.x + H[1]*p.y + H[2])/d, y = (H[3]*p.x + H[4]*p.y + H[5])/d;
      if (!(Math.hypot(x - p.x, y - p.y) < reach*1.5)) { wild = true; break; }
      let m = null, v = 0; for (const s of by[j]) { const r = Math.hypot(s.x - x, s.y - y)/slack; if (r < 1 && (0.4 + s.s)*(1 - r*r) > v) { m = s; v = (0.4 + s.s)*(1 - r*r); } }
      if (m) { got.push(m); sum += v; }
    }
    if (!wild && sum > top) { top = sum; best = got; }
  }
  return best;
}
