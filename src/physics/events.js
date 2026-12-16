// The event-based solver: the same physics as world.js `step`, advanced from event to event instead of in
// fixed 0.5 ms substeps. Between events every ball moves on a closed-form path (Leckie & Greenspan): a
// parabola while sliding or rolling, a straight line in the air. So contact times are roots of
// polynomials in t: degree 4 for two balls or a ball and a jaw tip, degree 2 for a cushion line or a
// pocket lip. A motion change (slide to roll, roll to rest, landing) is an event too, since it changes
// the polynomials. Collisions are resolved by the same functions as the stepper.
//
// It runs live play, replays, shot links, the aim preview and the AI search; the stepper stays as the
// reference the tests hold it to. tools/solver-compare.js runs both and reports how far apart they end.
// Sampled playback calls advance every 2 ms; a search looks LOOK ahead and the NEXT memo keeps the event
// time it found with a snapshot of the balls, so the next call skips the search while nothing changed.

import { advanceBall, isAirborne, isMoving, orthonormalize, slateBounce, slipVel } from './ball.js';
import { V_TOUCH, resolveCluster, resolveCushion } from './collide.js';

/** How far into a rail or jaw (m) a ball may already be and still count as touching it: the stepper leaves about 1 um. */
const TOUCH_D = 1e-5;
/** While a ball touches a jaw point without closing, how often (s) the search looks again: in 1 ms a spin turning it in
 * at a few m/s^2 moves it about a micron. */
const RECHECK = 1e-3;
import { OFF_LINE, dropPocketed, step, zAt } from './world.js';

/** @typedef {import('../contracts').Params} Params */
/** @typedef {import('../contracts').World} World */
/** @typedef {import('../contracts').BallState} BallState */

/** Rotation and integration pieces are cut at this length, s: the orientation update is first-order in time. */
const PIECE = 1/2000;
/** More contacts than this inside one PIECE is a chatter (two balls closing on each other ever faster, as an inelastic
 *  pair does): the rest of that piece is handed to the stepper, which caps it the same way. */
const BURST = 64;
/** How far past the end of a call the next-event search looks, s. */
const LOOK = 0.2;
/** The next event a search found past the end of a call, with the state it was found from. @type {WeakMap<World, { at: number, time: number, params: Params, table: World['table'], snap: Float64Array }>} */
const NEXT = new WeakMap();
const SNAP = 11;
/** Test hook: drop the next-event memo, so the next `advance` searches from scratch. @param {World} world */
export function forget(world) { NEXT.delete(world); }
/** Every number the search reads from a ball, written into `into` when it fits. @param {readonly BallState[]} balls @param {Float64Array} [into] */
function snapOf(balls, into = undefined) {
  const s = into && into.length === balls.length*SNAP ? into : new Float64Array(balls.length*SNAP);
  balls.forEach((b, i) => { const o = i*SNAP; s[o] = b.x; s[o+1] = b.y; s[o+2] = b.z; s[o+3] = b.vx; s[o+4] = b.vy; s[o+5] = b.vz; s[o+6] = b.wx; s[o+7] = b.wy; s[o+8] = b.wz; s[o+9] = b.on ? 1 : 0; s[o+10] = b.id; });
  return s;
}
/** @param {Float64Array} s @param {readonly BallState[]} balls */
function sameSnap(s, balls) {
  if (s.length !== balls.length*SNAP) return false;
  for (let i = 0; i < balls.length; i++) {
    const b = balls[i], o = i*SNAP;
    if (s[o] !== b.x || s[o+1] !== b.y || s[o+2] !== b.z || s[o+3] !== b.vx || s[o+4] !== b.vy || s[o+5] !== b.vz || s[o+6] !== b.wx || s[o+7] !== b.wy || s[o+8] !== b.wz || s[o+9] !== (b.on ? 1 : 0) || s[o+10] !== b.id) return false;
  }
  return true;
}
/** Root precision, s. */
const T_EPS = 1e-12;

/** p(t) for coefficients [c0, c1, ...]. @param {readonly number[]} c @param {number} t */
const poly = (c, t) => { let v = 0; for (let i = c.length - 1; i >= 0; i--) v = v*t + c[i]; return v; };
/** @param {readonly number[]} c */
const deriv = c => c.slice(1).map((v, i) => v*(i + 1));
/** Drop leading zero coefficients. @param {number[]} c */
const trim = c => { let n = c.length; while (n > 1 && c[n - 1] === 0) n--; return c.slice(0, n); };

/**
 * Every real root of the polynomial c in [lo, hi], sorted: split at the roots of the derivative into
 * monotone pieces, then bisect each piece that changes sign. Exact enough for degree <= 4 at these scales.
 * @param {number[]} c @param {number} lo @param {number} hi @returns {number[]}
 */
export function rootsIn(c, lo, hi) {
  c = trim(c);
  if (c.length <= 1) return [];
  if (c.length === 2) { const t = -c[0]/c[1]; return t >= lo && t <= hi ? [t] : []; }
  const cuts = [lo, ...rootsIn(deriv(c), lo, hi), hi], out = [];
  // a turning point is found by bisection, so a double root there is only near zero: accept it within rounding
  const tol = 1e-12*c.reduce((s, x) => s + Math.abs(x), 0);
  for (let i = 0; i + 1 < cuts.length; i++) {
    let a = cuts[i], b = cuts[i + 1], fa = poly(c, a), fb = poly(c, b);
    if (fa === 0 || (i > 0 && Math.abs(fa) <= tol)) { if (!out.length || a - out[out.length - 1] > T_EPS) out.push(a); continue; }
    if (fa*fb > 0) continue;
    const last = i + 2 === cuts.length;
    if (fb === 0 || (!last && Math.abs(fb) <= tol)) { if (last && (!out.length || b - out[out.length - 1] > T_EPS)) out.push(b); continue; }   // else the next piece starts on it
    for (let k = 0; k < 200 && b - a > T_EPS; k++) { const m = (a + b)/2, fm = poly(c, m); if (fa*fm <= 0) { b = m; fb = fm; } else { a = m; fa = fm; } }
    if (!out.length || b - out[out.length - 1] > T_EPS) out.push(b);
  }
  return out;
}

/**
 * A ball's motion until its next change: position p + v t + a t^2/2 in the plane, valid for t <= until.
 * @param {Params} P @param {BallState} b @returns {{ ax: number, ay: number, until: number }}
 */
function phase(P, b) {
  if (!b.on || !isMoving(b)) return { ax: 0, ay: 0, until: Infinity };
  if (isAirborne(b)) return { ax: 0, ay: 0, until: (b.vz + Math.sqrt(b.vz*b.vz + 2*P.g*b.z))/P.g };
  const [ux, uy] = slipVel(P, b), u = Math.hypot(ux, uy);
  if (u > 1e-7) return { ax: -P.muS*P.g*ux/u, ay: -P.muS*P.g*uy/u, until: u/(3.5*P.muS*P.g) };
  const s = Math.hypot(b.vx, b.vy);
  if (s > 0) return { ax: -P.muR*P.g*b.vx/s, ay: -P.muR*P.g*b.vy/s, until: s/(P.muR*P.g) };
  return { ax: 0, ay: 0, until: Math.abs(b.wz)/P.spinDecel };   // spinning in place: only the stop changes anything
}

/** First time in [0, T] that the polynomial goes from above zero to at or below it, or Infinity.
 *  At t = 0 an overlap counts only when it is closing. Jaw points use it; a ball pair uses firstHit.
 * @param {number[]} c @param {number} T */
function firstDown(c, T) {
  const f0 = poly(c, 0), d0 = c[1] ?? 0;
  if (f0 <= 0 && d0 < 0) return 0;
  for (const t of rootsIn(c, 0, T)) { if (t === 0 && f0 <= 0) continue; const d = poly(deriv(c), t); if (d < 0 || (d === 0 && poly(c, Math.min(T, t + 1e-9)) < 0)) return t; }
  return Infinity;
}

/** First time in [0, T] that two balls whose squared distance minus (2R)^2 is the polynomial c meet closing faster than
 *  V_TOUCH, or Infinity. A slower touch is not a hit (issue #58), as on a rail (#44): rounding leaves touching pairs closing at
 *  1e-14 m/s, and resolveBallBall, reading the speed the other way, does nothing, so the same contact was found at the same
 *  instant until the burst handoff. A pair that touches slower and keeps closing is hit when it closes at 2 V_TOUCH, a hair in.
 * @param {number[]} c @param {number} T @param {number} R */
function firstHit(c, T, R) {
  const dc = deriv(c), lim = -4*R*V_TOUCH;   // d/dt of |d|^2 is 2|d| times the separating speed, and |d| = 2R at contact
  /** @type {number[]} */ const at = [];
  if (poly(c, 0) <= 0) at.push(0);
  for (const t of rootsIn(c, 0, T)) at.push(t);
  if (!at.length) return Infinity;   // apart throughout: no time at which they touch
  for (const t of rootsIn([dc[0] - 2*lim, ...dc.slice(1)], 0, T)) if (poly(deriv(dc), t) < 0) at.push(t);
  at.sort((x, y) => x - y);
  for (const t of at) if (poly(c, t) <= 1e-12*R*R && poly(dc, t) < lim) return t;
  return Infinity;
}

/** Squared distance minus rr^2 between two quadratic paths, as a polynomial in t.
 *  @param {number} dx @param {number} dy @param {number} wx @param {number} wy @param {number} Ax @param {number} Ay @param {number} rr */
const pairPoly = (dx, dy, wx, wy, Ax, Ay, rr) => [dx*dx + dy*dy - rr*rr, 2*(dx*wx + dy*wy), wx*wx + wy*wy + dx*Ax + dy*Ay, wx*Ax + wy*Ay, 0.25*(Ax*Ax + Ay*Ay)];

/**
 * Advance the world by h seconds, from event to event. Same contract as world.js `step`.
 * Stops early, and moves the clock only that far, once `opts.stop` holds (it is asked before each event).
 * Returns the seconds advanced.
 * @param {World} world @param {number} h @param {{ stop?: (w: World) => boolean }} [opts]
 * @returns {number}
 */
export function advance(world, h, opts = {}) {
  const { balls, table, params: P } = world;
  let t = 0, burstAt = 0, burst = 0;
  /** Step the stepper to the end of the current piece. */
  const stepPiece = () => {
    const dt = Math.min(PIECE - (t - burstAt), h - t), saved = world.time;
    world.time = saved + t; step(world, dt); world.time = saved; world.stepCount--;
    t += dt; burstAt = t; burst = 0;
  };
  dropPocketed(world);
  const memo = NEXT.get(world);
  /** absolute time of the next event, when a search has already found it and nothing has touched the balls since */
  let known = memo && memo.time === world.time && memo.params === world.params && memo.table === world.table && sameSnap(memo.snap, world.balls) ? memo.at : null;
  while (t < h - 1e-12) {
    if (opts.stop?.(world)) { h = t; known = null; break; }
    if (burst > BURST) { stepPiece(); continue; }
    // a landing that rounding left a hair above the slate (z ~ 1e-15, falling) happens now: without this its phase
    // ends in under 1e-12 s, is skipped, and the next search reads the height from a fall that has already ended
    for (const b of balls) if (b.on && isAirborne(b) && b.vz <= 0 && b.z < 1e-9) slateBounce(P, b, -b.vz);
    // the search looks LOOK past the end of the call; when the next event lies beyond it, the next calls skip the
    // search until then (sampled playback calls this every 2 ms, and a search costs more than the move)
    const rem = h - t, skip = known !== null && world.time + t + rem <= known - 1e-12;
    let best = skip ? rem : Math.max(rem, LOOK); /** @type {null | (() => void)} */ let fire = null;
    search: { if (skip) break search;
    const ph = balls.map(b => phase(P, b));
    for (const q of ph) if (q.until > 1e-12 && q.until < best) { best = q.until; fire = null; }
    for (let i = 0; i < balls.length; i++) {
      const b = balls[i], pb = ph[i]; if (!b.on) continue;
      const mi = isMoving(b);
      for (let j = i + 1; j < balls.length; j++) {
        const c = balls[j]; if (!c.on || (!mi && !isMoving(c))) continue;
        const pc = ph[j], dx = c.x - b.x, dy = c.y - b.y, wx = c.vx - b.vx, wy = c.vy - b.vy, Ax = pc.ax - pb.ax, Ay = pc.ay - pb.ay;
        const reach = Math.hypot(wx, wy)*best + 0.5*Math.hypot(Ax, Ay)*best*best;
        if (Math.hypot(dx, dy) - 2*P.R > reach + 1e-9) continue;
        const pp = pairPoly(dx, dy, wx, wy, Ax, Ay, 2*P.R);
        // with a ball in the air the distance is 3D (issue #16): the height difference is a quadratic in t until the next
        // landing (a phase end, so an event), and its square adds to the planar quartic. The balls pass over each other,
        // or meet on a tilted line of centres
        if (isAirborne(b) || isAirborne(c)) {
          const zc = (/** @type {BallState} */ x) => isAirborne(x) ? [x.z, x.vz, -0.5*P.g] : [0, 0, 0], u = zc(c), v = zc(b), dz = [u[0] - v[0], u[1] - v[1], u[2] - v[2]];
          pp[0] += dz[0]*dz[0]; pp[1] += 2*dz[0]*dz[1]; pp[2] += dz[1]*dz[1] + 2*dz[0]*dz[2]; pp[3] += 2*dz[1]*dz[2]; pp[4] += dz[2]*dz[2];
        }
        const tt = firstHit(pp, best, P.R);
        if (tt < best || (tt === 0 && !fire)) { best = tt; const bb = b, cc = c; fire = () => { for (const [a, d] of resolveCluster(P, balls, bb, cc, world.stats)) world.events.push({ type: 'ball', t: world.time + t, ids: [a.id, d.id] }); }; }
      }
      if (!mi) continue;
      for (const s of table.segs) {
        const d0 = (b.x - s.ax)*s.nx + (b.y - s.ay)*s.ny; if (d0 < -P.R) continue;
        const vn = b.vx*s.nx + b.vy*s.ny, an = pb.ax*s.nx + pb.ay*s.ny;
        for (const tt of rootsIn([d0 - P.R, vn, 0.5*an], 0, best)) {
          if (vn + an*tt > -V_TOUCH) continue;   // not closing, or too slowly to be a hit
          if (zAt(P, b, tt) >= P.cushH) break;   // in the air above the nose: it passes over
          const px = b.x + b.vx*tt + 0.5*pb.ax*tt*tt - s.ax, py = b.y + b.vy*tt + 0.5*pb.ay*tt*tt - s.ay, proj = px*s.tx + py*s.ty;
          if (proj >= 0 && proj <= s.len && (tt < best || (tt === 0 && !fire))) { best = tt; const bb = b, ss = s; fire = () => { const r = resolveCushion(P, bb, ss.nx, ss.ny); if (r) world.stats.cushionClamps++; if (r !== null) world.events.push({ type: 'cushion', t: world.time + t, ids: [bb.id] }); }; }
          break;
        }
        // touching (or a hair into it, as the stepper leaves it), not closing faster than the floor, and turned into the rail by
        // its spin or slide before it gets clear of it (a ball that does get clear comes back as a root above): the contact
        // is when it starts to close (the stepper finds it a substep in)
        if (d0 <= P.R + 1e-9 && d0 >= P.R - TOUCH_D && vn >= -V_TOUCH && an < 0 && b.z < P.cushH && (vn <= 0 || d0 + vn*vn/(-2*an) <= P.R + 1e-9)) {
          const tt = (-2*V_TOUCH - vn)/an, px = b.x + b.vx*tt + 0.5*pb.ax*tt*tt - s.ax, py = b.y + b.vy*tt + 0.5*pb.ay*tt*tt - s.ay, proj = px*s.tx + py*s.ty;
          if (tt < best && proj >= 0 && proj <= s.len) { best = tt; const bb = b, ss = s; fire = () => { const r = resolveCushion(P, bb, ss.nx, ss.ny); if (r) world.stats.cushionClamps++; if (r !== null) world.events.push({ type: 'cushion', t: world.time + t, ids: [bb.id] }); }; }
        }
        if (d0 <= P.R && d0 >= -P.R && vn < -V_TOUCH && b.z < P.cushH) {   // already touching and closing: the stepper's t = 0 contact
          const proj = (b.x - s.ax)*s.tx + (b.y - s.ay)*s.ty;
          if (proj >= 0 && proj <= s.len && !fire) { best = 0; const bb = b, ss = s; fire = () => { const r = resolveCushion(P, bb, ss.nx, ss.ny); if (r) world.stats.cushionClamps++; if (r !== null) world.events.push({ type: 'cushion', t: world.time + t, ids: [bb.id] }); }; }
        }
      }
      for (const p of table.points) {
        const dx = b.x - p.x, dy = b.y - p.y, rr = P.R + p.r;
        if (Math.hypot(dx, dy) - rr > Math.hypot(b.vx, b.vy)*best + 0.5*Math.hypot(pb.ax, pb.ay)*best*best + 1e-9) continue;
        let tt = firstDown(pairPoly(dx, dy, b.vx, b.vy, pb.ax, pb.ay, rr), best);
        if (tt < Infinity && zAt(P, b, tt) >= P.cushH) tt = Infinity;
        if (tt < Infinity) { const tx = dx + b.vx*tt + 0.5*pb.ax*tt*tt, ty = dy + b.vy*tt + 0.5*pb.ay*tt*tt; if (tx*(b.vx + pb.ax*tt) + ty*(b.vy + pb.ay*tt) > -V_TOUCH*Math.hypot(tx, ty)) tt = Infinity; }
        if (tt < Infinity && (tt < best || (tt === 0 && !fire))) { best = tt; const bb = b, pp = p; fire = () => { const ex = bb.x - pp.x, ey = bb.y - pp.y, d = Math.hypot(ex, ey); const r = resolveCushion(P, bb, ex/d, ey/d); if (r) world.stats.cushionClamps++; if (r !== null) world.events.push({ type: 'jaw', t: world.time + t, ids: [bb.id] }); }; }
        // (ar is the rate at t = 0 only, so a ball already clear of the point by then has no contact)
        // touching the jaw point, not yet closing, but turning into it (its acceleration toward the point beats the
        // curvature of its path round it): the contact is when it starts to close, as on a rail
        const dd = Math.hypot(dx, dy), vr = (dx*b.vx + dy*b.vy)/dd;
        if (tt === Infinity && dd <= rr + 1e-9 && dd >= rr - TOUCH_D && vr >= -V_TOUCH && b.z < P.cushH) {
          const vt2 = b.vx*b.vx + b.vy*b.vy - vr*vr, ar = (dx*pb.ax + dy*pb.ay)/dd + vt2/dd;
          if (ar < 0 && (vr <= 0 || dd + vr*vr/(-2*ar) <= rr + 1e-9)) { const t1 = (-2*V_TOUCH - vr)/ar, qx = dx + b.vx*t1 + 0.5*pb.ax*t1*t1, qy = dy + b.vy*t1 + 0.5*pb.ay*t1*t1; if (!(t1 < best && t1 <= RECHECK && Math.hypot(qx, qy) <= rr + 1e-9)) { if (RECHECK < best) { best = RECHECK; fire = null; } } else { best = t1; const bb = b, pp = p; fire = () => { const ex = bb.x - pp.x, ey = bb.y - pp.y, d = Math.hypot(ex, ey); const r = resolveCushion(P, bb, ex/d, ey/d); if (r) world.stats.cushionClamps++; if (r !== null) world.events.push({ type: 'jaw', t: world.time + t, ids: [bb.id] }); }; } }
          // not turning in yet, or not within RECHECK: its path round the point bends, so the rate changes; look again shortly while it stays
          // touching, or a ball whose spin later turns it in sinks into the jaw unseen (issue #46)
          else if (RECHECK < best) { best = RECHECK; fire = null; }
        }
      }
      // a ball over the nose coming down into the cushion's band (|d0| <= R, closing): the contact is at the moment its
      // height falls below the nose, the same rule the stepper applies substep by substep
      if (isAirborne(b)) {
        const down = rootsIn([b.z - P.cushH, b.vz, -0.5*P.g], 1e-12, best).find(x => b.vz - P.g*x < 0);
        if (down !== undefined) {
          const x = b.x + b.vx*down + 0.5*pb.ax*down*down, y = b.y + b.vy*down + 0.5*pb.ay*down*down, vx = b.vx + pb.ax*down, vy = b.vy + pb.ay*down;
          for (const s of table.segs) {
            const d0 = (x - s.ax)*s.nx + (y - s.ay)*s.ny, proj = (x - s.ax)*s.tx + (y - s.ay)*s.ty;
            if (Math.abs(d0) <= P.R && vx*s.nx + vy*s.ny < -V_TOUCH && proj >= 0 && proj <= s.len && down < best) { best = down; const bb = b, ss = s; fire = () => { const r = resolveCushion(P, bb, ss.nx, ss.ny); if (r) world.stats.cushionClamps++; if (r !== null) world.events.push({ type: 'cushion', t: world.time + t, ids: [bb.id] }); }; }
          }
          for (const p of table.points) {
            const ex = x - p.x, ey = y - p.y;
            if (Math.hypot(ex, ey) <= P.R + p.r && ex*vx + ey*vy < -V_TOUCH*Math.hypot(ex, ey) && down < best) { best = down; const bb = b, pp = p; fire = () => { const fx = bb.x - pp.x, fy = bb.y - pp.y, d = Math.hypot(fx, fy); const r = resolveCushion(P, bb, fx/d, fy/d); if (r) world.stats.cushionClamps++; if (r !== null) world.events.push({ type: 'jaw', t: world.time + t, ids: [bb.id] }); }; }
          }
        }
      }
      // a full radius past a nose line: dropPocketed (fateOf) decides whether it has left the table
      for (const [pos, v, a, lim] of /** @type {[number, number, number, number][]} */ ([[b.x, b.vx, pb.ax, -OFF_LINE*P.R], [b.x, b.vx, pb.ax, P.L + OFF_LINE*P.R], [b.y, b.vy, pb.ay, -OFF_LINE*P.R], [b.y, b.vy, pb.ay, P.W + OFF_LINE*P.R]])) {
        const tt = rootsIn([pos - lim, v, 0.5*a], 1e-12, best)[0];
        if (tt !== undefined && tt < best) { best = tt; fire = () => {}; }
      }
      if (isAirborne(b)) for (const p of table.pockets) {   // leaving a mouth band in the air, out the back or the sides: fateOf decides
        const sx = b.x - p.mx, sy = b.y - p.my, s0 = sx*p.ax + sy*p.ay, l0 = sx*p.ay - sy*p.ax, vs = b.vx*p.ax + b.vy*p.ay, vl = b.vx*p.ay - b.vy*p.ax;
        for (const [x0, v, lim] of /** @type {[number, number, number][]} */ ([[s0, vs, (p.shelf + 2*P.R)*OFF_LINE], [l0, vl, (p.half + P.R)*OFF_LINE], [l0, vl, -(p.half + P.R)*OFF_LINE]])) {
          const tt = v !== 0 ? (lim - x0)/v : -1;
          if (tt > 1e-12 && tt < best) { best = tt; fire = () => {}; }
        }
      }
      for (const p of table.pockets) {   // the centre crossing a slate lip
        const sx = b.x - p.mx, sy = b.y - p.my, s0 = sx*p.ax + sy*p.ay, vs = b.vx*p.ax + b.vy*p.ay, as = pb.ax*p.ax + pb.ay*p.ay;
        for (const tt of rootsIn([s0 - p.shelf, vs, 0.5*as], 1e-12, best)) {
          if (vs + as*tt <= 0) continue;
          if (tt < best) { best = tt; fire = () => {}; }   // dropPocketed after the move takes it
          break;
        }
      }
    }
    }
    if (!skip) known = null;
    if (best > rem) { known = world.time + t + best; best = rem; fire = null; }
    for (const b of balls) if (b.on && isMoving(b)) for (let r = best; r > 0; r -= PIECE) advanceBall(P, b, Math.min(PIECE, r));
    t += best;
    if (t - burstAt >= PIECE) { burstAt = t; burst = 0; }
    burst++;
    if (fire) fire();
    const saved = world.time; world.time = saved + t; dropPocketed(world); world.time = saved;
  }
  world.time += h;
  world.stepCount += Math.round(h/PIECE);
  for (const b of balls) if (b.on && isMoving(b)) b.Q = orthonormalize(b.Q);   // a resting ball has not turned
  if (known !== null && known > world.time) NEXT.set(world, { at: known, time: world.time, params: world.params, table: world.table, snap: snapOf(balls, memo?.snap) }); else NEXT.delete(world);
  return h;
}

/** Run until every ball is at rest, or `maxT` seconds. Returns the seconds of play. @param {World} world @param {number} maxT */
export const toRest = (world, maxT) => advance(world, maxT, { stop: w => !w.balls.some(b => b.on && isMoving(b)) });

/** Height of a ball's bottom t seconds on, in its current flight. @param {Params} P @param {BallState} b @param {number} t */

