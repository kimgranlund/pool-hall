// The photo layout check's input: drag a ball on its table, pick its number, nudge, add, remove, undo and confirm. The
// dialog covers the game, whose match waits untouched behind it (main.js runs no frame of it while this is open).

import { FINE, screenToWorldStep } from './gestures.js';

/** @typedef {import('../app/photolayout.js').LayoutCheck} LayoutCheck */
/** One arrow press moves a ball this far, m; Shift takes a tenth. */
export const NUDGE = 0.005;
/** How near a press must be to pick a ball, px: half of a 48 px target. A press moves the ball only past SLOP px. */
const REACH = 24, SLOP = 3;
/** @type {Readonly<Record<string, [number, number]>>} */
const ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };

/** @param {import('../view/photolayout.js').LayoutView} view @param {(layout: import('../contracts').CheckedLayout) => void} [confirmed] called with each layout the player confirms */
export function bindLayout(view, confirmed) {
  const dlg = /** @type {HTMLDialogElement} */ (document.querySelector('#layoutcheck'));
  const stage = /** @type {HTMLElement} */ (document.querySelector('#layoutstage'));
  /** @type {LayoutCheck | null} */ let check = null;
  /** @type {{ id: number, x0: number, y0: number, dx: number, dy: number, moved: boolean } | null} */ let drag = null;
  const draw = () => { if (check && dlg.open) view.render(check.model()); };
  const chosen = () => { const m = check?.model(); return m?.selected == null ? null : m.balls[m.selected]; };
  /** @param {string} sel @param {(c: LayoutCheck, e: MouseEvent) => void} act */
  const on = (sel, act) => document.querySelector(sel)?.addEventListener('click', e => { if (check) { act(check, /** @type {MouseEvent} */ (e)); draw(); } });
  /** @param {string} key @param {boolean} fine @param {boolean} step whether this press is a new undo step */
  const nudge = (key, fine, step) => {
    const b = chosen(), a = ARROWS[key]; if (!check || !b || !a) return;
    const [dx, dy] = screenToWorldStep(a[0], a[1], view.rotated()), d = NUDGE*(fine ? FINE : 1);
    if (step) check.begin();
    check.move(b.x + dx*d, b.y + dy*d); draw();
  };

  stage.addEventListener('pointerdown', e => {
    if (!check || drag || e.button) return;
    e.preventDefault();
    const [x, y] = view.toWorld(e.clientX, e.clientY), { balls } = check.model();
    let i = -1, best = REACH/view.scale();
    balls.forEach((b, k) => { const d = Math.hypot(b.x - x, b.y - y); if (d < best) { best = d; i = k; } });
    check.select(i < 0 ? null : i);
    if (i >= 0) { drag = { id: e.pointerId, x0: e.clientX, y0: e.clientY, dx: balls[i].x - x, dy: balls[i].y - y, moved: false }; stage.setPointerCapture(e.pointerId); }
    draw();
  });
  stage.addEventListener('pointermove', e => {
    if (!check || drag?.id !== e.pointerId) return;
    if (!drag.moved) { if (Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) < SLOP) return; drag.moved = true; check.begin(); }
    const [x, y] = view.toWorld(e.clientX, e.clientY);
    check.move(x + drag.dx, y + drag.dy); draw();
  });
  stage.addEventListener('pointerup', e => { if (drag?.id === e.pointerId) drag = null; });
  stage.addEventListener('pointercancel', e => { if (drag?.id === e.pointerId) { if (drag.moved) check?.undo(); drag = null; draw(); } });
  stage.addEventListener('focusin', e => { const i = /** @type {HTMLElement} */ (e.target).dataset.i; if (check && i) { check.select(Number(i)); draw(); } });
  stage.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || !ARROWS[e.key]) return;
    e.preventDefault(); nudge(e.key, e.shiftKey, !e.repeat);
  });

  on('#layoutnumbers', (c, e) => { const id = /** @type {HTMLElement} */ (e.target).closest('button')?.dataset.id; if (id) c.label(Number(id)); });
  on('#layoutnudge', (_, e) => nudge(/** @type {HTMLElement} */ (e.target).closest('button')?.dataset.arrow ?? '', e.shiftKey, true));
  on('#layoutok', c => c.approve());
  on('#layoutremove', c => c.remove());
  on('#layoutadd', c => c.add());
  on('#layoutundo', c => c.undo());
  on('#layoutreset', c => c.reset());
  on('#layoutconfirm', c => { const l = c.confirm(); if (l) confirmed?.(l); });
  on('#layoutphoto', (_, e) => view.enlarge(e.detail ? [e.clientX, e.clientY] : null));
  document.querySelector('#layoutclose')?.addEventListener('click', () => dlg.close());
  dlg.addEventListener('close', () => { check = null; drag = null; view.forget(); });
  new ResizeObserver(draw).observe(stage);

  return {
    /** @param {LayoutCheck} c @param {import('../view/stilltable.js').Bed} table @param {import('../view/photoshot.js').Shot} [photo] what the layout was read from */
    open(c, table, photo) { for (const d of /** @type {NodeListOf<HTMLDialogElement>} */ (document.querySelectorAll('dialog[open]'))) d.close(); check = c; drag = null; view.use(table, photo ?? null); dlg.showModal(); draw(); },
    isOpen: () => dlg.open,
    model: () => check?.model() ?? null,
  };
}
