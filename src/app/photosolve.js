// From pixels to places: takes what was marked in a photo of a table (pockets, sights, cushion noses, balls), solves
// where the camera stood, and gives each ball its place on the bed (src/app/CONTEXT.md).

import { DEFAULT_PARAMS, TABLE_SIZES } from '../physics/index.js';

/** @typedef {import('../contracts').PhotoMarks} PhotoMarks */
/** @typedef {import('../contracts').PhotoLayout} PhotoLayout */
/** @typedef {import('../contracts').TableSize} TableSize */
/** @typedef {{ x: number, y: number }} Px */
/** @typedef {[number, number, number]} V3 */
/** rotation vector, translation, log of the focal length over the picture's width, lens bend, sights behind the nose */
/** @typedef {number[]} Pose */
/** A solved photo. error: how far the sights lie from where the pose puts them, px of a 1920 px wide picture (rms); ratio: the balls'
 *  width against a 9 ft table's, null when it could not be measured and the size is only assumed; sights: how many agree with the pose, of those inside the picture (or marked, without one).
 *  rough: too few sights bear the pose out to trust it.
 * @typedef {{ pose: Pose, error: number, ratio: number | null, sights: number, inside: number, size: TableSize, rough: boolean }} Solved */
/** What can be measured in the picture itself (photosights.js). sights: those near where a pose puts them, px from the
 *  middle, j their place in sightsOn; width: how wide the balls are against the widths wanted, or null.
 * @typedef {{ w: number, h: number, sights: (pose: Pose, L: number, reach: number) => { x: number, y: number, j: number }[], width: (balls: Px[], want: number[]) => number | null }} Look */
/** Why a photo gave no layout. */
/** @typedef {'pockets' | 'balls' | 'fit'} Refusal */

const { R, cushH: NOSE } = DEFAULT_PARAMS;
/** The rail's top at a sight, m above the cloth (assumed: just above the nose). */
export const RAIL_TOP = 0.0405;
/** How far the sights sit behind the nose, m: about 55 mm on bar tables, 90 mm on 9 ft ones, so it is solved for. */
const BEHIND = 0.08, BEHIND_SD = 0.025;
/** How far a pocket's mark, px of a 1920 px wide picture, and a nose's, m, may be out. A reader can mark every nose on the
 *  wrong line (the cushion's shadow), or every pocket inside its rim, so when the sights do not bear the first pose out, each kind is doubted in turn. */
const TRIES = /** @type {const} */ ([[12, 0.012], [12, 0.12], [48, 0.012]]);
/** A fit worse than this is only rough, px of a 1920 px wide picture: 1.9 at most on the test pictures. */
const WORST_FIT = 4;
/** The same for a pose found by doubting marks, which has more ways to be wrong: 1.9 at most when right, 2.6 for a wrong one. */
const WORST_DOUBTED = 2.2;
/** The share of the sights inside the picture that must be found where the pose puts them. Between the two wrong poses among
 *  the 22 test pictures (0.53 and 0.61) and the worst right one (0.67). */
const ENOUGH = 0.65;
/** Ball widths against a 9 ft table's, above which the table is a smaller one. On the test pictures 9 ft tables came out
 *  at 0.90 to 1.08 and 7 ft ones at 1.16 to 1.28. That spread is too wide to tell 7 from 8 ft, so an 8 ft table comes out as 7 ft until the player says. */
const SMALLER = 1.12;
/** Up to this width the table is taken for a 9 ft one without asking. An 8 ft table's balls look 1.14 times as wide, but widths read up
 *  to a tenth low: made-up 8 ft photos came out at 1.04 to 1.06. Of 23 readings of 9 ft tables 4 lay above this, and are asked about. */
export const PLAINLY_NINE = 1.03;

/** Pockets clockwise as seen from above, x along and y across: where the opening's middle looks to be. It is
 *  at the height of the rail's top: a reader marks the hole's rim, not the slate under it. */
/** @param {number} L @returns {{ kind: 'corner' | 'side', x: number, y: number }[]} */
const pocketsOn = (L, W = L/2) => [
  { kind: 'corner', x: -0.03, y: -0.03 }, { kind: 'corner', x: -0.03, y: W + 0.03 }, { kind: 'side', x: L/2, y: W + 0.055 },
  { kind: 'corner', x: L + 0.03, y: W + 0.03 }, { kind: 'corner', x: L + 0.03, y: -0.03 }, { kind: 'side', x: L/2, y: -0.055 },
];
/** The 18 sights of a table L long. @param {number} L @param {number} off @returns {V3[]} */
export const sightsOn = (L, off, W = L/2) => [
  ...[1, 2, 3].flatMap(i => /** @type {V3[]} */ ([[-off, W*i/4, RAIL_TOP], [L + off, W*i/4, RAIL_TOP]])),
  ...[1, 2, 3, 5, 6, 7].flatMap(i => /** @type {V3[]} */ ([[L*i/8, -off, RAIL_TOP], [L*i/8, W + off, RAIL_TOP]])),
];

// ---------------------------------------------------------------- small algebra

/** Solves A x = b by elimination with pivoting; null when singular. @param {number[][]} A @param {number[]} b */
function linear(A, b) {
  const n = b.length, m = A.map((r, i) => [...r, b[i]]);
  for (let i = 0; i < n; i++) {
    let p = i; for (let r = i + 1; r < n; r++) if (Math.abs(m[r][i]) > Math.abs(m[p][i])) p = r;
    if (Math.abs(m[p][i]) < 1e-14) return null;
    [m[i], m[p]] = [m[p], m[i]];
    for (let r = i + 1; r < n; r++) { const f = m[r][i]/m[i][i]; for (let c = i; c <= n; c++) m[r][c] -= f*m[i][c]; }
  }
  const x = Array(n).fill(0);
  for (let i = n - 1; i >= 0; i--) x[i] = (m[i][n] - x.reduce((s, v, c) => c > i ? s + m[i][c]*v : s, 0))/m[i][i];
  return x;
}
/** Least squares with a damped step and a soft loss, so one bad mark cannot pull the camera. The derivative is numeric.
 *  @param {(q: number[]) => number[]} f @param {number[]} q0 @param {number} [steps] */
function descend(f, q0, steps = 60) {
  const cost = (/** @type {number[]} */ r) => r.reduce((s, v) => s + 2*(Math.sqrt(1 + v*v) - 1), 0), n = q0.length;
  let q = q0, r = f(q), c = cost(r), damp = 1e-3;
  for (let k = 0; k < steps && Number.isFinite(c); k++) {
    const J = q.map((v, i) => { const h = 1e-6*Math.max(1, Math.abs(v)), p = f(q.map((u, j) => j === i ? u + h : u)); return p.map((u, j) => (u - r[j])/h); });
    const w = r.map(v => 1/Math.sqrt(1 + v*v)), g = J.map(a => -a.reduce((s, v, j) => s + w[j]*v*r[j], 0));
    const H = J.map(a => J.map(b => a.reduce((s, v, j) => s + w[j]*v*b[j], 0)));
    let moved = false;
    for (let t = 0; t < 8 && !moved; t++) {
      const d = linear(H.map((row, i) => row.map((v, j) => i === j ? v*(1 + damp) + 1e-12 : v)), g);
      const to = d && q.map((v, i) => v + d[i]), r2 = to && f(to), c2 = r2 ? cost(r2) : Infinity;
      if (to && r2 && c2 < c) { moved = true; const gain = c - c2; q = to; r = r2; c = c2; damp = Math.max(damp/5, 1e-9); if (gain < 1e-9*(1 + c)) return { q, cost: c }; }
      else damp *= 6;
    }
    if (!moved) break;
  }
  return { q, cost: n ? c : Infinity };
}

// ---------------------------------------------------------------- the camera

/** @param {Pose} p @returns {number[][]} */
export function turn(p) {
  const t = Math.hypot(p[0], p[1], p[2]); if (t < 1e-12) return [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  const [x, y, z] = [p[0]/t, p[1]/t, p[2]/t], s = Math.sin(t), c = Math.cos(t), d = 1 - c;
  return [[c + x*x*d, x*y*d - z*s, x*z*d + y*s], [y*x*d + z*s, c + y*y*d, y*z*d - x*s], [z*x*d - y*s, z*y*d + x*s, c + z*z*d]];
}
/** Pixels from the picture's middle, and the distance in front of the lens. @param {Pose} p @param {number} w @param {V3} X */
export function see(p, w, [x, y, z], M = turn(p)) {
  const c = M.map((r, i) => r[0]*x + r[1]*y + r[2]*z + p[3 + i]), u = c[0]/c[2], v = c[1]/c[2], f = Math.exp(p[6])*w*(1 + p[7]*(u*u + v*v));
  return { x: f*u, y: f*v, far: c[2] };
}
/** The point at height z behind a pixel (from the picture's middle). @param {Pose} p @param {number} w @param {Px} at @param {number} z */
function ground(p, w, at, z, M = turn(p)) {
  const f = Math.exp(p[6])*w, dx = at.x/f, dy = at.y/f; let u = dx, v = dy;
  for (let i = 0; i < 12; i++) { const b = 1 + p[7]*(u*u + v*v); u = dx/b; v = dy/b; }
  const eye = [0, 1, 2].map(j => -(M[0][j]*p[3] + M[1][j]*p[4] + M[2][j]*p[5])), ray = [0, 1, 2].map(j => u*M[0][j] + v*M[1][j] + M[2][j]);
  const t = (z - eye[2])/ray[2]; return { x: eye[0] + t*ray[0], y: eye[1] + t*ray[1] };
}
/** The flat map from the table to pixels, through four or more places. @param {Px[]} from @param {Px[]} to */
export function flat(from, to) {
  const rows = from.flatMap((a, i) => { const b = to[i]; return [[a.x, a.y, 1, 0, 0, 0, -b.x*a.x, -b.x*a.y, b.x], [0, 0, 0, a.x, a.y, 1, -b.y*a.x, -b.y*a.y, b.y]]; });
  const A = Array.from({ length: 8 }, (_, i) => Array.from({ length: 8 }, (_, j) => rows.reduce((s, r) => s + r[i]*r[j], 0)));
  return linear(A, A.map((_, i) => rows.reduce((s, r) => s + r[i]*r[8], 0)));
}
/** A camera that nearly gives this flat map, for a focal length. @param {number[]} h @param {number} lf @param {number} w @returns {Pose | null} */
function poseOf(h, lf, w) {
  const f = Math.exp(lf)*w; let a = [h[0]/f, h[3]/f, h[6]], b = [h[1]/f, h[4]/f, h[7]], t = [h[2]/f, h[5]/f, 1];
  const n = (Math.hypot(...a) + Math.hypot(...b))/2, unit = (/** @type {number[]} */ v) => { const m = Math.hypot(...v); return v.map(x => x/m); };
  const cross = (/** @type {number[]} */ p, /** @type {number[]} */ q) => [p[1]*q[2] - p[2]*q[1], p[2]*q[0] - p[0]*q[2], p[0]*q[1] - p[1]*q[0]];
  t = t.map(v => v/n); a = unit(a); const c = unit(cross(a, b)); b = cross(c, a);
  const M = [0, 1, 2].map(i => [a[i], b[i], c[i]]), angle = Math.acos(Math.max(-1, Math.min(1, (M[0][0] + M[1][1] + M[2][2] - 1)/2)));
  const axis = [M[2][1] - M[1][2], M[0][2] - M[2][0], M[1][0] - M[0][1]], m = Math.hypot(...axis); if (m < 1e-9) return null;
  return [...axis.map(v => v/m*angle), ...t, lf, 0];
}

// ---------------------------------------------------------------- which mark is which

/** Ways to name the marked pockets, taken clockwise: each a list of places in pocketsOn. Half turns of the table look the
 *  same, so only one of each two is tried. @param {number} n @returns {number[][]} */
function namings(n) {
  /** @type {number[][]} */ const out = [];
  const pick = (/** @type {number[]} */ got, /** @type {number} */ from) => { if (got.length === n) out.push(got); else for (let i = from; i < 6; i++) pick([...got, i], i + 1); };
  pick([], 0);
  return out.flatMap(c => c.map((_, s) => [...c.slice(s), ...c.slice(0, s)])).filter(c => c[0] < 3);
}
/** Pairs marks with expected places, nearest first, each used once. `clear` keeps only a mark whose next nearest place is
 *  twice as far: far sights crowd together, and one paired a step along its rail drags the camera with it.
 *  @param {Px[]} marks @param {Px[]} places @param {number} reach */
function pairs(marks, places, reach, clear = false) {
  const all = marks.flatMap((m, i) => places.map((p, j) => ({ i, j, d: Math.hypot(m.x - p.x, m.y - p.y) }))).filter(q => q.d < reach).sort((a, b) => a.d - b.d);
  const I = new Set(), J = new Set();
  const sole = (/** @type {{ i: number, j: number, d: number }} */ q) => !clear || all.every(o => o.i !== q.i || o.j === q.j || o.d > 2*q.d);
  return all.filter(q => sole(q) && !I.has(q.i) && !J.has(q.j) && I.add(q.i) && J.add(q.j));
}
/** How far a point is from the nearest nose line. @param {Px} g @param {number} L */
const railDistance = (g, L) => { const d = [g.x, L/2 - g.y, L - g.x, g.y]; return d.reduce((a, b) => Math.abs(b) < Math.abs(a) ? b : a); };

/**
 * Where the camera stood, and the table's size.
 * @param {PhotoMarks} marks @param {Look} [look] @param {TableSize | null} [said] the size by the player's word, so it is not measured @returns {Solved | Refusal}
 */
export function solveCamera(marks, look, said = null) {
  const { w } = marks, scale = 1920/Math.max(w, marks.h), mid = (/** @type {Px} */ p) => ({ x: p.x - w/2, y: p.y - marks.h/2 });
  if (look && (look.w !== w || look.h !== marks.h)) throw new Error('The marks and the picture are not the same size.');
  const real = (/** @type {Px} */ p) => Number.isFinite(p.x) && Number.isFinite(p.y);   // one mark that is no number would stop every fit
  const pk = marks.pockets.filter(real).map(p => ({ ...mid(p), kind: p.kind })), sights = marks.sights.filter(real).map(mid), nose = marks.nose.filter(real).map(mid);
  if (!marks.balls.length || !marks.balls.every(real)) return 'balls';
  if (pk.length < 4 || pk.length > 6) return 'pockets';
  const cx = pk.reduce((s, p) => s + p.x, 0)/pk.length, cy = pk.reduce((s, p) => s + p.y, 0)/pk.length;
  pk.sort((a, b) => Math.atan2(a.y - cy, a.x - cx) - Math.atan2(b.y - cy, b.x - cx));   // y runs down, so this is clockwise

  /** The best pose for a table L long. @param {number} L @param {readonly [number, number]} slack of a pocket's mark, px, and of a nose's, m */
  const poseFor = (L, [slackP, slackN]) => {
    const pockets = pocketsOn(L);
    const starts = namings(pk.length).flatMap(names => {
      const from = names.map(i => pockets[i]), h = flat(from, pk); if (!h) return [];
      const at = (/** @type {Px} */ p) => { const d = h[6]*p.x + h[7]*p.y + 1; return { x: (h[0]*p.x + h[1]*p.y + h[2])/d, y: (h[3]*p.x + h[4]*p.y + h[5])/d, d }; };
      const places = sightsOn(L, BEHIND).map(([x, y]) => at({ x, y })); if (places.some(p => p.d <= 0)) return [];
      const off = from.reduce((s, p, i) => { const q = at(p); return s + Math.hypot(q.x - pk[i].x, q.y - pk[i].y)*scale; }, 0)/pk.length;
      return [{ names, h, score: off + 40*from.filter((p, i) => p.kind !== pk[i].kind).length }];
    }).sort((a, b) => a.score - b.score).slice(0, 4);

    /** @type {{ pose: Pose, cost: number, error: number, sights: number } | null} */ let best = null;
    for (const s of starts) {
      /** @param {{ x: number, y: number, j: number }[]} pair @param {number[]} from */
      const fit = (pair, from) => descend(p => {
        const M = turn(p), X = sightsOn(L, p[8]); /** @type {number[]} */ const e = [];
        for (const n of pair) { const v = see(p, w, X[n.j], M); e.push((v.x - n.x)*scale/2, (v.y - n.y)*scale/2); }
        s.names.forEach((n, i) => { const v = see(p, w, [pockets[n].x, pockets[n].y, RAIL_TOP], M); e.push((v.x - pk[i].x)*scale/slackP, (v.y - pk[i].y)*scale/slackP); });
        for (const n of nose) e.push(railDistance(ground(p, w, n, NOSE, M), L)/slackN);
        e.push((p[8] - BEHIND)/BEHIND_SD, p[7]*(pair.length >= 12 ? 3 : 100), (p[6] - 0.1)*0.3);
        return e;
      }, from);
      // the pockets and noses alone first: they are few and far apart, so none can be taken for its neighbour
      const first = [Math.log(0.6), 0, Math.log(1.8)].flatMap(lf => { const q = poseOf(s.h, lf, w); return q ? [fit([], [...q, BEHIND])] : []; }).sort((a, b) => a.cost - b.cost)[0];
      if (!first) continue;
      let { q, cost } = first;
      /** @type {{ x: number, y: number, j: number }[]} */
      let near = [];
      for (const reach of [40, 20, 10, 10]) {
        const pose = q, M = turn(q), X = sightsOn(L, q[8]).map(X => see(pose, w, X, M));
        near = look ? look.sights(pose, L, reach) : pairs(sights, X, reach/scale, reach > 10).map(n => ({ ...sights[n.i], j: n.j }));
        ({ q, cost } = fit(near, q));
      }
      const M = turn(q), pose = q, eye = -(M[0][2]*q[3] + M[1][2]*q[4] + M[2][2]*q[5]); if (!(eye > 0) || !(q[5] > 0)) continue;
      const X = sightsOn(L, q[8]).map(X => see(pose, w, X, M)), off = near.map(n => Math.hypot(n.x - X[n.j].x, n.y - X[n.j].y)*scale), good = off.filter(d => d < 6);
      cost += 8*((look ? 18 : sights.length) - good.length);
      if (!best || cost < best.cost) best = { pose: q, cost, sights: good.length, error: off.length ? Math.sqrt(off.reduce((t, d) => t + d*d, 0)/off.length) : Infinity };
    }
    return best;
  };

  /** The balls' widths against what this pose expects: over 1 when the table is shorter than L. @param {number[]} pose */
  const widthOf = pose => {
    const M = turn(pose), want = marks.balls.map(b => { const g = ground(pose, w, mid(b), R, M); return 2*R*Math.exp(pose[6])*w/see(pose, w, [g.x, g.y, R], M).far; });
    if (look) return look.width(marks.balls, want);
    const got = marks.balls.map((b, i) => b.d/want[i]).filter(v => v > 0).sort((a, b) => a - b); return got[got.length >> 1] ?? null;
  };
  /** One try at the whole photo. @param {readonly [number, number]} slack @param {number} worst @returns {Solved | null} */
  const attempt = (slack, worst) => {
    // the same picture fits a table of any length, but only one with balls this wide
    let size = said ?? /** @type {TableSize} */ ('9ft'), at = poseFor(TABLE_SIZES[size].L, slack); if (!at) return null;
    const ratio = said ? null : widthOf(at.pose);
    if (ratio != null && ratio > SMALLER) { size = '7ft'; at = poseFor(TABLE_SIZES[size].L, slack); if (!at) return null; }

    const M = turn(at.pose), { pose } = at, inside = look ? sightsOn(TABLE_SIZES[size].L, pose[8]).filter(X => { const p = see(pose, w, X, M); return Math.abs(p.x) < w/2 && Math.abs(p.y) < marks.h/2; }).length : sights.length;
    return { pose: facing(pose, w, TABLE_SIZES[size].L), error: at.error, ratio, sights: at.sights, inside, size, rough: at.sights < 6 || at.sights < ENOUGH*inside || at.error > worst };
  };
  /** @type {Solved | null} */ let best = null;
  for (const slack of TRIES) {
    const s = attempt(slack, slack === TRIES[0] ? WORST_FIT : WORST_DOUBTED);
    if (s && !s.rough) return s;
    if (s && (!best || s.sights/Math.max(6, s.inside) > best.sights/Math.max(6, best.inside))) best = s;
  }
  return best ?? 'fit';
}

/** A half turn of the table looks the same in the photo. Of the two poses, the one whose x runs right or up in the picture,
 *  as it does on the table the layout is checked on, so that the two can be compared at a glance. @param {Pose} p @param {number} w @param {number} L @returns {Pose} */
function facing(p, w, L) {
  const M = turn(p), a = see(p, w, [0, L/4, 0], M), b = see(p, w, [L, L/4, 0], M); if (b.x - a.x >= b.y - a.y) return p;
  const t = Math.hypot(p[0], p[1], p[2]), s = t ? Math.sin(t/2)/t : 0, [x, y, z, c] = [p[0]*s, p[1]*s, p[2]*s, Math.cos(t/2)];
  // the turn as a quaternion, times a half turn about the table's upright axis
  const v = [y, -x, c], n = Math.hypot(...v), k = n ? 2*Math.atan2(n, -z)/n : 0;
  return [v[0]*k, v[1]*k, v[2]*k, ...M.map((r, i) => p[3 + i] + r[0]*L + r[1]*L/2), ...p.slice(6)];
}

/** The share of the bed that lies outside the picture. @param {PhotoMarks} marks @param {Solved} at */
export function outOfView({ w, h }, { pose, size }) {
  const L = TABLE_SIZES[size].L, M = turn(pose), N = 24; let out = 0;
  for (let i = 0; i < 2*N; i++) for (let j = 0; j < N; j++) { const p = see(pose, w, [L*(i + 0.5)/(2*N), L/2*(j + 0.5)/N, R], M); if (!(p.far > 0 && Math.abs(p.x) < w/2 && Math.abs(p.y) < h/2)) out++; }
  return out/(2*N*N);
}

/** The layout, in metres on a table of the solved size. @param {PhotoMarks} marks @param {Solved} at @returns {PhotoLayout} */
export function layoutOf(marks, at) {
  const M = turn(at.pose);
  return { size: at.size, balls: marks.balls.map(b => ({ id: b.id, ...ground(at.pose, marks.w, { x: b.x - marks.w/2, y: b.y - marks.h/2 }, R, M), sure: b.sure })) };
}

/** Where a ball on the bed shows in the photo and how wide, px. @param {Pose} pose @param {{ w: number, h: number }} photo @param {Px} at in metres */
export function placeIn(pose, { w, h }, at) {
  const p = see(pose, w, [at.x, at.y, R]); return { x: p.x + w/2, y: p.y + h/2, d: 2*R*Math.exp(pose[6])*w/p.far };
}
