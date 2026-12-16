// Table geometry: cushion nose segments, jaw facings with rounded tips, and pocket drop zones.

import { POCKETS } from './params.js';

/** @typedef {import('../contracts').Params} Params */
/** @typedef {import('../contracts').PocketCut} PocketCut */
/** @typedef {import('../contracts').Table} Table */
/** @typedef {import('../contracts').Segment} Segment */
/** @typedef {import('../contracts').Pocket} Pocket */

const NAMES = ['bottom-left corner', 'bottom-right corner', 'top-left corner', 'top-right corner', 'bottom side', 'top side'];

/**
 * Place a pocket's drawn hole so its nearest edge is the slate lip: the centre lies shelf + r behind the mouth chord,
 * on the pocket axis, as pooltool places its pocket circles (layout.py create_pocket_table_pockets: side centre
 * side_pocket_depth behind the cushion line). The hole the player sees is then exactly where a ball's centre has to
 * reach to drop, so a ball resting short of it is a hanger and looks like one.
 * @param {Omit<Pocket, 'i' | 'name' | 'x' | 'y'>} p @returns {Omit<Pocket, 'i' | 'name'>}
 */
function hole(p) {
  const d = p.shelf + p.r;
  return { x: p.mx + p.ax*d, y: p.my + p.ay*d, ...p };
}

/** @param {Params} P @param {PocketCut} [cfg] @returns {Table} */
export function buildTable(P, cfg = POCKETS.regulation) {
  const { L, W } = P;
  const dc = cfg.corner*0.0254/Math.SQRT2;   // corner jaw distance from the corner along each rail
  const sp = cfg.side*0.0254/2;              // side jaw half-width
  /** @type {Segment[]} */ const segs = [];
  /** @type {Omit<Pocket, 'i' | 'name'>[]} */ const raw = [];
  /** @param {number} ax @param {number} ay @param {number} bx @param {number} by @param {number} rx @param {number} ry @param {Segment['kind']} [kind] */
  const seg = (ax, ay, bx, by, rx, ry, kind) => {
    const dx = bx-ax, dy = by-ay, l = Math.hypot(dx, dy);
    let nx = -dy/l, ny = dx/l;
    if ((rx-ax)*nx + (ry-ay)*ny < 0) { nx = -nx; ny = -ny; }
    /** @type {Segment} */ const s = { ax, ay, bx, by, nx, ny, tx: dx/l, ty: dy/l, len: l };
    if (kind) s.kind = kind;
    segs.push(s);
  };
  // nose lines
  seg(dc, 0, L/2-sp, 0, L/2, W/2); seg(L/2+sp, 0, L-dc, 0, L/2, W/2);
  seg(dc, W, L/2-sp, W, L/2, W/2); seg(L/2+sp, W, L-dc, W, L/2, W/2);
  seg(0, dc, 0, W-dc, L/2, W/2);   seg(L, dc, L, W-dc, L/2, W/2);
  // corner facings: 142 deg cut angle -> 38 deg off the rail line
  const c38 = Math.cos(38*Math.PI/180), s38 = Math.sin(38*Math.PI/180), fl = 0.07;
  for (const [cx, cy] of [[0,0],[L,0],[0,W],[L,W]]) {
    const sx = cx === 0 ? 1 : -1, sy = cy === 0 ? 1 : -1;
    const rx = cx - sx*0.03, ry = cy - sy*0.03;
    const A = [cx+sx*dc, cy], B = [cx, cy+sy*dc];
    seg(A[0], A[1], A[0]-sx*c38*fl, A[1]-sy*s38*fl, rx, ry, 'corner');
    seg(B[0], B[1], B[0]-sx*s38*fl, B[1]-sy*c38*fl, rx, ry, 'corner');
    // drop rule: the ball falls once its centre passes the slate lip, a shelf of 1.5 in behind the mouth
    // (WPA corner shelf 1-2.25 in; OpenBilliards/pooltool WPA default 36.9 mm)
    raw.push(hole({ kind: 'corner', r: 0.062*cfg.corner/4.5,
      mx: cx + sx*dc/2, my: cy + sy*dc/2, ax: -sx*Math.SQRT1_2, ay: -sy*Math.SQRT1_2, shelf: 0.0381, half: dc*Math.SQRT1_2 }));
  }
  // side facings: 104 deg cut angle -> 76 deg off the rail line
  const c76 = Math.cos(76*Math.PI/180), s76 = Math.sin(76*Math.PI/180), fs = 0.05;
  for (const cy of [0, W]) {
    const sy = cy === 0 ? 1 : -1, rx = L/2, ry = cy - sy*0.03;
    seg(L/2-sp, cy, L/2-sp+c76*fs, cy-sy*s76*fs, rx, ry, 'side');
    seg(L/2+sp, cy, L/2+sp-c76*fs, cy-sy*s76*fs, rx, ry, 'side');
    // side shelf 3/16 in (WPA 0-0.375 in; OpenBilliards/pooltool WPA default 4 mm)
    raw.push(hole({ kind: 'side', r: 0.064*cfg.side/5, mx: L/2, my: cy, ax: 0, ay: -sy, shelf: 0.0048, half: sp }));
  }
  /** @type {Pocket[]} */
  const pockets = raw.map((p, i) => ({ ...p, i, name: NAMES[i] }));
  // Rounded jaw tips. A real cushion nose rolls round into the facing; a knife-edge tip turns the
  // lightest touch into a big deflection. Radii: pooltool / OpenBilliards WPA default table
  // (corner 20.95 mm, side 7.95 mm; table.rs PocketTableSpec). Each tip becomes an arc tangent to
  // the nose line and the facing; the segments are trimmed back to the tangent points.
  const outline = segs.map(q => ({ ...q }));
  const noses = segs.slice(0, 6), facings = segs.slice(6);
  /** @type {Table['arcs']} */ const arcs = [];
  /** @type {Table['points']} */ const points = [];
  /** @param {number} x @param {number} y @param {number} u @param {number} v */
  const near = (x, y, u, v) => Math.hypot(x - u, y - v) < 1e-9;
  for (const f of facings) {
    const nose = noses.find(q => near(q.ax, q.ay, f.ax, f.ay) || near(q.bx, q.by, f.ax, f.ay));
    if (!nose) throw new Error('facing without a nose');
    const atA = near(nose.ax, nose.ay, f.ax, f.ay), r = f.kind === 'side' ? 0.00795 : 0.02095;
    // centre c: (c-T)·n1 = -r and (c-T)·n2 = -r, i.e. r behind both lines
    const n1 = [nose.nx, nose.ny], n2 = [f.nx, f.ny], det = n1[0]*n2[1] - n1[1]*n2[0];
    const cx = f.ax + (-r*n2[1] + r*n1[1])/det, cy = f.ay + (-n1[0]*r + n2[0]*r)/det;
    const T1 = [cx + r*n1[0], cy + r*n1[1]], T2 = [cx + r*n2[0], cy + r*n2[1]];
    const tip = outline[segs.indexOf(f)];
    if (atA) { nose.ax = T1[0]; nose.ay = T1[1]; } else { nose.bx = T1[0]; nose.by = T1[1]; }
    nose.len = Math.hypot(nose.bx - nose.ax, nose.by - nose.ay);
    f.ax = T2[0]; f.ay = T2[1]; f.len = Math.hypot(f.bx - f.ax, f.by - f.ay);
    points.push({ x: cx, y: cy, r });
    // drawing polyline from the facing tangent to the nose tangent
    const a0 = Math.atan2(n2[1], n2[0]); let da = Math.atan2(n1[1], n1[0]) - a0; da = Math.atan2(Math.sin(da), Math.cos(da));
    arcs.push({ tip: [tip.ax, tip.ay], pts: Array.from({ length: 7 }, (_, i) => /** @type {[number, number]} */ ([cx + r*Math.cos(a0 + da*i/6), cy + r*Math.sin(a0 + da*i/6)])) });
  }
  for (const f of facings) points.push({ x: f.bx, y: f.by, r: 0 });
  return { segs, outline, arcs, points, pockets, cfg };
}
