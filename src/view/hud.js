// The panels beside the table. Left: game, players and scores, status, pending choice, push out,
// hint, undo / redo / restart, and the end-of-rack card over the table. Right: the spin control (tip and the tilt and dial of the cue angle), power. Also keeps the settings
// dialog's pickers in step with the model (undo can change game, pockets and cloth). Writes text
// and attributes only; input owns the handlers.

import { el } from './scene.js';

/** @typedef {import('../app/controller.js').Model} Model */
/** @typedef {import('../contracts').GameDef} GameDef */

/** @param {string} sel */
const $ = sel => /** @type {HTMLElement} */ (document.querySelector(sel));

/** @param {Model} m @param {GameDef} game */
export function renderBoard(m, game) {
  const st = m.match;
  $('#gamename').textContent = game.name;
  $('#gametarget').textContent = game.target(st);
  $('#gamespecs').textContent = `${m.table.cfg.name} pockets · ${m.cloth.name}`;
  st.players.forEach((p, i) => {
    const e = $('#p' + i); if (!e) return;
    e.classList.toggle('turn', st.turn === i && st.winner == null); e.classList.toggle('won', st.winner === i);
    /** @type {HTMLElement} */ (e.querySelector('.nm')).textContent = p.name;
    /** @type {HTMLElement} */ (e.querySelector('.pts')).textContent = String(game.points(p));
    /** @type {HTMLElement} */ (e.querySelector('.det')).textContent = game.scoreLine(p, st, m.table)
      + (p.fouls ? ` · ${p.fouls} foul${p.fouls > 1 ? 's' : ''}` : '')
      + (game.showRacks && p.racks ? ` · ${p.racks} rack${p.racks > 1 ? 's' : ''}` : '');
  });
  const ch = $('#choice'), ids = st.choice ? st.choice.options.map(o => o.id).join() : '';
  if (ch.dataset.ids !== ids) {   // rebuild only when the options change, so a focused button survives
    ch.dataset.ids = ids; ch.innerHTML = '';
    if (st.choice) for (const o of st.choice.options) { const b = el('', ch, 'button'); b.textContent = o.label; b.dataset.choice = o.id; }
  }
  const push = $('#push');
  push.hidden = !(st.pushAvail && st.winner == null && !st.choice && m.mode !== 'run');
  push.setAttribute('aria-pressed', String(m.pushArmed)); push.classList.toggle('armed', m.pushArmed);
  $('#hint').textContent = hintText(m, game);
  $('#undo').toggleAttribute('disabled', !m.canUndo);
  $('#redo').toggleAttribute('disabled', !m.canRedo);
  $('#restart').textContent = st.winner != null ? 'Next rack' : 'Restart';
  $('#restart').toggleAttribute('disabled', m.mode === 'run');
  // settings pickers follow the model
  syncValue('#game', st.game); syncValue('#goal', String(st.goal)); syncValue('#pockets', m.pockets); syncValue('#cloth', m.params.cloth); syncValue('#cue', m.params.cue); syncValue('#cueoz', String(m.params.cueOz));
  $('#goalwrap').hidden = st.game !== 'straight';
  renderEnd(m, game);
}

/**
 * The end of a rack (or of a match played to a goal): a card over the table with the result, the score
 * and what comes next. The player can hide it to look at the table (input toggles .endmin on #tablewrap);
 * a new rack clears that.
 * @param {Model} m @param {GameDef} game
 */
function renderEnd(m, game) {
  const st = m.match, over = st.winner != null && m.mode !== 'run';
  const card = $('#endcard'), show = $('#endshow'), wrap = $('#tablewrap');
  card.hidden = !over; show.hidden = !over;
  if (!over) { wrap.classList.remove('endmin'); delete card.dataset.shown; return; }
  const w = st.players[/** @type {0 | 1} */ (st.winner)], toGoal = st.goal > 1;
  const racks = st.players[0].racks + st.players[1].racks;
  $('#endkick').textContent = toGoal ? `${game.name} · match over` : `${game.name} · rack ${racks}`;
  $('#endtitle').textContent = `${w.name} wins${toGoal ? '' : ' the rack'}`;
  $('#endhow').textContent = st.msg;
  const sc = $('#endscore'); sc.innerHTML = '';
  st.players.forEach((p, i) => {
    if (i) el('', sc, 'i').textContent = '–';
    const s = el('s', sc); s.classList.toggle('w', st.winner === i);
    el('', s, 'b').textContent = String(game.points(p)); el('', s, 'span').textContent = p.name;
  });
  const nextBreaker = st.players[st.breaker === 0 ? 1 : 0].name;
  $('#endcap').textContent = toGoal
    ? `First to ${st.goal}. Matches won ${st.players[0].racks}–${st.players[1].racks}. ${nextBreaker} breaks if you play again.`
    : `Racks won. ${nextBreaker} breaks the next rack.`;
  $('#endnext').textContent = toGoal ? 'Play again' : 'Next rack';
  show.textContent = `${w.name} won · show result`;
  if (card.dataset.shown !== String(racks)) {   // first render of this result: put focus on the next step
    card.dataset.shown = String(racks);
    if (!(document.activeElement instanceof HTMLElement && document.activeElement.closest('dialog'))) $('#endnext').focus({ preventScroll: true });
  }
}
/** @param {string} sel @param {string} v */
function syncValue(sel, v) { const e = /** @type {HTMLSelectElement} */ ($(sel)); if (e && e.value !== v && document.activeElement !== e) e.value = v; }

/** @param {Model} m @param {GameDef} game */
function hintText(m, game) {
  const st = m.match, ct = m.callType;
  if (st.choice) return 'Choose an option above.';
  if (st.winner != null) return st.goal > 1 ? 'Match over. Play again, or change the game in Settings.' : 'Rack over. Press Next rack.';
  const pocketName = (/** @type {number} */ i) => m.table.pockets[i].name;
  const parts = [];
  if (st.inHand !== 'none') parts.push(st.inHand === 'anywhere' ? 'Ball in hand: drag the cue ball anywhere, or move it with I J K L.' : 'Ball in hand: drag the cue ball behind the head string (dashed line), or move it with I J K L.');
  const g = game.hint(st, m.legal); if (g) parts.push(g);
  if (ct === 'pocket') parts.push(m.picks.pocket == null ? 'Pocket is called from your aim (click a pocket or press O to choose another).' : `Called: ${pocketName(m.picks.pocket)}.`);
  if (ct === 'ball') parts.push(m.picks.pocket == null && m.picks.ball == null ? 'Shot is called from your aim (click a pocket or press O; hold C and click a ball, or press B, to choose another).'
    : `Called: ${m.picks.ball ?? m.aim.hit ?? 'the ball on the aim line'} in the ${m.picks.pocket == null ? 'pocket on the aim line' : pocketName(m.picks.pocket)}.`);
  if (m.pushArmed) parts.push('Push out armed.');
  return parts.join(' ');
}

/** @param {string} msg */
export function setStatus(msg) { $('#status').textContent = msg; }

/** Short power readout: cue-ball speed and how it plays. @param {{ V: number, launch: number }} p */
export function powerText(p) {
  if (!p.V) return '—';
  const mph = p.launch*2.237;
  return `${mph.toFixed(mph < 10 ? 1 : 0)} mph · ${mph < 3 ? 'soft' : mph < 7 ? 'medium' : mph < 14 ? 'firm' : mph < 22 ? 'power' : 'break'}`;
}

/** Per-frame writes go through these: an unchanged text, attribute or style is not written again, so a
 *  still HUD costs no style, layout or paint (writing the same textContent still replaces the text node). */
/** @param {Element} e @param {string} v */ const putText = (e, v) => { if (e.textContent !== v) e.textContent = v; };
/** @param {Element} e @param {string} k @param {string} v */ const putAttr = (e, k, v) => { if (e.getAttribute(k) !== v) e.setAttribute(k, v); };
/** @param {HTMLElement} e @param {string} k @param {string} v */ const putStyle = (e, k, v) => { if (e.style.getPropertyValue(k) !== v) e.style.setProperty(k, v); };

/** @param {{ V: number, launch: number, fraction: number }} p */
export function renderPower(p) {
  const bar = $('#power');
  putStyle(bar, '--f', String(Math.min(1, p.fraction)));
  putAttr(bar, 'aria-valuenow', String(Math.round(p.fraction*100)));
  putAttr(bar, 'aria-valuetext', p.V ? `${Math.round(p.fraction*100)}%, cue ball ${p.launch.toFixed(1)} m/s` : 'no power loaded');
  putText($('#pwv'), powerText(p));
}

/** @param {number} a @param {number} b @param {number} limit */
export function renderTip(a, b, limit) {
  const dot = $('#paddot');
  putStyle(dot, 'left', (50 + a*50) + '%'); putStyle(dot, 'top', (50 - b*50) + '%');
  dot.classList.toggle('bad', Math.hypot(a, b) > limit);
  const txt = `${a >= 0 ? 'right' : 'left'} ${Math.abs(a).toFixed(2)} R, ${b >= 0 ? 'top' : 'bottom'} ${Math.abs(b).toFixed(2)} R`;
  putText($('#tipv'), txt); putAttr($('#pad'), 'aria-valuetext', txt);
}

/** The angle on the spin control: the dial's knob and fill, and the tilt of the ball seen down the cue. @param {number} deg */
export function renderElevation(deg) {
  const w = $('#sbwrap'), t = deg*Math.PI/180;
  putStyle(w, '--th', deg.toFixed(2) + 'deg');
  putStyle(w, '--s', Math.sin(t).toFixed(4)); putStyle(w, '--c', Math.cos(t).toFixed(4));
  putAttr($('#angle'), 'aria-valuenow', deg.toFixed(1));
  putText($('#elevv'), deg.toFixed(deg < 10 && deg % 1 ? 1 : 0) + '°');
}
