// The controls in the full-bleed layout (docs/mobile-full-bleed.md): the score line, the toolbar and every other button are
// hidden until a tap on the table, the H key or the Controls button (for a keyboard or a screen reader) shows them, and they get out of the way when a press on the table does
// something (aims, places the cue ball, begins a stroke, calls). The state is data-controls="shown" on .game; styles/game.css's
// [data-bleed] rules do the showing. Ball and pocket taps also work with a mouse in the standard layout.
// A tap on the cue ball opens the spin face instead (step 4b): the spin control, beside the ball, with the named spins;
// data-face="open" on .game, placed by --fx and --fy. A tap anywhere else on the table, a press that does something, H,
// Escape or the controls showing close it.
// A tap on an object ball aims at it full ball, and a tap on a pocket after that aims the cut that pots it (step 4c). The
// tap's meaning goes by what is under it, in this order: a callable pocket mark (table.js), the cue ball, an object ball,
// a pocket once a ball was tapped, bare cloth (docs/mobile-full-bleed.md section 10).

import { BINDINGS, keyAt } from './bindings.js';
import { BALL_TAP_PX, POCKET_TAP_PX, cutAim, fullAim, isTap, ringPlace } from './gestures.js';

/** @typedef {import('../app/controller.js').Controller} Controller */
/** @typedef {import('./index.js').Shared} Shared */
/** @typedef {import('./index.js').InputView} InputView */

/** The keys that show or hide the controls, from the bindings table. */
export const CONTROL_KEYS = BINDINGS.flatMap(b => b.ctx === 'controls' ? b.keys : []);
/** localStorage key: the first-run hint ("Tap the table for controls") has been seen. */
const HINT_SEEN = 'pool.tapHint';

/** Minimum on-screen diameter of a pocket call, independent of the drawn ring. */
export const POCKET_TARGET_PX = 44;

/**
 * Use the press position since touch can retarget a cropped mark to a cushion.
 * Keep the whole ring active and slide the minimum target in at screen edges.
 * @param {HTMLElement} tableEl @param {PointerEvent} e @param {import('../app/controller.js').Model} model
 * @param {[number, number]} point  press on the cloth in table coordinates
 * @returns {HTMLElement | null}
 */
export function markAt(tableEl, e, model, point) {
  // A drill can light a target without asking for a call. Leave that ring to aimTap.
  if (model.callType === 'none' && !model.match.choice) return null;
  // Only the visible part of the table receives pointer events.
  const reach = POCKET_TARGET_PX/2, box = tableEl.getBoundingClientRect();
  const left = Math.max(0, box.left), right = Math.min(innerWidth, box.right);
  const top = Math.max(0, box.top), bottom = Math.min(innerHeight, box.bottom);
  for (const m of /** @type {NodeListOf<HTMLElement>} */ (tableEl.querySelectorAll('.pmark'))) {
    if (m.style.display === 'none') continue;
    const r = m.getBoundingClientRect(), x = r.left + r.width/2, y = r.top + r.height/2;
    if (Math.hypot(e.clientX - x, e.clientY - y) <= r.width/2) return m;
    const tx = Math.max(left + reach, Math.min(right - reach, x));
    const ty = Math.max(top + reach, Math.min(bottom - reach, y));
    if (Math.hypot(e.clientX - tx, e.clientY - ty) > reach) continue;
    // The extra reach must leave a ball hanging in the jaws selectable.
    if (!model.match.choice && model.balls.some(b => b.on && Math.hypot(b.x - point[0], b.y - point[1]) <= model.params.R)) return null;
    return m;
  }
  return null;
}

// Allow for the raised-cue badge even when the ball is small.
const faceMargin = 8;
/** @param {{r:number}} ball */
const faceClearance = ball => Math.max(24, ball.r + 16);

/**
 * Where the spin face goes: above the cue ball when the ball is in the lower half of the screen, else below it, centred on
 * the ball across and kept 8 px inside the screen, so it never covers the ball. Pure, so it is tested without a page.
 * @param {{ x: number, y: number, r: number }} ball  the cue ball on screen, px
 * @param {{ w: number, h: number }} face @param {{ w: number, h: number }} screen @returns {[number, number]} the face's top left
 */
export function facePlace(ball, face, screen) {
  const gap = faceClearance(ball), x = Math.max(faceMargin, Math.min(screen.w - face.w - faceMargin, ball.x - face.w/2));
  const y = ball.y > screen.h/2 ? ball.y - gap - face.h : ball.y + gap;
  return [x, Math.max(faceMargin, Math.min(screen.h - face.h - faceMargin, y))];
}

/** @param {import('../app/controller.js').Model} m */
const kitchen = m => m.match.inHand === 'kitchen' || m.match.inHand === 'kitchen-rerack';

/** A tap puts the centre at the requested point and a released drag at the nearest legal spot to it. A tap on a clamped or occupied point restores the saved start; a drag keeps the nearest legal spot.
 * @param {Controller} c @param {InputView} view @param {[number, number]} point @param {boolean} tap */
export function dropCue(c, view, [x, y], tap) {
  const before = c.cuePos();
  if (!before || (tap && !c.beginPlace(...before))) return false;
  c.dragCue(x, y);
  const cue = c.cuePos();
  // The break starts exactly on the string. A sideways drag there lands
  // within one rounded screen pixel of it, just over dragCue's tiny inset.
  const m = c.model(), { L, W, R } = m.params;
  const start = view.toWorld(0, 0), end = view.toWorld(1, 0);
  const px = Math.hypot(end[0] - start[0], end[1] - start[1]);
  const alongString = !tap && cue && kitchen(m) && Math.abs(cue[0] - (L/4 - R*.01)) < 1e-6 &&
    Math.abs(x - L/4) <= px && Math.abs(y - cue[1]) < 1e-6;
  // A tap on a spot the ball cannot take is refused. A drag released past the string or the cushion keeps the nearest
  // legal spot dragCue chose (a ball in the way leaves it at the last legal spot of the drag): snapping back to the
  // start read as a broken drag (Kim, 23 Dec 2026).
  const refused = !cue || tap && !alongString && Math.hypot(x - cue[0], y - cue[1]) > 1e-6;
  c.endPlace(refused);
  if (refused) {
    const why = kitchen(m) && x >= L/4 - R*.01 ? 'Stay behind the head string.' :
      Math.min(x,y,L-x,W-y) < R ? 'Leave room by the cushion.' : 'Another ball is in the way.';
    view.status(why + (tap ? ' Choose another spot.' : ' Placement restored.'));
  } else view.status(kitchen(m) ? 'Cue ball placed behind the head string.' : 'Cue ball placed on the cloth.');
  return !refused;
}

// Clearing placement can resize the table. Do it after mapping the release point.
/** @param {HTMLElement} tableEl @param {string | null} zone */
export function setPlacement(tableEl, zone) {
  if (zone) tableEl.dataset.placing = zone;
  else delete tableEl.dataset.placing;
  for (const b of document.querySelectorAll('#placecue, #obcall [data-ob=place]')) {
    b.textContent = zone ? 'Cancel placement' : b.id === 'placecue' ? 'Place cue ball' : 'Move cue ball (optional)';
    b.ariaPressed = String(!!zone);
  }
}

/** @param {HTMLElement} tableEl @param {Controller} c @param {Shared} sh @param {InputView} view */
export function bindControls(tableEl, c, sh, view) {
  const game = /** @type {HTMLElement | null} */ (document.querySelector('.game'));
  if (!game) return () => {};
  const btn = document.getElementById('ctrlbtn'), hint = document.getElementById('taphint');
  const bleeding = () => game.hasAttribute('data-bleed');
  const shown = () => game.dataset.controls === 'shown';
  /** Guided practice has its own line and buttons in place of the score and the bar. */
  const practising = () => game.hasAttribute('data-practice');
  /** @param {boolean} on */
  const set = on => {
    if (on === shown()) return;
    // hiding with focus inside the toolbar would drop focus to the page: keep it on the button that brings them back
    if (!on && document.activeElement?.closest('#gamebar, #shotring, #menubtn')) btn?.focus();
    game.dataset.controls = on ? 'shown' : 'hidden';
    btn?.setAttribute('aria-expanded', String(on));
  };
  const bar = document.getElementById('gamebar');
  /** The shot's ring around a tap, over the bar at the bottom, or null for the bar alone. The ring stays where it is as it fades out. @param {{ x: number, y: number, steps: string } | null} at */
  const ring = at => {
    if (at) { game.dataset.ring = at.steps; game.style.setProperty('--ring-x', at.x + 'px'); game.style.setProperty('--ring-y', at.y + 'px'); }
    else delete game.dataset.ring;
  };
  /** Where the ring goes for a tap. Only a player about to shoot gets it: a replay, a choice, a result, a lesson and moving balls keep the bar, whose place their own cards allow for. @param {number} x @param {number} y */
  const ringAt = (x, y) => {
    const m = c.model();
    if (m.mode !== 'aim' || m.match.choice || m.match.winner != null || sh.replaying() || game.dataset.onboard) return null;
    if (practising()) return ringPlace({ x, y }, { w: innerWidth, top: (document.getElementById('practiceline')?.getBoundingClientRect().bottom ?? 0) + 8, bottom: (document.getElementById('practicefoot')?.getBoundingClientRect().top ?? innerHeight) - 12 });
    const score = document.getElementById('scoreline')?.getBoundingClientRect();
    // Push out, Place cue ball and Call sit over the bar, one 48 px row. A nudge can bring Call up later
    const row = m.callType === 'ball' || document.querySelector('#push:not([hidden]), #placecue:not([hidden])') ? 60 : 0;
    const say = document.getElementById('status')?.offsetHeight ?? 0;
    return ringPlace({ x, y }, { w: innerWidth, top: (score?.bottom ?? 0) + say + 16, bottom: Math.min(innerHeight, bar?.getBoundingClientRect().top ?? innerHeight) - 12 - row });
  };
  const faceOpen = () => game.dataset.face === 'open';
  const right = /** @type {HTMLElement | null} */ (document.querySelector('.right'));
  const lesson = document.getElementById('obcall');
  const spinLesson = () => game.dataset.lesson === 'lesson-angle' || game.dataset.lesson === 'lesson-draw';
  const closeFace = () => {
    if (!faceOpen()) return;
    if (document.activeElement?.closest('.right')) /** @type {HTMLElement} */ (document.activeElement).blur();
    delete game.dataset.face;
    delete game.dataset.faceCompact;
    delete game.dataset.faceMessage;
  };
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
    // At the cushion the angle badge moves inward to stay on screen.
    // Fit against its centre so the panel still clears the whole badge.
    ball.y = Math.max(24, Math.min(innerHeight - 24, ball.y));
    set(false);
    game.dataset.face = 'open';
    // Fit the controls before placing them. Clamping a tall panel to the
    // viewport alone can slide it back over the cue ball.
    const near = Math.min(ball.y, innerHeight - ball.y);
    const gap = faceClearance(ball);
    const status = document.getElementById('status');
    const message = (status?.offsetHeight ?? 0) + (hint?.offsetHeight ?? 0);
    // Near a rail, leave room beyond the panel for the referee as well.
    const reserve = near - gap < message + 2 * faceMargin ? message + faceMargin : 0;
    let room = innerHeight - near - gap - faceMargin - reserve;
    // The Spin lesson has its card below the ball. Cue angle puts the
    // directions above it, followed by the referee, then the dial.
    const teaching = lesson && spinLesson();
    if (teaching) {
      const card = lesson.getBoundingClientRect();
      if (game.dataset.lesson === 'lesson-angle') {
        game.style.setProperty('--lesson-status', card.bottom + faceMargin + 'px');
        room = ball.y - gap - card.bottom - 2*faceMargin - (status?.offsetHeight ?? 0);
      } else room = card.top - faceMargin - ball.y - gap;
    }
    game.style.setProperty('--face-room', `${room}px`);
    delete game.dataset.faceCompact;
    if (right.scrollHeight > right.clientHeight) game.dataset.faceCompact = '';
    const rc = right.getBoundingClientRect();
    const [x, y] = facePlace(ball, { w: rc.width, h: rc.height }, { w: innerWidth, h: innerHeight });
    const above = Math.min(y, ball.y - gap);
    const below = innerHeight - Math.max(y + rc.height, ball.y + gap);
    game.dataset.faceMessage = teaching || above >= below ? 'top' : 'bottom';
    game.style.setProperty('--fx', `${x}px`); game.style.setProperty('--fy', `${y}px`);
  };
  // Follow a table resize, which the view defers while a finger is down.
  const refit = new ResizeObserver(() => { if (faceOpen() && bleeding()) openFace(); });
  refit.observe(game);
  if (lesson) refit.observe(lesson);
  new MutationObserver(closeFace).observe(game, { attributes:true, attributeFilter:['data-lesson'] });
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
  const place = /** @type {HTMLButtonElement} */ (document.getElementById('placecue'));
  const call = /** @type {HTMLButtonElement} */ (document.getElementById('callball'));
  const contact = /** @type {HTMLElement} */ (document.getElementById('firstcontact'));
  const guide = /** @type {HTMLInputElement} */ (document.getElementById('guide'));
  const placing = () => tableEl.hasAttribute('data-placing');
  // Placement commits on pointerup. A synthesized click can then land on
  // Place cue ball or another control that just returned under the finger.
  tableEl.addEventListener('touchstart', e => {
    if (placing() && e.cancelable) e.preventDefault();
  }, { passive:false });
  /** @param {boolean} active */
  const arm = active => setPlacement(tableEl, active ? c.model().match.inHand : null);
  document.addEventListener('click', e => {
    if (!(e.target instanceof Element)) return;
    if (placing() && e.target.closest('#obcall :is([data-ob=ball],[data-ob=pocket])')) arm(false);
    if (!e.target.closest('#placecue, #obcall [data-ob=place]')) return;
    arm(!placing());
    if (placing() && bleeding()) set(false);   // the whole table is a target now
    target = null;
    const where = kitchen(c.model()) ? 'behind the head string' : 'on the cloth';
    view.status(placing() ? 'Choose a clear spot ' + where + '.' : 'Placement cancelled.');
  });
  const cancel = () => {
    if (!placing()) return;
    arm(false); press = null;
    view.status('Placement cancelled.');
  };
  addEventListener('keydown', e => {
    if (!placing() || e.key !== 'Escape' || document.querySelector('dialog[open]')) return;
    // A captured placement press also needs bindTable's Escape to restore the ball.
    if (!press) e.stopImmediatePropagation();
    e.preventDefault(); cancel();
    tableEl.focus({preventScroll:true});
  }, true);
  addEventListener('blur', cancel);
  document.addEventListener('visibilitychange', () => { if (document.hidden) cancel(); });

  // The explicit call stays pinned even when the next adjustment changes the first hit.
  /** @param {import('../app/controller.js').Model} m */
  const candidate = m => m.callType === 'ball' ? target ?? m.picks.ball ?? m.aim.hit : null;
  call.addEventListener('click', () => {
    const m = c.model();
    if (sh.replaying() || m.mode !== 'aim' || m.match.choice) return;
    const id = candidate(m), ball = m.balls.find(b => b.id === id && b.on);
    if (!ball) return;
    c.callBallAt(ball.x, ball.y);
    if (m.match.drill?.key !== 'lesson-call') view.status(c.model().picks.ball === id ? 'Called ball ' + id + '.' : 'Ball called from your aim.');
    tableEl.focus({preventScroll:true});
  });
  /** @type {import('../contracts').MatchState | undefined} */
  let lastMatch;
  /** @type {HTMLElement | null} */
  let outlined = null;
  /** @type {number | null} */
  let previousTarget = null;
  /** @type {import('../app/controller.js').Model['picks'] | null} */
  let lessonPicks = null;
  // Use the model already drawn by the frame. Change the status once per
  // contact transition and leave the referee's message in its own region.
  /** @param {import('../app/controller.js').Model} m */
  function updateAim(m) {
    const active = m.mode === 'aim' && !m.match.choice && m.match.winner == null && !sh.replaying();
    if (game?.dataset.ring && shown() && !active) ring(null);
    // Buttons, keys and table taps all replace picks. Report the new pair
    // after the board refresh so an earlier refusal cannot outlive a pick.
    const picks = m.match.drill?.key === 'lesson-call' ? m.picks : null;
    if (active && picks && picks !== lessonPicks && (lessonPicks || picks.ball != null || picks.pocket != null)) {
      view.status(view.onboarding.callLessonHint(m));
    }
    lessonPicks = picks;
    // Keep the placement layout stable until the release point has been read.
    if (m.mode === 'place' && placing()) return;
    if (!active || m.match !== lastMatch) {
      target = null;
      if (placing()) arm(false);
      lastMatch = m.match;
    }
    const canPlace = active && m.match.inHand !== 'none';
    if (place.hidden !== !canPlace) place.hidden = !canPlace;
    if (target !== previousTarget || !outlined?.isConnected && target !== null) {
      outlined?.classList.remove('aim-target');
      outlined = target === null ? null : tableEl.querySelector('.ball[data-id="' + target + '"]');
      outlined?.classList.add('aim-target');
      tableEl.toggleAttribute('data-choose-pocket', !!outlined);
      previousTarget = target;
    }
    const id = active && !placing() ? candidate(m) : null;
    if (call.hidden !== (id == null)) call.hidden = id == null;
    if (id != null) {
      const label = (m.picks.ball === id ? 'Release ' : 'Call ') + id;
      if (call.textContent !== label) call.textContent = label;
    }
    const hit = m.aim.hit;
    const wrong = hit != null && !m.legal.includes(hit) && !(m.pushArmed && m.match.pushAvail);
    const text = !active || placing() || !guide.checked ? '' : hit == null ? 'Cushion first.' :
      (wrong ? 'Wrong first ball · ' : 'First contact · ') + hit;
    if (contact.textContent !== text) contact.textContent = text;
  }

  /** A tap on the table that is no cue ball and no open face: aim at a ball, cut it to a pocket, or nothing. @returns {boolean} whether it aimed */
  const aimTap = (/** @type {number} */ x, /** @type {number} */ y) => {
    const m = c.model(), cue = c.cuePos(); if (m.mode !== 'aim' || !cue) return false;
    if (m.practice && !m.practice.free.aim) return false;
    const id = ballAt(x, y);
    if (id != null) {
      const b = m.balls.find(b => b.id === id);
      if (!b) return false;
      target = id; c.setAim(fullAim(cue, [b.x, b.y]));
      view.status('Aiming at the ' + id + '. ' + (m.match.drill?.key === 'lesson-call' ? view.onboarding.callLessonHint(m) : 'Choose a pocket.'));
      return true;
    }
    const b = target == null ? null : m.balls.find(b => b.id === target && b.on), k = b ? pocketAt(x, y) : null;
    if (b && k) {
      c.setAim(cutAim(cue, [b.x, b.y], [k.mx, k.my], m.params.R));
      view.status('Aiming the ' + b.id + ' at the ' + k.name + '.');
      return true;
    }
    return false;
  };
  /** The player asked (a tap, H, the button): toggle, and the first-run hint has done its job. A tap opens the shot's ring around itself with the bar; H and the button open the bar alone. @param {{ x: number, y: number }} [tap] */
  const toggle = tap => {
    if (hint && !hint.hidden) { hint.hidden = true; try { localStorage.setItem(HINT_SEEN, '1'); } catch { /* storage refused: the hint returns next visit */ } }
    closeFace(); cancel();
    delete game.dataset.say;   // the referee's pill (src/view/index.js) has been seen
    // without a tap there is no ring, so the bar holds the shot's buttons too; practice has no bar, so its ring opens on the table
    if (!shown()) {
      const at = tap ?? (practising() ? { x: innerWidth/2, y: innerHeight/2 } : null);
      ring(at && ringAt(at.x, at.y)); game.toggleAttribute('data-shotbar', !at);
    }
    set(!shown());
  };
  sh.openRing = at => { closeFace(); ring(at && ringAt(at.x, at.y)); set(true); };
  // leaving full bleed forgets the state: the controls start hidden next time, without a fade on entering
  new MutationObserver(() => { if (!bleeding()) { closeFace(); ring(null); } if (!bleeding() && game.dataset.controls) { delete game.dataset.controls; btn?.setAttribute('aria-expanded', 'false'); } })
    .observe(game, { attributes: true, attributeFilter: ['data-bleed'] });
  if (hint) { let seen = false; try { seen = localStorage.getItem(HINT_SEEN) === '1'; } catch { /* no storage: show it */ } hint.hidden = seen; }

  // every pointer on the page (the spin pad and power bar too), so a tap is only ever the one finger down
  const down = new Set();
  /** A tap has just been handled, so the click the browser makes from it is not wanted: the ring or the spin face it opened can be under the finger by then. */
  let tapped = false;
  tableEl.addEventListener('touchend', e => { if (tapped && e.cancelable) e.preventDefault(); tapped = false; }, { passive: false });
  /** The press that may become a tap. @type {{ id: number, t: number, x: number, y: number, alone: boolean, acted: boolean, ball: boolean } | null} */
  let press = null;
  addEventListener('pointerdown', e => { down.add(e.pointerId); if (press && e.pointerId !== press.id) press.alone = false; }, true);
  for (const t of ['pointerup', 'pointercancel']) addEventListener(t, e => { down.delete(/** @type {PointerEvent} */ (e).pointerId); }, true);
  addEventListener('blur', () => { down.clear(); press = null; });
  document.addEventListener('visibilitychange', () => { down.clear(); press = null; });

  tableEl.addEventListener('pointerdown', e => {
    if (placing() && !e.isPrimary) return;
    press = null;
    // A stroke being loaded is never a tap. A pocket call marks the press
    // acted in bindTable, which handles the same press immediately after us.
    const m = c.model();
    if (e.button !== 0 || m.mode === 'pull') return;
    if (placing()) {
      e.preventDefault();
      tableEl.focus({preventScroll:true});
      tableEl.setPointerCapture(e.pointerId);
    }
    press = { id: e.pointerId, t: e.timeStamp, x: e.clientX, y: e.clientY, alone: down.size <= 1, acted: false, ball: m.mode === 'aim' && onCueBall(e) };
  });
  sh.acted = () => { target = null; if (press) press.acted = true; if (bleeding()) { set(false); closeFace(); } };
  tableEl.addEventListener('pointerup', e => {
    const p = press;
    if (!p || p.id !== e.pointerId) return;
    press = null;
    if (!isTap({ travel: Math.hypot(e.clientX - p.x, e.clientY - p.y), ms: e.timeStamp - p.t, alone: p.alone, acted: p.acted })) return;
    tapped = e.pointerType === 'touch' && bleeding();   // touchend follows this pointerup
    // the cue ball opens the spin face; with the face open, any tap on the table closes it and does nothing else
    if (sh.replaying()) { if (bleeding()) toggle(); return; }
    if (c.model().match.choice) return;
    if (placing()) {
      if (dropCue(c, view, view.toWorld(e.clientX, e.clientY), true)) arm(false);
    } else if (faceOpen()) closeFace();
    else if (p.ball && !practising()) {
      if (bleeding()) openFace();
      else if (spinLesson() && (e.pointerType === 'touch' || game.scrollHeight > game.clientHeight)) {
        // On a turned phone the dial lives below the table. Honour the
        // same lesson gesture even if the player previously hid the panel.
        const spin = document.getElementById('spinbtn');
        if (spin?.getAttribute('aria-pressed') === 'false') spin.click();
        document.getElementById('shot')?.scrollIntoView({ block:'nearest' });
      }
    }
    else if (aimTap(e.clientX, e.clientY)) { if (bleeding()) set(false); }
    else { target = null; if (bleeding()) toggle({ x: e.clientX, y: e.clientY }); }
  });
  for (const type of ['pointercancel', 'lostpointercapture']) {
    tableEl.addEventListener(type, e => {
      if (press?.id !== /** @type {PointerEvent} */(e).pointerId) return;
      press = null; cancel();
    });
  }

  const focusToolbar = () => document.getElementById(bleeding() ? 'menubtn' : 'settingsbtn')?.focus({preventScroll:true});
  btn?.addEventListener('click', () => { toggle(); if (shown()) focusToolbar(); });
  // the toolbar's spin button opens the spin face in this layout (the shot controls are no longer with the controls; step 4d),
  // before the button's own handler, which shows the shot controls elsewhere
  document.getElementById('spinbtn')?.addEventListener('click', e => {
    if (!bleeding()) return;
    e.stopImmediatePropagation();
    cancel();
    if (faceOpen()) closeFace(); else openFace();
  }, true);
  addEventListener('keydown', e => { if (e.key === 'Escape' && !e.repeat && faceOpen() && !document.querySelector('#sbwrap.dragging')) { closeFace(); e.preventDefault(); } }, true);
  addEventListener('keydown', e => {
    if (btn?.inert || !view.tableOnScreen() || e.repeat || e.metaKey || e.ctrlKey || e.altKey || !CONTROL_KEYS.includes(keyAt(e))) return;
    const t = e.target;
    if (t instanceof Element && (t.matches('input,select,textarea,[contenteditable]') || t.closest('dialog'))) return;
    e.preventDefault();
    if (bleeding()) toggle(); else focusToolbar();
  });
  return updateAim;
}
