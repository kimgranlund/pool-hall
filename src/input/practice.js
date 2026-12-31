// Guided practice's input (docs/mobile-full-bleed.md section 11, Trying): the ring opens by itself for each try, a sign that is still set says so,
// and after a shot a tap on the table or Again sets it up once more. What may be changed is refused in src/app/phototable.js, not here.

/** @typedef {import('../app/controller.js').Controller} Controller */

/** Where the ring opens for a try, as shares of the screen: clear of the coach's line and the buttons at the foot. */
const AT = { x: 0.5, y: 0.62 };

/** @param {Controller} c @param {import('./index.js').InputView} view @param {import('./index.js').Shared} sh */
export function bindPractice(c, view, sh) {
  const game = /** @type {HTMLElement} */ (document.querySelector('.game')), table = /** @type {HTMLElement} */ (document.getElementById('table'));
  /** The try on the table, by its match, whose ring has been opened. */ let opened = /** @type {object | null} */ (null);
  let judged = false;
  /** @type {'tip' | 'aim' | null} */ let held = null;
  const now = () => c.model().practice;

  // before ring.js and panel.js hear it
  for (const type of ['pointerdown', 'click']) game.addEventListener(type, e => {
    const p = now(), sign = p && /** @type {Element} */ (e.target).closest('#shotring button'); if (!p || !sign) return;
    held = sign.id === 'ringspin' && !p.free.tip ? 'tip' : /^ring(left|right)$/.test(sign.id) && !p.free.aim ? 'aim' : null;
    if (held) { e.preventDefault(); e.stopImmediatePropagation(); }
  }, true);
  // a shot that is judged stays to be looked at until the next tap
  for (const type of ['pointerdown', 'pointerup']) table.addEventListener(type, e => {
    if (!now()?.result) return;
    e.stopImmediatePropagation(); if (type === 'pointerup') { sh.practise('again'); }
  }, true);
  document.getElementById('practice')?.addEventListener('click', e => {
    const to = /** @type {HTMLElement} */ (e.target).closest('button')?.dataset.to; if (to) sh.practise(/** @type {import('./index.js').PracticeTo} */ (to));
  });

  return (/** @type {import('../app/controller.js').Model} */ m) => {
    const p = m.practice; if (p && opened !== m.match && !p.result) held = null;
    view.practice.render(m, held);   // first: the ring is placed between the line and the buttons
    if (!p) { opened = null; held = null; }
    else if (m.mode === 'aim' && game.hasAttribute('data-bleed')) {
      if (p.result) { if (!judged) sh.openRing(null); }
      else if (opened !== m.match) sh.openRing({ x: innerWidth*AT.x, y: innerHeight*AT.y });
      opened = m.match; judged = !!p.result;
    }
  };
}
