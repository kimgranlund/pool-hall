// Liquid glass behind the photo page's short bars: under each lies a pane whose lens (glass.js) bends a copy of the table. The
// table is still wherever a pane shows, so the filter runs when something changes, never per frame. Each pane is sized to its
// bar, and a bar keeps its blurred ground until its lens is drawn, which takes longer than a frame.

import { lensFilter, makeLens } from './glass.js';

/** @typedef {{ id: string, side: number, shine: string }} Cut a lens in the page, ready to use */
/** @typedef {{ pane: HTMLElement, bent: HTMLElement, back: HTMLElement, shine: HTMLElement, size: string, at: string, says: string }} Under says: the parts copied, as text */

/** How soft the table is behind the words, px: a ball under a bar must not be read as part of them. */
const SOFT = 3;
/** How far past its box a part of the table may draw, and the lens may reach, px. */
const SPILL = 24;

/** @param {HTMLElement} root the table @param {HTMLElement} stage the table's box; the panes lie just above it @param {readonly HTMLElement[]} bars */
export function createPageGlass(root, stage, bars) {
  const solid = ['(prefers-reduced-transparency: reduce)', '(forced-colors: active)'].map(q => matchMedia(q));
  const layer = document.createElement('div'); layer.className = 'pageglass'; layer.ariaHidden = 'true'; layer.inert = true;
  layer.innerHTML = '<svg width="0" height="0"></svg>'; stage.after(layer);
  /** @type {Map<string, Cut | null>} null while it is being drawn */ const cuts = new Map();
  /** @type {Map<HTMLElement, Under>} */ const under = new Map();
  let stale = true, want = false;
  const watch = new MutationObserver(() => { stale = true; });
  watch.observe(root, { subtree: true, childList: true, attributes: true });

  /** @param {number} w @param {number} h @param {number} r */
  const cut = (w, h, r) => {
    const size = [w, h, r].join('-'), had = cuts.get(size); if (had !== undefined) return had;
    cuts.set(size, null);
    setTimeout(() => {
      const lens = makeLens({ w, h, r, bevel: Math.min(18, h*.34), depth: Math.min(22, h*.4) }), id = 'pagelens-' + size;
      /** @type {Element} */ (layer.firstElementChild).insertAdjacentHTML('beforeend', lensFilter(id, lens, SOFT));
      cuts.set(size, { id, side: lens.side, shine: lens.shine }); if (want) sync(true);
    });
    return null;
  };
  /** @returns {Under} */
  const make = () => {
    const pane = document.createElement('div'); pane.innerHTML = '<div class="bent"><div></div></div><div class="shine"></div>'; layer.append(pane);
    const [bent, shine] = /** @type {HTMLElement[]} */ ([...pane.children]);
    return { pane, bent, shine, back: /** @type {HTMLElement} */ (bent.firstElementChild), size: '', at: '', says: '' };
  };
  /** Every part of the table with its box; the balls' shadows, which share one sheet over the cloth, one by one. */
  const parts = () => [...root.children].flatMap(e => e.classList.contains('casts') ? [{ e, box: e.getBoundingClientRect(), sheet: true }, ...[...e.children].map(k => ({ e: k, box: k.getBoundingClientRect(), sheet: false }))] : [{ e, box: e.getBoundingClientRect(), sheet: false }]);
  /** Copy the parts that lie under a pane, and only when one of them changed: drawing the lens again is the costly step, and a
   * ball dragged elsewhere must not pay it. @param {Under} u @param {DOMRect} box @param {ReturnType<typeof parts>} all */
  const copy = (u, box, all) => {
    const near = all.filter(({ box: b }) => b.right > box.left - SPILL && b.left < box.right + SPILL && b.bottom > box.top - SPILL && b.top < box.bottom + SPILL);
    const says = near.map(({ e, sheet }) => sheet ? '' : e.outerHTML).join('') + root.style.cssText; if (says === u.says) return; u.says = says;
    const to = /** @type {HTMLElement} */ (root.cloneNode(false)); let into = to;
    for (const { e, sheet } of near) { const c = /** @type {HTMLElement} */ (e.cloneNode(!sheet)); (e.parentElement === root ? to : into).append(c); if (sheet) into = c; }
    // nothing that looks for a ball or the table may find the copy
    for (const e of [to, ...to.querySelectorAll('[id],[data-id],[data-i]')]) for (const name of ['id', 'data-id', 'data-i']) e.removeAttribute(name);
    u.back.replaceChildren(to);
  };

  /** Lay the panes under the bars on show, after everything else is drawn. @param {boolean} on whether the table is still and in sight */
  function sync(on) {
    want = on = on && !solid.some(q => q.matches);
    const fresh = stale || watch.takeRecords().length > 0, page = layer.getBoundingClientRect(), from = stage.getBoundingClientRect(); stale = false;
    /** @type {ReturnType<typeof parts> | null} */ let all = null;
    for (const bar of bars) {
      const box = bar.getBoundingClientRect(), w = Math.round(box.width), h = Math.round(box.height), look = getComputedStyle(bar);
      const lens = on && w && look.visibility !== 'hidden' && bar.dataset.kind !== 'panel' && bar.dataset.kind !== 'bare' ? cut(w, h, Math.min(parseFloat(look.borderTopLeftRadius), h/2)) : null;
      let u = under.get(bar); bar.toggleAttribute('data-glass', !!lens);
      if (!lens) { if (u) { u.pane.hidden = true; u.at = ''; } continue; }
      if (!u) under.set(bar, u = make());
      const at = [box.left, box.top, w, h, from.left, from.top].join();
      if (u.size !== lens.id) {
        u.size = lens.id; u.shine.style.backgroundImage = `url(${lens.shine})`;
        u.bent.style.cssText = `left:${(w - lens.side)/2}px;top:${(h - lens.side)/2}px;width:${lens.side}px;height:${lens.side}px;filter:url(#${lens.id})`;
      }
      if (u.at !== at) {
        u.pane.style.cssText = `left:${box.left - page.left}px;top:${box.top - page.top}px;width:${w}px;height:${h}px;border-radius:${look.borderTopLeftRadius}`;
        u.back.style.cssText = `left:${from.left - box.left - (w - lens.side)/2}px;top:${from.top - box.top - (h - lens.side)/2}px;width:${from.width}px;height:${from.height}px`;
      }
      if (fresh || u.at !== at) copy(u, box, all ??= parts());
      u.at = at; u.pane.hidden = false;
    }
  }
  return { sync };
}
