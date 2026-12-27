// Pull to shoot: the full-bleed phone layout's stroke button. Press it, drag in any direction to load power and let go to
// shoot, so a stroke never needs room behind the cue ball. With the cue ball on a cushion the cue runs off the screen and
// leaves nothing to press (docs/mobile-full-bleed.md, section 10). Pulling on the cue still works where there is room.

import { FINE, padPull } from './gestures.js';

/** @typedef {import('../app/controller.js').Controller} Controller */
/** @typedef {import('./index.js').InputView} InputView */
/** @typedef {import('./index.js').Shared} Shared */

const LABEL = 'Pull to shoot';

/** @param {Controller} c @param {InputView} view @param {Shared} sh @returns {(m: import('../app/controller.js').Model) => void} shows or hides the button, each frame */
export function bindPull(c, view, sh) {
  const btn = /** @type {HTMLButtonElement | null} */ (document.getElementById('pullbtn')), table = document.getElementById('table');
  if (!btn || !table) return () => {};
  const label = /** @type {HTMLElement} */ (btn.querySelector('.label')), fill = /** @type {HTMLElement} */ (btn.querySelector('.load'));
  /** The press on the button. `r` is the load at the last move, before the fine factor. @type {{ id: number, x: number, y: number, r: number, armed: boolean, before: number } | null} */
  let drag = null;
  const idle = { shift: false, stroke: false, angle: false, call: false };

  /** @param {boolean} pulling */
  const show = pulling => {
    const { V, fraction } = c.power();
    btn.toggleAttribute('data-pulling', pulling);
    fill.style.transform = `scaleX(${pulling ? fraction : 0})`;
    const text = !pulling ? LABEL : V ? `Release · ${Math.round(fraction*100)}%` : 'Cancel';
    if (label.textContent !== text) label.textContent = text;
  };
  const game = btn.closest('.game');
  /** In the middle of the controls ring, where a tap opened it. */
  const ringed = () => !!game?.matches('[data-ring][data-controls=shown]');
  /** @param {boolean} shoot */
  const end = shoot => {
    const d = drag; drag = null; if (!d) return;
    if (btn.hasPointerCapture(d.id)) btn.releasePointerCapture(d.id);
    if (d.armed) { sh.lock(null); sh.setMods(idle); }
    if (!d.armed) { if (shoot && !ringed()) view.status('Press and drag any way to load power. Release to shoot.'); }
    else if (!shoot || !c.endPull()) {
      c.cancelPull(); c.setPull(d.before);
      view.status('Stroke cancelled. Power restored to ' + Math.round(c.power().fraction*1000)/10 + '%.');
    }
    show(false);
    delete btn.dataset.at;
    if (!d.armed && shoot && ringed()) sh.acted();   // a second tap on the same spot closes the ring
  };

  btn.addEventListener('pointerdown', e => {
    if (drag || !e.isPrimary || e.button !== 0 || c.model().mode !== 'aim' || sh.replaying()) return;
    e.preventDefault();
    table.focus({ preventScroll: true });
    btn.setPointerCapture(e.pointerId);
    if (ringed()) btn.dataset.at = 'ring';   // the ring closes as the pull begins, and the button stays under the hand
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, r: 0, armed: false, before: c.pull() };
  });
  btn.addEventListener('pointermove', e => {
    if (!drag || drag.id !== e.pointerId) return;
    const r = padPull(Math.hypot(e.clientX - drag.x, e.clientY - drag.y));
    if (!drag.armed) {
      if (!r) return;
      if (!c.beginPull()) { end(false); return; }
      drag.armed = true; sh.acted(); sh.lock('power'); sh.setMods(idle);
    }
    if (c.model().mode !== 'pull') { end(false); return; }   // something else ended the stroke
    const fine = e.shiftKey || document.getElementById('finepull')?.ariaPressed === 'true';
    c.setPower(r ? c.power().fraction + (r - drag.r)*(fine ? FINE : 1) : 0);   // back at the button is always no power
    drag.r = r;
    show(true);
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    btn.addEventListener(type, e => { if (drag?.id === /** @type {PointerEvent} */ (e).pointerId) end(type === 'pointerup'); });
  }
  // a key or a screen reader's press has no drag: say where the buttons that need none are
  btn.addEventListener('click', e => { if (!e.detail) view.status('Press and drag to shoot, or open Controls to set power with buttons.'); });
  btn.addEventListener('contextmenu', e => e.preventDefault());
  addEventListener('blur', () => end(false));
  document.addEventListener('visibilitychange', () => { if (document.hidden) end(false); });
  addEventListener('keydown', e => {
    if (e.key !== 'Escape' || !drag) return;
    e.preventDefault(); e.stopImmediatePropagation();
    end(false);
  }, true);

  return m => {
    const on = (m.mode === 'aim' || m.mode === 'pull') && !m.match.choice && m.match.winner == null && !sh.replaying()
      && m.balls.some(b => b.id === 0 && b.on);
    if (btn.hidden === on) btn.hidden = !on;
  };
}
