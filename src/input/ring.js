// The ring round a tap on bare cloth, in the full-bleed layout: English, aim right, speed and aim left, round Pull to shoot.
// controls.js opens and places it. Here the signs say what its middle shows (data-mid on .game: spin, aim or speed), and the
// cue ball's face in the middle moves the tip. pull.js loads the stroke; the arrows turn the aim with panel.js's nudge buttons.

import { wrap } from './gestures.js';

/** @typedef {import('../app/controller.js').Controller} Controller */
/** @typedef {import('./index.js').Shared} Shared */
/** @typedef {'spin' | 'aim' | 'speed' | ''} Mid */

/** @param {Controller} c @param {Shared} sh */
export function bindRing(c, sh) {
  const $ = (/** @type {string} */ id) => /** @type {HTMLElement} */ (document.getElementById(id));
  const game = /** @type {HTMLElement} */ (document.querySelector('.game')), ring = $('shotring'), face = $('ringface');
  /** The aim when the arrows were first used, radians. */
  let from = 0;
  const mid = () => /** @type {Mid} */ (game.dataset.mid ?? '');
  /** @param {Mid} to */
  const set = to => {
    if (to === mid()) return;
    if (to) game.dataset.mid = to; else delete game.dataset.mid;
    $('ringspin').ariaPressed = String(to === 'spin'); $('ringspeed').ariaPressed = String(to === 'speed');
    if (to === 'aim') from = c.model().stroke.phi;
  };
  new MutationObserver(() => { if (!game.dataset.ring || game.dataset.controls !== 'shown') set(''); })
    .observe(game, { attributes: true, attributeFilter: ['data-ring', 'data-controls'] });

  // before the arrow's own handler turns the aim, so the turn is counted from where it was
  for (const type of ['pointerdown', 'click']) ring.addEventListener(type, e => { if (/** @type {Element} */ (e.target).closest('#ringleft,#ringright')) set('aim'); }, true);
  $('ringspin').addEventListener('click', () => set(mid() === 'spin' ? '' : 'spin'));

  // the face: a press puts the tip under the finger, a drag takes it along
  /** @type {{ id: number, a: number, b: number } | null} */ let drag = null;
  const tip = (/** @type {PointerEvent} */ e) => { const r = face.getBoundingClientRect(); c.setTip(2*(e.clientX - r.left)/r.width - 1, 1 - 2*(e.clientY - r.top)/r.height); };
  // no gesture of the browser's own: after a flick on the face it took the next tap as the end of a scroll, and pressed nothing
  face.addEventListener('touchstart', e => e.preventDefault(), { passive: false });
  face.addEventListener('pointerdown', e => {
    if (drag || !e.isPrimary || e.button !== 0 || c.model().mode !== 'aim' || sh.replaying()) return;
    e.preventDefault(); face.setPointerCapture(e.pointerId);
    const { a, b } = c.model().stroke; drag = { id: e.pointerId, a, b }; tip(e);
  });
  face.addEventListener('pointermove', e => { if (drag?.id === e.pointerId) tip(e); });
  face.addEventListener('pointerup', e => { if (drag?.id === e.pointerId) drag = null; });
  for (const type of ['pointercancel', 'lostpointercapture']) {
    face.addEventListener(type, e => { if (drag?.id !== /** @type {PointerEvent} */ (e).pointerId) return; const { a, b } = drag; drag = null; c.setTip(a, b); });
  }
  return { mid, set, /** How far the arrows have turned the aim. */ turned: () => wrap(c.model().stroke.phi - from) };
}
