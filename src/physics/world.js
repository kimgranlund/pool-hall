// The world: params, table, balls and event log, stepped in fixed substeps with exact
// contact times inside each substep.

import { DEFAULT_PARAMS, POCKETS } from './params.js';
import { buildTable } from './table.js';
import { advanceBall, isAirborne, isMoving, orthonormalize } from './ball.js';
import { V_TOUCH, resolveCluster, resolveCushion } from './collide.js';

/** @typedef {import('../contracts').Params} Params */
/** @typedef {import('../contracts').PocketCut} PocketCut */
/** @typedef {import('../contracts').World} World */
/** @typedef {import('../contracts').BallState} BallState */
/** @typedef {import('../contracts').Segment} Segment */
/** @typedef {import('../contracts').JawPoint} JawPoint */

/** @param {{ params?: Params, pockets?: PocketCut, table?: import('../contracts').Table, balls?: BallState[] }} [opts] @returns {World} */
export function createWorld(opts = {}) {
  const params = opts.params ?? DEFAULT_PARAMS;
  return { params, table: opts.table ?? buildTable(params, opts.pockets ?? POCKETS.regulation), balls: opts.balls ?? [], events: [], time: 0, stepCount: 0, stats: { clusterSolves: 0, cushionClamps: 0 } };
}

// ---- event detection within a substep (constant-velocity TOI; substep is 0.5 ms) ----
/** @param {Params} P @param {BallState} b1 @param {BallState} b2 @param {number} maxT */
function toiBallBall(P, b1, b2, maxT) {
  // with a ball in the air the distance is taken in 3D, the heights moving at their speed over the 0.5 ms substep
  // (gravity moves a ball about 1 micrometre in it): it passes over another, or meets it on a tilted line
  const air = isAirborne(b1) || isAirborne(b2), dz = air ? b2.z - b1.z : 0, wz = air ? b2.vz - b1.vz : 0;
  const dx = b2.x-b1.x, dy = b2.y-b1.y, wx = b2.vx-b1.vx, wy = b2.vy-b1.vy;
  const bq = dx*wx + dy*wy + dz*wz, c = dx*dx + dy*dy + dz*dz - 4*P.R*P.R;
  if (bq > -V_TOUCH*2*P.R) return Infinity;   // not closing, or too slowly to be a hit (issue #58): bq is |d| times the separating speed
  const a = wx*wx + wy*wy + wz*wz;
  if (c <= 0) return 0;
  const disc = bq*bq - a*c; if (disc < 0) return Infinity;
  const t = (-bq - Math.sqrt(disc))/a;
  return t >= 0 && t <= maxT ? t : Infinity;
}
/** @param {Params} P @param {BallState} b @param {Segment} s @param {number} maxT */
function toiSeg(P, b, s, maxT) {
  const vn = b.vx*s.nx + b.vy*s.ny; if (vn > -V_TOUCH) return Infinity;   // not closing, or too slowly to be a hit
  const d0 = (b.x-s.ax)*s.nx + (b.y-s.ay)*s.ny;
  if (d0 < -P.R) return Infinity;                               // behind the segment
  const t = Math.max(0, (P.R - d0)/vn);
  if (t > maxT) return Infinity;
  if (zAt(P, b, t) >= P.cushH) return Infinity;                 // in the air above the nose at contact: it passes over
  const px = b.x + b.vx*t - s.ax, py = b.y + b.vy*t - s.ay;
  const proj = px*s.tx + py*s.ty;
  return proj >= 0 && proj <= s.len ? t : Infinity;
}
/** @param {Params} P @param {BallState} b @param {JawPoint} p @param {number} maxT */
function toiPoint(P, b, p, maxT) {
  const dx = b.x-p.x, dy = b.y-p.y, rr = P.R + p.r;
  const bq = dx*b.vx + dy*b.vy; if (bq > -V_TOUCH*Math.hypot(dx, dy)) return Infinity;
  const a = b.vx*b.vx + b.vy*b.vy, c = dx*dx + dy*dy - rr*rr;
  if (c <= 0) return b.z < P.cushH ? 0 : Infinity;
  const disc = bq*bq - a*c; if (disc < 0) return Infinity;
  const t = (-bq - Math.sqrt(disc))/a;
  return t >= 0 && t <= maxT && zAt(P, b, t) < P.cushH ? t : Infinity;
}
/** Height of a ball's centre over its rest height t seconds on, in free flight. @param {Params} P @param {BallState} b @param {number} t */
export function zAt(P, b, t) { return isAirborne(b) ? Math.max(0, b.z + b.vz*t - 0.5*P.g*t*t) : 0; }

/** Fixed substep, seconds. */
export const H = 1/2000;

/**
 * @typedef {{ k: 'bb', b: BallState, c: BallState } | { k: 'seg', b: BallState, s: Segment } | { k: 'pt', b: BallState, p: JawPoint }} Contact
 */

/** Advance the world by one substep. @param {World} world @param {number} [h] */
export function step(world, h = H) {
  const { balls, table, params: P } = world;
  let t = 0, iter = 0;
  while (t < h - 1e-12 && iter++ < 64) {
    const rem = h - t;
    let best = rem; /** @type {Contact | null} */ let ev = null;
    for (let i = 0; i < balls.length; i++) {
      const b = balls[i]; if (!b.on) continue;
      const mi = isMoving(b);
      for (let j = i+1; j < balls.length; j++) {
        const c = balls[j]; if (!c.on || (!mi && !isMoving(c))) continue;
        const tt = toiBallBall(P, b, c, best); if (tt < best || (tt === 0 && !ev)) { best = tt; ev = { k: 'bb', b, c }; }
      }
      if (!mi) continue;
      for (const s of table.segs) { const tt = toiSeg(P, b, s, best); if (tt < best || (tt === 0 && !ev)) { best = tt; ev = { k: 'seg', b, s }; } }
      for (const p of table.points) { const tt = toiPoint(P, b, p, best); if (tt < best || (tt === 0 && !ev)) { best = tt; ev = { k: 'pt', b, p }; } }
    }
    for (const b of balls) advanceBall(P, b, best);
    t += best;
    if (ev) {
      const e = /** @type {Contact} */ (ev);   // TS loses the narrowing of a let assigned in loops
      if (e.k === 'bb') { for (const [a, b] of resolveCluster(P, balls, e.b, e.c, world.stats)) world.events.push({ type: 'ball', t: world.time + t, ids: [a.id, b.id] }); }
      else if (e.k === 'seg') { const r = resolveCushion(P, e.b, e.s.nx, e.s.ny); if (r) world.stats.cushionClamps++; if (r !== null) world.events.push({ type: 'cushion', t: world.time + t, ids: [e.b.id] }); }
      else { const dx = e.b.x-e.p.x, dy = e.b.y-e.p.y, d = Math.hypot(dx, dy); const r = resolveCushion(P, e.b, dx/d, dy/d); if (r) world.stats.cushionClamps++; if (r !== null) world.events.push({ type: 'jaw', t: world.time + t, ids: [e.b.id] }); }
    }
  }
  dropPocketed(world);
  world.time += h;
  if (++world.stepCount % 200 === 0) for (const b of balls) if (b.on) b.Q = orthonormalize(b.Q);
}

/** @param {World} world */
export const anyMoving = world => world.balls.some(isMoving);

/**
 * First contact along the aim line from the cue ball: the ghost-ball position and the ball it
 * hits, or the cushion line it reaches first. The controller calls this when the shot is struck,
 * and the view calls it to draw the guide, so the call never depends on what was drawn.
 * @param {Params} P @param {readonly BallState[]} balls @param {number} phi
 * @returns {import('../contracts').AimResult}
 */
export function aimQuery(P, balls, phi) {
  const { R, L, W } = P;
  const c = balls.find(b => b.id === 0);
  if (!c || !c.on) return { hit: null, ghost: { x: c ? c.x : 0, y: c ? c.y : 0 }, objDir: null };
  const dx = Math.cos(phi), dy = Math.sin(phi);
  let best = Infinity; /** @type {BallState | null} */ let hit = null;
  for (const b of balls) {
    if (b === c || !b.on) continue;
    const ox = b.x - c.x, oy = b.y - c.y, t = ox*dx + oy*dy; if (t <= 0) continue;
    const d2 = ox*ox + oy*oy - t*t, rr = 4*R*R; if (d2 > rr) continue;
    const tt = t - Math.sqrt(rr - d2); if (tt < best) { best = tt; hit = b; }
  }
  for (const [lim, s] of [[R, -1], [L - R, 1]]) if (dx*s > 0) { const tt = (lim - c.x)/dx; if (tt > 0 && tt < best) { best = tt; hit = null; } }
  for (const lim of [R, W - R]) if (dy !== 0) { const tt = (lim - c.y)/dy; if (tt > 0 && tt < best) { best = tt; hit = null; } }
  const gx = c.x + dx*best, gy = c.y + dy*best;
  return { hit: hit ? hit.id : null, ghost: { x: gx, y: gy }, objDir: hit ? [hit.x - gx, hit.y - gy] : null };
}

/**
 * Where a ball off the playing surface ends up, the one rule both solvers use. On the slate a ball is pocketed when its
 * centre passes the slate lip (shelf distance behind the mouth chord, inside the throat). A mouth is a bounded band:
 * across, within half a mouth plus R of its axis; along, from 2R in front of the chord to 2R behind the lip. A ball in
 * that band high in the air is left alone until it comes down (it drops in, or lands on the far side and leaves the
 * band). Anywhere else, a centre more than R past a nose line can only have got there over the cushion, so the ball has
 * left the table ('off'), whatever its height. A ball on the slate 0.6 R past a nose line inside a mouth band is the
 * old fallback for a ball slipping past the throat: pocketed in the nearest pocket.
 * @param {Params} P @param {import('../contracts').Table} table @param {BallState} b
 * @returns {{ fate: 'pot', pocket: number } | { fate: 'off' } | null}
 */
export function fateOf(P, table, b) {
  // well inside the cushion lines no mouth band reaches: past the band's deepest inward corner, plus R
  const m = bandReach(P, table);
  if (b.x > m && b.y > m && b.x < P.L - m && b.y < P.W - m) return null;
  const beyond = Math.max(-b.x, -b.y, b.x - P.L, b.y - P.W);
  /** @param {(p: import('../contracts').Pocket, s: number, lat: number) => boolean} f */
  const anyPocket = f => table.pockets.find(p => { const dx = b.x - p.mx, dy = b.y - p.my; return f(p, dx*p.ax + dy*p.ay, Math.abs(dx*p.ay - dy*p.ax)); });
  const band = anyPocket((p, s, lat) => lat < p.half + P.R && s > -2*P.R && s < p.shelf + 2*P.R);
  const nearest = () => { let best = table.pockets[0], bd = Infinity; for (const p of table.pockets) { const d = Math.hypot(b.x - p.x, b.y - p.y); if (d < bd) { bd = d; best = p; } } return best.i; };
  if (band) {
    if (b.z > P.R) return null;   // high over a mouth: it drops once it comes down
    if (anyPocket((p, s, lat) => s > p.shelf && lat < p.half + P.R) || beyond > OFF_FALLBACK*P.R) return { fate: 'pot', pocket: nearest() };
    return null;
  }
  if (beyond > P.R) return { fate: 'off' };
  return null;
}
/** @type {WeakMap<import('../contracts').Table, number>} */
const REACH = new WeakMap();
/** How far into the table, from the nearest edge line, any pocket's mouth band reaches, plus R (m). @param {Params} P @param {import('../contracts').Table} table */
function bandReach(P, table) {
  let m = REACH.get(table);
  if (m === undefined) {
    m = 0;
    // the distance to the nearest edge line is concave, so its largest value over a band can lie inside it: sample
    // the band on a 41 x 41 grid (spacing under R/8 on every preset) and add R, far more than the sampling can miss
    for (const p of table.pockets) for (let i = 0; i <= 40; i++) for (let j = 0; j <= 40; j++) {
      const s = -2*P.R + (p.shelf + 4*P.R)*i/40, w = (p.half + P.R)*(2*j/40 - 1), x = p.mx + p.ax*s + p.ay*w, y = p.my + p.ay*s - p.ax*w;
      m = Math.max(m, Math.min(x, y, P.L - x, P.W - y));
    }
    m += P.R; REACH.set(table, m);
  }
  return m;
}
/** A slate-level ball this many R past a nose line inside a mouth band has slipped past the throat: pocketed. */
const OFF_FALLBACK = 0.6;
/** Where the event solver puts a ball crossing the off line: just past R, so fateOf's strict test is not left to rounding. */
export const OFF_LINE = 1 + 1e-6;

/**
 * Pocketing and jumping off, for both solvers: each ball fateOf says has gone is taken off the table with a 'pocket'
 * or an 'off' event. @param {World} world
 */
export function dropPocketed(world) {
  const { balls, table, params: P } = world;
  for (const b of balls) {
    if (!b.on) continue;
    const f = fateOf(P, table, b); if (!f) continue;
    b.on = false; b.vx = b.vy = b.wx = b.wy = b.wz = b.z = b.vz = 0;
    if (f.fate === 'off') { b.pocket = null; world.events.push({ type: 'off', t: world.time, ids: [b.id] }); }
    else { b.pocket = f.pocket; world.events.push({ type: 'pocket', t: world.time, ids: [b.id], pocket: f.pocket }); }
  }
}
