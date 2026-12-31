// Pull to shoot: the full-bleed phone layout's stroke button. Press it, drag in any direction to load power and let go to
// shoot, so a stroke never needs room behind the cue ball. With the cue ball on a cushion the cue runs off the screen and
// leaves nothing to press (docs/mobile-full-bleed.md, section 10). Pulling on the cue still works where there is room.
// It sits in the middle of the ring round a tap, whose speed sign starts the same pull; a tap on that sign only shows the speed.

import { FINE, padPull } from './gestures.js';

/** @typedef {import('../app/controller.js').Controller} Controller */
/** @typedef {import('./index.js').InputView} InputView */
/** @typedef {import('./index.js').Shared} Shared */

/** @param {Controller} c @param {InputView} view @param {Shared} sh @param {ReturnType<typeof import('./ring.js').bindRing>} ring @returns {(m: import('../app/controller.js').Model) => void} shows or hides the button, each frame */
export function bindPull(c, view, sh, ring) {
  const btn = /** @type {HTMLButtonElement | null} */ (document.getElementById('pullbtn')), table = document.getElementById('table');
  if (!btn || !table) return () => {};
  const speed = /** @type {HTMLButtonElement} */ (document.getElementById('ringspeed'));
  /** The press on the button. `r` is the load at the last move, before the fine factor; `tap` is what the ring shows after a tap on the speed sign. @type {{ id: number, x: number, y: number, r: number, armed: boolean, before: number, tap: import('./ring.js').Mid | null } | null} */
  let drag = null;
  const idle = { shift: false, stroke: false, angle: false, call: false };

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
    btn.removeAttribute('data-pulling'); delete btn.dataset.at;
    if (d.tap != null) { if (!d.armed) ring.set(d.tap); }
    else if (!d.armed && shoot && ringed()) sh.acted();   // a second tap on the same spot closes the ring
  };

  for (const from of [btn, speed]) from.addEventListener('pointerdown', e => {
    if (drag || !e.isPrimary || e.button !== 0 || c.model().mode !== 'aim' || sh.replaying()) return;
    e.preventDefault();
    table.focus({ preventScroll: true });
    if (ringed()) btn.dataset.at = 'ring';   // the ring closes as the pull begins, and the button stays under the hand
    const tap = from !== speed ? null : ring.mid() === 'speed' ? '' : 'speed';
    if (tap != null) ring.set('speed');   // it takes the cue ball's face away, so the button is there to hold the press
    btn.setPointerCapture(e.pointerId);
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, r: 0, armed: false, before: c.pull(), tap };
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
    btn.toggleAttribute('data-pulling', true);
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    btn.addEventListener(type, e => { if (drag?.id === /** @type {PointerEvent} */ (e).pointerId) end(type === 'pointerup'); });
  }
  // a key or a screen reader's press has no drag: say where the buttons that need none are
  btn.addEventListener('click', e => { if (!e.detail) view.status('Press and drag to shoot, or open Controls to set power with buttons.'); });
  speed.addEventListener('click', e => { if (!e.detail) ring.set(ring.mid() === 'speed' ? '' : 'speed'); });
  for (const b of [btn, speed]) b.addEventListener('contextmenu', e => e.preventDefault());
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
    const mid = ring.mid();
    if (on && (drag?.armed || ringed())) view.ringMiddle(btn, m, drag?.armed ? 'load' : mid === 'aim' || mid === 'speed' ? mid : 'pull', c.power(), ring.turned());
  };
}
