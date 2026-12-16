// Collision models (ball-ball, frozen clusters, ball-cushion) and the cue strike.

import { cross, dot3, isAirborne, keOf, slateBounce } from './ball.js';

/** @typedef {import('../contracts').Params} Params */
/** @typedef {import('../contracts').BallState} BallState */
/** @typedef {import('../contracts').WorldStats} WorldStats */
/** @typedef {import('../contracts').ShotInput} ShotInput */
/** @typedef {import('../contracts').StrikeResult} StrikeResult */
/** @typedef {[number, number, number]} Vec3 */

/**
 * Ball-ball: instantaneous frictional inelastic impulse (Alciatore TP A-14 style, as in pooltool FRICTIONAL_INELASTIC).
 * With both balls on the cloth the contact is level. With one in the air (issue #16) the line of centres tilts by the
 * height difference, and the impulse along it has a vertical part: the higher ball is pushed up, the lower one down.
 * A ball pushed down into the slate takes the slate's answer (slateBounce), so a ball landing on another can lift it,
 * as a cue ball driven into the bed is lifted by a jump stroke; a ball on the cloth pushed up leaves it.
 */
/** @param {Params} P @param {BallState} b1 @param {BallState} b2 */
export function resolveBallBall(P, b1, b2) {
  const I = P.I, air = isAirborne(b1) || isAirborne(b2);
  let nx = b2.x-b1.x, ny = b2.y-b1.y, nz = air ? b2.z - b1.z : 0; const d = Math.hypot(nx, ny, nz); nx /= d; ny /= d; nz /= d;
  /** @type {Vec3} */ const n = [nx, ny, nz]; const R = P.R;
  /** @type {Vec3} */ const r1 = [R*nx, R*ny, R*nz], r2 = [-R*nx, -R*ny, -R*nz];
  const w1 = [b1.wx, b1.wy, b1.wz], w2 = [b2.wx, b2.wy, b2.wz];
  const c1 = cross(w1, r1), c2 = cross(w2, r2);
  const vz1 = air ? b1.vz : 0, vz2 = air ? b2.vz : 0;
  const rel = [b1.vx + c1[0] - b2.vx - c2[0], b1.vy + c1[1] - b2.vy - c2[1], vz1 + c1[2] - vz2 - c2[2]];
  const vn = (b1.vx-b2.vx)*nx + (b1.vy-b2.vy)*ny + (vz1-vz2)*nz;
  if (vn <= 0) return;
  const Jn = (1+P.eBall)*vn*P.m/2;
  const rn = dot3(rel, n);
  const t = [rel[0]-rn*nx, rel[1]-rn*ny, rel[2]-rn*nz];
  const ts = Math.hypot(...t);
  let Jt = 0, th = [0,0,0];
  if (ts > 1e-9) {
    const [a, b, c] = P.muBall;
    const mu = a + b*Math.exp(-c*ts);
    Jt = Math.min(mu*Jn, ts*P.m/7);  // capped so slip never reverses (sticking)
    th = t.map(v => v/ts);
  }
  const J1 = [-Jn*nx - Jt*th[0], -Jn*ny - Jt*th[1], -Jn*nz - Jt*th[2]];
  const J2 = J1.map(v => -v);
  b1.vx += J1[0]/P.m; b1.vy += J1[1]/P.m;
  b2.vx += J2[0]/P.m; b2.vy += J2[1]/P.m;
  const dw1 = cross(r1, J1), dw2 = cross(r2, J2);
  b1.wx += dw1[0]/I; b1.wy += dw1[1]/I; b1.wz += dw1[2]/I;
  b2.wx += dw2[0]/I; b2.wy += dw2[1]/I; b2.wz += dw2[2]/I;
  // vertical impulse: level contacts leave it to the slate, as before; a tilted one moves the balls up or down
  if (!air) return;
  lift(P, b1, J1[2]/P.m); lift(P, b2, J2[2]/P.m);
  // a ball cannot rest on another. The higher one is set just touching after every tilted contact, so no overlap is
  // carried into the next search. After a slow contact (closing slower than V_RIDE) with the higher ball's centre clearly
  // above the other's (line of centres steeper than SEP_NZ) it leaves at V_SEP or more along the line of centres; when it
  // sits well up on top (steeper than RIDE_NZ) and is moving sideways slower than V_OFF either way, it is also sent off
  // sideways at V_OFF, so it falls off in a few hops instead of riding. A ball crossing over the top faster than that is
  // left alone. This stands in for gravity's pull down the slope it sits on, which free flight does not feel. Only the
  // higher ball is moved, so momentum is not kept and energy can change by tens of millijoules; the thresholds are tuned
  // (tests/physics.test.js, airborne contact), not measured.
  const hi = b1.z >= b2.z ? b1 : b2, lo = hi === b1 ? b2 : b1, s = hi === b1 ? -1 : 1, gap = 2*R - d;
  if (gap > 0) { hi.x += s*nx*gap; hi.y += s*ny*gap; hi.z = hi.z + s*nz*gap; }
  if (vn >= V_RIDE || s*nz < SEP_NZ) return;
  const dx = s*nx, dy = s*ny, dz = s*nz, sep = (hi.vx - lo.vx)*dx + (hi.vy - lo.vy)*dy + (hi.vz - lo.vz)*dz;
  if (sep < V_SEP) { hi.vx += (V_SEP - sep)*dx; hi.vy += (V_SEP - sep)*dy; hi.vz += (V_SEP - sep)*dz; }
  if (s*nz < RIDE_NZ) return;
  let ox = hi.x - lo.x, oy = hi.y - lo.y, oh = Math.hypot(ox, oy);
  if (oh < 1e-9) { ox = 1; oy = 0; oh = 1; }   // dead centre: any way off will do; this one is deterministic
  const away = ((hi.vx - lo.vx)*ox + (hi.vy - lo.vy)*oy)/oh;
  if (away <= -V_OFF || away >= V_OFF) return;   // passing over or already sliding off: not riding
  hi.vx += (V_OFF - away)*ox/oh; hi.vy += (V_OFF - away)*oy/oh;
}
/** A contact with a ball in the air closing slower than this (m/s) may be a ball riding another, not a hit (tuned). */
const V_RIDE = 0.3;
/** How far up the line of centres (its z part) the higher ball must be for the separation floor (0.1) and the sideways floor (0.5, its centre a radius higher); tuned. */
const RIDE_NZ = 0.5, SEP_NZ = 0.1;
/** The least speed (m/s) a riding ball leaves the one under it with, along the line of centres and sideways (tuned). */
const V_SEP = 0.1, V_OFF = 0.2;
/** Add a vertical speed change to a ball; on the cloth, a push down is answered by the slate. @param {Params} P @param {BallState} b @param {number} dvz */
function lift(P, b, dvz) {
  if (isAirborne(b)) { b.vz += dvz; if (b.z <= 0 && b.vz < 0) slateBounce(P, b, -b.vz); return; }
  if (dvz >= P.vzSettle) b.vz = dvz; else if (dvz < 0) slateBounce(P, b, -dvz);   // a push up too slight to lift it is taken by the cloth
}

/**
 * Frozen clusters (a racked break, balls frozen together): sequential pairwise impulses get the
 * direction wrong because the order of near-simultaneous contacts decides the outcome. Instead,
 * integrate a short compliant phase: Hertz contact F = K d^1.5 with Lankarani-Nikravesh damping
 * (Gismeros Moreno et al. 2022, K ~ 3.5e8 N/m^1.5 for phenolic balls; OpenBilliards
 * gap-break-multibody.md recommends exactly this for clusters). Throw/spin transfer is then
 * applied per contact with the accumulated normal impulse, as in resolveBallBall.
 */
const CLUSTER_TOL = 0.0005, K_HERTZ = 3.5e8, DT_C = 1e-6;
/**
 * Up off the cloth by more than ALOFT (m): such a ball is solved alone, never frozen into a cluster. A ball hopping by
 * microns (a raised-cue stroke, a slate bounce settling) stays in the cluster's planar solve, so its neighbours cannot
 * move into it; its height there is under 2% of a ball's radius of tilt.
 * @param {BallState} b
 */
const aloft = b => b.z > ALOFT;
const ALOFT = 0.001;
/** @param {Params} P @param {readonly BallState[]} balls @param {BallState} b1 @param {BallState} b2 */
function clusterOf(P, balls, b1, b2) {
  const tol = 2*P.R + CLUSTER_TOL, set = [b1, b2], seen = new Set(set);
  for (let i = 0; i < set.length; i++) for (const o of balls) {
    if (!o.on || seen.has(o) || aloft(o)) continue;   // a ball in the air above a cluster is not frozen into it
    if (Math.hypot(o.x - set[i].x, o.y - set[i].y) < tol) { seen.add(o); set.push(o); }
  }
  return set;
}
/**
 * Resolve a contact between b1 and b2, as a cluster if other balls touch them.
 * @param {Params} P @param {readonly BallState[]} balls @param {BallState} b1 @param {BallState} b2 @param {WorldStats} stats
 * @returns {[BallState, BallState][]} contacting pairs, in order of first contact
 */
export function resolveCluster(P, balls, b1, b2, stats) {
  // a contact with a ball in the air is a single tilted impact, never a frozen cluster on the cloth
  const C = aloft(b1) || aloft(b2) ? [b1, b2] : clusterOf(P, balls, b1, b2);
  if (C.length === 2) { resolveBallBall(P, b1, b2); return [[b1, b2]]; }
  stats.clusterSolves++;
  const n = C.length, R2 = 2*P.R, m = P.m, lnc = 3*(1 - P.eBall*P.eBall)/4;
  const J = new Float64Array(n*n), v0 = new Float64Array(n*n), first = new Float64Array(n*n).fill(Infinity);
  let quiet = 0, k = 0, touched = false;
  for (; k < 20000; k++) {
    let any = false;
    for (let i = 0; i < n; i++) for (let j = i+1; j < n; j++) {
      const a = C[i], b = C[j]; let dx = b.x - a.x, dy = b.y - a.y; const d = Math.hypot(dx, dy), del = R2 - d;
      if (del <= 0) continue;
      dx /= d; dy /= d; const ddot = (a.vx - b.vx)*dx + (a.vy - b.vy)*dy, id = i*n + j;
      if (first[id] === Infinity) { first[id] = k; v0[id] = Math.max(ddot, 1e-3); }
      const F = Math.max(0, K_HERTZ*Math.pow(del, 1.5)*(1 + lnc*ddot/v0[id]));
      const dp = F*DT_C; J[id] += dp; any = touched = true;
      a.vx -= dp*dx/m; a.vy -= dp*dy/m; b.vx += dp*dx/m; b.vy += dp*dy/m;
    }
    for (const a of C) { a.x += a.vx*DT_C; a.y += a.vy*DT_C; }
    if (!any) { if (touched && ++quiet > 50) break; if (!touched && k > 2000) break; } else quiet = 0;
  }
  // friction (throw, spin transfer) per contact from its normal impulse
  /** @type {[number, BallState, BallState, number][]} */
  const pairs = [];
  for (let i = 0; i < n; i++) for (let j = i+1; j < n; j++) { const id = i*n + j; if (J[id] > 0) pairs.push([first[id], C[i], C[j], J[id]]); }
  pairs.sort((p, q) => p[0] - q[0]);
  for (const [, a, b, Jn] of pairs) contactFriction(P, a, b, Jn);
  return pairs.map(p => [p[1], p[2]]);
}
/** @param {Params} P @param {BallState} b1 @param {BallState} b2 @param {number} Jn */
function contactFriction(P, b1, b2, Jn) {
  const I = P.I;
  let nx = b2.x-b1.x, ny = b2.y-b1.y; const d = Math.hypot(nx, ny); nx /= d; ny /= d;
  const R = P.R, r1 = [R*nx, R*ny, 0], r2 = [-R*nx, -R*ny, 0];
  const c1 = cross([b1.wx, b1.wy, b1.wz], r1), c2 = cross([b2.wx, b2.wy, b2.wz], r2);
  const rel = [b1.vx + c1[0] - b2.vx - c2[0], b1.vy + c1[1] - b2.vy - c2[1], c1[2] - c2[2]];
  const rn = rel[0]*nx + rel[1]*ny, t = [rel[0]-rn*nx, rel[1]-rn*ny, rel[2]], ts = Math.hypot(...t);
  if (ts < 1e-9) return;
  const [a, b, c] = P.muBall, Jt = Math.min((a + b*Math.exp(-c*ts))*Jn, ts*P.m/7), th = t.map(v => v/ts);
  const J1 = [-Jt*th[0], -Jt*th[1], -Jt*th[2]], J2 = J1.map(v => -v);
  b1.vx += J1[0]/P.m; b1.vy += J1[1]/P.m; b2.vx += J2[0]/P.m; b2.vy += J2[1]/P.m;
  const dw1 = cross(r1, J1), dw2 = cross(r2, J2);
  b1.wx += dw1[0]/I; b1.wy += dw1[1]/I; b1.wz += dw1[2]/I; b2.wx += dw2[0]/I; b2.wy += dw2[1]/I; b2.wz += dw2[2]/I;
}

/**
 * Rail restitution at approach speed vn (m/s): eCushSlow at and below eCushV0, eCushM at and above
 * eCushV1, a smoothstep between. resolveCushion runs Mathavan at eCushM and scales the result by
 * cushionE/eCushM. The measured rails are deader for slow balls (OpenBilliards' 9 ft
 * anchor: about 0.65 below 0.85 m/s, 0.85-0.94 at 1.4-1.7 m/s). @param {Params} P @param {number} vn
 */
export function cushionE(P, vn) {
  return P.eCushSlow + (P.eCushM - P.eCushSlow)*smooth((vn - P.eCushV0)/(P.eCushV1 - P.eCushV0));
}
/** Incidence (radians from the normal) past which a rail's extra losses leave the tangential motion more and more alone. */
const GRAZE_FROM = 50*Math.PI/180;
/** 0 at and below 0, 1 at and above 1, a smoothstep between. @param {number} x */
const smooth = x => { const t = Math.max(0, Math.min(1, x)); return t*t*(3 - 2*t); };

/**
 * Compliant rail: the fraction of the normal rebound an oblique hit keeps, by incidence angle (radians from the
 * normal): 1 head-on, eCushOblique from cushObliqueDeg on, a smoothstep between. OpenBilliards' measured 9 ft rail
 * gives normal restitution 0.53-0.56 slow and 0.70-0.71 fast at 30 and 50 deg with no english, about 0.84 of what
 * the rigid Mathavan model gives there, while head-on hits match it. @param {Params} P @param {number} inc
 */
export function cushionOblique(P, inc) {
  const t = Math.max(0, Math.min(1, inc/(P.cushObliqueDeg*Math.PI/180)));
  return 1 - (1 - P.eCushOblique)*t*t*(3 - 2*t);
}

/**
 * Speed into a cushion (m/s) below which a contact is not a hit, just a ball touching it: no visible rebound. Both
 * solvers' contact searches ignore a closing speed this slow, so rounding left along a facing cannot be found again and
 * again at t = 0 (issue #44).
 */
export const V_TOUCH = 1e-6;
/**
 * Ball-cushion: Mathavan, Jackson & Parkin (2010). The impact is integrated over the normal impulse P at
 * the rail contact I, with friction at both I (mu_w) and the slate contact C (mu_s). Compression runs
 * until the normal velocity reaches zero; restitution then releases e^2 of the compression work.
 * Port of pooltool's MATHAVAN_2010 resolver (frame: cushion normal = +y, into the cushion).
 * @param {Params} P @param {BallState} b @param {number} nInx @param {number} nIny  normal out of the cushion
 * @returns {boolean | null} true when the energy guard had to clamp the result (never expected); null when it was not a
 *   hit but a ball at rest against the rail (no event is logged)
 */
export function resolveCushion(P, b, nInx, nIny) {
  const ncx = -nInx, ncy = -nIny;                         // normal into the cushion
  const vin0 = b.vx*ncx + b.vy*ncy; if (vin0 <= 0) return false;
  // a ball resting against the rail with a speed into it below V_TOUCH (rounding left over from rolling to a stop) just
  // stops moving into it; answering it as a hit can leave the rotated speed at zero or below, so the contact is found
  // again at once and the solvers spin on it forever (issue #44)
  if (vin0 < V_TOUCH) { b.vx -= vin0*ncx; b.vy -= vin0*ncy; return null; }
  const E0 = keOf(P, b);
  const phi = Math.PI/2 - Math.atan2(ncy, ncx), cp = Math.cos(phi), sp = Math.sin(phi);
  /** @param {number} x @param {number} y @param {number} c @param {number} s @returns {[number, number]} */
  const rot = (x, y, c, s) => [x*c - y*s, x*s + y*c];
  let [Vx, Vy] = rot(b.vx, b.vy, cp, sp), [wx, wy] = rot(b.wx, b.wy, cp, sp), wz = b.wz;
  const obliqueF = cushionOblique(P, Math.atan2(Math.abs(Vx), Vy));
  const M = P.m, R = P.R, ms = P.muSlateM;
  const Vin = Vy;                                         // > 0: approach speed into the cushion
  const ee = P.eCushM;
  const st = (P.cushH - R)/R, ct = Math.sqrt(1 - st*st), k = 5/(2*M*R);
  // how much the ball's sidespin (english) slows or speeds its slide along the rubber's nose, as a share of its speed
  // along the rail: 1 with no sidespin, above 1 with reverse, below with running english (0 when the sidespin alone
  // would carry the nose contact along with the rail). Only the english counts: a draw or follow ball with no sidespin
  // reads 1, so its rebound is unchanged; sidespin picked up from an earlier rail counts as english.
  const noseSlip = Math.abs(Vx) > 1e-9 ? (Vx - wz*R*ct)/Vx : 1;
  /** @param {number} dP */
  const update = dP => {
    const vxI = Vx + wy*R*st - wz*R*ct, vyI = -Vy*st + wx*R;
    const vxC = Vx - wy*R, vyC = Vy + wx*R;
    const al = Math.atan2(vyI, vxI), alp = Math.atan2(vyC, vxC);
    const ca = Math.cos(al), sa = Math.sin(al), cap = Math.cos(alp), sap = Math.sin(alp);
    // a contact that has stopped slipping exerts no friction (guards atan2(0,0))
    const fI = Math.hypot(vxI, vyI) > 1e-9 ? 1 : 0, fC = Math.hypot(vxC, vyC) > 1e-9 ? 1 : 0;
    // rubber grips harder when the ball slides along the nose faster than it came into it (reverse
    // english); the roll component (vyI) is left out so head-on rails, and the lag, keep Mathavan's fit
    const mw = Math.min(P.muCushMax, P.muCushM + P.muCushSlip*Math.max(0, Math.abs(vxI)/Vin - P.muCushSlip0));
    const S = st + fI*mw*sa*ct;
    Vx -= (fI*mw*ca + fC*ms*cap*S)*dP/M;
    Vy -= (ct - fI*mw*st*sa + fC*ms*sap*S)*dP/M;
    wx -= k*(fI*mw*sa + fC*ms*sap*S)*dP;
    wy -= k*(fI*mw*ca*st - fC*ms*cap*S)*dP;
    wz += k*(fI*mw*ca*ct)*dP;
  };
  const N = 2000;
  // compression: until the ball stops moving into the cushion
  let dP = Math.max(M*Vy/N, 1e-7), Wc = 0, n = 0;
  while (Vy > 0 && n++ < 20*N) {
    const save = [Vx, Vy, wx, wy, wz];
    update(dP);
    if (Vy <= 0) {                                        // overshoot: back up and halve
      [Vx, Vy, wx, wy, wz] = save;
      if (dP < 1e-9) { Vy = 0; break; }
      dP /= 2; continue;
    }
    Wc += dP*Vy*ct;
  }
  // restitution: release e^2 of the compression work
  const Wt = ee*ee*Wc; let W = 0; n = 0;
  dP = Math.max(Wt/N, 1e-9);
  while (W < Wt && n++ < 20*N) {
    const v = Math.max(Math.abs(Vy), 1e-6), dW = dP*v*ct;
    if (W + dW > Wt) { update((Wt - W)/(v*ct)); break; }
    update(dP); W += dW;
  }
  // The measured rail loses more than Mathavan's rigid model, in two ways (issues #12 and #15):
  // - Slow approaches come off deader (cushionE). Only the normal rebound takes that loss: OpenBilliards' slow
  //   oblique cells keep 0.64-0.68 of their speed along the rail (the fast ones 0.54-0.62).
  // - Oblique hits keep less (cushionOblique), the normal and tangential parts alike up to 50 deg, where the data
  //   stops; past it the tangential motion and the spins share less of the loss, none at 90 deg, so a ball grazing a
  //   rail keeps its speed along it (scaling it all cost a 2 m/s graze 37-40% of its speed in one touch). The fade is
  //   a choice, not a fit.
  // A slow ball also leaves the rubber nearer a natural roll away from the rail than the rigid model says
  // (cushRoll), so less of the rebound is lost sliding on the cloth afterwards. This is a fit, not a mechanism: grip at
  // the nose alone can take the roll to about stun, not past it. It can leave more spin energy than the rigid model
  // would, never more than the ball brought in. It fades out with cushionE's speed ramp, so fast banks and kicks keep Mathavan's spin.
  // - A ball with running english (struck, or picked up from an earlier rail) takes only cushRunLoss of that oblique
  //   loss once its sidespin alone would carry the nose contact along with the rail, the full loss with no sidespin, and
  //   a straight ramp between (issue #48). No sidespin and reverse english keep the full loss. The data has only
  //   0.4 R of running english and no english; the ramp between is a choice.
  const inc = Math.atan2(Math.abs(Vx), Vin);
  const lossO = (1 - obliqueF)*(P.cushRunLoss + (1 - P.cushRunLoss)*Math.max(0, Math.min(1, noseSlip)));
  const fN = cushionE(P, Vin)/P.eCushM*(1 - lossO), fT = 1 - lossO*(1 - smooth((inc - GRAZE_FROM)/(Math.PI/2 - GRAZE_FROM)));
  Vx *= fT; Vy *= fN; wx *= fN; wy *= fT; wz *= fT;
  const roll = P.cushRoll*(1 - smooth((Vin - P.eCushV0)/(P.eCushV1 - P.eCushV0)));
  wx -= roll*(Vy + wx*R)/R;                               // toward wx = -Vy/R: rolling straight out
  [b.vx, b.vy] = rot(Vx, Vy, cp, -sp); [b.wx, b.wy] = rot(wx, wy, cp, -sp); b.wz = wz;
  // guard: a rigid impact cannot create energy
  const E1 = keOf(P, b);
  if (E1 > E0*(1 + 1e-9)) { const f = Math.sqrt(E0/E1); b.vx *= f; b.vy *= f; b.wx *= f; b.wy *= f; b.wz *= f; return true; }
  return false;
}

/**
 * Tip contact point relative to the ball centre, and the cue direction. Shared by `strike` and the
 * cue drawing, so the drawn tip sits where the physics strikes.
 * @param {Params} P @param {Pick<ShotInput, 'phi' | 'theta' | 'a' | 'b'>} s
 * @returns {{ r: Vec3, d: Vec3, a: number, b: number, miscue: boolean }}
 */
export function tipContact(P, s) {
  const off = Math.hypot(s.a, s.b);
  let miscue = false;
  let a = s.a, bb = s.b;
  // past the friction limit the tip skids off: it cannot grip further out than the limit, so the
  // contact geometry is clamped there (spin/speed can never exceed the legal maximum of 2.5 x 0.5 = 1.25)
  if (off > P.miscue) { miscue = true; a *= P.miscue/off; bb *= P.miscue/off; }
  const R = P.R, cphi = Math.cos(s.phi), sphi = Math.sin(s.phi), ct = Math.cos(s.theta), st = Math.sin(s.theta);
  /** @type {Vec3} */ const d = [ct*cphi, ct*sphi, -st];
  const right = [sphi, -cphi, 0];
  const up = cross(right, d);
  const o = [0,1,2].map(i => a*R*right[i] + bb*R*up[i]);
  const o2 = dot3(o, o); const back = Math.sqrt(Math.max(0, R*R - o2));
  const r = /** @type {Vec3} */ (o.map((v, i) => v - back*d[i]));
  return { r, d, a, b: bb, miscue };
}

/**
 * Cue strike. Impulse along the cue axis at the tip contact point (instantaneous point model:
 * Leckie & Greenspan 2006; Alciatore TP A-30). Derived here from impulse-momentum + tip restitution.
 * @param {Params} P @param {BallState} ball @param {ShotInput} s
 * @returns {StrikeResult}
 */
export function strike(P, ball, s) {
  const I = P.I;
  const { r, d, a, miscue } = tipContact(P, s);
  const rxd = cross(r, d);
  let J = (1+P.eTip)*s.V / (1/P.m + 1/P.cueM + dot3(rxd, rxd)/I);
  if (miscue) J *= 0.25; // miscue: tip slides off, most energy lost
  let vx = J*d[0]/P.m, vy = J*d[1]/P.m;
  // squirt: ball deflects opposite to side english (endmass model, TP A-31 eq 13; matches OpenBilliards' kernel to 0.001 deg)
  const ar = Math.min(Math.abs(a), 0.99);
  const sq = P.endMass <= 0 ? 0 : Math.sign(a) * Math.atan((2.5*ar*Math.sqrt(1-ar*ar)) / (1 + P.m/P.endMass + 2.5*(1-ar*ar)));
  const cs = Math.cos(sq), sn = Math.sin(sq);   // right english (a > 0, offset toward -y of the aim) pushes the ball left: +sq
  [vx, vy] = [vx*cs - vy*sn, vx*sn + vy*cs];
  const dw = cross(r, d.map(v => J*v*(miscue ? 0.5 : 1)));   // a skidding tip passes on half the spin it would have
  ball.vx = vx; ball.vy = vy;
  ball.wx = dw[0]/I; ball.wy = dw[1]/I; ball.wz = dw[2]/I;
  // an elevated cue drives the ball into the slate: the bed throws it back up (a jump) and its friction
  // acts on the slip the stroke left, which adds to a massé's curve
  // The slate throws the ball back up while a playing cue is still pushing on it, so it keeps only jumpKeep of the
  // rebound a free ball would get (a landing later bounces at the full eSlate)
  const down = -J*d[2]/P.m;
  if (down > 0) slateBounce(P, ball, down, P.eSlate*P.jumpKeep);
  return { miscue, J, squirtDeg: sq*180/Math.PI, contact: r };
}
