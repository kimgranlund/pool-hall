// The photo a player chose: turned upright and scaled, then cut into the pictures Claude is sent (src/app/photoread.js
// says which), its grey bytes for the solver, and the canvas the check shows.

/** @typedef {import('../app/photoread.js').Rect} Rect */
/** @typedef {import('../app/photoread.js').Photo<Blob> & { canvas: HTMLCanvasElement, gray: () => Uint8Array }} Picture */

/** The photo's own frame, in which every mark is given: the longest side the solver's limits were set at, px. */
const FRAME = 1920;
/** The longest side kept, so that a small ball is enlarged from real pixels, px. */
const KEPT = 3200;
/** The most Claude is sent in one picture. Under the platform's own limit (about 1.2 MP), so it never rescales one and pixels stay ours. */
const MAX_AREA = 1.15e6, MAX_SIDE = 1500;
/** A small photo is enlarged at most this much: more adds nothing to see. */
const ENLARGE = 2;
const CELL = 220, COLS = 5, GAP = 8, HEAD = 26;

/** @param {number} w @param {number} h @returns {[HTMLCanvasElement, CanvasRenderingContext2D]} */
function canvasOf(w, h) {
  const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h));
  const g = /** @type {CanvasRenderingContext2D} */ (c.getContext('2d')); g.fillStyle = '#222'; g.fillRect(0, 0, c.width, c.height); g.imageSmoothingQuality = 'high'; return [c, g];
}
/** @param {HTMLCanvasElement} c @returns {Promise<Blob>} */
const jpeg = c => new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(new Error('no picture')), 'image/jpeg', 0.92));

/** Rejects when the file is no picture this browser can open. @param {Blob} file @returns {Promise<Picture>} */
export async function openPicture(file) {
  const img = await createImageBitmap(file, { imageOrientation: 'from-image' }), long = Math.max(img.width, img.height);
  const [canvas, g] = canvasOf(img.width*Math.min(1, KEPT/long), img.height*Math.min(1, KEPT/long));
  g.drawImage(img, 0, 0, canvas.width, canvas.height); img.close();
  const s = Math.max(1, Math.max(canvas.width, canvas.height)/FRAME), w = Math.round(canvas.width/s), h = Math.round(canvas.height/s);
  return {
    w, h, canvas,
    async piece(r) {
      const k = Math.min(ENLARGE*s, MAX_SIDE/Math.max(r.w, r.h), Math.sqrt(MAX_AREA/(r.w*r.h)));
      const [c, to] = canvasOf(r.w*k, r.h*k); to.drawImage(canvas, r.x*s, r.y*s, r.w*s, r.h*s, 0, 0, c.width, c.height);
      return { blob: await jpeg(c), w: c.width, h: c.height, x: r.x, y: r.y, k: r.w/c.width };
    },
    cells(at) {
      const [c, to] = canvasOf(COLS*(CELL + GAP) + GAP, Math.ceil(at.length/COLS)*(CELL + HEAD) + GAP);
      to.fillStyle = '#fff'; to.font = 'bold 20px sans-serif'; to.textAlign = 'center';
      at.forEach(({ x, y, half }, i) => {
        const px = GAP + (i % COLS)*(CELL + GAP), py = HEAD + Math.floor(i/COLS)*(CELL + HEAD);
        to.fillText(String(i + 1), px + CELL/2, py - 6);
        to.drawImage(canvas, (x - half)*s, (y - half)*s, 2*half*s, 2*half*s, px, py, CELL, CELL);
      });
      return jpeg(c);
    },
    gray() {
      const [c, to] = canvasOf(w, h); to.drawImage(canvas, 0, 0, c.width, c.height);
      const { data } = to.getImageData(0, 0, w, h), out = new Uint8Array(w*h);
      for (let i = 0; i < out.length; i++) out[i] = 0.299*data[4*i] + 0.587*data[4*i + 1] + 0.114*data[4*i + 2] + 0.5;
      return out;
    },
  };
}
