// Scene constants and the world-to-pixel mapping shared by the view modules.

/** @typedef {import('../contracts').Params} Params */

/** Metres behind the cushion nose. Centre the pearl sights on the exposed timber. */
export const CUSH = 0.05, SIGHT = 0.0937, B = CUSH + 2*(SIGHT - CUSH);
/** WPA spec 15: fixture at least 40 in (1.02 m) up. The spec asks for even light; this table keeps a brighter key over the centre on purpose, for the look. */
/** @typedef {{ x: number, y: number, H: number, S: number, I: number }} Lamp */
/** The two outer shades light the ends of the bed while the centre stays slightly brighter.
 *  S is the shade diameter, which sets the softness of each shadow's penumbra. */
/** @param {Params} P @returns {Lamp[]} */
export const lamps = P => [   // 0.75 m apart on 9 ft
  { x: P.L/2 - 0.75*P.L/2.54, y: P.W/2, H: 1.02, S: 0.5, I: 0.19 },
  { x: P.L/2, y: P.W/2, H: 1.02, S: 0.5, I: 0.23 },
  { x: P.L/2 + 0.75*P.L/2.54, y: P.W/2, H: 1.02, S: 0.5, I: 0.19 },
];
export const AMB = 0.44;
/** Eye height over the cloth for drawing a ball in the air: a ball z up is drawn EYE/(EYE - z) times larger (m). */
export const EYE = 1.6;
/** The one light behind every shadow: balls, cue, cushions, pockets and the table's own, and each ball's highlight and
 *  dark side (Kim, 28 Dec 2026). It is broad (S is its width), so a shadow is sharp where the thing touches the cloth
 *  and softer the higher it is. It hangs beyond one rail: up and to the left on screen, flat or `turned` (an upright
 *  phone), where it is higher and as much wider, as the table then runs away from it lengthwise. */
/** @typedef {{ x: number, y: number, H: number, S: number }} KeyLight */
/** @param {Params} P @param {boolean} [turned] @returns {KeyLight} */
export const keyLight = (P, turned = false) => turned ? { x: P.L + 0.4, y: P.W/2 + 0.5, H: 3.8, S: 1.78 } : { x: P.L/2 - 0.5, y: P.W + 0.7, H: 3.2, S: 1.5 };
/** @param {Lamp} lamp @param {number} d horizontal distance from the lamp, m */
export function lampValue(lamp, d) { return lamp.I * Math.pow(lamp.H*lamp.H/(d*d + lamp.H*lamp.H), 1.5); }

/**
 * The ball sets: Aramith Pro style (pink 4, teal 6, brown 7), traditional, Aramith Tournament Black (light purple 5,
 * light green 6, black where other stripes are ivory) and Brunswick Centennial (the old colours on a warmer ivory). The
 * last two sets' shades are read off product photos by eye.
 * `ends` is the colour past a stripe's band, ivory when a set gives none; `ring` draws a broken black ring round each
 * number; `dart` draws a closed one with a wedge in from each side, and puts a stripe's numbers on its ivory ends, not
 * its band; `spot` is the cue ball's dots, red when a set gives none. One line a set: tests/tokens.test.js reads them.
 * @typedef {{ colors: Record<number, string>, ivory: string, ends?: string, ring?: boolean, dart?: boolean, spot?: string }} BallSet
 */
/** @type {Record<'traditional' | 'aramith' | 'black' | 'centennial', BallSet>} */
export const SETS = {
  traditional: { colors: { 1:'#f3bd18', 2:'#1d47b8', 3:'#d0261c', 4:'#4a2d8f', 5:'#ee6a17', 6:'#17764a', 7:'#8a1c24', 8:'#121212' }, ivory:'#f4f1ea' },
  aramith:     { colors: { 1:'#f6b40e', 2:'#1f3fae', 3:'#d9241f', 4:'#e8508a', 5:'#f2731c', 6:'#0f7a66', 7:'#8a5320', 8:'#141414' }, ivory:'#f1ead2' },
  black:       { colors: { 1:'#f5ae1e', 2:'#17429f', 3:'#d4151d', 4:'#ee6a8f', 5:'#6b45b0', 6:'#3fae80', 7:'#92591f', 8:'#111113' }, ivory:'#f2f0df', ends:'#111113', ring: true, spot:'#16161a' },
  centennial:  { colors: { 1:'#f2a91c', 2:'#1b56b4', 3:'#dc241c', 4:'#3f227c', 5:'#f2651e', 6:'#17694a', 7:'#7d1521', 8:'#131211' }, ivory:'#eee4c6', dart: true, spot:'#1f5f8a' },
};
/** @param {BallSet} set @param {number} id */
export const colorOf = (set, id) => set.colors[id > 8 ? id - 8 : id];
/** The colour past a stripe's band. @param {BallSet} set */
export const endsOf = set => set.ends ?? set.ivory;

/** World metres to table pixels at `k` px per metre. Screen y runs down, world y up. */
export class Mapping {
  /** @param {Params} P @param {number} k */
  constructor(P, k) { this.P = P; this.k = k; this.r = P.R*k; }
  /** @param {number} x */ X(x) { return (x + B)*this.k; }
  /** @param {number} y */ Y(y) { return (this.P.W - y + B)*this.k; }
  /** Pixel offset inside the table element back to world metres. @param {number} px @param {number} py @returns {[number, number]} */
  toWorld(px, py) { return [px/this.k - B, this.P.W - (py/this.k - B)]; }
}

/** @param {string} cls @param {Element | null} [parent] @param {string} [tag] @returns {HTMLElement} */
export function el(cls, parent, tag = 'div') { const e = document.createElement(tag); if (cls) e.className = cls; if (parent) parent.appendChild(e); return e; }
/** @typedef {{ edges: [number, number, number, number][], arcs: { cx: number, cy: number, r: number, from: number, span: number }[] }} RoundedPoly */
/**
 * A closed polygon with each corner replaced by an arc of radius r tangent to both edges (world metres;
 * arc angles in world radians, counter-clockwise from +x, `from` to `from + span`). Throws when r is too
 * large for an edge, so a bad radius fails loudly instead of drawing crossed lines.
 * @param {readonly (readonly [number, number])[]} poly @param {number} r @returns {RoundedPoly}
 */
export function roundCorners(poly, r) {
  const n = poly.length;
  /** @type {RoundedPoly} */ const out = { edges: [], arcs: [] };
  /** @type {[number, number][][]} */ const tan = [];   // per corner: [tangent point on the edge in, on the edge out]
  for (let i = 0; i < n; i++) {
    const p = poly[i], a = poly[(i + n - 1) % n], b = poly[(i + 1) % n];
    const ux = a[0] - p[0], uy = a[1] - p[1], ul = Math.hypot(ux, uy), vx = b[0] - p[0], vy = b[1] - p[1], vl = Math.hypot(vx, vy);
    const half = Math.acos(Math.max(-1, Math.min(1, (ux*vx + uy*vy)/(ul*vl))))/2, t = r/Math.tan(half);
    if (2*t > Math.min(ul, vl) + 1e-12) throw new Error(`roundCorners: radius ${r} too large for corner ${i}`);
    const bx = ux/ul + vx/vl, by = uy/ul + vy/vl, bl = Math.hypot(bx, by), c = r/Math.sin(half);
    const cx = p[0] + bx/bl*c, cy = p[1] + by/bl*c, span = Math.PI - 2*half;
    out.arcs.push({ cx, cy, r, from: Math.atan2(-by, -bx) - span/2, span });
    tan.push([[p[0] + ux/ul*t, p[1] + uy/ul*t], [p[0] + vx/vl*t, p[1] + vy/vl*t]]);
  }
  for (let i = 0; i < n; i++) { const s = tan[i][1], e = tan[(i + 1) % n][0]; out.edges.push([s[0], s[1], e[0], e[1]]); }
  return out;
}
/** Place an outlined circle element as the arc of `a` (its border masked to the arc), matching line()'s 1-px stroke.
 *  @param {Mapping} M @param {HTMLElement} e @param {RoundedPoly['arcs'][number]} a */
export function arc(M, e, a) {
  const r = a.r*M.k, cx = M.X(a.cx), cy = M.Y(a.cy), deg = 180/Math.PI;
  // screen y runs down, so world ccw [from, from + span] is screen clockwise from -(from + span); conic 0deg points up
  const start = -(a.from + a.span)*deg + 90, m = `conic-gradient(from ${start}deg,#000 0 ${a.span*deg}deg,transparent 0)`;
  e.style.cssText += `;left:${cx - r - 0.5}px;top:${cy - r}px;width:${2*r + 1}px;height:${2*r + 1}px;-webkit-mask:${m};mask:${m}`;
}
/** Position a 1-px-high element as a line between two world points. */
/** @param {Mapping} M @param {HTMLElement} e @param {number} x1 @param {number} y1 @param {number} x2 @param {number} y2 */
export function line(M, e, x1, y1, x2, y2) {
  const sx = M.X(x1), sy = M.Y(y1), ex = M.X(x2), ey = M.Y(y2);
  e.style.width = Math.hypot(ex - sx, ey - sy) + 'px';
  e.style.transform = `translate3d(${sx}px,${sy}px,0) rotate(${Math.atan2(ey - sy, ex - sx)}rad)`;
}
// The rules and saved shots name pockets on the flat table. Rotate each name
// once, at the same boundary that maps table coordinates to screen pixels.
const TURNED_POCKETS = new Map([
  ['bottom-left corner', 'bottom-right corner'], ['bottom-right corner', 'top-right corner'],
  ['top-left corner', 'bottom-left corner'], ['top-right corner', 'top-left corner'],
  ['bottom side', 'right side'], ['top side', 'left side']
]);
const POCKET_NAMES = new RegExp([...TURNED_POCKETS.keys()].join('|'), 'g');
/** Pocket names in a text, as the table lies when it is turned on its side. @param {string} text */
export const turnedPockets = text => text.replace(POCKET_NAMES, name => TURNED_POCKETS.get(name) ?? name);
