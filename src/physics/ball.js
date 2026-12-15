// Ball state, motion states and free motion over a timestep (analytic within the step).
// World frame: x along the table, y across, z up toward the viewer. SI units.

/** @typedef {import('../contracts').Params} Params */
/** @typedef {import('../contracts').BallState} BallState */
/** @typedef {import('../contracts').Mat3} Mat3 */
/** @typedef {[number, number, number]} Vec3 */

const EPS = 1e-9;

// ---- tiny vector helpers (arrays) ----
export const len2 = (/** @type {number} */ x, /** @type {number} */ y) => Math.hypot(x, y);
/** @param {readonly number[]} a @param {readonly number[]} b @returns {Vec3} */
export const cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
/** @param {readonly number[]} a @param {readonly number[]} b */
export const dot3 = (a, b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];

/** @returns {Mat3} */
export const identity = () => [1,0,0, 0,1,0, 0,0,1];

/** @param {number} id @param {number} x @param {number} y @returns {BallState} */
export function makeBall(id, x, y) {
  return { id, x, y, vx: 0, vy: 0, wx: 0, wy: 0, wz: 0, z: 0, vz: 0, Q: identity(), on: true, pocket: null };
}
/** A copy that shares nothing with the original. @param {BallState} b @returns {BallState} */
export const cloneBall = b => ({ ...b, Q: /** @type {Mat3} */ (b.Q.slice()) });

/** @param {BallState} b */
export const isMoving = b => !!(b.on && (b.vx || b.vy || b.wx || b.wy || b.wz || b.z || b.vz));
/** Off the cloth: in the air after a slate bounce. @param {BallState} b */
export const isAirborne = b => b.z > 0 || b.vz > 0;

/** Motion state, per Leckie & Greenspan / pooltool. */
/** @param {Params} p @param {BallState} b @returns {[number, number]} */
export function slipVel(p, b) { return [b.vx - p.R*b.wy, b.vy + p.R*b.wx]; }
/** @param {Params} p @param {BallState} b @returns {'stationary'|'airborne'|'sliding'|'rolling'|'spinning'} */
export function motionState(p, b) {
  if (!isMoving(b)) return 'stationary';
  if (isAirborne(b)) return 'airborne';
  const [ux, uy] = slipVel(p, b);
  if (len2(ux, uy) > 1e-7) return 'sliding';
  if (b.vx || b.vy) return 'rolling';
  return 'spinning';
}

/** Turn the orientation by the current angular velocity for dt. @param {BallState} b @param {number} dt */
export function rotate(b, dt) {
  const w = Math.hypot(b.wx, b.wy, b.wz); if (w < EPS) return;
  const ang = w*dt, kx = b.wx/w, ky = b.wy/w, kz = b.wz/w;
  const c = Math.cos(ang), s = Math.sin(ang), t = 1 - c;
  const Rm = [t*kx*kx+c, t*kx*ky-s*kz, t*kx*kz+s*ky,
              t*kx*ky+s*kz, t*ky*ky+c, t*ky*kz-s*kx,
              t*kx*kz-s*ky, t*ky*kz+s*kx, t*kz*kz+c];
  const Q = b.Q, N = /** @type {Mat3} */ (new Array(9));
  for (let r = 0; r < 3; r++) for (let col = 0; col < 3; col++)
    N[r*3+col] = Rm[r*3]*Q[col] + Rm[r*3+1]*Q[3+col] + Rm[r*3+2]*Q[6+col];
  b.Q = N;
}
/** Gram-Schmidt on columns. @param {Mat3} Q @returns {Mat3} */
export function orthonormalize(Q) {
  let a = [Q[0],Q[3],Q[6]], c2 = [Q[1],Q[4],Q[7]];
  let n = Math.hypot(...a); a = a.map(v=>v/n);
  const d = dot3(a, c2); c2 = c2.map((v,i)=>v-d*a[i]); n = Math.hypot(...c2); c2 = c2.map(v=>v/n);
  const c3 = cross(a, c2);
  return [a[0],c2[0],c3[0], a[1],c2[1],c3[1], a[2],c2[2],c3[2]];
}

/** @param {Params} p @param {BallState} b @param {number} dt */
function spinZ(p, b, dt) {
  const d = p.spinDecel*dt;
  b.wz = Math.abs(b.wz) <= d ? 0 : b.wz - Math.sign(b.wz)*d;
}

/**
 * The slate's answer to a ball pressed into it with downward speed vDown > 0 (a cue aimed down, or a
 * landing): a normal impulse m(1 + eSlate)vDown sends it up at eSlate*vDown, or leaves it on the cloth
 * below vzSettle; cloth friction acts against the contact slip for that impulse, capped where the slip
 * would stop (a sphere's slip stops after an impulse of 2/7 m|u|).
 * @param {Params} p @param {BallState} b @param {number} vDown @param {number} [e] restitution, eSlate unless given
 */
export function slateBounce(p, b, vDown, e = p.eSlate) {
  const Jn = p.m*(1 + e)*vDown, up = e*vDown;
  b.z = 0; b.vz = up >= p.vzSettle ? up : 0;
  const [ux, uy] = slipVel(p, b), u = len2(ux, uy);
  if (u < 1e-9) return;
  const Jf = Math.min(p.muS*Jn, 2/7*p.m*u), jx = -Jf*ux/u, jy = -Jf*uy/u;
  b.vx += jx/p.m; b.vy += jy/p.m;
  b.wx += p.R*jy/p.I; b.wy -= p.R*jx/p.I;   // torque of a force at the contact (0, 0, -R): r x J = (R jy, -R jx, 0)
}

/** @param {Params} p @param {BallState} b @param {number} dt */
export function advanceBall(p, b, dt) {
  if (!b.on || !isMoving(b)) return;
  let rem = dt;
  while (rem > 0 && isAirborne(b)) {   // flight: no cloth, so no friction; lands and bounces inside the step
    const tL = (b.vz + Math.sqrt(b.vz*b.vz + 2*p.g*b.z))/p.g, tA = Math.min(rem, tL);
    b.x += b.vx*tA; b.y += b.vy*tA; rotate(b, tA);
    if (tA < tL) {
      b.z += b.vz*tA - 0.5*p.g*tA*tA; b.vz -= p.g*tA;
      if (b.z > 0) return;
      slateBounce(p, b, Math.max(0, -b.vz));   // rounding put it at the slate a hair early: land it now, not never
    } else slateBounce(p, b, p.g*tL - b.vz);
    rem -= tA;
  }
  if (rem <= 0) return;
  const [ux, uy] = slipVel(p, b); const u = len2(ux, uy);
  if (u > 1e-7) { // sliding: friction opposes slip, slip decays at 7/2 mu g
    const tS = Math.min(rem, u / (3.5*p.muS*p.g));
    const ex = ux/u, ey = uy/u, a = p.muS*p.g, k = 5*p.muS*p.g/(2*p.R);
    const vx0 = b.vx, vy0 = b.vy;
    b.vx -= a*ex*tS; b.vy -= a*ey*tS;
    b.wx -= k*ey*tS; b.wy += k*ex*tS;
    b.x += 0.5*(vx0+b.vx)*tS; b.y += 0.5*(vy0+b.vy)*tS;
    spinZ(p, b, tS); rotate(b, tS);
    const reached = tS < rem;   // the slip ran out inside this step (rem, not dt: a landing may have used part of it)
    rem -= tS;
    if (reached) { b.wx = -b.vy/p.R; b.wy = b.vx/p.R; } // snap exactly onto rolling
  }
  if (rem > 0) { // rolling (or spinning in place)
    const s = len2(b.vx, b.vy);
    if (s > 0) {
      const tR = Math.min(rem, s/(p.muR*p.g));
      const s1 = s - p.muR*p.g*tR, f = s1/s;
      b.x += (b.vx*(1+f)/2)*tR; b.y += (b.vy*(1+f)/2)*tR;
      b.vx *= f; b.vy *= f;
      if (s1 < 1e-6) { b.vx = 0; b.vy = 0; }
    }
    b.wx = -b.vy/p.R; b.wy = b.vx/p.R;
    spinZ(p, b, rem); rotate(b, rem);
  }
}

/** Kinetic energy, translational plus rotational. @param {Params} p @param {BallState} b */
export const keOf = (p, b) => 0.5*p.m*(b.vx*b.vx + b.vy*b.vy + b.vz*b.vz) + 0.5*p.I*(b.wx*b.wx + b.wy*b.wy + b.wz*b.wz);

/**
 * Give a resting ball a random orientation so its number shows a varied face.
 * @param {BallState} b @param {import('../contracts').Rng} rng
 */
export function randomOrientation(b, rng) {
  b.wx = (rng()-0.5)*6; b.wy = (rng()-0.5)*6; b.wz = (rng()-0.5)*6;
  rotate(b, 1); b.wx = b.wy = b.wz = 0;
}
