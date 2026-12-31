// Shot geometry for the computer player: ghost-ball pots, one-rail banks, two-ball combinations,
// one- and two-rail kicks, clear
// paths and a make-probability estimate. Cheap (no simulation): it proposes candidates and scores
// the leave after a simulated shot. Whether a shot really works is decided by the physics.

/** @typedef {import('../../contracts').Params} Params */
/** @typedef {import('../../contracts').Table} Table */
/** @typedef {import('../../contracts').BallState} BallState */
/** @typedef {import('../../contracts').Pocket} Pocket */

/**
 * One way to pot one ball: aim the cue ball at `ghost` (angle `phi`) so ball `obj` leaves along
 * `dir`, and ball `pot` travels into pocket `pocket`. `obj` and `pot` are the same ball except in
 * a combination, where `obj` is driven into `pot`. `e` is how far the struck object ball and
 * anything it drives travel in all.
 * @typedef {{ obj: number, pot: number, pocket: number, kind: 'direct' | 'bank' | 'combo', ghost: [number, number], phi: number,
 *   cut: number, d: number, e: number, p: number, dir: [number, number] }} PotLine
 */

/** Shortest distance from point (px,py) to segment a-b. */
function segDist(/** @type {number} */ px, /** @type {number} */ py, /** @type {number} */ ax, /** @type {number} */ ay, /** @type {number} */ bx, /** @type {number} */ by) {
  const dx = bx - ax, dy = by - ay, l2 = dx*dx + dy*dy;
  const t = l2 ? Math.max(0, Math.min(1, ((px - ax)*dx + (py - ay)*dy)/l2)) : 0;
  return Math.hypot(px - ax - t*dx, py - ay - t*dy);
}

/**
 * No ball other than `skip` lies within 2R (less a hair) of the path a-b of a ball's centre.
 * @param {readonly BallState[]} balls @param {number} R @param {number[]} skip
 */
export function clear(balls, R, /** @type {number} */ ax, /** @type {number} */ ay, /** @type {number} */ bx, /** @type {number} */ by, skip) {
  for (const b of balls) if (b.on && !skip.includes(b.id) && segDist(b.x, b.y, ax, ay, bx, by) < 2*R - 1e-4) return false;
  return true;
}

/** Where a ball aims to enter a pocket: the mouth centre, a little inside. @param {Pocket} p @param {number} R */
export const target = (p, R) => /** @type {[number, number]} */ ([p.mx + p.ax*R*0.4, p.my + p.ay*R*0.4]);
/** Whether a ball sits in pocket `p`'s jaws, so near or past `target` that a line to it says nothing about the pocket. @param {Pocket} p @param {number} R @param {{ x: number, y: number }} o */
export const hanging = (p, R, o) => { const [tx, ty] = target(p, R); return Math.hypot(p.x - o.x, p.y - o.y) < p.r + p.shelf + 2*R && (tx - o.x)*p.ax + (ty - o.y)*p.ay < R; };
/** Where ball `o` is to be sent to drop in pocket `p`: `target`, or the hole itself for a ball already hanging in the jaws. @param {Pocket} p @param {number} R @param {{ x: number, y: number }} o @returns {[number, number]} */
export const aimPoint = (p, R, o) => hanging(p, R, o) ? [p.x, p.y] : target(p, R);

/**
 * Chance of making a shot, from its geometry alone. Longer cue and object-ball travel and a
 * thinner cut all need more precision. Calibrated so a 1 m straight-in over 1 m is about 0.85.
 * @param {number} cut radians @param {number} d cue to ghost @param {number} e object ball to pocket @param {'direct'|'bank'} kind
 */
export function makeChance(cut, d, e, kind) {
  const c = Math.cos(cut); if (c < 0.17) return 0;
  const D = (d + 0.2)*(e + 0.2)/Math.max(c, 0.2);
  return Math.exp(-0.115*D)*(kind === 'bank' ? 0.55 : 1);
}

/** How far (fractions of R) the spot behind a ball may lie inside a cushion and the pot still be played along the cushion. */
const RAIL_GIVE = 0.2;
/**
 * The way to send a ball at rest on a cushion. A pocket's aim point lies off the cushion's line, so the spot straight
 * behind such a ball is a little inside the cushion, where no cue ball can be. The cue ball goes as near that spot as the
 * cushion lets it, and the ball leaves along the line between them, by the cushion into the pocket. A spot further in
 * than `RAIL_GIVE` is left as it is: that pot is not there. @param {Params} P @param {{ x: number, y: number }} o @param {number} ux @param {number} uy @returns {[number, number]}
 */
export function alongRail(P, o, ux, uy) {
  const { R, L, W } = P, hold = (/** @type {number} */ v, /** @type {number} */ hi) => Math.min(hi - R, Math.max(R, v));
  const gx = o.x - 2*R*ux, gy = o.y - 2*R*uy, hx = hold(gx, L), hy = hold(gy, W);
  if ((hx === gx && hy === gy) || Math.hypot(hx - gx, hy - gy) > RAIL_GIVE*R) return [ux, uy];
  // held to the cushion on one axis, a ball's width away: the other axis follows
  if (hx === gx) { const y = (o.y - hy)/(2*R); return [Math.sign(ux)*Math.sqrt(1 - y*y), y]; }
  const x = (o.x - hx)/(2*R); return [x, Math.sign(uy)*Math.sqrt(1 - x*x)];
}

/**
 * Every direct pot and one-rail bank of ball `obj` from the cue ball at (cx, cy).
 * @param {Params} P @param {Table} table @param {readonly BallState[]} balls @param {number} cx @param {number} cy @param {BallState} obj
 * @param {{ pockets?: number[], banks?: boolean, directs?: boolean }} [opt]
 * @returns {PotLine[]}
 */
export function potLines(P, table, balls, cx, cy, obj, opt = {}) {
  const { R, L, W } = P, out = /** @type {PotLine[]} */ ([]);
  const skip = [0, obj.id];
  for (const pk of table.pockets) {
    if (opt.pockets && !opt.pockets.includes(pk.i)) continue;
    const [tx, ty] = aimPoint(pk, R, obj);
    /** @type {[number, number, number, number, 'direct'|'bank'][]} aim point for the object ball, its path's bounce, kind */
    const routes = [];
    if (opt.directs !== false) routes.push([tx, ty, tx, ty, 'direct']);
    if (opt.banks) for (const [axis, line] of /** @type {[0|1, number][]} */ ([[0, R], [0, L - R], [1, R], [1, W - R]])) {
      const mx = axis === 0 ? 2*line - tx : tx, my = axis === 1 ? 2*line - ty : ty;   // pocket mirrored in the rail line
      // bounce point where the line obj -> mirror crosses the rail line
      const s = axis === 0 ? (line - obj.x)/(mx - obj.x) : (line - obj.y)/(my - obj.y);
      if (!(s > 0 && s < 1)) continue;
      const bx = obj.x + s*(mx - obj.x), by = obj.y + s*(my - obj.y);
      // keep the bounce on cushion, away from the pocket mouths
      if (table.pockets.some(q => Math.hypot(q.x - bx, q.y - by) < 0.16)) continue;
      if (bx < R || bx > L - R || by < R || by > W - R) continue;
      routes.push([mx, my, bx, by, 'bank']);
    }
    for (const [ax, ay, bx, by, kind] of routes) {
      const ux0 = ax - obj.x, uy0 = ay - obj.y, ul = Math.hypot(ux0, uy0); if (ul < 1e-6) continue;
      const [ux, uy] = kind === 'direct' ? alongRail(P, obj, ux0/ul, uy0/ul) : [ux0/ul, uy0/ul];
      const gx = obj.x - 2*R*ux, gy = obj.y - 2*R*uy;
      if (gx < R - 1e-9 || gx > L - R + 1e-9 || gy < R - 1e-9 || gy > W - R + 1e-9) continue;
      const vx = gx - cx, vy = gy - cy, d = Math.hypot(vx, vy); if (d < 1e-6) continue;
      const cut = Math.acos(Math.max(-1, Math.min(1, (vx*ux + vy*uy)/d)));
      if (cut > 1.35) continue;
      if (!clear(balls, R, cx, cy, gx, gy, skip)) continue;
      let e;
      if (kind === 'direct') { if (!clear(balls, R, obj.x, obj.y, tx, ty, skip)) continue; e = Math.hypot(tx - obj.x, ty - obj.y); }
      else {
        if (!clear(balls, R, obj.x, obj.y, bx, by, skip) || !clear(balls, R, bx, by, tx, ty, skip)) continue;
        e = Math.hypot(bx - obj.x, by - obj.y) + Math.hypot(tx - bx, ty - by);
      }
      const p = makeChance(cut, d, e, kind);
      if (p > 0.01) out.push({ obj: obj.id, pot: obj.id, pocket: pk.i, kind, ghost: [gx, gy], phi: Math.atan2(vy, vx), cut, d, e, p, dir: [ux, uy] });
    }
  }
  return out;
}

/**
 * Two-ball combinations: the cue ball drives ball `a` into ball `b`, which goes into a pocket.
 * Both cuts are kept moderate; the chance is the product of the two shots' chances, so long or
 * thin combinations drop out.
 * @param {Params} P @param {Table} table @param {readonly BallState[]} balls @param {number} cx @param {number} cy
 * @param {BallState} a the ball the cue ball hits @param {BallState} b the ball to pot @param {{ pockets?: number[] }} [opt]
 * @returns {PotLine[]}
 */
export function comboLines(P, table, balls, cx, cy, a, b, opt = {}) {
  const { R, L, W } = P, out = /** @type {PotLine[]} */ ([]), skip = [0, a.id, b.id];
  const inside = (/** @type {number} */ x, /** @type {number} */ y) => x > R && x < L - R && y > R && y < W - R;
  for (const pk of table.pockets) {
    if (opt.pockets && !opt.pockets.includes(pk.i)) continue;
    const [tx, ty] = aimPoint(pk, R, b), e2 = Math.hypot(tx - b.x, ty - b.y); if (e2 < 1e-6) continue;
    const ubx = (tx - b.x)/e2, uby = (ty - b.y)/e2, gbx = b.x - 2*R*ubx, gby = b.y - 2*R*uby;   // where `a` must be when it hits `b`
    if (!inside(gbx, gby) || !clear(balls, R, b.x, b.y, tx, ty, skip)) continue;
    const vax = gbx - a.x, vay = gby - a.y, e1 = Math.hypot(vax, vay); if (e1 < 1e-6) continue;
    const uax = vax/e1, uay = vay/e1, cut2 = Math.acos(Math.max(-1, Math.min(1, uax*ubx + uay*uby)));
    if (cut2 > 0.9 || !clear(balls, R, a.x, a.y, gbx, gby, skip)) continue;
    const gx = a.x - 2*R*uax, gy = a.y - 2*R*uay; if (!inside(gx, gy)) continue;
    const vx = gx - cx, vy = gy - cy, d = Math.hypot(vx, vy); if (d < 1e-6) continue;
    const cut = Math.acos(Math.max(-1, Math.min(1, (vx*uax + vy*uay)/d)));
    if (cut > 1.2 || !clear(balls, R, cx, cy, gx, gy, [0, a.id])) continue;
    const p = makeChance(cut, d, e1, 'direct')*makeChance(cut2, e1, e2, 'direct');
    if (p > 0.01) out.push({ obj: a.id, pot: b.id, pocket: pk.i, kind: 'combo', ghost: [gx, gy], phi: Math.atan2(vy, vx), cut, d, e: e1 + e2, p, dir: [uax, uay] });
  }
  return out;
}

/** The four cushion lines a ball centre bounces off: [axis, coordinate]. @param {Params} P @returns {[0|1, number][]} */
const railLines = P => [[0, P.R], [0, P.L - P.R], [1, P.R], [1, P.W - P.R]];
/** Point (x, y) mirrored in a rail line. */
const mirror = (/** @type {[0|1, number]} */ [axis, line], /** @type {number} */ x, /** @type {number} */ y) => /** @type {[number, number]} */ (axis === 0 ? [2*line - x, y] : [x, 2*line - y]);
/** Where the segment a-b crosses a rail line, or null. */
function cross(/** @type {[0|1, number]} */ [axis, line], /** @type {number} */ ax, /** @type {number} */ ay, /** @type {number} */ bx, /** @type {number} */ by) {
  const s = axis === 0 ? (line - ax)/(bx - ax) : (line - ay)/(by - ay);
  return s > 0 && s < 1 ? /** @type {[number, number]} */ ([ax + s*(bx - ax), ay + s*(by - ay)]) : null;
}

/**
 * Aim angles that reach ball `obj` (centre to centre) off one rail, or with `rails` 2 also off
 * two, by mirroring the ball in the cushion lines. Mirror kicks ignore spin and the cushion's
 * own throw, so the physics has the final say on each.
 * @param {Params} P @param {Table} table @param {readonly BallState[]} balls @param {number} cx @param {number} cy @param {BallState} obj
 * @param {1 | 2} [rails]
 * @returns {number[]}
 */
export function kickAims(P, table, balls, cx, cy, obj, rails = 1) {
  const R = P.R, out = [], skip = [0, obj.id], lines = railLines(P);
  const offPocket = (/** @type {[number, number]} */ q) => !table.pockets.some(pk => Math.hypot(pk.x - q[0], pk.y - q[1]) < 0.14);
  for (const r1 of lines) {
    const m = mirror(r1, obj.x, obj.y), b = cross(r1, cx, cy, m[0], m[1]);
    if (b && offPocket(b) && clear(balls, R, cx, cy, b[0], b[1], skip) && clear(balls, R, b[0], b[1], obj.x, obj.y, skip)) out.push(Math.atan2(m[1] - cy, m[0] - cx));
  }
  if (rails === 2) for (const r1 of lines) for (const r2 of lines) {
    if (r1 === r2) continue;
    const m2 = mirror(r2, obj.x, obj.y), m1 = mirror(r1, m2[0], m2[1]);   // off r1, then r2
    const b1 = cross(r1, cx, cy, m1[0], m1[1]); if (!b1 || !offPocket(b1)) continue;
    const b2 = cross(r2, b1[0], b1[1], m2[0], m2[1]); if (!b2 || !offPocket(b2)) continue;
    if (!clear(balls, R, cx, cy, b1[0], b1[1], skip) || !clear(balls, R, b1[0], b1[1], b2[0], b2[1], skip) || !clear(balls, R, b2[0], b2[1], obj.x, obj.y, skip)) continue;
    out.push(Math.atan2(m1[1] - cy, m1[0] - cx));
  }
  return out;
}

/** Whether the cue ball has a straight path to any part of ball `obj`. */
export function canReach(/** @type {Params} */ P, /** @type {readonly BallState[]} */ balls, /** @type {number} */ cx, /** @type {number} */ cy, /** @type {BallState} */ obj) {
  const { R } = P, dx = obj.x - cx, dy = obj.y - cy, l = Math.hypot(dx, dy), nx = -dy/l, ny = dx/l;
  for (const off of [0, 1.4*R, -1.4*R]) if (clear(balls, R, cx, cy, obj.x + nx*off - dx/l*R, obj.y + ny*off - dy/l*R, [0, obj.id])) return true;
  return false;
}

/**
 * How good a table is for a shooter at the cue ball: the best make chance on any legal ball, or a
 * high value with ball in hand (they can place it for a near-straight shot). With `next`, which
 * names the legal balls once a ball is gone, the leave also counts shape for the ball after: each of
 * the `PATTERN_LINES` likeliest pots is worth its chance times (1 - PATTERN + PATTERN*follow), where
 * `follow` is the best chance on the next legal ball from any of the places the cue ball can be sent
 * after that pot (`shapeSpots`). Of two equal pots, the one from which the cue ball can reach a shot
 * on the ball after scores higher. `ahead` is how many balls after the first are planned: 1, or 2 for the pro (`planRun`).
 * @param {Params} P @param {Table} table @param {readonly BallState[]} balls @param {number[]} legal
 * @param {{ inHand?: boolean, pockets?: number[], banks?: boolean, directs?: boolean, next?: (balls: readonly BallState[]) => number[], ahead?: number }} [opt]
 */
export function leave(P, table, balls, legal, opt = {}) {
  const cue = balls.find(b => b.id === 0);
  let best = 0;
  if (opt.inHand || !cue || !cue.on) {
    for (const id of legal) { const o = balls.find(b => b.id === id && b.on); if (!o) continue;
      for (const pk of table.pockets) { if (opt.pockets && !opt.pockets.includes(pk.i)) continue; const [tx, ty] = aimPoint(pk, P.R, o);
        if (opt.directs === false || !clear(balls, P.R, o.x, o.y, tx, ty, [0, o.id])) continue;
        best = Math.max(best, makeChance(0, 0.3, Math.hypot(tx - o.x, ty - o.y), 'direct')); } }
    return Math.max(best, opt.directs === false ? 0.3 : 0.15);
  }
  if (opt.next) return planRun(P, table, balls, legal, { ...opt, next: opt.next })?.value ?? 0;
  return legalLines(P, table, balls, cue, legal, opt).reduce((m, l) => Math.max(m, l.p), 0);
}

/** Every pot of a legal ball from the cue ball. */
function legalLines(/** @type {Params} */ P, /** @type {Table} */ table, /** @type {readonly BallState[]} */ balls, /** @type {BallState} */ cue, /** @type {number[]} */ legal, /** @type {Parameters<typeof potLines>[6]} */ opt) {
  return legal.flatMap(id => { const o = balls.find(b => b.id === id && b.on); return o ? potLines(P, table, balls, cue.x, cue.y, o, opt) : []; });
}

/**
 * One pot of a planned run: the line, where the cue ball is struck from, and what the pot and the rest of the run
 * after it are worth. @typedef {{ line: PotLine, from: [number, number], value: number, then: Run | null }} Run
 */
/**
 * The best run of pots from where the cue ball lies, or null with no pot on. Each pot is worth its chance times (1 - PATTERN +
 * PATTERN*v), v the value of the best pot after it from any place the cue ball can be sent (`shapeSpots`), itself
 * valued the same way, `ahead` more pots deep. A search over every spot and pot would grow 40-fold a ball, so below
 * the first ball only the likeliest `RUN_BEAM` go deeper.
 * @param {Params} P @param {Table} table @param {readonly BallState[]} balls @param {number[]} legal
 * @param {{ pockets?: number[], banks?: boolean, directs?: boolean, next: (balls: readonly BallState[]) => number[], ahead?: number }} opt
 * @returns {Run | null}
 */
export function planRun(P, table, balls, legal, opt) {
  const cue = balls.find(b => b.id === 0); if (!cue || !cue.on) return null;
  /** @type {Run | null} */ let best = null;
  const lines = legalLines(P, table, balls, cue, legal, opt).sort((a, b) => b.p - a.p).slice(0, PATTERN_LINES);   // a later line scores under the 4th's floor, p*(1 - PATTERN)
  for (const l of lines) {
    if (best && l.p <= best.value) break;   // even with perfect shape after it
    const { follow, then } = after(P, table, balls, cue.x, cue.y, l, opt, opt.ahead ?? 1), value = l.p*(1 - PATTERN + PATTERN*follow);
    if (!best || value > best.value) best = { line: l, from: [cue.x, cue.y], value, then };
  }
  return best;
}

/** What follows pot line `l` played from (cx, cy): the best next pot and its worth, 1 after the last ball. @returns {{ follow: number, then: Run | null }} */
function after(/** @type {Params} */ P, /** @type {Table} */ table, /** @type {readonly BallState[]} */ balls, /** @type {number} */ cx, /** @type {number} */ cy, /** @type {PotLine} */ l, /** @type {Parameters<typeof planRun>[4]} */ opt, /** @type {number} */ ahead) {
  const rest = balls.filter(b => b.id !== l.pot), nextIds = opt.next(rest).filter(id => rest.some(b => b.id === id && b.on));   // none left: the last ball
  if (!nextIds.length) return { follow: 1, then: null };
  /** @type {{ m: PotLine, at: [number, number], bs: BallState[] }[]} */ const seen = [];
  for (const [x, y] of shapeSpots(P, rest, cx, cy, l)) {
    const bs = rest.map(b => b.id === 0 ? { ...b, x, y } : b);
    for (const id of nextIds) {
      const o = bs.find(b => b.id === id && b.on); if (!o) continue;
      for (const m of potLines(P, table, bs, x, y, o, opt)) seen.push({ m, at: [x, y], bs });
    }
  }
  seen.sort((a, b) => b.m.p - a.m.p);
  if (ahead === 1) return seen.length ? { follow: seen[0].m.p, then: { line: seen[0].m, from: seen[0].at, value: seen[0].m.p, then: null } } : { follow: 0, then: null };
  /** @type {Run | null} */ let then = null;
  for (const { m, at, bs } of seen.slice(0, RUN_BEAM)) {
    if (then && m.p <= then.value) break;
    const a = after(P, table, bs, at[0], at[1], m, opt, ahead - 1), value = m.p*(1 - PATTERN + PATTERN*a.follow);
    if (!then || value > then.value) then = { line: m, from: at, value, then: a.then };
  }
  return { follow: then?.value ?? 0, then };
}

/**
 * One-pocket's other offence: how well the shooter at the cue ball can play a move on a ball that already lies near
 * their pocket, sending it on toward it, 0 to 1. Each ball counts its nearness to the pocket (falling off over `MOVE_NEAR` m) times
 * how easily the cue ball reaches the side of it that sends it there: the cosine of the cut and a fall-off over
 * `MOVE_REACH` m of cue-ball travel, with a clear path. Ball in hand counts as the best move on the table, uncut and
 * from close by. A pot counts in `leave`; this is what a shooter has when there is no pot, which in one-pocket is
 * most turns, and it is why a player sends the cue ball back up the table after a safety.
 * @param {Params} P @param {Table} table @param {readonly BallState[]} balls @param {number} pocket @param {boolean} inHand
 */
export function moveLeave(P, table, balls, pocket, inHand) {
  const { R, L, W } = P, cue = balls.find(b => b.id === 0), pk = table.pockets[pocket], free = inHand || !cue || !cue.on;
  let best = 0;
  for (const o of balls) {
    if (!o.on || o.id === 0) continue;
    const [tx, ty] = aimPoint(pk, R, o), e = Math.hypot(tx - o.x, ty - o.y), near = Math.exp(-e/MOVE_NEAR); if (near <= best) continue;
    if (free || e < 1e-6) { best = near; continue; }
    const cx = /** @type {BallState} */ (cue).x, cy = /** @type {BallState} */ (cue).y, ux = (tx - o.x)/e, uy = (ty - o.y)/e, gx = o.x - 2*R*ux, gy = o.y - 2*R*uy;
    if (gx < R || gx > L - R || gy < R || gy > W - R) continue;   // frozen to the cushion on the far side: no move that way
    const vx = gx - cx, vy = gy - cy, d = Math.hypot(vx, vy), c = d < 1e-6 ? 1 : (vx*ux + vy*uy)/d;
    if (c < 0.35 || !clear(balls, R, cx, cy, gx, gy, [0, o.id])) continue;
    best = Math.max(best, near*c*Math.exp(-d/MOVE_REACH));
  }
  return best;
}
/** Distances (m) over which a ball's nearness to a pocket and the cue ball's reach to it fall off by e, in `moveLeave`. */
export const MOVE_NEAR = 0.6, MOVE_REACH = 1.2;

/** Weight of the shape on the ball after in a leave, and how many pots are looked at for it. */
export const PATTERN = 0.3, PATTERN_LINES = 4;
/** Below the first ball of a planned run, how many of the likeliest pots are followed deeper. */
export const RUN_BEAM = 6;
/** How far (m) the cue ball is sent after the pot, and the turn (rad) follow or draw gives its path off the tangent line. */
const SHAPE_DIST = [0.25, 0.6, 1.0], SHAPE_TURN = [0, 0.5, -0.5];

/**
 * Where the cue ball can be sent after pot line `l`: from the ghost ball along the tangent line
 * (a stun shot, the 90° rule), turned toward the object ball's path (follow) or away from it (draw),
 * at a few distances; straight on, through the object ball's spot (follow), back (draw), or stopped.
 * Cushions are not followed: a spot past one is dropped. The physics decides the real path; this only
 * asks whether some path leads to a shot on the next ball.
 * @param {Params} P @param {readonly BallState[]} balls @param {number} cx @param {number} cy @param {PotLine} l
 * @returns {[number, number][]}
 */
export function shapeSpots(P, balls, cx, cy, l) {
  const { R, L, W } = P, [gx, gy] = l.ghost, [ux, uy] = l.dir;
  const vx = gx - cx, vy = gy - cy, vl = Math.hypot(vx, vy) || 1, ax = vx/vl, ay = vy/vl;
  let tx = ax - (ax*ux + ay*uy)*ux, ty = ay - (ax*ux + ay*uy)*uy; const tl = Math.hypot(tx, ty);
  /** @type {[number, number][]} */ const dirs = [];
  if (tl < 0.05) dirs.push([ux, uy], [-ux, -uy]);   // nearly straight in: follow through or draw back
  else { tx /= tl; ty /= tl;
    for (const a of SHAPE_TURN) { const c = Math.cos(a), s = Math.sin(a);   // a fan about the tangent line: one side is follow, the other draw
      dirs.push([tx*c - ty*s, tx*s + ty*c]); } }
  /** @type {[number, number][]} */ const out = [[gx, gy]];
  for (const [dx, dy] of dirs) for (const d of SHAPE_DIST) {
    const x = gx + dx*d, y = gy + dy*d;
    if (x > R && x < L - R && y > R && y < W - R && clear(balls, R, gx, gy, x, y, [0, l.obj, l.pot])) out.push([x, y]);
  }
  return out;
}

/**
 * Problem balls among `ids`: a ball with no clear lane to any pocket, or touching another ball with one lane at most.
 * These are the balls a run-out stalls on, so a player breaks them out while the table is still theirs.
 * @param {Params} P @param {Table} table @param {readonly BallState[]} balls @param {number[]} ids @param {{ pockets?: number[] }} [opt]
 * @returns {BallState[]}
 */
export function problemBalls(P, table, balls, ids, opt = {}) {
  const R = P.R;
  return ids.flatMap(id => {
    const o = balls.find(b => b.id === id && b.on); if (!o) return [];
    let lanes = 0;
    for (const pk of table.pockets) {
      if (opt.pockets && !opt.pockets.includes(pk.i)) continue;
      const [tx, ty] = aimPoint(pk, R, o); if (clear(balls, R, o.x, o.y, tx, ty, [0, o.id])) lanes++;
    }
    const touching = balls.some(b => b.on && b.id !== 0 && b.id !== o.id && Math.hypot(b.x - o.x, b.y - o.y) < 2.1*R);
    return lanes === 0 || (touching && lanes <= 1) ? [o] : [];
  });
}

/** Weight of the break in a break shot's value, how far (m) the cue ball can travel into the rack, and the turn (rad) follow or draw gives its path. */
export const BREAK = 0.5, BREAK_REACH = 1.8, BREAK_TURN = [0, 0.5, -0.5];

/** Whether a cue ball rolling from (x, y) along unit (dx, dy) meets a ball of the rack (any of `rack`) within `reach`. */
function hitsRack(/** @type {number} */ R, /** @type {readonly {x: number, y: number}[]} */ rack, /** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ dx, /** @type {number} */ dy, reach = BREAK_REACH) {
  return rack.some(s => { const t = (s.x - x)*dx + (s.y - y)*dy; return t > 0 && t < reach && Math.abs((s.x - x)*dy - (s.y - y)*dx) < 2*R; });
}

/** The cue ball's directions after contact on line `l` struck from (cx, cy): along the tangent and turned by follow or draw; straight in, on through. */
function afterDirs(/** @type {number} */ cx, /** @type {number} */ cy, /** @type {PotLine} */ l) {
  const [gx, gy] = l.ghost, [ux, uy] = l.dir, vl = Math.hypot(gx - cx, gy - cy) || 1, ax = (gx - cx)/vl, ay = (gy - cy)/vl;
  let tx = ax - (ax*ux + ay*uy)*ux, ty = ay - (ax*ux + ay*uy)*uy; const tl = Math.hypot(tx, ty);
  if (tl < 0.05) return [[ux, uy]];
  tx /= tl; ty /= tl;
  return BREAK_TURN.map(a => { const c = Math.cos(a), s = Math.sin(a); return /** @type {[number, number]} */ ([tx*c - ty*s, tx*s + ty*c]); });
}

/**
 * Straight pool's break shot, from the cue ball at (cx, cy) on break ball `ball`: the best direct pot of it, worth its
 * chance times (1 - BREAK + BREAK*hit), where hit says the cue ball can go on into the rack (`rack`, the ball centres)
 * after contact. A pot that leaves the rack closed is still a point, but the next shot is a safety.
 * @param {Params} P @param {Table} table @param {readonly BallState[]} balls @param {number} cx @param {number} cy
 * @param {BallState} ball @param {readonly {x: number, y: number}[]} rack
 */
export function breakShot(P, table, balls, cx, cy, ball, rack) {
  let best = 0;
  for (const l of potLines(P, table, balls, cx, cy, ball, { banks: false })) best = Math.max(best, l.p*(1 - BREAK + BREAK*(opensRack(P, cx, cy, l, rack) ? 1 : 0)));
  return best;
}

/** Whether, on pot line `l` from (cx, cy), the cue ball can go on into the rack (`rack`, ball centres) after contact. @param {Params} P @param {number} cx @param {number} cy @param {PotLine} l @param {readonly {x: number, y: number}[]} rack */
export function opensRack(P, cx, cy, l, rack) {
  return afterDirs(cx, cy, l).some(([dx, dy]) => hitsRack(P.R, rack, l.ghost[0], l.ghost[1], dx, dy));
}

/**
 * How good `ball` is as the break ball for the next rack, wherever the cue ball ends up: outside the rack, a clear lane
 * to a pocket, and a cue-ball path from that pot's ghost ball into the rack, stunned off at a half-ball cut either way
 * or turned by follow or draw. The chance of that lane's pot at a half-ball cut from 0.5 m, or 0.
 * @param {Params} P @param {Table} table @param {readonly BallState[]} balls @param {BallState} ball @param {readonly {x: number, y: number}[]} rack
 */
export function breakBall(P, table, balls, ball, rack) {
  const R = P.R; if (rack.some(s => Math.hypot(s.x - ball.x, s.y - ball.y) < 2*R)) return 0;
  rack = rack.slice(1);   // the apex stays empty after a rerack
  let best = 0;
  for (const pk of table.pockets) {
    const [tx, ty] = aimPoint(pk, R, ball), e = Math.hypot(tx - ball.x, ty - ball.y), ux = (tx - ball.x)/e, uy = (ty - ball.y)/e;
    if (!clear(balls, R, ball.x, ball.y, tx, ty, [0, ball.id])) continue;
    const gx = ball.x - 2*R*ux, gy = ball.y - 2*R*uy;
    const hit = [1, -1].some(side => BREAK_TURN.some(a => { const c = Math.cos(a), s = Math.sin(a), px = -uy*side, py = ux*side;
      return hitsRack(R, rack, gx, gy, px*c - py*s, px*s + py*c); }));
    if (hit) best = Math.max(best, makeChance(Math.PI/6, 0.5, e, 'direct'));
  }
  return best;
}

/**
 * Straight pool just after a rerack: the racked balls and the one ball left loose (the break ball), or null when the
 * table is not a fresh rack. `rack` is the rack's ball centres (`slots` in src/rules/layout.js).
 * @param {Params} P @param {readonly BallState[]} balls @param {readonly {x: number, y: number}[]} rack
 * @returns {{ racked: BallState[], loose: BallState | null } | null}
 */
export function freshRack(P, balls, rack) {
  const objs = balls.filter(b => b.on && b.id !== 0), inRack = (/** @type {BallState} */ b) => rack.some(q => Math.hypot(q.x - b.x, q.y - b.y) < 1.5*P.R);
  const racked = objs.filter(inRack), out = objs.filter(b => !inRack(b));
  return objs.length >= 14 && out.length <= 1 ? { racked, loose: out[0] ?? null } : null;
}
