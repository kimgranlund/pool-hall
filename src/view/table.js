// Static table: rails, castings, sights, cloth, pockets, cushions and the light map. Built once
// per resize, pocket change or ball-set change, from the same geometry the physics collides with.

import { AMB, B, CUSH, SIGHT, el, keyLight, lampValue } from './scene.js';

/** @typedef {[number,number]} Point */
/** @typedef {import('../contracts').Segment} Segment */

/**
 * Trace the cloth clockwise, cutting each slate arc between the two facings.
 * In pocket coordinates u runs across the mouth and v runs into the pocket.
 * A facing follows u = half - slope*v. Its intersection with the cushion back
 * also sets the width and tangent of the U-shaped rubber liner.
 * @param {HTMLElement} cloth @param {Mapping} M @param {Table} table
 * @param {Map<Segment,Point>} backs @param {KeyLight} light
 */
function cutBed(cloth, M, table, backs, light) {
  const { k, P } = M;
  const ox = M.X(-CUSH), oy = M.Y(P.W + CUSH);
  const angle = (/** @type {Table['pockets'][number]} */ p) => Math.atan2(p.ax, p.ay);
  let path = '';
  for (const p of [...table.pockets].sort((a,b) => angle(a)-angle(b))) {
    const tx = p.ay, ty = -p.ax;
    const jaw = table.outline.find(f => f.kind &&
      Math.hypot(f.ax-p.mx-tx*p.half, f.ay-p.my-ty*p.half) < 1e-6);
    const back = jaw && backs.get(jaw);
    if (!back) throw new Error('pocket without facing');
    const dx = back[0]-p.mx, dy = back[1]-p.my;
    const depth = dx*p.ax + dy*p.ay, width = dx*tx + dy*ty;
    const slope = (p.half-width)/depth;
    // Solve u² + (v-centre)² = r² on the facing. The near root leaves
    // exactly the model's shelf at the centre of the opening.
    const centre = p.shelf+p.r, a = 1+slope*slope, b = centre+slope*p.half;
    const lip = (b-Math.sqrt(b*b-a*(centre*centre+p.half*p.half-p.r*p.r)))/a;
    const span = p.half-slope*lip;
    /** @param {number} u @param {number} v */
    const at = (u,v) => (M.X(p.mx+tx*u+p.ax*v)-ox) + ' ' + (M.Y(p.my+ty*u+p.ay*v)-oy);
    path += (path ? 'L' : 'M') + at(-width,depth) + 'L' + at(-span,lip) +
      `A${p.r*k} ${p.r*k} 0 0 0 ${at(span,lip)}L${at(width,depth)}`;

    // Extend the liner into the casting, leaving the slate cut fixed.
    // Round the rear tangent to both facings and offset for the rubber rim.
    const reach = depth + (p.kind === 'corner' ? .035 : .022);
    const inner = p.half-slope*reach, cy = reach-inner*slope;
    const radius = inner*Math.sqrt(a), outer = radius+.011, box = p.half+.011*Math.sqrt(a);
    const h = el('hole');
    h.style.cssText = `left:${M.X(p.mx)-box*k}px;top:${M.Y(p.my)}px;width:${2*box*k}px;height:${(cy+outer)*k+1}px;` +
      `transform-origin:50% 0;transform:rotate(${angle(p)+Math.PI}rad);--rim-y:${cy*k}px;--rim-r:${outer*k}px`;
    // In the rotated box, y increases towards the back of the pocket.
    /** @param {number} r */
    const cap = r => {
      const x = r/Math.sqrt(a), y = cy+x*slope, start = x+y*slope;
      return `path("M${(box-start)*k} 0L${(box-x)*k} ${y*k}A${r*k} ${r*k} 0 0 0 ${(box+x)*k} ${y*k}L${(box+start)*k} 0Z")`;
    };
    h.style.clipPath = cap(outer);
    const well = el('hole-well',h);
    well.style.clipPath = cap(radius);
    const edge = el('hole-lip',well);
    edge.style.cssText = `height:${centre*k}px;--slate-r:${p.r*k}px`;
    // the near lip shades the side of the hole towards the light, and the far wall is lit
    const away = Math.atan2(light.y-p.my, p.mx-light.x) - angle(p) - Math.PI;
    el('hole-light',h).style.setProperty('--away', (away*180/Math.PI+90).toFixed(1)+'deg');
    cloth.before(h);
  }
  cloth.style.clipPath = `path("${path}Z")`;
}

/** Width of the cushion rubber's visible bevel along the nose and the jaw facings, m (the 1/8 in hard facing plus the nose roll). */
const BEVEL = 0.006;
/** How far the table's edge is drawn above the floor, for its own shadow, m: enough to lift it off the page. */
const DROP = 0.12;

/** @typedef {import('./scene.js').Mapping} Mapping */
/** @typedef {import('./scene.js').Lamp} Lamp */
/** @typedef {import('./scene.js').KeyLight} KeyLight */
/** @typedef {import('../contracts').Table} Table */

/**
 * @param {HTMLElement} root @param {Mapping} M @param {Table} table @param {Lamp[]} LAMPS @param {KeyLight} [light]
 * @returns {{ amb: HTMLElement, casts: HTMLElement, lampGroups: HTMLElement[], rackLines: HTMLElement[], rackArcs: HTMLElement[] }}
 */
export function buildStatic(root, M, table, LAMPS, light = keyLight(M.P)) {
  const { L, W } = M.P, k = M.k, X = M.X.bind(M), Y = M.Y.bind(M);
  root.style.setProperty('--castr', B*k + 'px');
  // the table's own shadow on the floor falls the same way as the rest
  root.style.setProperty('--floor-x', ((L/2 - light.x)/light.H*DROP*k).toFixed(1) + 'px');
  root.style.setProperty('--floor-y', ((light.y - W/2)/light.H*DROP*k).toFixed(1) + 'px');
  root.style.setProperty('--floor-soft', (light.S/light.H*DROP*1.6*k).toFixed(1) + 'px');
  el('rail', root);
  // Fixed hardware fits the widest liner. Changing the cut changes the
  // facings and liner inside the casting, leaving the timber in place.
  const corner = (B+.036)*k, side = .140*k;
  for (const x of ['left','right']) for (const y of ['top','bottom']) {
    const c = el('casting corner', root);
    c.style.cssText = `${x}:0;${y}:0;width:${corner}px;height:${corner}px;border-${y}-${x}-radius:var(--castr)`;
  }
  for (const y of ['top','bottom']) {
    const c = el('casting side', root);
    c.style.cssText = `left:${X(L/2)-side/2}px;${y}:0;width:${side}px;height:${(B-CUSH)*k+1}px;border-radius:${.004*k}px`;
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
  /** @type {Map<Segment,Point>} */
  const backs = new Map();
  // Draw each nose and its two facings as one path. The two surfaces
  // share the collision arc centres, with a smaller radius on the lit top.
  // plain ball shadows, used only without the light pass: over the cloth and its marks, under the cushions
  const casts = el('casts', root), off = (B - CUSH)*k;
  casts.style.cssText = `left:${off}px;top:${off}px;width:${(L + 2*CUSH)*k}px;height:${(W + 2*CUSH)*k}px;--off:${-off}px`;
  const cushions = el('cushions',root);
  const noses = table.outline.slice(0,6), facings = table.outline.slice(6);
  for (const s of noses) {
    /** @param {number} x @param {number} y */
    const end = (x,y) => {
      const i = facings.findIndex(f => Math.hypot(f.ax-x,f.ay-y) < 1e-6);
      if (i < 0) throw new Error('cushion without facing');
      // The first points correspond to the rounded jaw tips in facing order.
      const f = facings[i], c = table.points[i];
      /** @param {number} inset @returns {Point} */
      const back = inset => {
        const d = (CUSH-inset*(s.nx*f.nx+s.ny*f.ny))/(-s.nx*f.tx-s.ny*f.ty);
        return [x+f.tx*d-f.nx*inset,y+f.ty*d-f.ny*inset];
      };
      backs.set(f,back(0));
      return { f,c,back };
    };
    const left = end(s.ax,s.ay), right = end(s.bx,s.by);
    const sweep = s.tx*s.ny-s.ty*s.nx > 0 ? 1 : 0;
    const ang = Math.atan2(s.nx,s.ny)*180/Math.PI;
    for (const inset of [0,BEVEL]) {
      /** @param {typeof left} side */
      const jaw = ({ f,c,back }) => {
        const [x,y] = back(inset), r = c.r-inset;
        // A short return softens the cloth where it meets the casting.
        const turn = .003;
        const dir = f.tx*s.tx+f.ty*s.ty < 0 ? 1 : -1;
        return {
          seam:[x+turn*dir*s.tx,y+turn*dir*s.ty], back:[x,y],
          face:[x-turn*f.tx,y-turn*f.ty], tangent:[c.x+r*f.nx,c.y+r*f.ny],
          nose:[c.x+r*s.nx,c.y+r*s.ny], arc:`A${r*k} ${r*k} 0 0 ${sweep} `
        };
      };
      const a = jaw(left), b = jaw(right);
      const pts = [a.back,b.back,a.nose,b.nose];
      const xs = pts.map(q=>X(q[0])), ys = pts.map(q=>Y(q[1]));
      const ox = Math.min(...xs), oy = Math.min(...ys);
      /** @param {number[]} q */
      const pt = q => `${X(q[0])-ox} ${Y(q[1])-oy}`;
      const path = `M${pt(a.seam)}Q${pt(a.back)} ${pt(a.face)}L${pt(a.tangent)}${a.arc}${pt(a.nose)}` +
        `L${pt(b.nose)}${b.arc}${pt(b.tangent)}L${pt(b.face)}Q${pt(b.back)} ${pt(b.seam)}Z`;
      const c = el(inset ? 'cushion top' : 'cushion',cushions);
      c.style.cssText = `left:${ox}px;top:${oy}px;width:${Math.max(...xs)-ox}px;height:${Math.max(...ys)-oy}px;clip-path:path("${path}");--ang:${ang}deg`;
    }
  }
  cutBed(cloth,M,table,backs,light);
  // light map: (ambient + sum of lamps x visibility) multiplied onto everything below
  const lm = el('lightmap', root);
  const amb = el('lgroup', lm); amb.style.background = `rgb(${Array(3).fill(Math.round(AMB*255))})`;
  const lampGroups = LAMPS.map(lamp => {
    const g = el('lgroup', lm);
    const stops = [0, 0.2, 0.4, 0.6, 0.8, 1.0, 1.3, 1.7, 2.2].map(d => `rgb(${Array(3).fill(Math.round(lampValue(lamp, d)*255))}) ${(d*k).toFixed(0)}px`);
    g.style.background = `radial-gradient(circle at ${X(lamp.x)}px ${Y(lamp.y)}px, ${stops.join(',')})`;
    return g;
  });
  return { amb, casts, lampGroups, rackLines, rackArcs };
}
