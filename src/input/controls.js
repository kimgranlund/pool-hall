// The controls in the full-bleed layout (docs/mobile-full-bleed.md): the score line and the toolbar are hidden until a tap
// on the table, the H key or the Score and toolbar button shows them, and they get out of the way when a press on the table does
// something (aims, places the cue ball, begins a stroke, calls). The state is data-controls="shown" on .game; index.html's
// [data-bleed] rules do the showing. Outside the full-bleed layout nothing here acts.
// A tap on the cue ball opens the spin face instead (step 4b): the spin control, beside the ball, with the named spins;
// data-face="open" on .game, placed by --fx and --fy. A tap anywhere else on the table, a press that does something, H,
// Escape or the controls showing close it.
// A tap on an object ball aims at it full ball, and a tap on a pocket after that aims the cut that pots it (step 4c). The
// tap's meaning goes by what is under it, in this order: a pocket mark (it calls; table.js), the cue ball, an object ball,
// a pocket once a ball was tapped, bare cloth (docs/mobile-full-bleed.md section 10).

import { BINDINGS, keyAt } from './bindings.js';
import { BALL_TAP_PX, POCKET_TAP_PX, cutAim, fullAim, isTap } from './gestures.js';

/** @typedef {import('../app/controller.js').Controller} Controller */
/** @typedef {import('./index.js').Shared} Shared */
/** @typedef {import('./index.js').InputView} InputView */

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

/**
 * Where the spin face goes: above the cue ball when the ball is in the lower half of the screen, else below it, centred on
 * the ball across and kept 8 px inside the screen, so it never covers the ball. Pure, so it is tested without a page.
 * @param {{ x: number, y: number, r: number }} ball  the cue ball on screen, px
 * @param {{ w: number, h: number }} face @param {{ w: number, h: number }} screen @returns {[number, number]} the face's top left
 */
export function facePlace(ball, face, screen) {
  const gap = 16, x = Math.max(8, Math.min(screen.w - face.w - 8, ball.x - face.w/2));
  const y = ball.y > screen.h/2 ? ball.y - ball.r - gap - face.h : ball.y + ball.r + gap;
  return [x, Math.max(8, Math.min(screen.h - face.h - 8, y))];
}

/** @param {HTMLElement} tableEl @param {Controller} c @param {Shared} sh @param {InputView} view */
export function bindControls(tableEl, c, sh, view) {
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
  const faceOpen = () => game.dataset.face === 'open';
  const right = /** @type {HTMLElement | null} */ (document.querySelector('.right'));
  const closeFace = () => { if (faceOpen()) { if (document.activeElement?.closest('.right')) /** @type {HTMLElement} */ (document.activeElement).blur(); delete game.dataset.face; } };
  /** The cue ball on screen: the inverse of the view's screen-to-table map, from three points (it is affine). */
  const cueOnScreen = () => {
    const cue = c.cuePos(); if (!cue) return null;
    const o = view.toWorld(0, 0), ex = view.toWorld(1, 0), ey = view.toWorld(0, 1);
    const a = ex[0] - o[0], b = ey[0] - o[0], cc = ex[1] - o[1], d = ey[1] - o[1], det = a*d - b*cc;
    const dx = cue[0] - o[0], dy = cue[1] - o[1];
    return { x: (d*dx - b*dy)/det, y: (a*dy - cc*dx)/det, r: c.model().params.R/Math.hypot(a, cc) };
  };
  const openFace = () => {
    const ball = cueOnScreen(); if (!ball || !right) return;
    set(false);
    game.dataset.face = 'open';
    const rc = right.getBoundingClientRect();   // once, as it opens
    const [x, y] = facePlace(ball, { w: rc.width, h: rc.height }, { w: innerWidth, h: innerHeight });
    game.style.setProperty('--fx', `${x}px`); game.style.setProperty('--fy', `${y}px`);
  };
  /** A screen point on the table, and the length of one point there. @param {number} x @param {number} y */
  const at = (x, y) => { const p = view.toWorld(x, y), q = view.toWorld(x + 1, y); return { p, px: Math.hypot(q[0] - p[0], q[1] - p[1]) }; };
  /** Whether a press lands on the cue ball, with BALL_TAP_PX to spare for a finger. @param {PointerEvent} e */
  const onCueBall = e => {
    const cue = c.cuePos(); if (!cue) return false;
    const { p, px } = at(e.clientX, e.clientY);
    return Math.hypot(p[0] - cue[0], p[1] - cue[1]) <= c.model().params.R + BALL_TAP_PX*px;
  };
  /** The object ball nearest a tap, within BALL_TAP_PX of its edge. @param {number} x @param {number} y @returns {number | null} its id */
  const ballAt = (x, y) => {
    const m = c.model(), { p, px } = at(x, y), reach = m.params.R + BALL_TAP_PX*px;
    let best = null, bd = Infinity;
    for (const b of m.balls) { const d = Math.hypot(b.x - p[0], b.y - p[1]); if (b.id && b.on && d <= reach && d < bd) { best = b.id; bd = d; } }
    return best;
  };
  /** The pocket whose mouth is within POCKET_TAP_PX of a tap (the mouth shows even where the screen cuts the hole). @param {number} x @param {number} y */
  const pocketAt = (x, y) => {
    const m = c.model(), { p, px } = at(x, y);
    return m.table.pockets.find(k => Math.hypot(k.mx - p[0], k.my - p[1]) <= k.r + POCKET_TAP_PX*px || Math.hypot(k.x - p[0], k.y - p[1]) <= k.r) ?? null;
  };
  /** The ball last tapped, which a tap on a pocket cuts in. @type {number | null} */
  let target = null;
  /** A tap on the table that is no cue ball and no open face: aim at a ball, cut it to a pocket, or nothing. @returns {boolean} whether it aimed */
  const aimTap = (/** @type {number} */ x, /** @type {number} */ y) => {
    const m = c.model(), cue = c.cuePos(); if (m.mode !== 'aim' || !cue) return false;
    const id = ballAt(x, y);
    if (id != null) { const b = m.balls.find(b => b.id === id); if (b) { target = id; c.setAim(fullAim(cue, [b.x, b.y])); return true; } }
    const b = target == null ? null : m.balls.find(b => b.id === target && b.on), k = b ? pocketAt(x, y) : null;
    if (b && k) { c.setAim(cutAim(cue, [b.x, b.y], [k.mx, k.my], m.params.R)); return true; }
    return false;
  };
  /** The player asked (a tap, H, the button): toggle, and the first-run hint has done its job. */
  const toggle = () => {
    if (hint && !hint.hidden) { hint.hidden = true; try { localStorage.setItem(HINT_SEEN, '1'); } catch { /* storage refused: the hint returns next visit */ } }
    closeFace();
    delete game.dataset.say;   // the referee's pill (src/view/index.js) has been seen
    set(!shown());
  };
  // leaving full bleed forgets the state: the controls start hidden next time, without a fade on entering
  new MutationObserver(() => { if (!bleeding()) closeFace(); if (!bleeding() && game.dataset.controls) { delete game.dataset.controls; btn?.setAttribute('aria-expanded', 'false'); } })
    .observe(game, { attributes: true, attributeFilter: ['data-bleed'] });
  if (hint) { let seen = false; try { seen = localStorage.getItem(HINT_SEEN) === '1'; } catch { /* no storage: show it */ } hint.hidden = seen; }

  // every pointer on the page (the spin pad and power bar too), so a tap is only ever the one finger down
  const down = new Set();
  /** The press that may become a tap. @type {{ id: number, t: number, x: number, y: number, alone: boolean, acted: boolean, ball: boolean } | null} */
  let press = null;
  addEventListener('pointerdown', e => { down.add(e.pointerId); if (press && e.pointerId !== press.id) press.alone = false; }, true);
  for (const t of ['pointerup', 'pointercancel']) addEventListener(t, e => { down.delete(/** @type {PointerEvent} */ (e).pointerId); }, true);
  addEventListener('blur', () => { down.clear(); press = null; });
  document.addEventListener('visibilitychange', () => { down.clear(); press = null; });

  tableEl.addEventListener('pointerdown', e => {
    press = null;
    // a stroke being loaded, or a pocket mark (it calls its pocket), is never a tap
    if (!bleeding() || e.button !== 0 || c.model().mode === 'pull' || markAt(tableEl, e)) return;
    press = { id: e.pointerId, t: e.timeStamp, x: e.clientX, y: e.clientY, alone: down.size <= 1, acted: false, ball: c.model().mode === 'aim' && onCueBall(e) };
  });
  sh.acted = () => { if (press) press.acted = true; if (bleeding()) { set(false); closeFace(); } };
  tableEl.addEventListener('pointerup', e => {
    const p = press; press = null;
    if (!p || p.id !== e.pointerId) return;
    if (!isTap({ travel: Math.hypot(e.clientX - p.x, e.clientY - p.y), ms: e.timeStamp - p.t, alone: p.alone, acted: p.acted })) return;
    // the cue ball opens the spin face; with the face open, any tap on the table closes it and does nothing else
    if (faceOpen()) closeFace(); else if (p.ball) openFace(); else if (!aimTap(e.clientX, e.clientY)) { target = null; toggle(); }
  });
  tableEl.addEventListener('pointercancel', e => { if (press?.id === e.pointerId) press = null; });

  btn?.addEventListener('click', toggle);
  // the toolbar's spin button opens the spin face in this layout (the shot controls are no longer with the controls; step 4d),
  // before the button's own handler, which shows the shot controls elsewhere
  document.getElementById('spinbtn')?.addEventListener('click', e => {
    if (!bleeding()) return;
    e.stopImmediatePropagation();
    if (faceOpen()) closeFace(); else openFace();
  }, true);
  addEventListener('keydown', e => { if (e.key === 'Escape' && faceOpen()) { closeFace(); e.preventDefault(); } }, true);
  addEventListener('keydown', e => {
    if (!bleeding() || e.repeat || e.metaKey || e.ctrlKey || e.altKey || !CONTROL_KEYS.includes(keyAt(e))) return;
    const t = e.target;
    if (t instanceof Element && (t.matches('input,select,textarea,[contenteditable]') || t.closest('dialog'))) return;
    e.preventDefault(); toggle();
  });
}
