// The photo beside the table it was read from: cropped to the table, with a ring where each ball of the layout would show
// in it, so a ball put in the wrong place or given the wrong number stands out. A press enlarges it round a ball.

import { el } from './scene.js';

/** @typedef {{ x: number, y: number }} Px */
/** place: where a ball at this place on the bed shows in the photo and how wide, px of a photo w by h; crop: the part with the table.
 * @typedef {{ canvas: HTMLCanvasElement, w: number, h: number, crop: { x: number, y: number, w: number, h: number }, place: (at: Px) => { x: number, y: number, d: number } }} Shot */

/** Enlarged, a ball is about this wide, px; and the photo at least this much larger than when it fits. */
const BALL = 48, LARGER = 2;

/** @param {HTMLElement} root its button */
export function createShot(root) {
  /** @type {Shot | null} */ let shot = null;
  /** The middle of the enlarged part, px of the photo, or null when all of the table shows. @type {Px | null} */ let near = null;
  /** @type {number | null} */ let picked = null;
  /** @type {import('../app/photolayout.js').LayoutModel['balls']} */ let balls = [];
  /** @type {HTMLElement[]} */ const rings = [];

  /** How the photo lies in its room. @param {Shot} s */
  const fit = ({ crop, place }) => {
    const w = root.clientWidth, h = root.clientHeight, whole = Math.min(w/crop.w, h/crop.h);
    const ds = balls.map(b => place(b).d).sort((a, b) => a - b), k = near ? Math.max(LARGER*whole, BALL/(ds[ds.length >> 1] || BALL)) : whole;
    const c = near ?? { x: crop.x + crop.w/2, y: crop.y + crop.h/2 };
    return { k, x: w/2 - c.x*k, y: h/2 - c.y*k };
  };
  return {
    /** Set the photo to show, or none. @param {Shot | null} s */
    use(s) {
      shot?.canvas.remove(); shot = s; near = null; picked = null; balls = [];
      root.hidden = !s; if (!s) return;
      s.canvas.setAttribute('aria-hidden', 'true'); root.prepend(s.canvas);
    },
    /** @param {import('../app/photolayout.js').LayoutModel} m */
    render(m) {
      if (!shot || !root.clientWidth) return;
      ({ balls } = m);
      if (m.selected !== picked) { picked = m.selected; if (near && picked != null) near = shot.place(balls[picked]); }   // follow the ball picked, but hold still while it is dragged
      const at = fit(shot), { canvas, w, h, place } = shot;
      canvas.style.width = w*at.k + 'px'; canvas.style.height = h*at.k + 'px'; canvas.style.transform = `translate(${at.x}px,${at.y}px)`;
      balls.forEach((b, i) => {
        const e = rings[i] ??= el('shotring', root, 'span'), p = place(b), d = Math.max(12, p.d*at.k + 6);
        e.dataset.id = b.id ? String(b.id) : 'Cue'; e.dataset.doubt = b.doubt ?? ''; e.toggleAttribute('data-picked', i === picked);
        e.style.width = e.style.height = d + 'px'; e.style.transform = `translate(${at.x + p.x*at.k - d/2}px,${at.y + p.y*at.k - d/2}px)`;
      });
      for (const e of rings.splice(balls.length)) e.remove();
      root.setAttribute('aria-pressed', String(!!near));
    },
    /** Enlarge the photo round the ball picked, or there when none is, or show all of the table again. @param {[number, number] | null} at client coordinates */
    enlarge(at) {
      if (!shot || !balls.length) return;
      if (near) { near = null; return; }
      const r = root.getBoundingClientRect(), f = fit(shot), ball = picked == null ? null : balls[picked];
      near = ball || !at ? shot.place(ball ?? balls[0]) : { x: (at[0] - r.left - f.x)/f.k, y: (at[1] - r.top - f.y)/f.k };
    },
  };
}
