// Moving the balls read from a photo by hand: a press picks the nearest ball, a drag or an arrow key moves it. The layout
// check and the phone's photo page both take it from here.

import { FINE, screenToWorldStep } from './gestures.js';

/** @typedef {import('../app/photolayout.js').LayoutCheck} LayoutCheck */
/** One arrow press moves a ball this far, m; Shift takes a tenth. */
export const NUDGE = 0.005;
/** How near a press must be to pick a ball, px: half of a 48 px target. A press moves the ball only past SLOP px. */
const REACH = 24, SLOP = 3;
/** @type {Readonly<Record<string, [number, number]>>} */
const ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };

/** @param {HTMLElement} stage holds the table and its ball marks (`data-i`) @param {{ toWorld: (cx: number, cy: number) => [number, number], scale: () => number, rotated: () => boolean }} view
 * @param {() => LayoutCheck | null} of the balls to move, null while none may be @param {() => void} draw */
export function bindBalls(stage, view, of, draw) {
  /** @type {{ id: number, x0: number, y0: number, dx: number, dy: number, moved: boolean } | null} */ let drag = null;
  /** @param {string} key @param {boolean} fine @param {boolean} step whether this press is a new undo step */
  const nudge = (key, fine, step) => {
    const check = of(), m = check?.model(), b = m?.selected == null ? null : m.balls[m.selected], a = ARROWS[key]; if (!check || !b || !a) return;
    const [dx, dy] = screenToWorldStep(a[0], a[1], view.rotated()), d = NUDGE*(fine ? FINE : 1);
    if (step) check.begin();
    check.move(b.x + dx*d, b.y + dy*d); draw();
  };

  stage.addEventListener('pointerdown', e => {
    const check = of(); if (!check || drag || e.button) return;
    e.preventDefault();
    const [x, y] = view.toWorld(e.clientX, e.clientY), { balls } = check.model();
    let i = -1, best = REACH/view.scale();
    balls.forEach((b, k) => { const d = Math.hypot(b.x - x, b.y - y); if (d < best) { best = d; i = k; } });
    check.select(i < 0 ? null : i);
    if (i >= 0) { drag = { id: e.pointerId, x0: e.clientX, y0: e.clientY, dx: balls[i].x - x, dy: balls[i].y - y, moved: false }; stage.setPointerCapture(e.pointerId); }
    draw();
  });
  stage.addEventListener('pointermove', e => {
    const check = of(); if (!check || drag?.id !== e.pointerId) return;
    if (!drag.moved) { if (Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) < SLOP) return; drag.moved = true; check.begin(); }
    const [x, y] = view.toWorld(e.clientX, e.clientY);
    check.move(x + drag.dx, y + drag.dy); draw();
  });
  stage.addEventListener('pointerup', e => { if (drag?.id === e.pointerId) drag = null; });
  stage.addEventListener('pointercancel', e => { if (drag?.id === e.pointerId) { if (drag.moved) of()?.undo(); drag = null; draw(); } });
  stage.addEventListener('focusin', e => { const i = /** @type {HTMLElement} */ (e.target).dataset.i, check = of(); if (check && i) { check.select(Number(i)); draw(); } });
  stage.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || !ARROWS[e.key]) return;
    e.preventDefault(); nudge(e.key, e.shiftKey, !e.repeat);
  });
  return { nudge, /** Forget a drag under way. */ letGo() { drag = null; } };
}
