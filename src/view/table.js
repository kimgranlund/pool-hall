// Static table: rails, castings, sights, cloth, pockets, cushions and the light map. Built once
// per resize, pocket change or ball-set change, from the same geometry the physics collides with.

import { AMB, B, CUSH, SIGHT, el, lampValue } from './scene.js';

/** Width of the cushion rubber's visible bevel along the nose and the jaw facings, m (the 1/8 in hard facing plus the nose roll). */
const BEVEL = 0.006;

/** @typedef {import('./scene.js').Mapping} Mapping */
/** @typedef {import('./scene.js').Lamp} Lamp */
/** @typedef {import('../contracts').Table} Table */

/** @param {Mapping} M @param {[number, number][]} pts @param {number} ox @param {number} oy */
function polyCSS(M, pts, ox, oy) { return 'polygon(' + pts.map(([x, y]) => `${(M.X(x)-ox).toFixed(1)}px ${(M.Y(y)-oy).toFixed(1)}px`).join(',') + ')'; }

/**
 * @param {HTMLElement} root @param {Mapping} M @param {Table} table @param {Lamp[]} LAMPS
 * @returns {{ amb: HTMLElement, lampGroups: HTMLElement[], rackLines: HTMLElement[], rackArcs: HTMLElement[] }}
 */
export function buildStatic(root, M, table, LAMPS) {
  const { L, W } = M.P, k = M.k, X = M.X.bind(M), Y = M.Y.bind(M);
  root.style.setProperty('--castr', 0.11*k + 'px');   // the rail's outer corners follow the castings' curve
  el('rail', root);
  // castings: corner pieces wrap the rail corners, side pieces straddle the side pockets
  for (const [cx, cy] of [[0,0],[L,0],[0,W],[L,W]]) {
    const c = el('casting corner', root), s = (B + 0.1)*k, sx = cx ? 1 : -1, sy = cy ? -1 : 1;
    c.style.cssText = `left:${X(cx) - (sx < 0 ? B*k : 0.1*k)}px;top:${Y(cy) - (sy > 0 ? 0.1*k : B*k)}px;width:${s}px;height:${s}px;` +
      `border-${sy > 0 ? 'bottom' : 'top'}-${sx < 0 ? 'left' : 'right'}-radius:var(--castr)`;
  }
  for (const cy of [0, W]) {
    const c = el('casting side', root), w = 0.26*k, h = B*k + 0.03*k;
    c.style.cssText = `left:${X(L/2) - w/2}px;top:${cy ? Y(cy) - B*k : Y(cy) - 0.03*k}px;width:${w}px;height:${h}px;border-radius:${cy ? `${0.05*k}px ${0.05*k}px 0 0` : `0 0 ${0.05*k}px ${0.05*k}px`}`;
  }
  // pearl sights: 18, 12.5 in apart, centred 3 11/16 in behind the cushion nose (WPA spec 6)
  /** @param {number} x @param {number} y @param {number} rot */
  const sight = (x, y, rot) => { const d = el('sight', root); d.style.left = X(x) + 'px'; d.style.top = Y(y) + 'px'; d.style.rotate = rot + 'deg'; };
  for (let i = 1; i < 8; i++) if (i !== 4) for (const y of [-SIGHT, W + SIGHT]) sight(i*L/8, y, 0);
  for (let j = 1; j < 4; j++) for (const x of [-SIGHT, L + SIGHT]) sight(x, j*W/4, 90);
  const cloth = el('cloth', root);
  cloth.style.cssText = `left:${X(-CUSH)}px;top:${Y(W + CUSH)}px;width:${(L + 2*CUSH)*k}px;height:${(W + 2*CUSH)*k}px`;
  // foot spot and head spot stickers
  for (const [x, cls] of /** @type {[number, string][]} */ ([[3*L/4, 'spotmark foot'], [L/4, 'spotmark']])) { const m = el(cls, root); m.style.left = X(x) + 'px'; m.style.top = Y(W/2) + 'px'; }
  // the rack outline (14.1): three chalk lines and three rounded corners, placed by the view when the game has one
  const rackLines = [0, 1, 2].map(() => { const e = el('rackline', root); e.style.display = 'none'; return e; });
  const rackArcs = [0, 1, 2].map(() => { const e = el('rackarc', root); e.style.display = 'none'; return e; });
  // drop pockets with rubber liners
  for (const p of table.pockets) {
    const h = el('hole', root), d = 2*p.r*k;
    h.style.cssText = `left:${X(p.x) - d/2}px;top:${Y(p.y) - d/2}px;width:${d}px;height:${d}px`;
  }
  // cushions: nose segment + its two facings, cut straight through to the back line, so each jaw reads as
  // one solid angled wedge. Two layers: the whole cushion (its darker rubber bevel shows round the edge)
  // and, inset by BEVEL from the nose and the facings, the lit top.
  const cushions = el('cushions', root);   // one parent, so a single drop-shadow filter follows every clipped cushion
  const segs = table.outline, noses = segs.slice(0, 6), facings = segs.slice(6), arcs = table.arcs;
  /** @param {readonly number[]} p @param {readonly number[]} q */
  const near = (p, q) => Math.hypot(p[0]-q[0], p[1]-q[1]) < 1e-6;
  /** @param {[number, number]} T @returns {[number, number][]} */
  const arcAt = T => (arcs.find(a => near(a.tip, T)) || { pts: [T] }).pts;
  /** where line p + t·d meets the line through q with normal n @param {[number, number]} p @param {[number, number]} d @param {[number, number]} q @param {[number, number]} n @returns {[number, number]} */
  const meet = (p, d, q, n) => { const t = ((q[0]-p[0])*n[0] + (q[1]-p[1])*n[1])/(d[0]*n[0] + d[1]*n[1]); return [p[0] + d[0]*t, p[1] + d[1]*t]; };
  /** @param {[number, number][]} pts @param {string} cls @param {number} ang */
  const poly = (pts, cls, ang) => {
    const xs = pts.map(p => X(p[0])), ys = pts.map(p => Y(p[1])), ox = Math.min(...xs), oy = Math.min(...ys);
    const c = el(cls, cushions);
    c.style.cssText = `left:${ox}px;top:${oy}px;width:${Math.max(...xs)-ox}px;height:${Math.max(...ys)-oy}px;clip-path:${polyCSS(M, pts, ox, oy)};--ang:${ang}deg`;
  };
  for (const s of noses) {
    /** @type {[number, number]} */ const A = [s.ax, s.ay];
    /** @type {[number, number]} */ const Bp = [s.bx, s.by];
    const fa = facings.find(f => near([f.ax, f.ay], A)), fb = facings.find(f => near([f.ax, f.ay], Bp));
    if (!fa || !fb) throw new Error('cushion without facings');
    /** @type {[number, number]} */ const n = [s.nx, s.ny];
    /** @type {[number, number]} */ const backQ = [s.ax - n[0]*CUSH, s.ay - n[1]*CUSH];
    /** a facing's line from the jaw tip, and the same line moved d into the cushion @param {typeof fa} f @param {number} d @returns {{ p: [number, number], d: [number, number] }} */
    const fline = (f, d) => ({ p: [f.ax - f.nx*d, f.ay - f.ny*d], d: [f.tx, f.ty] });
    /** @param {typeof fa} f @param {number} d @returns {[number, number]} */
    const atBack = (f, d) => { const l = fline(f, d); return meet(l.p, l.d, backQ, n); };
    const ang = Math.atan2(s.nx, s.ny) * 180/Math.PI;   // gradient from back toward the nose, in screen terms
    poly([atBack(fa, 0), ...arcAt(A), ...arcAt(Bp).slice().reverse(), atBack(fb, 0)], 'cushion', ang);
    // lit top: the nose line and both facing lines moved BEVEL inward
    /** @type {[number, number]} */ const nq = [s.ax - n[0]*BEVEL, s.ay - n[1]*BEVEL];
    /** @param {typeof fa} f @returns {[number, number]} */
    const tipIn = f => { const l = fline(f, BEVEL); return meet(l.p, l.d, nq, n); };
    poly([atBack(fa, BEVEL), tipIn(fa), tipIn(fb), atBack(fb, BEVEL)], 'cushion top', ang);
  }
  // light map: (ambient + sum of lamps x visibility) multiplied onto everything below
  const lm = el('lightmap', root);
  const amb = el('lgroup', lm); amb.style.background = `rgb(${Array(3).fill(Math.round(AMB*255))})`;
  const lampGroups = LAMPS.map(lamp => {
    const g = el('lgroup', lm);
    const stops = [0, 0.2, 0.4, 0.6, 0.8, 1.0, 1.3, 1.7, 2.2].map(d => `rgb(${Array(3).fill(Math.round(lampValue(lamp, d)*255))}) ${(d*k).toFixed(0)}px`);
    g.style.background = `radial-gradient(circle at ${X(lamp.x)}px ${Y(lamp.y)}px, ${stops.join(',')})`;
    return g;
  });
  const ao = el('railao', amb);
  ao.style.cssText = `left:${X(-CUSH)}px;top:${Y(W + CUSH)}px;width:${(L + 2*CUSH)*k}px;height:${(W + 2*CUSH)*k}px`;
  return { amb, lampGroups, rackLines, rackArcs };
}
