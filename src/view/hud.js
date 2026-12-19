// The chrome round the table. Under it: the score line (players, scores, game), status, push out,
// hint, the toolbar's restart / undo / redo. Over the table: a pending choice's card and the end-of-rack card. The shot controls: the spin control (tip and the tilt and dial of the cue angle), power. Also keeps the settings
// dialog's pickers in step with the model (undo can change game, pockets and cloth). Writes text
// and attributes only; input owns the handlers.

import { colorOf, el } from './scene.js';

/** @typedef {import('../app/controller.js').Model} Model */
/** @typedef {import('../contracts').GameDef} GameDef */

/** @param {string} sel */
const $ = sel => /** @type {HTMLElement} */ (document.querySelector(sel));

/** @param {Model} m @param {GameDef} game */
export function renderBoard(m, game) {
  const st = m.match, drill = st.drill;
  // the score line shows a drill's name, but not a game's (Kim, 2026-12-15): a race shows as "(5)" between the scores;
  // screen readers still hear the game and "race to 5"
  const name = $('#gamename'); name.textContent = drill ? drill.name : game.name; name.classList.toggle('vh', !drill);
  const race = drill ? '' : st.race === 0 ? 'open play' : st.race > 1 ? `race to ${st.race}` : '';
  const rv = $('#gamerace .rv'), rs = $('#gamerace .vh');
  rv.textContent = st.race > 1 && !drill ? `(${st.race})` : ''; rs.textContent = race;
  { const t = game.target(st); $('#gametarget').textContent = /[.!?]$/.test(t) ? t : t + '.'; }
  st.players.forEach((p, i) => {
    const e = $('#p' + i), pts = $('#pts' + i); if (!e) return;
    e.hidden = pts.hidden = !!drill && i === 1;   // a drill has one player
    const turn = st.turn === i && st.winner == null;
    e.classList.toggle('turn', turn); e.classList.toggle('won', st.winner === i);
    /** @type {HTMLElement} */ (e.querySelector('.nm')).textContent = p.name;
    /** @type {HTMLElement} */ (e.querySelector('.turnsr')).textContent = `${turn ? ' (to shoot)' : st.winner === i ? ' (won)' : ''}, score ${game.points(p)}`;   // the score read with the name; the numbers between the players are hidden from a screen reader
    pts.textContent = String(game.points(p));
    /** @type {HTMLElement} */ (e.querySelector('.det')).textContent = [game.scoreLine(p, st, m.table),
      p.fouls ? `${p.fouls} foul${p.fouls > 1 ? 's' : ''}` : '',
      game.showRacks && p.racks ? `${p.racks} rack${p.racks > 1 ? 's' : ''}` : ''].filter(Boolean).join(' · ');
  });
  // a pending choice is a card over the table that keeps its prompt in view (Kim, 2026-12-19: the prompt got lost in the
  // status line, which a refused shot overwrites); focus stays put, so the game keys (Space for a drill's next shot) still work
  const ch = $('#choice'), ids = st.choice ? st.choice.options.map(o => o.id).join() + '|' + st.choice.prompt : '';
  if (ch.dataset.ids !== ids) {   // rebuild only when the choice changes, so a focused button survives
    ch.dataset.ids = ids; ch.innerHTML = ''; $('#tablewrap').classList.remove('choicemin');
    $('#choiceprompt').textContent = st.choice ? st.choice.prompt : '';
    if (st.choice) for (const o of st.choice.options) { const b = el('', ch, 'button'); b.textContent = o.label; b.dataset.choice = o.id; }
  }
  // a lesson's Try again is taken for the player (src/input/onboarding.js): no card flashes up for it
  $('#choicecard').hidden = $('#choiceshow').hidden = !st.choice || !!drill?.key.startsWith('lesson-');
  const push = $('#push');
  push.hidden = !(st.pushAvail && st.winner == null && !st.choice && m.mode !== 'run');
  push.setAttribute('aria-pressed', String(m.pushArmed)); push.classList.toggle('armed', m.pushArmed);
  $('#hinttext').textContent = hintText(m, game);
  $('#undo').toggleAttribute('disabled', !m.canUndo);
  $('#redo').toggleAttribute('disabled', !m.canRedo);
  const restart = st.winner == null ? `Restart the ${drill ? 'drill' : unit(game)}` : drill ? 'Go again' : m.over ? 'Rematch' : `Next ${unit(game)}`;
  $('#restart').setAttribute('aria-label', restart);
  $('#restart').toggleAttribute('disabled', m.mode === 'run');
  // settings pickers follow the model
  syncValue('#game', drill ? `drill:${drill.key}` : st.game); syncValue('#goal', String(st.goal)); syncValue('#race', String(st.race)); syncValue('#pockets', m.pockets); syncValue('#cloth', m.params.cloth);
  $('#goalwrap').hidden = st.game !== 'straight';
  $('#racewrap').hidden = !!drill;
  $('#racelabel').textContent = game.showRacks ? 'Games to win' : 'Race to';
  renderEnd(m, game);
}

/** What one rack is called: a rack in the rack games, a game in the points games (a game to 50 in 14.1). @param {GameDef} game */
const unit = game => game.showRacks ? 'game' : 'rack';

/** Match stats on the end card, one row each: label, then each player's value. @type {[string, (s: import('../contracts').PlayerStats) => string][]} */
const STAT_ROWS = [
  ['Balls pocketed', s => String(s.pots)],
  ['Shots that pocketed', s => `${s.made} of ${s.shots}`],
  ['Best run', s => String(s.bestRun)],
  ['Break and runs', s => String(s.breakAndRuns)],
  ['Fouls', s => String(s.fouls)],
];

/**
 * The end of a rack, of a match (the race is won) or of a drill: a card over the table with the result, the
 * score, the match stats and what comes next. The player can hide it to look at the table (input toggles
 * .endmin on #tablewrap); a new rack clears that.
 * @param {Model} m @param {GameDef} game
 */
function renderEnd(m, game) {
  // a first-run lesson passed is no finished drill: the lesson's callout says Done and the next lesson follows, so no card
  // shows and nothing takes focus (a hidden Go again under Space would lay the passed lesson out again)
  const st = m.match, over = st.winner != null && m.mode !== 'run' && !st.drill?.key.startsWith('lesson-');
  const card = $('#endcard'), show = $('#endshow'), wrap = $('#tablewrap');
  card.hidden = !over; show.hidden = !over;
  if (!over) { wrap.classList.remove('endmin'); delete card.dataset.shown; return; }
  const w = st.players[/** @type {0 | 1} */ (st.winner)], d = st.drill, u = unit(game);
  const racks = st.players[0].racks + st.players[1].racks;
  const sc = $('#endscore'), stats = $('#endstats'); sc.innerHTML = ''; stats.innerHTML = '';
  /** @param {string} big @param {string} small @param {boolean} win */
  const cell = (big, small, win) => { const s = el('s', sc); s.classList.toggle('w', win); el('', s, 'b').textContent = big; el('', s, 'span').textContent = small; };
  sc.classList.toggle('one', !!d); stats.hidden = !!d;
  $('#endnew').textContent = d ? 'Play a match' : 'New match';
  if (d) {
    $('#endkick').textContent = `Drill · ${d.name}`;
    $('#endtitle').textContent = 'Drill complete';
    cell(String(d.score), d.key === 'lineup' ? `balls in ${d.of} runs` : `of ${d.of}`, true);
    $('#endcap').textContent = d.key === 'lineup' ? `Best run ${d.best}.` : `Best streak ${d.best}.`;
    $('#endnext').textContent = 'Go again';
    show.textContent = 'Drill complete · show result';
  } else {
    // the big numbers: racks (games) won in a race, the points in a single game of a points game
    const big = (/** @type {import('../contracts').Player} */ p) => String(game.showRacks && st.race !== 1 ? p.racks : game.points(p));
    const race = st.race > 1 ? ` · race to ${st.race}` : st.race === 0 ? ' · open play' : '';
    $('#endkick').textContent = m.over ? `${game.name}${race} · match over` : `${game.name} · ${u} ${racks}${race}`;
    $('#endtitle').textContent = m.over ? `${w.name} wins${st.race > 1 ? ' the match' : ''}` : `${w.name} wins the ${u}`;
    st.players.forEach((p, i) => { if (i) el('', sc, 'i').textContent = '–'; cell(big(p), p.name, st.winner === i); });
    el('', stats, 'span');
    for (const p of st.players) el('h', stats, 'span').textContent = p.name;
    for (const [label, f] of STAT_ROWS) { el('', stats, 'span').textContent = label; for (const p of st.players) el('n', stats, 'span').textContent = f(p.stats); }
    const nextBreaker = st.players[st.breaker === 0 ? 1 : 0].name;
    $('#endcap').textContent = m.over ? `${nextBreaker} breaks if you play a rematch.`
      : `${st.race > 0 ? `First to ${st.race}.` : `${u === 'rack' ? 'Racks' : 'Games'} won.`} ${nextBreaker} breaks the next ${u}.`;
    $('#endnext').textContent = m.over ? 'Rematch' : `Next ${u}`;
    show.textContent = `${w.name} won · show result`;
  }
  $('#endhow').textContent = st.msg;
  // experience points this rack (a drill set earns time only) and the next unlock (issue #37)
  const x = m.xp, xpEl = $('#endxp'); xpEl.hidden = !x;
  if (x) xpEl.textContent = `+${x.rack} XP ${d ? 'this set' : `this ${u}`}. ${x.xp} XP in all.` + (x.next ? ` ${x.next.name} unlocks at ${x.next.at} XP.` : ' Every cue is unlocked.');
  const shownKey = `${racks}|${d ? d.tries : ''}`;
  if (card.dataset.shown !== shownKey) {   // first render of this result: put focus on the next step
    card.dataset.shown = shownKey;
    if (!(document.activeElement instanceof HTMLElement && document.activeElement.closest('dialog'))) $('#endnext').focus({ preventScroll: true });
  }
}
/** @param {string} sel @param {string} v */
function syncValue(sel, v) { const e = /** @type {HTMLSelectElement} */ ($(sel)); if (e && e.value !== v && document.activeElement !== e) e.value = v; }

/** The key cap for a letter key, by its US position; input sets it from the keyboard's layout (issue #20). */
let capOf = (/** @type {string} */ k) => k.toUpperCase();
/** @param {(k: string) => string} f */
export function setKeyCaps(f) { capOf = f; }

/** @param {Model} m @param {GameDef} game */
function hintText(m, game) {
  const st = m.match, ct = m.callType;
  if (st.choice) return `${st.choice.prompt} Choose an option.`;
  if (st.winner != null) return st.drill ? 'Drill complete. Go again, or pick another in Settings.' : m.over ? 'Match over. Play a rematch, or change the game in Settings.' : `${unit(game) === 'rack' ? 'Rack' : 'Game'} over. Press Next ${unit(game)}.`;
  const pocketName = (/** @type {number} */ i) => m.table.pockets[i].name;
  const parts = [], [I, J, K, L, O, B, C] = ['i', 'j', 'k', 'l', 'o', 'b', 'c'].map(capOf), ijkl = `${I} ${J} ${K} ${L}`;
  if (st.inHand !== 'none') parts.push(st.inHand === 'anywhere' ? `Ball in hand: drag the cue ball anywhere, or move it with ${ijkl}.` : `Ball in hand: drag the cue ball behind the head string (dashed line), or move it with ${ijkl}.`);
  const g = game.hint(st, m.legal); if (g) parts.push(g);
  if (ct === 'pocket') parts.push(m.picks.pocket == null ? (m.aim.hit == null ? `Kick: click a pocket or press ${O} to call it; the first ball the cue ball hits is the called ball.` : `Pocket is called from your aim (click a pocket or press ${O} to choose another).`) : `Called: ${pocketName(m.picks.pocket)}.`);
  const kick = m.aim.hit == null && m.picks.ball == null;
  if (ct === 'ball') parts.push(kick && game.kickNeedsBall ? `Kick: hold ${C} and click a ball, or press ${B}, and click a pocket or press ${O}, to call it.`
    : kick && m.picks.pocket == null ? `Kick: click a pocket or press ${O} to call it; the first ball the cue ball hits is the called ball.`
    : m.picks.pocket == null && m.picks.ball == null ? `Shot is called from your aim (click a pocket or press ${O}; hold ${C} and click a ball, or press ${B}, to choose another).`
    : `Called: ${m.picks.ball ?? m.aim.hit ?? 'the first ball the cue ball hits'} in the ${m.picks.pocket == null ? 'pocket on the aim line' : pocketName(m.picks.pocket)}.`);
  if (m.pushArmed) parts.push('Push out armed.');
  return parts.join(' ');
}

/**
 * Each player's potted balls as dots under the name, for the full-bleed layout, which has no trays (CSS shows them only
 * there). Written only when the trays or the ball set change; a screen reader hears the numbers, not the dots.
 * @param {[number[], number[]]} trays @param {import('./scene.js').BallSet} set
 */
export function renderPotted(trays, set) {
  trays.forEach((ids, i) => {
    const e = document.querySelector(`#p${i} .pot`); if (!(e instanceof HTMLElement)) return;
    e.textContent = '';
    for (const id of ids) {
      const d = el(id > 8 ? 'dot stripe' : 'dot', e, 'i'); d.setAttribute('aria-hidden', 'true');
      d.style.setProperty('--dot', colorOf(set, id)); d.style.setProperty('--iv', set.ivory);
    }
    if (ids.length) el('vh', e, 'span').textContent = `, potted ${ids.join(', ')}`;
  });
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
  if (bar.hasAttribute('data-loaded') !== p.fraction > 0) bar.toggleAttribute('data-loaded', p.fraction > 0);   // shows the hidden power bar
}

/** @param {number} a @param {number} b @param {number} limit */
export function renderTip(a, b, limit) {
  const dot = $('#paddot');
  putStyle(dot, 'left', (50 + a*50) + '%'); putStyle(dot, 'top', (50 - b*50) + '%');
  dot.classList.toggle('bad', Math.hypot(a, b) > limit);
  const txt = `${a >= 0 ? 'right' : 'left'} ${Math.abs(a).toFixed(2)} R, ${b >= 0 ? 'top' : 'bottom'} ${Math.abs(b).toFixed(2)} R`;
  putText($('#tipv'), txt); putAttr($('#pad'), 'aria-valuetext', txt);
}

/**
 * The angle on the spin control: the dial's knob and fill, and the tilt of the ball seen down the cue. The jump zone
 * (the angles that pick up the jump cue) is a band on the dial; inside it the readout says the jump cue is in hand.
 * @param {number} deg @param {readonly [number, number]} zone @param {boolean} jump the jump cue is in hand
 */
export function renderElevation(deg, zone, jump) {
  const w = $('#sbwrap'), t = deg*Math.PI/180;
  putStyle(w, '--th', deg.toFixed(2) + 'deg');
  putStyle(w, '--s', Math.sin(t).toFixed(4)); putStyle(w, '--c', Math.cos(t).toFixed(4));
  putStyle(w, '--j0', zone[0] + 'deg'); putStyle(w, '--j1', zone[1] + 'deg');
  putAttr($('#shot'), 'data-jump', String(jump));
  const v = deg.toFixed(deg < 10 && deg % 1 ? 1 : 0) + '°';
  putAttr($('#angle'), 'aria-valuenow', deg.toFixed(1));
  putAttr($('#angle'), 'aria-valuetext', jump ? `${v}, jump cue` : v);
  putText($('#elevv'), v);   // the same width in and out of the zone: the dial's 'jump' label and colours say it (review of PR 57)
}
