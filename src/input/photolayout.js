// The photo layout check's input: drag a ball on its table, pick its number, nudge, add, remove, undo and confirm. The
// dialog covers the game, whose match waits untouched behind it (main.js runs no frame of it while this is open).

import { bindBalls } from './photoballs.js';

/** @typedef {import('../app/photolayout.js').LayoutCheck} LayoutCheck */

/** @param {import('../view/photolayout.js').LayoutView} view @param {(layout: import('../contracts').CheckedLayout) => void} [confirmed] called with each layout the player confirms */
export function bindLayout(view, confirmed) {
  const dlg = /** @type {HTMLDialogElement} */ (document.querySelector('#layoutcheck'));
  const stage = /** @type {HTMLElement} */ (document.querySelector('#layoutstage'));
  /** @type {LayoutCheck | null} */ let check = null;
  const draw = () => { if (!check || !dlg.open) return; if (check.bed !== bed) view.use(bed = check.bed, picture); view.render(check.model()); };
  /** The bed and the photo as last shown. @type {LayoutCheck['bed'] | null} */ let bed = null;
  /** @type {import('../view/photoshot.js').Shot | null} */ let picture = null;
  /** @param {string} sel @param {(c: LayoutCheck, e: MouseEvent) => void} act */
  const on = (sel, act) => document.querySelector(sel)?.addEventListener('click', e => { if (check) { act(check, /** @type {MouseEvent} */ (e)); draw(); } });
  const { nudge, letGo } = bindBalls(stage, view, () => check, draw);

  on('#layoutnumbers', (c, e) => { const id = /** @type {HTMLElement} */ (e.target).closest('button')?.dataset.id; if (id) c.label(Number(id)); });
  on('#layoutnudge', (_, e) => nudge(/** @type {HTMLElement} */ (e.target).closest('button')?.dataset.arrow ?? '', e.shiftKey, true));
  on('#layoutok', c => c.approve());
  on('#layoutremove', c => c.remove());
  on('#layoutadd', c => c.add());
  on('#layoutsize', c => c.size());
  on('#layoutundo', c => c.undo());
  on('#layoutreset', c => c.reset());
  on('#layoutconfirm', c => { const l = c.confirm(); if (l) confirmed?.(l); });
  on('#layoutphoto', (_, e) => view.enlarge(e.detail ? [e.clientX, e.clientY] : null));
  document.querySelector('#layoutclose')?.addEventListener('click', () => dlg.close());
  dlg.addEventListener('close', () => { check = picture = null; letGo(); view.forget(); });
  new ResizeObserver(draw).observe(stage);

  return {
    /** @param {LayoutCheck} c @param {import('../view/photoshot.js').Shot} [photo] what the layout was read from */
    open(c, photo) { for (const d of /** @type {NodeListOf<HTMLDialogElement>} */ (document.querySelectorAll('dialog[open]'))) d.close(); check = c; letGo(); view.use(bed = c.bed, picture = photo ?? null); dlg.showModal(); draw(); },
    isOpen: () => dlg.open,
    model: () => check?.model() ?? null,
  };
}
