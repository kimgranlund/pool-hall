// The shot controls, the toolbar's rack and history buttons, the rules text's choices and the settings dialog, turned into controller and view commands.
// The toolbar and settings: settings, undo / redo, restart or next rack, choice buttons, push out.
// The shot controls: the spin control (the ball seen down the cue, with the angle dial on its rim; a two-finger swipe
// on it also sets the angle) and the power bar under it (a drag down loads power and its release shoots; a click does nothing). Each slider follows the
// pointer; with Shift held it moves a tenth as far, and once a drag has gone fine it stays
// relative, so letting go of Shift never makes the value jump.

import { showTab } from './settings.js';
import { DRAG_PX, ELEV_PX, FINE, NUDGE, NUDGE_EVERY, NUDGE_FAST, NUDGE_HOLD, STEP, SWIPE_LINGER, WHEEL_PX, quickTip } from './gestures.js';

/** @typedef {import('../app/controller.js').Controller} Controller */
/** @typedef {import('./index.js').InputView} InputView */
/** @typedef {import('./index.js').Shared} Shared */
/** @typedef {import('../contracts').GameKey} GameKey */
/** @typedef {import('../contracts').ClothKey} ClothKey */
/** @typedef {import('../contracts').CueSlot} CueSlot */
/** @typedef {import('../contracts').Seat} Seat */
/** @typedef {import('../contracts').PocketKey} PocketKey */
/** @typedef {import('../contracts').ChoiceId} ChoiceId */

/** @param {string} sel */
const $ = sel => /** @type {HTMLInputElement} */ (document.querySelector(sel));
/** localStorage key: the full-bleed phone layout is switched on in Settings. */
const BLEED_KEY = 'pool.bleed';

/**
 * A pointer slider: absolute while plain, relative (and a tenth as fast) from the moment Shift is held.
 * @param {HTMLElement} el
 * @param {(e: PointerEvent, rc: DOMRect) => void} abs
 * @param {(dx: number, dy: number, rc: DOMRect) => void} rel   deltas already scaled by FINE
 * @param {() => void} [done]
 */
function slider(el, abs, rel, done) {
  /** @type {{ x: number, y: number, relative: boolean } | null} */ let d = null;
  const swipe = () => !!el.closest('[data-two]');   // two fingers down on the spin control: a swipe, not a drag
  el.addEventListener('pointerdown', e => {
    if (e.button !== 0 || swipe()) { d = null; return; }
    // no focus on a pointer press: the arrow keys stay with aiming (a slider reached with Tab keeps them)
    el.setPointerCapture(e.pointerId); e.preventDefault(); if (document.activeElement instanceof HTMLElement && document.activeElement !== el) document.activeElement.blur();
    d = { x: e.clientX, y: e.clientY, relative: e.shiftKey };
    if (!e.shiftKey) abs(e, el.getBoundingClientRect());
  });
  el.addEventListener('pointermove', e => {
    if (d && swipe()) d = null;
    if (!d) return;
    if (e.shiftKey) d.relative = true;
    if (d.relative) rel((e.clientX - d.x)*(e.shiftKey ? FINE : 1), (e.clientY - d.y)*(e.shiftKey ? FINE : 1), el.getBoundingClientRect());
    else abs(e, el.getBoundingClientRect());
    d.x = e.clientX; d.y = e.clientY;
  });
  const end = () => { if (d) { d = null; done?.(); } };
  el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
}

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
  // ---- spin control: the ball seen down the cue; a press or drag on it sets the tip
  const pad = $('#pad');
  slider(pad,
    (e, rc) => c.setTip((e.clientX - rc.left)/rc.width*2 - 1, -((e.clientY - rc.top)/rc.height*2 - 1)),
    (dx, dy, rc) => c.nudgeTip(dx/rc.width*2, -dy/rc.height*2));
  sliderKeys(pad, (x, y) => c.nudgeTip(x*STEP.tip, y*STEP.tip));

  // ---- cue angle: the dial on the ball's rim; the angle follows the pointer around the ball's centre,
  // 0° at 9 o'clock rising toward 12. The track and the knob are both handles.
  const ang = $('#angle'), knob = $('#angknob'), wrap = $('#sbwrap');
  /** @param {PointerEvent} e */
  const dial = e => {
    const r = pad.getBoundingClientRect(), cx = r.left + r.width/2, cy = r.top + r.height/2;
    let th = 180 - Math.atan2(cy - e.clientY, e.clientX - cx)*180/Math.PI;
    if (th > 180) th -= 360;   // below 9 o'clock: under 0°, clamped
    c.setElevation(th);
  };
  for (const el of [ang, knob]) slider(el, dial, (dx, dy) => c.setElevation(c.elevation() - dy/ELEV_PX));
  sliderKeys(ang, (x, y) => c.setElevation(c.elevation() + (y || x)*STEP.elevation));
  // the named spins under the spin face (full-bleed layout): a tap sets a standard tip, a second tap goes a step stronger
  for (const b of /** @type {NodeListOf<HTMLButtonElement>} */ (document.querySelectorAll('#quick [data-quick]'))) {
    b.addEventListener('click', () => {
      const s = c.model().stroke, [a, bb] = quickTip(/** @type {import('./gestures.js').QuickSpin} */ (b.dataset.quick), s.a, s.b);
      c.setTip(a, bb);
    });
  }
  // the aim nudge buttons (full-bleed layout): a tap turns the aim NUDGE; held, it repeats, four steps at a time after a while
  for (const [sel, dir] of /** @type {[string, number][]} */ ([['#nudgel', 1], ['#nudger', -1]])) {
    const b = document.querySelector(sel); if (!b) continue;
    let timer = 0, n = 0, held = false;
    const step = () => { c.nudgeAim(dir*NUDGE*(n > NUDGE_FAST ? 4 : 1)); n++; timer = window.setTimeout(step, n === 1 ? NUDGE_HOLD : NUDGE_EVERY); };
    const stop = () => { clearTimeout(timer); };
    b.addEventListener('pointerdown', e => { if (/** @type {PointerEvent} */ (e).button !== 0) return; held = true; n = 0; step(); });
    for (const t of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(t, stop);
    // a keyboard press (Enter, Space) steps once; the click that ends a pointer press has stepped already
    b.addEventListener('click', () => { if (held) held = false; else c.nudgeAim(dir*NUDGE); });
  }
  wrap.addEventListener('pointerdown', () => wrap.classList.add('dragging'));
  for (const t of ['pointerup', 'pointercancel']) document.addEventListener(t, () => wrap.classList.remove('dragging'));

  // ---- two-finger swipe on the spin control raises or lowers the cue: a trackpad scroll arrives as
  // wheel events, a touch screen as two pointers. The cloth shows while it runs and a moment after.
  let linger = 0;
  /** @param {boolean} running */
  const swiping = running => {
    clearTimeout(linger); wrap.classList.add('swiping');
    if (!running) linger = window.setTimeout(() => wrap.classList.remove('swiping'), SWIPE_LINGER);
  };
  wrap.addEventListener('wheel', e => {
    e.preventDefault();
    const px = e.deltaMode === 1 ? e.deltaY*16 : e.deltaY;   // lines to pixels
    c.setElevation(c.elevation() - px/WHEEL_PX*(e.shiftKey ? FINE : 1)); swiping(false);
  }, { passive: false });
  /** @type {Map<number, number>} */ const touches = new Map();
  let midY = 0;
  /** @type {[number, number] | null} */ let tipAtStart = null;
  const mid = () => [...touches.values()].reduce((s, y) => s + y, 0)/touches.size;
  wrap.addEventListener('pointerdown', e => {
    if (e.pointerType !== 'touch') return;
    if (!touches.size) { const s = c.model().stroke; tipAtStart = [s.a, s.b]; }
    touches.set(e.pointerId, e.clientY);
    if (touches.size === 2) {   // the first finger may have moved the tip before the second landed: put it back
      midY = mid(); wrap.dataset.two = '';
      if (tipAtStart) c.setTip(tipAtStart[0], tipAtStart[1]);
      swiping(true);
    }
  }, true);
  wrap.addEventListener('pointermove', e => {
    if (!touches.has(e.pointerId)) return;
    touches.set(e.pointerId, e.clientY);
    if ('two' in wrap.dataset && touches.size >= 2) { const m = mid(); c.setElevation(c.elevation() - (m - midY)/ELEV_PX*(e.shiftKey ? FINE : 1)); midY = m; }
  }, true);
  /** @param {PointerEvent} e */
  const lift = e => {
    if (!touches.delete(e.pointerId)) return;
    if ('two' in wrap.dataset && touches.size < 2) swiping(false);
    if (!touches.size) delete wrap.dataset.two;   // a finger left over from a swipe never moves the tip
  };
  wrap.addEventListener('pointerup', lift, true); wrap.addEventListener('pointercancel', lift, true);

  // ---- power: pull the bar down to load power, like drawing the cue back; release shoots (push back to the top to call it off)
  // A press alone never shoots: the bar takes over only once the pointer has moved DRAG_PX, and only a release
  // after that fires. Esc during the drag (or a push back to the top) calls it off.
  const pw = $('#power');
  /** @type {{ y: number, y0: number, armed: boolean, relative: boolean, before: number } | null} */ let pd = null;
  pw.addEventListener('pointerdown', e => {
    if (e.button !== 0) return;
    pw.setPointerCapture(e.pointerId); e.preventDefault();
    if (document.activeElement instanceof HTMLElement && document.activeElement !== pw) document.activeElement.blur();
    pd = { y: e.clientY, y0: e.clientY, armed: false, relative: e.shiftKey, before: c.power().fraction };
  });
  pw.addEventListener('pointermove', e => {
    if (!pd) return;
    if (!pd.armed) { if (Math.abs(e.clientY - pd.y0) < DRAG_PX) return; pd.armed = true; }
    const rc = pw.getBoundingClientRect();
    if (e.shiftKey) pd.relative = true;
    if (pd.relative) c.setPower(c.power().fraction + (e.clientY - pd.y)*(e.shiftKey ? FINE : 1)/rc.height);
    else c.setPower((e.clientY - rc.top)/rc.height);
    pd.y = e.clientY;
  });
  const powerEnd = (/** @type {boolean} */ shoot) => {
    const d = pd; pd = null; if (!d) return;
    if (!d.armed) return;   // a click: nothing happens
    if (!shoot) { c.setPower(d.before); return; }
    if (!c.fire() && c.model().match.choice) view.status('Choose an option first.');
  };
  pw.addEventListener('pointerup', () => powerEnd(true)); pw.addEventListener('pointercancel', () => powerEnd(false));
  window.addEventListener('keydown', e => { if (e.key === 'Escape' && pd) { const d = pd; pd = null; if (d.armed) c.setPower(d.before); view.status('Stroke called off.'); e.stopPropagation(); } }, true);
  sliderKeys(pw, (x, y) => c.setPower(c.power().fraction + (y || x)*STEP.power));

  // ---- settings, the toolbar's rack and history buttons, the end card
  const dlg = /** @type {HTMLDialogElement} */ (/** @type {unknown} */ ($('#settings')));
  // Player 2: a computer opponent, when the page has one (window.__pool.ai, wired in main.js); else Human only
  /** @returns {{ setLevel(level: null | 'club' | 'strong' | 'pro'): void, thinking(): boolean, level?(): null | 'club' | 'strong' | 'pro' } | undefined} */
  const ai = () => /** @type {any} */ (window).__pool?.ai;
  const p2 = /** @type {HTMLSelectElement} */ (/** @type {unknown} */ ($('#p2')));
  const syncP2 = () => { const a = ai(); p2.disabled = !a; p2.value = a?.level?.() ?? ''; };   // matches the opponent after a hot reload too
  p2.addEventListener('change', () => {
    const a = ai(); if (!a) { p2.value = ''; return; }
    const v = p2.value; if (v !== '' && v !== 'club' && v !== 'strong' && v !== 'pro') throw new Error(`unknown Player 2 level ${v}`);
    a.setLevel(v === '' ? null : v);
    view.status(v ? `Player 2 is the computer (${p2.selectedOptions[0].textContent}).` : 'Player 2 is human.');
  });
  const thinkingEl = $('#thinking');
  setInterval(() => { const t = !!ai()?.thinking(); if (thinkingEl.hidden === t) thinkingEl.hidden = !t; }, 150);
  $('#settingsbtn').addEventListener('click', () => { syncP2(); dlg.showModal(); });
  $('#closesettings').addEventListener('click', () => dlg.close());
  dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });   // a click on the backdrop
  $('#undo').addEventListener('click', () => { if (c.undo()) view.clearTrace(); });
  $('#redo').addEventListener('click', () => { if (c.redo()) view.clearTrace(); });
  /** The Game picker holds a game key, or drill:<key> for a drill. The last match game is kept for Play a match. */
  let lastMatchGame = /** @type {GameKey} */ ('nine');
  /** @param {string} v @param {number} [race] */
  const startPicked = (v, race) => {
    if (v.startsWith('drill:')) {
      const was = c.model().match.game; if (was !== 'drill') lastMatchGame = was;
      const k = v.slice('drill:'.length); if (k !== 'stop' && k !== 'cut' && k !== 'lineup') throw new Error(`unknown drill ${k}`);
      c.newGame('drill', undefined, { drill: k });
    } else { lastMatchGame = /** @type {GameKey} */ (v); c.newGame(lastMatchGame, +$('#goal').value, { race }); }
    view.clearTrace();
  };
  $('#restart').addEventListener('click', () => {
    if (c.model().match.winner != null) c.nextRack(); else c.restart();
    view.clearTrace();
  });
  $('#push').addEventListener('click', () => c.togglePush());

  // ---- end of a rack or match: the card over the table
  const wrap2 = $('#tablewrap');
  $('#endnext').addEventListener('click', () => { c.nextRack(); view.clearTrace(); });
  $('#endundo').addEventListener('click', () => { if (c.undo()) view.clearTrace(); });
  $('#endnew').addEventListener('click', () => {
    if (c.model().match.drill) startPicked(lastMatchGame); else c.restart();
    view.clearTrace();
  });
  $('#endchange').addEventListener('click', () => { showTab('play'); dlg.showModal(); $('#game').focus(); });
  $('#endhide').addEventListener('click', () => { wrap2.classList.add('endmin'); $('#endshow').focus(); });
  $('#endshow').addEventListener('click', () => { wrap2.classList.remove('endmin'); $('#endnext').focus(); });
  $('#endcard').addEventListener('keydown', e => { if (e.key === 'Escape') { wrap2.classList.add('endmin'); $('#endshow').focus(); e.stopPropagation(); } });
  $('#choicehide').addEventListener('click', () => { wrap2.classList.add('choicemin'); $('#choiceshow').focus(); });
  $('#choiceshow').addEventListener('click', () => { wrap2.classList.remove('choicemin'); /** @type {HTMLElement | null} */ ($('#choice button'))?.focus(); });
  $('#choicecard').addEventListener('keydown', e => { if (e.key === 'Escape') { wrap2.classList.add('choicemin'); $('#choiceshow').focus(); e.stopPropagation(); } });
  $('#choice').addEventListener('click', e => { const b = /** @type {HTMLElement} */ (e.target).closest('button'); if (b && b.dataset.choice) c.choose(/** @type {ChoiceId} */ (b.dataset.choice)); });

  // ---- settings
  // a new game starts at its own race (the picker then follows the model); a new race or goal restarts this game with it
  $('#game').addEventListener('change', () => startPicked($('#game').value));
  $('#goal').addEventListener('change', () => { const st = c.model().match; c.newGame(st.game, +$('#goal').value, { race: st.race }); view.clearTrace(); });
  $('#race').addEventListener('change', () => {
    const st = c.model().match, race = +$('#race').value;
    c.newGame(st.game, st.goal, { race }); view.clearTrace();
    view.status(race ? `New match: first to ${race}.` : 'New match: open play.');
  });
  $('#pockets').addEventListener('change', e => c.setPockets(/** @type {PocketKey} */ (/** @type {HTMLSelectElement} */ (e.target).value)));
  // ---- cue rack: four cues per seat; the pickers list the cues each slot may hold, the card shows what each does
  const rack = c.cueRack(), seatSel = /** @type {HTMLSelectElement} */ (/** @type {unknown} */ ($('#cueseat')));
  const slotSel = (/** @type {CueSlot} */ k) => /** @type {HTMLSelectElement} */ (/** @type {unknown} */ ($('#cue-' + k)));
  // a cue still locked is listed, greyed, with the points it needs (issue #37)
  const fillOptions = (/** @type {number | null} */ xp) => {
    for (const k of rack.slots) slotSel(k).replaceChildren(...rack.options(k).map(id => {
      const b = rack.sheet(id).build, locked = xp != null && xp < b.unlockXp;
      const o = new Option(locked ? `${b.name} · ${b.unlockXp} XP` : b.name, id); o.disabled = locked; return o;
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
    if (x) xpEl.textContent = `${x.xp} XP. ` + (x.next ? `${x.next.name} unlocks at ${x.next.at} XP.` : 'Every cue is unlocked.')
      + (x.saved ? '' : ' This device does not let the game save, so points last only for this visit.');
    const names = m.match.players.map((p, i) => p?.name ?? `Player ${i + 1}`);
    [...seatSel.options].forEach((o, i) => { if (names[i]) o.textContent = names[i]; });
    const cell = (/** @type {string} */ what, /** @type {string} */ v, /** @type {string} */ score, /** @type {number} */ n) =>
      `<td><span class="vh">${what} </span>${v}<small><span class="vh">${score} score </span>${n}<span class="vh"> of 100</span></small></td>`;
    const rows = rack.slots.map(k => {
      const sh = rack.sheet(l[k]), x = sh.metrics, sc = sh.scores, hand = m.match.turn === seat() && m.cueSlot === k;
      const est = /^inferred/.test(sh.basis) ? ' Its squirt is an estimate.' : '';
      return `<tr${hand ? ' class="hand"' : ''}><th scope="row">${rack.names[k]}<b>${sh.build.name}${hand ? ' <em>in hand</em>' : ''}</b></th>`
        + cell('squirt', `${fmt(x.squirt, 2)}°`, 'accuracy', sc.accuracy) + cell('spin reach', `${fmt(x.reach, 2)} R`, 'spin', sc.spin)
        + cell('power', `${fmt(x.launch, 2)}×`, 'power', sc.power) + cell('jump', `${fmt(x.jumpMm, 0)} mm`, 'jump', sc.jump)
        + `<td class="rt"><span class="vh">rating </span>${sh.rating[k]}</td></tr>`
        + `<tr class="note"><td colspan="6">${sh.parts}. ${sh.build.blurb}${est}</td></tr>`;
    }).join('');
    $('#cuecard').innerHTML = `<table><caption>${who}'s cues</caption><thead><tr><th scope="col">Cue</th><th scope="col">Squirt</th><th scope="col">Spin</th><th scope="col">Power</th><th scope="col">Jump</th><th scope="col">Rating</th></tr></thead><tbody>${rows}</tbody></table>`
      + '<p>Squirt: how far the cue ball leaves off the aim line with the tip 0.4 R to the side (lower is more accurate). Spin: the largest tip offset before a miscue. '
      + 'Power: ball speed per unit of cue speed on a centre hit. Jump: peak height of a 45° stroke at 4 m/s. The small numbers are scores out of 100; the rating weighs them for the slot. '
      + 'Squirt is measured only for plain and low-deflection maple; carbon, kielwood and the other woods are estimates, and the named cues are modelled, not the makers\' specs.</p>';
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
  $('#cloth').addEventListener('change', e => { const cl = c.setCloth(/** @type {ClothKey} */ (/** @type {HTMLSelectElement} */ (e.target).value)); view.status(`${cl.name}: slide μ ${cl.muS}, roll μ ${cl.muR}.`); });
  $('#metal').addEventListener('change', e => view.setMetal(/** @type {HTMLSelectElement} */ (e.target).value));
  $('#railfin').addEventListener('change', e => view.setRail(/** @type {HTMLSelectElement} */ (e.target).value));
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
  $('#set').addEventListener('change', e => {
    const v = /** @type {'aramith' | 'traditional'} */ (/** @type {HTMLSelectElement} */ (e.target).value);
    view.setBallSet(v); $('#spots').checked = v === 'aramith'; view.setSpots(v === 'aramith');
  });

  // A button clicked with the mouse gives focus back, so Space shoots instead of clicking it again.
  document.addEventListener('click', e => {
    const b = /** @type {HTMLElement} */ (e.target).closest?.('.game button');
    if (b instanceof HTMLElement && e.detail > 0) b.blur();
  });
}
