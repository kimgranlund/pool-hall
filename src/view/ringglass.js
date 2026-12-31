// The controls ring's pane of liquid glass, over the full-bleed table while the balls lie still. The lens (glass.js) bends a copy
// of the table, which follows the real one while the ring is open: the cue pulled back, the aim turned.

import { lensFilter, makeLens } from './glass.js';

/** The ring's circle, as `--ring` in styles/components/toolbar.css; a thick pane with a wide round edge. */
const PANE = { w: 236, h: 236, r: 118, bevel: 26, depth: 32 };
/** The controls' fade, after which a closed pane is taken away, ms. */
const FADE = 200;

/** Names a node's copy goes without, so that nothing that looks for a ball or the table finds the copy. */
const OWN = ['id', 'tabindex', 'data-id'];

/** Write one node's attributes and text onto its copy. @param {Node} from @param {Node} to */
function copy(from, to) {
  if (!(from instanceof Element) || !(to instanceof Element)) { to.nodeValue = from.nodeValue; return; }
  for (const { name } of [...to.attributes]) if (!from.hasAttribute(name)) to.removeAttribute(name);
  for (const { name, value } of from.attributes) if (!OWN.includes(name) && to.getAttribute(name) !== value) to.setAttribute(name, value);
}

/** @param {HTMLElement} root the table @param {HTMLElement} game @param {HTMLElement} wrap the table's box */
export function createRingGlass(root, game, wrap) {
  const solid = ['(prefers-reduced-transparency: reduce)', '(forced-colors: active)'].map(q => matchMedia(q));
  /** @type {{ pane: HTMLElement, back: HTMLElement } | null} */ let made = null;
  /** @type {WeakMap<Node, Node>} */ let twin = new WeakMap();
  /** @type {CanvasRenderingContext2D | null} */ let shade = null;
  let key = '', timer = 0;

  function make() {
    const lens = makeLens(PANE), pane = document.createElement('div');
    pane.className = 'ringglass'; pane.ariaHidden = 'true'; pane.inert = true;
    pane.innerHTML = `<svg width="0" height="0">${lensFilter('ringlens', lens)}</svg><div class="bent"><div></div></div><div class="shine"></div>`;
    /** @type {HTMLElement} */ (pane.lastElementChild).style.backgroundImage = `url(${lens.shine})`;
    game.append(pane);
    return { pane, back: /** @type {HTMLElement} */ (pane.querySelector('.bent > div')) };
  }
  /** Copy the whole table. Only when the ring opens or a node comes or goes. */
  function clone() {
    if (!made) return;
    const all = /** @type {HTMLElement} */ (root.cloneNode(true));
    twin = new WeakMap(); shade = null;
    const a = document.createTreeWalker(root), b = document.createTreeWalker(all);
    for (let from = /** @type {Node | null} */ (root), to = /** @type {Node | null} */ (all); from && to; from = a.nextNode(), to = b.nextNode()) {
      twin.set(from, to);
      if (to instanceof Element) for (const name of OWN) to.removeAttribute(name);
      if (from instanceof HTMLCanvasElement) shade = /** @type {HTMLCanvasElement} */ (to).getContext('2d');
    }
    made.back.replaceChildren(all);
  }
  const watch = new MutationObserver(seen => {
    if (seen.some(s => s.type === 'childList')) { clone(); return; }
    for (const s of seen) { const to = twin.get(s.target); if (to) copy(s.target, to); }
  });
  const close = () => { watch.disconnect(); clearTimeout(timer); timer = window.setTimeout(() => made?.back.replaceChildren(), FADE); game.removeAttribute('data-glass'); };

  // the pictures take longer than a frame to draw, so they are ready before the first tap asks for them
  let early = false;
  const ready = () => { if (early || solid.some(q => q.matches) || !game.hasAttribute('data-bleed')) return; early = true; setTimeout(() => { made ??= make(); }, 400); };

  return {
    /** Open, move or close the pane with the ring, each frame. @returns {boolean} whether it opened, so the shadows are owed */
    sync() {
      ready();
      const on = game.dataset.ring && game.dataset.controls === 'shown' && game.hasAttribute('data-bleed') && !solid.some(q => q.matches);
      const next = on ? game.style.getPropertyValue('--ring-x') + game.style.getPropertyValue('--ring-y') : '';
      if (next === key) return false;
      key = next;
      if (!on) { close(); return false; }
      made ??= make(); clearTimeout(timer);
      const box = wrap.getBoundingClientRect(), at = (/** @type {string} */ k) => parseFloat(game.style.getPropertyValue(k)) - PANE.r;
      made.back.style.cssText = `left:${box.left - at('--ring-x')}px;top:${box.top - at('--ring-y')}px;width:${box.width}px;height:${box.height}px`;
      clone(); watch.disconnect(); watch.observe(root, { subtree: true, childList: true, attributes: true, characterData: true });
      game.setAttribute('data-glass', '');
      return true;
    },
    /** The shadows' canvas, just drawn: a WebGL canvas can be copied only then. @param {HTMLCanvasElement} canvas */
    shadows(canvas) { if (key && shade) shade.drawImage(canvas, 0, 0); },
  };
}
