// Ball views: a clipped disc with a 3D-transformed interior (numbers, dots), stripe caps drawn as
// their exact projection, motion-blur rings, shading and three lamp shadows. Each view keeps its
// own dirty tracking: it redraws only when the ball's state differs from what it last drew.

import { AMB, colorOf, el, lampValue } from './scene.js';

/** @typedef {import('./scene.js').Mapping} Mapping */
/** @typedef {import('./scene.js').Lamp} Lamp */
/** @typedef {import('./scene.js').BallSet} BallSet */
/** @typedef {import('../contracts').BallState} BallState */
/** @typedef {import('../contracts').Table} Table */

/**
 * @typedef {object} BallView
 * @property {number} id
 * @property {HTMLElement} ball @property {HTMLElement} ori @property {HTMLElement} shd @property {HTMLElement} spc
 * @property {HTMLElement} ao @property {HTMLElement[]} sh @property {HTMLElement[] | null} caps
 * @property {{ d: number[], e: HTMLElement }[]} rings @property {HTMLElement} bl
 * @property {{ u: readonly number[], e: HTMLElement }[]} tiles  flat markings (numbers, cue-ball dots) and their body-frame normals
 * @property {boolean} sunk @property {boolean} blurOn
 * @property {string} shade @property {string} hi  shading and highlight last written, so an unchanged value is not written again
 * @property {number} capR  ball radius the stripe ellipses were sized for
 * @property {string} drawn  key of the state last drawn
 */

/** @param {readonly number[]} u @param {readonly number[]} e1 @param {number} rad */
function tileMatrix(u, e1, rad) {
  const e2 = [u[1]*e1[2]-u[2]*e1[1], u[2]*e1[0]-u[0]*e1[2], u[0]*e1[1]-u[1]*e1[0]];
  return `matrix3d(${e1.join(',')},0,${e2.join(',')},0,${u.join(',')},0,${u[0]*rad},${u[1]*rad},${u[2]*rad},1)`;
}
/** @param {HTMLElement} parent @param {string} cls @param {number} w @param {number} h @param {readonly number[]} u @param {readonly number[]} e1 @param {number} rad */
function tile(parent, cls, w, h, u, e1, rad) {
  const t = el('t ' + cls, parent);
  t.style.cssText = `width:${w}px;height:${h}px;left:${-w/2}px;top:${-h/2}px;transform:${tileMatrix(u, e1, rad)}`;
  return t;
}

/**
 * @param {number} id @param {Mapping} M @param {BallSet} SET @param {HTMLElement} ambGroup @param {HTMLElement[]} lampGroups
 * @returns {BallView}
 */
export function makeBallView(id, M, SET, ambGroup, lampGroups) {
  const r = M.r;
  const ball = el('ball'); ball.dataset.id = String(id);
  const glb = el('glb', ball), ori = el('ori', glb);
  const stripe = id > 8, solidish = id > 0;
  // Stripe = coloured globe + two ivory polar caps drawn as their exact orthographic projection
  // (an ellipse plus a disc segment each, see renderStripe). Numbers and dots stay true 3D tiles.
  glb.style.background = id === 0 ? SET.ivory : colorOf(SET, id);
  /** @type {HTMLElement[] | null} */ let caps = null;
  /** @type {{ u: readonly number[], e: HTMLElement }[]} */ const tiles = [];
  if (stripe) {
    const cl = el('caps', glb);
    caps = ['hB', 'eB', 'eA', 'hA'].map(n => { const e = el('c ' + n, cl); e.style.background = n === 'eB' ? colorOf(SET, id) : SET.ivory; return e; });
    glb.appendChild(ori);
  }
  if (solidish) for (const s of [1, -1]) {
    const t = tile(ori, 'num', r*1.02, r*1.02, [0, 0, s], [s, 0, 0], r*1.006); tiles.push({ u: [0, 0, s], e: t });
    t.textContent = String(id); t.style.fontSize = (r*0.6) + 'px';
    if (id === 6 || id === 9) t.classList.add('und');   // WPA spec 16: 6 and 9 are underscored
    if (SET.ring) t.classList.add('rimmed');   // not 'ring': that is the motion-blur trail's class
  }
  if (id === 0) {
    const dots = el('dots', ori);
    for (const u of [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]]) {
      const e1 = Math.abs(u[0]) > 0.5 ? [0, 0, -u[0]] : [1, 0, 0];
      tiles.push({ u, e: tile(dots, 'spot', r*0.26, r*0.26, u, e1, r*1.003) });
    }
  }
  // motion-blur rings: when a ball turns too far per frame, each marking is drawn as the trail it sweeps
  const marks = id === 0 ? [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]] : [[0,0,1],[0,0,-1]];
  const bl = el('blur', glb);
  const rings = marks.map(d => { const e = el('ring', bl); e.style.borderColor = id === 0 ? 'rgba(196,22,28,.55)' : 'rgba(250,247,238,.6)'; e.style.borderWidth = (id === 0 ? 0.22 : 0.5)*r + 'px'; return { d, e }; });
  const shd = el('shd', ball), spc = el('spc', ball);
  const ao = el('ao', ambGroup);
  const sh = lampGroups.map(g => el('bshadow', g));
  return { id, ball, ori, shd, spc, ao, sh, caps, tiles, rings, bl, sunk: false, blurOn: false, drawn: '', shade: '', hi: '', capR: 0 };
}

/** @param {BallState} b */
const keyOf = b => b.on ? `${b.x},${b.y},${b.z},${b.Q.join(',')},${b.wx},${b.wy},${b.wz}` : `off${b.pocket}`;
/** Eye height over the cloth for drawing a ball in the air: a ball z up is drawn EYE/(EYE - z) times larger (m). */
const EYE = 1.6;

/**
 * Draw a ball if its state changed since the last draw (or always, with `force`).
 * @param {BallView} v @param {BallState} b @param {Mapping} M @param {Table} table @param {Lamp[]} LAMPS @param {number} simDt @param {boolean} force
 */
export function renderBall(v, b, M, table, LAMPS, simDt, force) {
  const key = keyOf(b);
  if (!force && key === v.drawn && !v.blurOn) return;
  v.drawn = key;
  const r = M.r;
  if (!b.on) {
    if (!v.sunk) {
      v.sunk = true; v.ball.classList.add('sink');
      // into its pocket; a ball that left the table over a rail fades where it was last drawn
      if (b.pocket != null) { const p = table.pockets[b.pocket]; v.ball.style.transform = `translate3d(${M.X(p.x) - r}px,${M.Y(p.y) - r}px,0) scale(.55)`; }
      v.ao.style.display = 'none'; v.sh.forEach(s => s.style.display = 'none');
    }
    return;
  }
  if (v.sunk) { v.sunk = false; v.ball.classList.remove('sink'); v.ao.style.display = ''; v.sh.forEach(s => s.style.display = ''); }
  const lift = b.z > 0 ? ` scale(${(EYE/(EYE - b.z)).toFixed(4)})` : '';   // in the air: nearer the eye, so larger
  v.ball.style.transform = `translate3d(${(M.X(b.x) - r).toFixed(2)}px,${(M.Y(b.y) - r).toFixed(2)}px,0)${lift}`;
  poseBall(v, b.Q, r);
  renderBlur(v, b, r, simDt);
  lightBall(v, b, M, LAMPS);
}

/**
 * Turn a ball's markings to orientation Q (row-major, body to world): the numbers and dots, and a stripe's caps.
 * @param {BallView} v @param {readonly number[]} Q @param {number} r ball radius in pixels
 */
export function poseBall(v, Q, r) {
  // CSS = S Q S with S = diag(1,-1,1)
  v.ori.style.transform = `matrix3d(${Q[0]},${-Q[3]},${Q[6]},0,${-Q[1]},${Q[4]},${-Q[7]},0,${Q[2]},${-Q[5]},${Q[8]},0,0,0,0,1)`;
  // a flat marking seen edge-on at the limb reads as a light rim on the ball: fade it out as it turns away
  for (const t of v.tiles) {
    const nz = Q[6]*t.u[0] + Q[7]*t.u[1] + Q[8]*t.u[2];
    const o = Math.max(0, Math.min(1, (nz - 0.05)/0.3));
    t.e.style.opacity = o === 1 ? '' : o.toFixed(2);
  }
  if (v.caps) renderStripe(v, Q, r);
}

/** @param {BallView} v @param {BallState} b @param {Mapping} M @param {Lamp[]} LAMPS */
function lightBall(v, b, M, LAMPS) {
  const R = M.P.R, r = M.r; let lx = 0, ly = 0, wsum = AMB;
  /** @type {string[]} */ const spec = [];
  LAMPS.forEach((l, i) => {
    const zc = R + b.z, dx = l.x - b.x, dy = l.y - b.y, dz = l.H - zc, dist = Math.hypot(dx, dy, dz);   // zc: centre height
    const ux = dx/dist, uy = dy/dist, uz = dz/dist;
    const hx = ux, hy = uy, hz = uz + 1, hn = Math.hypot(hx, hy, hz);
    const inten = lampValue(l, Math.hypot(dx, dy));
    lx += ux*inten; ly += uy*inten; wsum += inten;
    // whole percent of the ball's box: a step of 1% is under a quarter pixel at desktop size, and each change repaints the ball
    spec.push(`radial-gradient(circle ${(r*0.2).toFixed(1)}px at ${(50 + 50*hx/hn).toFixed(0)}% ${(50 - 50*hy/hn).toFixed(0)}%, rgba(255,255,250,${Math.min(1, inten*3.2).toFixed(2)}), transparent)`);
    // shadow on cloth from this lamp: centre offset, ellipse stretched away from the lamp, soft penumbra
    const rho = Math.hypot(dx, dy), gam = Math.atan2(rho, dz);
    const off = zc/(l.H - zc), semiMin = R*l.H/(l.H - zc), semiMaj = semiMin/Math.cos(gam);
    const pen = l.S*4*zc/l.H;   // penumbra, widened past the geometric value so the edges read soft; a ball in the air casts softer
    const cx = b.x - dx*off, cy = b.y - dy*off;
    const sx = (semiMaj + pen/2)/R, sy = (semiMin + pen/2)/R;
    v.sh[i].style.transform = `translate3d(${M.X(cx) - r}px,${M.Y(cy) - r}px,0) rotate(${(-Math.atan2(-dy, -dx))}rad) scale(${sx.toFixed(3)},${sy.toFixed(3)})`;
  });
  const n = Math.hypot(lx, ly) || 1, tilt = Math.min(0.45, Math.hypot(lx, ly)/wsum);
  // shading and highlights repaint the ball, so they are written only when the drawn value moves (whole percent)
  const shade = [(50 + 50*tilt*lx/n).toFixed(0) + '%', (50 - 50*tilt*ly/n).toFixed(0) + '%', (1 - Math.min(1, wsum)).toFixed(2)];
  if (shade.join() !== v.shade) {
    v.shade = shade.join();
    v.shd.style.setProperty('--lx', shade[0]); v.shd.style.setProperty('--ly', shade[1]); v.shd.style.setProperty('--dim', shade[2]);
  }
  const hi = spec.join(',');
  if (hi !== v.hi) { v.hi = hi; v.spc.style.background = hi; }
  v.ao.style.transform = `translate3d(${M.X(b.x) - r}px,${M.Y(b.y) - r}px,0) scale(2.1)`;   // contact shadow: dark at the foot, fading out well past the ball
  const aoO = b.z > 0 ? Math.max(0, 1 - b.z/R).toFixed(2) : '';   // and gone once the ball is a radius up
  if (v.ao.style.opacity !== aoO) v.ao.style.opacity = aoO;
}

// A marking at body direction d sweeps a circle about the spin axis. Seen from above that circle is an
// ellipse; only the arc with z > 0 is visible, which is a cut parallel to the major axis (masked).
/** @param {BallView} v @param {BallState} b @param {number} r @param {number} simDt */
function renderBlur(v, b, r, simDt) {
  const w = Math.hypot(b.wx, b.wy, b.wz), turn = w*simDt;
  const f = Math.max(0, Math.min(1, (turn - 0.6)/0.9));     // 0 below ~35 deg per frame, 1 above ~85 deg
  if (f === 0) { if (v.blurOn) { v.blurOn = false; v.bl.style.display = 'none'; v.ori.style.opacity = ''; } return; }
  v.blurOn = true; v.bl.style.display = 'block'; v.bl.style.opacity = f.toFixed(2);
  v.ori.style.opacity = (1 - 0.9*f).toFixed(2);
  const ax = b.wx/w, ay = -b.wy/w, az = b.wz/w, axy = Math.hypot(ax, ay);   // spin axis, screen coords
  const e2 = axy > 1e-6 ? [-ay/axy, ax/axy] : [1, 0], th = Math.atan2(e2[1], e2[0]);
  const Q = b.Q;
  for (const { d, e } of v.rings) {
    const u = [Q[0]*d[0] + Q[1]*d[1] + Q[2]*d[2], -(Q[3]*d[0] + Q[4]*d[1] + Q[5]*d[2]), Q[6]*d[0] + Q[7]*d[1] + Q[8]*d[2]];
    const c = u[0]*ax + u[1]*ay + u[2]*az, rho = Math.sqrt(Math.max(0, 1 - c*c));
    const tau = axy > 1e-6 ? -c*az/(rho*axy + 1e-9) : (c*az > 0 ? -2 : 2);
    if (rho < 0.08 || tau >= 1) { e.style.display = 'none'; continue; }
    e.style.display = '';
    const bw = parseFloat(e.style.borderWidth), W = 2*rho*r + bw, H = Math.max(1, 2*rho*Math.abs(az)*r) + bw;
    e.style.width = W + 'px'; e.style.height = H + 'px'; e.style.marginLeft = -W/2 + 'px'; e.style.marginTop = -H/2 + 'px';
    e.style.transform = `translate(${c*ax*r}px,${c*ay*r}px) rotate(${th}rad)`;
    let m = 'none';
    if (tau > -1) { const p = (az >= 0 ? (tau + 1)/2 : (1 - tau)/2)*100; m = az >= 0 ? `linear-gradient(to bottom,transparent ${p}%,#000 ${p}%)` : `linear-gradient(to bottom,#000 ${p}%,transparent ${p}%)`; }
    e.style.maskImage = m; e.style.setProperty('-webkit-mask-image', m);
  }
}
// Visible part of cap {p.s > k} seen from +z: for s_z >= 0 it is ellipse E(s) plus the disc segment beyond
// the line q.s_xy = k; for the cap facing away it is that segment minus E. Paint order: hB, eB, eA, hA.
const KCAP = Math.sin(0.6), ACAP = Math.cos(0.6);
/** @param {BallView} v @param {readonly number[]} Q @param {number} r */
function renderStripe(v, Q, r) {
  let sx = Q[1], sy = -Q[4], sz = Q[7];
  if (sz < 0) { sx = -sx; sy = -sy; sz = -sz; }          // A = cap facing the viewer
  const sxy = Math.hypot(sx, sy), th = Math.atan2(sy, sx);
  const [hB, eB, eA, hA] = /** @type {HTMLElement[]} */ (v.caps);
  /** @param {HTMLElement} e @param {number} ang */
  const seg = (e, ang) => {
    const d = sxy > 1e-6 ? KCAP/sxy : 9;
    e.style.display = d >= 1 ? 'none' : '';
    if (d < 1) e.style.transform = `rotate(${ang}rad) translateX(${d*r}px)`;
  };
  seg(hA, th); seg(hB, th + Math.PI);
  // each ellipse is a circle of diameter 2·ACAP·r squashed to width ·sz: sized once per radius, then only its transform changes
  const d = 2*ACAP*r;
  for (const [e, sg] of /** @type {[HTMLElement, number][]} */ ([[eA, 1], [eB, -1]])) {
    if (v.capR !== r) { e.style.width = e.style.height = d + 'px'; e.style.marginLeft = e.style.marginTop = -d/2 + 'px'; }
    e.style.transform = `translate(${sg*KCAP*sx*r}px,${sg*KCAP*sy*r}px) rotate(${th}rad) scaleX(${sz})`;
  }
  v.capR = r;
}
