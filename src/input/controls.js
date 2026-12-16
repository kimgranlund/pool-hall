// The controls in the full-bleed layout (docs/mobile-full-bleed.md): the score line and the toolbar are hidden until a tap
// on the table, the H key or the Score and toolbar button shows them, and they get out of the way when a press on the table does
// something (aims, places the cue ball, begins a stroke, calls). The state is data-controls="shown" on .game; index.html's
// [data-bleed] rules do the showing. Outside the full-bleed layout nothing here acts.

import { BINDINGS, keyAt } from './bindings.js';
import { isTap } from './gestures.js';

/** @typedef {import('../app/controller.js').Controller} Controller */
/** @typedef {import('./index.js').Shared} Shared */

/** The keys that show or hide the controls, from the bindings table. */
export const CONTROL_KEYS = BINDINGS.flatMap(b => b.ctx === 'controls' ? b.keys : []);
/** localStorage key: the first-run hint ("Tap the table for controls") has been seen. */
const HINT_SEEN = 'pool.tapHint';

/**
 * The pocket mark a press lands on: its target, or a shown mark whose circle holds the point. A touch screen may retarget
 * a finger near a side pocket's mark (cut by the screen edge) to the cushion beside it, so the target alone is not enough.
 * Reads layout, once per press. @param {HTMLElement} tableEl @param {PointerEvent} e @returns {HTMLElement | null}
 */
export function markAt(tableEl, e) {
  const t = e.target instanceof Element ? e.target.closest('.pmark') : null;
  if (t instanceof HTMLElement) return t;
  for (const m of /** @type {NodeListOf<HTMLElement>} */ (tableEl.querySelectorAll('.pmark'))) {
    if (m.style.display === 'none') continue;
    const r = m.getBoundingClientRect();
    if (Math.hypot(e.clientX - (r.left + r.width/2), e.clientY - (r.top + r.height/2)) <= r.width/2) return m;
  }
  return null;
}

/** @param {HTMLElement} tableEl @param {Controller} c @param {Shared} sh */
export function bindControls(tableEl, c, sh) {
  const game = /** @type {HTMLElement | null} */ (document.querySelector('.game'));
  if (!game) return;
  const btn = document.getElementById('ctrlbtn'), hint = document.getElementById('taphint');
  const bleeding = () => game.hasAttribute('data-bleed');
  const shown = () => game.dataset.controls === 'shown';
  /** @param {boolean} on */
  const set = on => {
    if (on === shown()) return;
    // hiding with focus inside the toolbar would drop focus to the page: keep it on the button that brings them back
    if (!on && document.activeElement?.closest('#gamebar')) btn?.focus();
    game.dataset.controls = on ? 'shown' : 'hidden';
    btn?.setAttribute('aria-expanded', String(on));
  };
  /** The player asked (a tap, H, the button): toggle, and the first-run hint has done its job. */
  const toggle = () => {
    if (hint && !hint.hidden) { hint.hidden = true; try { localStorage.setItem(HINT_SEEN, '1'); } catch { /* storage refused: the hint returns next visit */ } }
    set(!shown());
  };
  // leaving full bleed forgets the state: the controls start hidden next time, without a fade on entering
  new MutationObserver(() => { if (!bleeding() && game.dataset.controls) { delete game.dataset.controls; btn?.setAttribute('aria-expanded', 'false'); } })
    .observe(game, { attributes: true, attributeFilter: ['data-bleed'] });
  if (hint) { let seen = false; try { seen = localStorage.getItem(HINT_SEEN) === '1'; } catch { /* no storage: show it */ } hint.hidden = seen; }

  // every pointer on the page (the spin pad and power bar too), so a tap is only ever the one finger down
  const down = new Set();
  /** The press that may become a tap. @type {{ id: number, t: number, x: number, y: number, alone: boolean, acted: boolean } | null} */
  let press = null;
  addEventListener('pointerdown', e => { down.add(e.pointerId); if (press && e.pointerId !== press.id) press.alone = false; }, true);
  for (const t of ['pointerup', 'pointercancel']) addEventListener(t, e => { down.delete(/** @type {PointerEvent} */ (e).pointerId); }, true);
  addEventListener('blur', () => { down.clear(); press = null; });
  document.addEventListener('visibilitychange', () => { down.clear(); press = null; });

  tableEl.addEventListener('pointerdown', e => {
    press = null;
    // a stroke being loaded, or a pocket mark (it calls its pocket), is never a tap
    if (!bleeding() || e.button !== 0 || c.model().mode === 'pull' || markAt(tableEl, e)) return;
    press = { id: e.pointerId, t: e.timeStamp, x: e.clientX, y: e.clientY, alone: down.size <= 1, acted: false };
  });
  sh.acted = () => { if (press) press.acted = true; if (bleeding()) set(false); };
  tableEl.addEventListener('pointerup', e => {
    const p = press; press = null;
    if (!p || p.id !== e.pointerId) return;
    if (isTap({ travel: Math.hypot(e.clientX - p.x, e.clientY - p.y), ms: e.timeStamp - p.t, alone: p.alone, acted: p.acted })) toggle();
  });
  tableEl.addEventListener('pointercancel', e => { if (press?.id === e.pointerId) press = null; });

  btn?.addEventListener('click', toggle);
  addEventListener('keydown', e => {
    if (!bleeding() || e.repeat || e.metaKey || e.ctrlKey || e.altKey || !CONTROL_KEYS.includes(keyAt(e))) return;
    const t = e.target;
    if (t instanceof Element && (t.matches('input,select,textarea,[contenteditable]') || t.closest('dialog'))) return;
    e.preventDefault(); toggle();
  });
}
