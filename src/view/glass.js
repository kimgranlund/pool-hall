// Liquid glass: a pane with a rounded edge that bends what lies behind it, as a lens does. The bend is worked out from the
// edge's shape by Snell's law, stored as a picture, and applied by an SVG filter to a copy of the backdrop.
// A copy, because Safari ignores an SVG filter in `backdrop-filter` (WebKit bug 245510) but draws it as a plain `filter`.

/** Glass against air. */
const INDEX = 1.5;
/** Pixels of the picture per CSS pixel. */
const FINE = 1.5;
/** Where the light comes from on screen, up and to the left, as the table's key light does. */
const LIGHT = [-Math.SQRT1_2, -Math.SQRT1_2];

/** @typedef {{ w: number, h: number, r: number, bevel: number, depth: number }} Pane its size, corner radius, how far in the curved edge reaches and how thick the glass is, all px */
/** @typedef {{ side: number, map: string, shine: string, scale: number }} Lens `map` (of the square the filter runs on, `side` px, the pane in its middle) and `shine` (of the pane) are image URLs; `scale` is the bend in parts of that square */

/**
 * How far sideways the backdrop shows, `d` px in from the edge of a pane, always towards the middle.
 * The edge is a squircle, height = (1 - (1 - t)^4)^(1/4), which meets the flat top without a crease.
 * @param {number} d @param {Pick<Pane, 'bevel' | 'depth'>} pane
 */
export function bend(d, { bevel, depth }) {
  const t = d/bevel;
  if (t >= 1 || t < 0) return 0;
  const s = 1 - t, high = (1 - s**4)**.25, slope = depth/bevel*s**3/Math.max(high, 1e-3)**3;
  const into = Math.atan(slope), out = Math.asin(Math.sin(into)/INDEX);
  return high*depth*Math.tan(into - out);
}

/** Distance in from the edge of a rounded box, and the way straight in. @param {number} x @param {number} y @param {Pane} pane @returns {[number, number, number]} */
export function inset(x, y, { w, h, r }) {
  const px = x - w/2, py = y - h/2, qx = Math.abs(px) - (w/2 - r), qy = Math.abs(py) - (h/2 - r);
  const sx = px < 0 ? 1 : -1, sy = py < 0 ? 1 : -1;
  if (qx > 0 && qy > 0) { const far = Math.hypot(qx, qy); return [r - far, sx*qx/far, sy*qy/far]; }
  return qx > qy ? [r - qx, sx, 0] : [r - qy, 0, sy];
}

/** The bend and the light on the edge of one pane, as pictures. @param {Pane} pane @returns {Lens} */
export function makeLens(pane) {
  const { w, h, bevel } = pane, side = Math.max(w, h);
  let most = 0;
  for (let i = 0; i <= 100; i++) most = Math.max(most, bend(i*bevel/100, pane));
  /** @param {number} wide @param {number} high @param {(p: Uint8ClampedArray, i: number, d: number, nx: number, ny: number) => void} dot */
  const paint = (wide, high, dot) => {
    const c = document.createElement('canvas'), W = c.width = Math.round(wide*FINE), H = c.height = Math.round(high*FINE);
    const g = /** @type {CanvasRenderingContext2D} */ (c.getContext('2d')), img = g.createImageData(W, H);
    for (let j = 0, i = 0; j < H; j++) for (let k = 0; k < W; k++, i += 4) dot(img.data, i, ...inset((k + .5)/FINE - (wide - w)/2, (j + .5)/FINE - (high - h)/2, pane));
    g.putImageData(img, 0, 0);
    return c.toDataURL();
  };
  return {
    side, scale: 2*most/side,
    map: paint(side, side, (p, i, d, nx, ny) => { const b = 127.5*bend(d, pane)/most; p[i] = 127.5 + b*nx; p[i + 1] = 127.5 + b*ny; p[i + 3] = 255; }),
    // the edge catches the light where it faces it, and again on the far side, where the light leaves the glass
    shine: paint(w, h, (p, i, d, nx, ny) => {
      if (d < 0 || d > bevel) return;
      const face = -(nx*LIGHT[0] + ny*LIGHT[1]), lit = face > 0 ? face**2 : .7*face**2, near = Math.min(1, d*2);
      p[i] = p[i + 1] = p[i + 2] = 255;
      p[i + 3] = 255*Math.min(1, near*(.12 + .88*lit)*Math.exp(-d/1.1) + .22*lit*(1 - d/bevel)**2);
    }),
  };
}

/**
 * The filter for a lens: red, green and blue bend by slightly different amounts, and the flat middle is softened.
 * Every length is in parts of the box, as WebKit draws nothing for a filter in pixels on an HTML element. The box is a square, as
 * engines differ on what such a part is along each side of any other box.
 * @param {string} id @param {Lens} lens @param {number} [blur] px
 */
export const lensFilter = (id, { side, map, scale }, blur = 1.2) => {
  const only = ['1 0 0 0 0 0 0 0 0 0 0 0 0 0 0', '0 0 0 0 0 0 1 0 0 0 0 0 0 0 0', '0 0 0 0 0 0 0 0 0 0 0 0 1 0 0'];
  return `<filter id="${id}" primitiveUnits="objectBoundingBox" x="0" y="0" width="1" height="1" color-interpolation-filters="sRGB">` +
    `<feImage href="${map}" x="0" y="0" width="1" height="1" preserveAspectRatio="none" result="map"/>` +
    `<feGaussianBlur in="SourceGraphic" stdDeviation="${blur/side}" result="soft"/>` +
    only.map((m, i) => `<feDisplacementMap in="soft" in2="map" scale="${(scale*(1 + .06*i)).toFixed(5)}" xChannelSelector="R" yChannelSelector="G"/><feColorMatrix values="${m} 0 0 0 1 0" result="c${i}"/>`).join('') +
    '<feBlend in="c0" in2="c1" mode="screen" result="c01"/><feBlend in="c01" in2="c2" mode="screen"/></filter>';
};
