// The shot controls, the toolbar's rack and history buttons, the rules text's choices and the settings dialog, turned into controller and view commands.
// The toolbar and settings: settings, undo / redo, restart or next rack, choice buttons, push out.
// The shot controls: the spin control (the ball seen down the cue, with the angle dial on its rim; a two-finger swipe
// on it also sets the angle) and the power bar under it (a drag down loads power and its release shoots; a click does nothing). Each slider follows the
// pointer; with Shift held it moves a tenth as far, and once a drag has gone fine it stays
// relative, so letting go of Shift never makes the value jump.

import { bindSettingsTabs, showTab } from './settings.js';
import { drillOf, pickGame } from './onboarding.js';
import { armPx, ELEV_PX, FINE, QUICK_STEPS, NUDGE, NUDGE_EVERY, NUDGE_FAST, NUDGE_HOLD, STEP, SWIPE_LINGER, WHEEL_PX, quickTip } from './gestures.js';

/** @typedef {import('../app/controller.js').Controller} Controller */
/** @typedef {import('./index.js').InputView} InputView */
/** @typedef {import('./index.js').Shared} Shared */
/** @typedef {import('../contracts').GameKey} GameKey */
/** @typedef {import('../contracts').ClothKey} ClothKey */
/** @typedef {import('../contracts').CueSlot} CueSlot */
/** @typedef {import('../contracts').Seat} Seat */
/** @typedef {import('../contracts').PocketKey} PocketKey */
/** @typedef {import('../contracts').TableSize} TableSize */
/** @typedef {import('../contracts').ChoiceId} ChoiceId */

/** @param {string} sel */
const $ = sel => /** @type {HTMLInputElement} */ (document.querySelector(sel));
/** localStorage key: the full-bleed phone layout is switched on in Settings. */
const BLEED_KEY = 'pool.bleed';

/**
 * Arrow keys on a focused slider: they belong to the slider, not to aiming.
 * @param {HTMLElement} el @param {(dx: number, dy: number) => void} step  unit steps, Shift scaled
 */
function sliderKeys(el, step) {
  el.addEventListener('keydown', e => {
    const f = e.shiftKey ? FINE : 1;
    const mv = /** @type {Record<string, [number, number]>} */ ({ ArrowLeft: [-f, 0], ArrowRight: [f, 0], ArrowUp: [0, f], ArrowDown: [0, -f] })[e.key];
    if (!mv || e.altKey || e.metaKey || e.ctrlKey) return;
    step(mv[0], mv[1]); e.preventDefault(); e.stopPropagation();
  });
}

/** @param {Controller} c @param {InputView} view @param {Shared} sh */
export function bindPanel(c, view, sh) {
  // ---- spin control. One tab stop drives both named native ranges. Keep arrow
  // presses on the untouched axis exact, including at the curved grip limit.
  const pad = $('#pad'), ang = $('#angle'), knob = $('#angknob'), wrap = $('#sbwrap');
  for (const [x, y, face] of [['#tipx', '#tipy', pad], ['#ringx', '#ringy', $('#ringface')]].map(s => s.map(e => typeof e === 'string' ? $(e) : e))) {
    x.addEventListener('input', () => c.setTipAxis(x.valueAsNumber, c.model().stroke.b, true));
    y.addEventListener('input', () => c.setTipAxis(c.model().stroke.a, y.valueAsNumber, false));
    sliderKeys(face, (dx, dy) => c.nudgeTip(dx*STEP.tip, dy*STEP.tip));
  }
  sliderKeys(ang, (x, y) => c.setElevation(c.elevation() + (y || x)*STEP.elevation));
  view.setShotSteps(QUICK_STEPS, FINE);
  for (const sign of [-1, 1]) {
    $(sign < 0 ? '#lowercue' : '#raisecue').addEventListener('click', () => {
      if (sh.replaying() || c.model().mode !== 'aim') return;
      c.setElevation(c.elevation() + sign * STEP.elevation);
      view.status('Cue angle ' + Number(c.elevation().toFixed(1)) + '°.');
    });
  }
  // Each named spin replaces both axes and cycles through its strength levels.
  for (const b of /** @type {NodeListOf<HTMLButtonElement>} */ (document.querySelectorAll('#quick [data-quick]'))) {
    b.addEventListener('click', () => {
      if (sh.replaying()) return;
      const s = c.model().stroke, [a, bb] = quickTip(/** @type {import('./gestures.js').QuickSpin} */ (b.dataset.quick), s.a, s.b);
      c.setTip(a, bb);
    });
  }
  // A pointer press steps once immediately. Only keyboard and assistive clicks
  // need a step on click. An interrupted press cannot consume a later click.
  for (const [sel, dir] of /** @type {[string, number][]} */ ([['#nudgel', 1], ['#nudger', -1], ['#ringleft', 1], ['#ringright', -1]])) {
    const b = $(sel);
    let timer = 0, n = 0;
    const step = () => { c.nudgeAim(dir*NUDGE*(n > NUDGE_FAST ? 4 : 1)); n++; timer = window.setTimeout(step, n === 1 ? NUDGE_HOLD : NUDGE_EVERY); };
    const stop = () => clearTimeout(timer);
    b.addEventListener('pointerdown', e => { if (!e.isPrimary || e.button !== 0) return; stop(); n = 0; step(); });
    for (const t of ['pointerup', 'pointercancel', 'pointerleave', 'lostpointercapture']) b.addEventListener(t, stop);
    window.addEventListener('blur', stop);
    document.addEventListener('visibilitychange', stop);
    b.addEventListener('click', e => { if (e.detail === 0) c.nudgeAim(dir*NUDGE); });
  }

  // The angle follows the rim from 9 o'clock (0°) towards 12. A knob grab
  // retains its offset. A track press and a tap away from the dot jump directly.
  /** @param {PointerEvent} e @param {DOMRect} r */
  const angleAt = (e, r) => {
    const th = 180 - Math.atan2(r.top + r.height/2 - e.clientY, e.clientX - r.left - r.width/2)*180/Math.PI;
    return th > 180 ? th - 360 : th;
  };
  let linger = 0;
  /** @param {boolean} running */
  const swiping = running => {
    clearTimeout(linger); wrap.classList.add('swiping');
    if (!running) linger = window.setTimeout(() => wrap.classList.remove('swiping'), SWIPE_LINGER);
  };
  wrap.addEventListener('wheel', e => {
    e.preventDefault();
    const px = e.deltaMode === 1 ? e.deltaY*16 : e.deltaY;
    c.setElevation(c.elevation() - px/WHEEL_PX*(e.shiftKey ? FINE : 1)); swiping(false);
  }, { passive: false });

  // One snapshot covers the face, dial and a second finger taking over for a
  // swipe. Restore the angle first, since the cue it selects can change grip.
  /** @type {Map<number, number>} */ const pointers = new Map();
  /** @type {{a:number, b:number, angle:number, tool:'pad'|'angle'|'swipe'|'none', x:number, y:number, relative:boolean, offset:number, grab:boolean, startX:number, startY:number} | null} */
  let drag = null;
  const restore = () => {
    if (!drag) return;
    c.setElevation(drag.angle);
    c.setTip(drag.a, drag.b);
  };
  wrap.addEventListener('pointerdown', e => {
    if (e.button !== 0 || (drag && (e.pointerType !== 'touch' || e.isPrimary || drag.tool === 'swipe'))) return;
    e.preventDefault();
    // Leave the arrows with aim after a pointer press.
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    wrap.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, e.clientY);
    if (drag) {
      restore();
      drag.tool = 'swipe';
      swiping(true);
      return;
    }
    const { a, b } = c.model().stroke, angle = c.elevation();
    const target = /** @type {Element} */ (e.target), r = pad.getBoundingClientRect();
    const tool = pad.contains(target) ? 'pad' : ang.contains(target) || target === knob ? 'angle' : 'none';
    const grab = target === $('#paddot');
    drag = { a, b, angle, tool, x:e.clientX, y:e.clientY, relative:e.shiftKey, grab, startX:e.clientX, startY:e.clientY,
      offset:target === knob ? angle - angleAt(e, r) : 0 };
    wrap.classList.add('dragging');
    if (e.shiftKey) return;
    if (tool === 'pad' && !grab) c.setTip(2*(e.clientX - r.left)/r.width - 1, 1 - 2*(e.clientY - r.top)/r.height);
    if (tool === 'angle' && target !== knob) c.setElevation(angleAt(e, r));
  });
  wrap.addEventListener('pointermove', e => {
    const d = drag, prev = pointers.get(e.pointerId);
    if (!d || prev == null) return;
    pointers.set(e.pointerId, e.clientY);
    const scale = e.shiftKey ? FINE : 1;
    if (d.tool === 'swipe') {
      if (pointers.size === 2) c.setElevation(c.elevation() - (e.clientY - prev)*scale/(2*ELEV_PX));
      return;   // a finger left over from a swipe never moves the tip
    }
    const r = pad.getBoundingClientRect();
    if (e.shiftKey) d.relative = true;
    const dx = (e.clientX - d.x)*scale, dy = (e.clientY - d.y)*scale;
    if (d.tool === 'angle') {
      c.setElevation(d.relative ? c.elevation() - dy/ELEV_PX : angleAt(e, r) + d.offset);
    } else if (d.tool === 'pad') {
      if (!d.relative && !d.grab) c.setTip(2*(e.clientX - r.left)/r.width - 1, 1 - 2*(e.clientY - r.top)/r.height);
      else {
        // A grab is measured from the press, even after the dot has hit
        // the grip limit. Shift switches to fine steps at the current dot.
        const { a, b } = d.relative ? c.model().stroke : d;
        const x = a + 2*(d.relative ? dx : e.clientX - d.startX)/r.width;
        const y = b - 2*(d.relative ? dy : e.clientY - d.startY)/r.height;
        if (a === x || b === y) c.setTipAxis(x, y, a !== x);
        else c.setTip(x, y);
      }
    }
    d.x = e.clientX; d.y = e.clientY;
  });
  const finish = () => {
    const ids = [...pointers.keys()];
    pointers.clear(); drag = null;
    for (const id of ids) if (wrap.hasPointerCapture(id)) wrap.releasePointerCapture(id);
    wrap.classList.remove('dragging');
  };
  const cancel = () => {
    if (!drag) return;
    restore();
    finish();
    clearTimeout(linger);
    wrap.classList.remove('swiping');
    view.status('Spin and cue angle restored.');
  };
  wrap.addEventListener('pointerup', e => {
    if (!pointers.delete(e.pointerId)) return;
    if (drag?.tool === 'swipe' && pointers.size === 1) swiping(false);
    if (!pointers.size) finish();
  });
  for (const type of ['pointercancel', 'lostpointercapture']) {
    document.addEventListener(type, e => { if (pointers.has(/** @type {PointerEvent} */ (e).pointerId)) cancel(); }, true);
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) cancel(); });
  window.addEventListener('blur', cancel);
  window.addEventListener('keydown', e => {
    if (e.key !== 'Escape' || !drag) return;
    e.preventDefault(); e.stopImmediatePropagation();
    cancel();
  }, true);

  // Stepping never fires. The cue pull and the bar still fire on deliberate release.
  const finePull = $('#finepull');
  finePull.addEventListener('click', () => {
    if (sh.replaying()) return;
    const on = finePull.ariaPressed !== 'true';
    finePull.ariaPressed = String(on);
    // On a phone the toolbar sits over the cue. Uncover the stick before the pull.
    if ($('.game').hasAttribute('data-bleed')) {
      sh.acted();
      $('#table').focus({preventScroll:true});
      view.status(on ? 'Fine pull on. Pull back on the cue.' : 'Fine pull off.');
    }
  });
  for (const sign of [-1, 1]) {
    $(sign < 0 ? '#lesspower' : '#morepower').addEventListener('click', () => {
      if (sh.replaying() || c.model().mode !== 'aim') return;
      c.setPower(Number((c.power().fraction + sign * STEP.powerButton).toFixed(6)));
    });
  }
  $('#shoot').addEventListener('click', () => {
    if (!sh.replaying() && c.fire()) $('#table').focus({ preventScroll:true });
  });
  const pw = $('#power'), label = $('.powlab h2');
  /** @type {{id:number, y:number, start:number, armed:boolean, relative:boolean, before:number} | null} */
  let pd = null;
  pw.addEventListener('pointerdown', e => {
    if (pd || !e.isPrimary || e.button !== 0 || c.model().mode !== 'aim' || sh.replaying()) return;
    e.preventDefault();
    pw.focus({preventScroll:true});
    pw.setPointerCapture(e.pointerId);
    pd = { id:e.pointerId, y:e.clientY, start:e.clientY, armed:false, relative:e.shiftKey, before:c.pull() };
    label.textContent = 'Drag to load';
  });
  pw.addEventListener('pointermove', e => {
    if (!pd || pd.id !== e.pointerId || sh.replaying()) return;
    if (!pd.armed && Math.abs(e.clientY - pd.start) < armPx(e.pointerType)) return;
    pd.armed = true;
    const rc = pw.getBoundingClientRect();
    if (e.shiftKey) pd.relative = true;
    if (pd.relative) c.setPower(c.power().fraction + (e.clientY - pd.y)*(e.shiftKey ? FINE : 1)/rc.height);
    else c.setPower((e.clientY - rc.top)/rc.height);
    pd.y = e.clientY;
    const ready = !!c.power().V;
    label.toggleAttribute('data-armed', ready);
    const text = ready ? 'Release to shoot' : c.pull() ? 'Below minimum' : 'Release to clear';
    if (label.textContent !== text) label.textContent = text;
  });
  const powerEnd = (/** @type {boolean} */ shoot) => {
    const d = pd; pd = null; if (!d) return;
    if (pw.hasPointerCapture(d.id)) pw.releasePointerCapture(d.id);
    label.removeAttribute('data-armed');
    label.textContent = 'Power';
    if (!d.armed) return;
    if (!shoot || sh.replaying()) {
      c.setPull(d.before);
      view.status('Stroke cancelled. Power restored to ' + Math.round(c.power().fraction*1000)/10 + '%.');
    } else if (!c.fire() && c.model().match.choice) sh.showChoice();
  };
  for (const type of ['pointerup','pointercancel','lostpointercapture']) {
    document.addEventListener(type, e => {
      if (pd?.id === /** @type {PointerEvent} */ (e).pointerId) powerEnd(type === 'pointerup');
    }, true);
  }
  window.addEventListener('blur', () => powerEnd(false));
  document.addEventListener('visibilitychange', () => { if (document.hidden) powerEnd(false); });
  window.addEventListener('keydown', e => {
    if (e.key !== 'Escape' || !pd) return;
    e.preventDefault(); e.stopImmediatePropagation();
    powerEnd(false);
  }, true);
  sliderKeys(pw, (x, y) => c.setPower(c.power().fraction + (y || x)*STEP.power));

  // ---- settings, the toolbar's rack and history buttons, the end card
  const dlg = /** @type {HTMLDialogElement} */ (/** @type {unknown} */ ($('#settings')));
  // Player 2: a computer opponent, when the page has one (window.__pool.ai, wired in main.js); else Person only
  /** @returns {{ setLevel(level: null | 'club' | 'strong' | 'pro'): void, thinking(): boolean, level?(): null | 'club' | 'strong' | 'pro' } | undefined} */
  const ai = () => /** @type {any} */ (window).__pool?.ai;
  const p2 = /** @type {HTMLSelectElement} */ (/** @type {unknown} */ ($('#p2')));
  // More options keeps the shelf open. Its match controls edit the pick until Start.
  const setup = view.onboarding;
  const syncP2 = () => { const a = ai(); p2.disabled = !a; p2.value = a?.level?.() ?? ''; };   // matches the opponent after a hot reload too
  $('#obsetup').addEventListener('close', syncP2);   // discard the pending opponent when leaving the shelf for a drill or via Escape
  p2.addEventListener('change', () => {
    const a = ai(); if (!a) { p2.value = ''; return; }
    const v = p2.value; if (v !== '' && v !== 'club' && v !== 'strong' && v !== 'pro') throw new Error(`unknown Player 2 level ${v}`);
    if (setup.screen() === 'setup') { setup.setPick({ ...setup.pick(), opponent: v || 'human' }); return; }
    a.setLevel(v === '' ? null : v);
    view.status(v ? `Player 2 is the computer (${p2.selectedOptions[0].textContent}).` : 'Player 2 is human.');
  });
  const thinkingEl = $('#thinking');
  setInterval(() => { const t = !!ai()?.thinking(); if (thinkingEl.hidden === t) thinkingEl.hidden = !t; }, 150);
  $('#settingsbtn').addEventListener('click', () => { syncP2(); dlg.showModal(); });
  $('#closesettings').addEventListener('click', () => dlg.close());
  dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });   // a click on the backdrop
  $('#undo').addEventListener('click', () => sh.history(false));
  $('#redo').addEventListener('click', () => sh.history(true));
  // The game picker holds a game key, or drill:<key> for a drill.
  /** @param {string} v @param {number} [race] */
  const startPicked = (v, race) => {
    if (v.startsWith('drill:')) c.newGame('drill', undefined, { drill: drillOf(v) });
    else c.newGame(/** @type {GameKey} */ (v), +$('#goal').value, { race });
    view.clearTrace();
  };
  $('#restart').addEventListener('click', () => {
    if (c.model().match.winner != null) c.nextRack(); else c.restart();
    view.clearTrace();
  });
  $('#push').addEventListener('click', () => {
    if (sh.replaying() || !c.model().match.pushAvail) return;
    c.togglePush();
    const { match, pushArmed } = c.model();
    const opponent = match.players[match.turn === 0 ? 1 : 0].name;
    view.status(pushArmed ? `Push out is on for this shot. If legal, ${opponent} chooses who shoots.` : 'Push out cancelled.');
  });

  // ---- end of a rack or match: the card over the table
  const wrap2 = $('#tablewrap');
  // Leave activation to the native disclosure before the window handles game keys.
  $('#endstats').addEventListener('keydown', e => {
    if (e.target instanceof HTMLElement && e.target.matches('summary') && (e.key === ' ' || e.key === 'Enter')) e.stopPropagation();
  });
  $('#endnext').addEventListener('click', () => { c.nextRack(); view.clearTrace(); });
  $('#endundo').addEventListener('click', () => sh.history(false));
  $('#endnew').addEventListener('click', () => {
    if (c.model().match.drill) startPicked($('#endnew').value); else c.restart();
    view.clearTrace();
  });
  $('#endchange').addEventListener('click', () => {
    // WebKit does not focus a clicked button. Give the dialog a return target before it opens.
    $('#endchange').focus();
    showTab('play'); dlg.showModal(); $('#game').focus();
  });
  for (const card of ['end', 'choice']) {
    const hide = () => {
      wrap2.classList.add(card + 'min');
      $('#' + card + 'show').focus();
    };
    $('#' + card + 'hide').addEventListener('click', hide);
    $('#' + card + 'card').addEventListener('keydown', e => {
      if (e.key !== 'Escape') return;
      e.preventDefault();   // keep repeats on this layer after focus moves
      e.stopPropagation();
      hide();
    });
  }
  $('#endshow').addEventListener('click', () => { wrap2.classList.remove('endmin'); $('#endnext').focus(); });
  const openChoice = () => {
    wrap2.classList.remove('choicemin');
    $('#choice button')?.focus();
  };
  $('#choiceshow').addEventListener('click', openChoice);
  sh.showChoice = () => {
    if (!c.model().match.choice || $('#choicecard').hidden || sh.replaying()) return;
    view.status('Choose an option first.');
    openChoice();
  };
  $('#choice').addEventListener('click', e => {
    const id = /** @type {HTMLElement} */ (e.target).closest('button')?.dataset.choice;
    if (!id || sh.replaying()) return;
    c.choose(/** @type {ChoiceId} */ (id));
    if (!c.model().match.choice) {
      const table = $('#table');
      table.focus({ preventScroll:true });
      // When the page has scrolled to a card, focus alone may leave less than
      // half the cloth visible. The shot keys require the table back in view.
      if (!view.tableOnScreen()) table.scrollIntoView({ block:'nearest', inline:'nearest' });
    }
  });

  // ---- settings
  // An open picker can outlive the start of a shot. Check the model again
  // when the change arrives, and confirm only a restart the controller took.
  const resetTarget = () => { $('#gamenote').textContent = $('#racenote').textContent = $('#goalnote').textContent = ''; };
  dlg.addEventListener('close', resetTarget);
  for (const id of /** @type {const} */ (['game', 'goal', 'race'])) {
    const field = $('#' + id);
    field.addEventListener('change', () => {
      resetTarget();
      const game = /** @type {import('../view/onboarding.js').SetupPick['game']} */ ($('#game').value);
      if (setup.screen() === 'setup') {
        setup.setPick(id === 'game' ? pickGame(setup.pick(), game, sh.lengths) : { ...setup.pick(), length: +field.value });
        return;
      }
      const { match: before, mode } = c.model();
      if (mode === 'run') {
        field.value = id === 'game' ? (before.drill ? `drill:${before.drill.key}` : before.game) : String(before[id]);
        return;
      }
      if (id === 'game') startPicked(game);
      else c.newGame(before.game, id === 'goal' ? +field.value : before.goal, { race: id === 'race' ? +field.value : before.race });
      const st = c.model().match;
      if (st === before) return;
      if (id !== 'game') view.clearTrace();
      const unit = ['straight', 'onepocket', 'bank'].includes(st.game) ? 'game' : 'rack';
      const target = id === 'goal' || (id === 'game' && st.game === 'straight') ? `${st.goal} points per game.`
        : st.race ? `First to ${st.race} ${unit}${st.race === 1 ? '' : 's'}.` : 'Open play.';
      const day = c.model().daily?.table;
      const message = day ? `Table of the day. ${day.counted ? 'Your first clear counts.' : 'This try is practice.'}` : st.drill ? 'New drill.' : 'New match. ' + target;
      $('#' + id + 'note').textContent = message;
      view.status(message);
    });
  }
  $('#tablesize').addEventListener('change', () => {
    const field = $('#tablesize'), size = /** @type {TableSize} */ (field.value);
    if (setup.screen() === 'setup') { setup.setPick({ ...setup.pick(), size }); return; }
    const { match: st, params } = c.model();
    c.newGame(st.game, st.goal, { race: st.race, drill: st.drill?.key, size });
    field.value = c.model().params.size;
    if (c.model().match === st || c.model().params.size === params.size) return;
    view.clearTrace(); view.status(`${st.drill ? 'New drill' : 'New match'} on ${size === '8ft' ? 'an' : 'a'} ${size.replace('ft', ' ft')} table.`);
  });
  $('#pockets').addEventListener('change', () => {
    const field = $('#pockets');
    c.setPockets(/** @type {PocketKey} */ (field.value));
    field.value = c.model().pockets;
  });
  // ---- cue rack: four cues per seat; the pickers list the cues each slot may hold, the card shows what each does
  const rack = c.cueRack(), seatSel = /** @type {HTMLSelectElement} */ (/** @type {unknown} */ ($('#cueseat')));
  const slotSel = (/** @type {CueSlot} */ k) => /** @type {HTMLSelectElement} */ (/** @type {unknown} */ ($('#cue-' + k)));
  // a cue still locked is listed, greyed, with the points it needs (issue #37)
  const fillOptions = (/** @type {number | null} */ xp) => {
    for (const k of rack.slots) slotSel(k).replaceChildren(...rack.options(k).map(id => {
      const b = rack.sheet(id).build, locked = xp != null && xp < b.unlockXp;
      const o = new Option(locked ? `${b.name} · ${b.unlockXp}\u00a0XP` : b.name, id); o.disabled = locked; return o;
    }));
  };
  const seat = () => /** @type {Seat} */ (+seatSel.value === 1 ? 1 : 0);
  const fmt = (/** @type {number} */ v, /** @type {number} */ d) => v.toFixed(d).replace('-', '\u2212');
  const esc = (/** @type {string} */ t) => t.replace(/[&<>"']/g, ch => `&#${ch.charCodeAt(0)};`);
  function renderRack() {
    const m = c.model(), l = m.loadouts[seat()], who = esc(m.match.players[seat()]?.name ?? `Player ${seat() + 1}`);
    fillOptions(m.xp ? m.xp.xp : null);
    for (const k of rack.slots) slotSel(k).value = l[k];
    const x = m.xp, xpEl = $('#xpline');
    xpEl.hidden = !x;
    if (x) xpEl.textContent = `You have ${x.xp}\u00a0XP. ` + (x.next ? `Earn ${x.next.at - x.xp}\u00a0XP to unlock ${x.next.name}.` : 'Every cue is unlocked.')
      + (x.saved ? '' : ' This device does not let the game save, so points last only for this visit.');
    const names = m.match.players.map((p, i) => p?.name ?? `Player ${i + 1}`);
    [...seatSel.options].forEach((o, i) => { if (names[i]) o.textContent = names[i]; });
    const cell = (/** @type {string} */ what, /** @type {string} */ v, /** @type {string} */ score, /** @type {number} */ n) =>
      `<td><span class="vh">${what} </span>${v}<small><span class="vh">${score} score </span>${n}<span class="vh"> of 100</span></small></td>`;
    const rows = rack.slots.map(k => {
      const sh = rack.sheet(l[k]), x = sh.metrics, sc = sh.scores, hand = m.match.turn === seat() && m.cueSlot === k;
      if (k === 'break' || k === 'jump') $('#rating-' + k + ' span').textContent = String(sh.rating[k]);
      const est = /^inferred/.test(sh.basis) ? ' Its squirt is an estimate.' : '';
      return `<tr${hand ? ' class="hand"' : ''}><th scope="row">${rack.names[k]}<b>${sh.build.name}${hand ? ' <em>in hand</em>' : ''}</b></th>`
        + cell('squirt', `${fmt(x.squirt, 2)}°`, 'accuracy', sc.accuracy) + cell('spin reach', `${fmt(x.reach, 2)} R`, 'spin', sc.spin)
        + cell('power', `${fmt(x.launch, 2)}×`, 'power', sc.power) + cell('jump', `${fmt(x.jumpMm, 0)} mm`, 'jump', sc.jump)
        + `<td class="rt"><span class="vh">rating </span>${sh.rating[k]}</td></tr>`
        + `<tr class="note"><td colspan="6">${sh.parts}. ${sh.build.blurb}${est}</td></tr>`;
    }).join('');
    $('#cuemetrics').innerHTML = `<table class="ui-table" data-variant="metrics"><caption>${who}'s cues</caption><thead><tr><th scope="col">Cue</th><th scope="col">Squirt</th><th scope="col">Spin</th><th scope="col">Power</th><th scope="col">Jump</th><th scope="col">Rating</th></tr></thead><tbody>${rows}</tbody></table>`;
  }
  seatSel.addEventListener('change', renderRack);
  for (const k of rack.slots) slotSel(k).addEventListener('change', () => {
    /** @type {import('../contracts').CueBuild} */ let b;
    // a cue that undo locked again while Settings stayed open: refuse it and redraw the pickers
    try { b = c.setCueSlot(seat(), k, slotSel(k).value); } catch (e) { renderRack(); view.status(e instanceof Error ? e.message : String(e)); return; }
    renderRack();
    view.status(`${rack.names[k]}: ${b.name} (${rack.sheet(b.id).parts}).`);
  });
  const openRack = () => { seatSel.value = String(c.model().match.turn); renderRack(); };
  $('#settingsbtn').addEventListener('click', openRack); $('#endchange').addEventListener('click', openRack); renderRack();
  bindSettingsTabs(renderRack);
  $('#cloth').addEventListener('change', e => { const cl = c.setCloth(/** @type {ClothKey} */ (/** @type {HTMLSelectElement} */ (e.target).value)); view.status(`${cl.name}: slide μ ${cl.muS}, roll μ ${cl.muR}.`); });
  $('#speed').addEventListener('change', e => c.setTimeScale(+/** @type {HTMLSelectElement} */ (e.target).value));
  // aim preview length: Off, Short (0.8 s after contact), Full; the preview lives in main.js (window.__pool.preview)
  const pvl = /** @type {HTMLSelectElement} */ (/** @type {unknown} */ ($('#previewlen')));
  /** @returns {{ setLength(l: 'off' | 'short' | 'full'): void, length(): string } | undefined} */
  const pv = () => /** @type {any} */ (window).__pool?.preview;
  pvl.addEventListener('change', () => {
    const v = pvl.value; if (v !== 'off' && v !== 'short' && v !== 'full') throw new Error(`unknown aim preview length ${v}`);
    pv()?.setLength(v);
  });
  $('#settingsbtn').addEventListener('click', () => { const p = pv(); pvl.disabled = !p; if (p) pvl.value = p.length(); });
  $('#guide').addEventListener('change', e => view.setGuide(/** @type {HTMLInputElement} */ (e.target).checked));
  $('#trace').addEventListener('change', e => view.setTrace(/** @type {HTMLInputElement} */ (e.target).checked));
  $('#spots').addEventListener('change', e => view.setSpots(/** @type {HTMLInputElement} */ (e.target).checked));
  // the full-bleed phone layout (docs/mobile-full-bleed.md): on by default (Kim, 16 Dec 2026); this choice turns it off, remembered on this device
  const bleed = /** @type {HTMLInputElement} */ ($('#bleedset'));
  let keep = true; try { keep = localStorage.getItem(BLEED_KEY) !== '0'; } catch { /* no storage: on, the default */ }
  bleed.checked = view.bleedAllowed() || keep; view.setBleed(bleed.checked);
  bleed.addEventListener('change', () => {
    view.setBleed(bleed.checked);
    try { localStorage.setItem(BLEED_KEY, bleed.checked ? '1' : '0'); } catch { /* storage refused: this visit only */ }
  });

  // A button clicked with the mouse gives focus back, so Space shoots instead of clicking it again.
  document.addEventListener('click', e => {
    const b = /** @type {HTMLElement} */ (e.target).closest?.('.game button');
    if (b instanceof HTMLElement && e.detail > 0) b.blur();
  });
}
