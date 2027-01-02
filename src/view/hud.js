// The chrome round the table. Under it: the score line (players, scores, game), status, push out,
// hint, the toolbar's restart / undo / redo. Over the table: a pending choice's card and the end-of-rack card. The shot controls: the spin control (tip and the tilt and dial of the cue angle), power. Also keeps the settings
// dialog's pickers in step with the model (undo can change game, pockets and cloth). Writes text
// and attributes only; input owns the handlers.

import { colorOf, el, endsOf } from './scene.js';
import { SIZE_NOTE, callLessonHint, lessonResult } from './onboarding.js';
import { drawIcon, iconMask, icons } from './icons.js';
import { dayLine, dayResult, renderDayRow } from './daily.js';

/** @typedef {import('../app/controller.js').Model} Model */
/** @typedef {import('../contracts').GameDef} GameDef */

/** @param {string} sel */
const $ = sel => /** @type {HTMLElement} */ (document.querySelector(sel));

/**
 * Fill the static slots once. The button keeps its name, badge and handlers.
 * Both states of a toggle share one viewport and CSS switches the visible group.
 * @param {Document} doc
 */
export function installIcons(doc) {
  const style = doc.documentElement.style;
  style.setProperty('--caret-mask', iconMask(icons.caret));
  style.setProperty('--pass-mask', iconMask(icons.pass));

  /** @param {SVGSVGElement} source @param {string} name */
  function group(source, name) {
    const g = doc.createElementNS('http://www.w3.org/2000/svg', 'g');
    g.setAttribute('class', name);
    g.append(...source.childNodes);
    return g;
  }
  for (const slot of doc.querySelectorAll('button[data-icon], summary[data-icon], [data-game] .rack')) {
    const id = /** @type {keyof typeof icons} */ (slot.getAttribute('data-icon') ?? slot.closest('[data-game]')?.getAttribute('data-game'));
    const svg = drawIcon(icons[id]);
    if (id === 'enter') svg.append(group(svg, 'in'), group(drawIcon(icons.leave), 'out'));
    if (id === 'replay') svg.append(group(svg, 'play'), group(drawIcon(icons.stop), 'stop'));
    slot.querySelector('svg')?.remove();
    if (slot.matches('summary')) slot.append(svg); else slot.prepend(svg);
  }
}

/** @param {Model} m @param {GameDef} game @param {(text: string) => string} pocketText
 * @param {import('./onboarding.js').SetupPick | null} [pending] */
export function renderBoard(m, game, pocketText, pending = null) {
  const st = m.match, drill = st.drill, day = m.daily?.table ?? null;
  // Name the target in the score line. A drill has its own goal.
  const name = $('#gamename'); name.textContent = drill ? drill.name : game.name; name.classList.toggle('vh', !drill);
  const race = day ? dayLine(day) : drill ? '' : st.race === 0 ? 'open play' : st.race > 1 ? `race to ${st.race}` : '';
  $('#gamerace').textContent = race;
  $('#scoreline').toggleAttribute('data-day', !!day);   // the score is the visits, which the name's detail gives: no points number
  { const t = game.target(st); $('#gametarget').textContent = /[.!?]$/.test(t) ? t : t + '.'; }
  st.players.forEach((p, i) => {
    const e = $('#p' + i), pts = $('#pts' + i); if (!e) return;
    e.hidden = !!drill && i === 1; pts.hidden = e.hidden || !!day;   // a drill has one player
    const turn = st.turn === i && st.winner == null;
    e.classList.toggle('turn', turn); e.classList.toggle('won', st.winner === i);
    /** @type {HTMLElement} */ (e.querySelector('.nm')).textContent = p.name;
    const score = String(game.points(p)).replace(/^-/, '−');
    /** @type {HTMLElement} */ (e.querySelector('.turnsr')).textContent = `${turn ? ' (to shoot)' : st.winner === i ? ' (won)' : ''}${day ? '' : `, score ${score}`}`;   // the score read with the name; the numbers between the players are hidden from a screen reader
    pts.textContent = score;
    const detail = /** @type {HTMLElement} */ (e.querySelector('.det'));
    const progress = st.game === 'bank' && p.score < 0 ? `Owes ${-p.score} ball${p.score === -1 ? '' : 's'}`
      : pocketText(game.scoreLine(p, st, m.table)).replace(/^-/, '−');
    detail.textContent = [progress,
      p.fouls ? `${p.fouls} foul${p.fouls > 1 ? 's' : ''}` : '',
      game.showRacks && p.racks ? `${p.racks} ${unit(game)}${p.racks > 1 ? 's' : ''}` : ''].filter(Boolean).join(' · ');
    // Preserve the full assignment for speech when a compact score omits "corner".
    if (p.pocket != null) {
      const [prefix, suffix] = detail.textContent.split(' corner');
      detail.textContent = prefix;
      el('cornerword', detail, 'span').textContent = ' corner';
      if (suffix) detail.append(suffix);
    }
  });
  // a pending choice is a card over the table that keeps its prompt in view (Kim, 2026-12-19: the prompt got lost in the
  // status line, which a refused shot overwrites); focus stays put, so the game keys (Space for a drill's next shot) still work
  const options = st.choice?.options ?? [];
  // The top-right pocket on a flat table becomes the left choice when turned.
  const ordered = options[0]?.id.startsWith('pocket:') ? [...options].reverse() : options;
  const attempt = $('#attempt');
  const repeat = drill && ordered.length > 1 && ordered.some(o => o.id === 'again');
  attempt.hidden = !repeat;
  if (repeat) putText(attempt, `Either choice uses shot ${drill.tries + 1} of ${drill.of}.`);
  const ch = $('#choice'), ids = st.choice ? ordered.map(o => o.id).join() + '|' + st.choice.prompt : '';
  if (ch.dataset.ids !== ids) {   // rebuild only when the choice changes, so a focused button survives
    ch.dataset.ids = ids; ch.innerHTML = ''; $('#tablewrap').classList.remove('choicemin');
    $('#choiceprompt').textContent = st.choice ? st.choice.prompt : '';
    markChoiceMessage();
    for (const o of ordered) {
      const button = el('ui-button', ch, 'button');
      button.dataset.variant = 'outline';
      button.dataset.choice = o.id;
      if (repeat) button.setAttribute('aria-describedby', attempt.id);
    }
  }
  // Keep focus and the folded state through orientation changes.
  ordered.forEach((o, i) => putText(ch.children[i], pocketText(o.label)));
  // a lesson's Try again is taken for the player (src/input/onboarding.js): no card flashes up for it
  $('#choicecard').hidden = $('#choiceshow').hidden = !st.choice || !!drill?.key.startsWith('lesson-');
  const push = $('#push');
  push.hidden = !(st.pushAvail && st.winner == null && !st.choice && m.mode !== 'run');
  push.setAttribute('aria-pressed', String(m.pushArmed)); push.classList.toggle('armed', m.pushArmed);
  $('#hinttext').textContent = pocketText(hintText(m, game));
  $('#undo').toggleAttribute('disabled', !m.canUndo);
  $('#redo').toggleAttribute('disabled', !m.canRedo);
  const restart = st.winner == null ? (day ? 'Restart the table' : drill ? 'Restart drill' : 'Restart match at 0–0') : day ? 'Play the table again' : drill ? 'Repeat drill' : m.over ? 'Rematch' : `Next ${unit(game)}`;
  $('#restart').setAttribute('aria-label', restart);
  $('#restart').toggleAttribute('disabled', m.mode === 'run');
  // More options shows the unstarted match. Its length is either points or a race.
  const pick = pending?.game ?? (drill ? `drill:${drill.key}` : st.game);
  const solo = pick.startsWith('drill:'), points = pick === 'straight';
  // The controller rejects live match and pocket changes during a shot.
  // More options edits a draft, but pocket widths always affect the live table.
  const moving = m.mode === 'run', locked = moving && !pending;
  syncValue('#game', pick, locked);
  syncValue('#goal', String(pending && points ? pending.length : st.goal), locked);
  syncValue('#race', String(pending && !points ? pending.length : st.race), locked);
  // the table of the day is played on the house's 9 ft table; the picker shows it, and holds still
  const daily = pending ? pick === 'drill:daily' : !!day, size = daily ? '9ft' : pending?.size ?? m.params.size;
  syncValue('#tablesize', size, locked || daily); putText($('#tablesizenote'), daily ? 'Everyone plays the table of the day on a 9 ft table.' : SIZE_NOTE[size]);
  $('#gamehint').hidden = locked;
  $('#gamewait').hidden = !locked;
  $('#pocketwait').hidden = !moving || !!day;
  $('#pocketday').hidden = !day;
  if (pending) putText($('#draftstart'), pick === 'drill:daily' ? 'Start table' : solo ? 'Start drill' : 'Start match');
  if (pending) syncValue('#p2', pending.opponent === 'human' ? '' : pending.opponent);
  // the table of the day is the same for everyone, so it holds the pockets and the cloth
  syncValue('#pockets', m.pockets, moving || !!day); syncValue('#cloth', m.params.cloth, !!day);
  const mouth = m.pockets === 'regulation' ? 'regular' : 'tight';
  const label = $('label[for=pockets]'), previous = label.querySelector('svg');
  if (previous?.dataset.icon !== mouth) {
    const svg = drawIcon(icons[mouth]);
    svg.dataset.icon = mouth;
    previous?.remove();
    label.prepend(svg);
  }
  $('#goalwrap').hidden = !points;
  $('#racewrap').hidden = solo || (!!pending && points);
  $('#p2wrap').hidden = solo;
  const games = pending ? pick === 'onepocket' || pick === 'bank' : game.showRacks;
  putText($('#racelabel'), games ? 'Games to win' : 'Race to');
  putText($('#racehint'), games ? 'Open play has no limit.' : 'Racks to win. Open play has no limit.');
  // Undo can restore the cloth without a change event.
  const cloth = {
    t860: 'Standard speed. Compare the same stroke on faster or worn cloth.',
    t760: 'The same stroke rolls farther than on Simonis 860. Try less power.',
    worn: 'The same stroke stops sooner than on Simonis 860. Try more power.'
  }[m.params.cloth];
  putText($('#clothhint'), day ? 'Everyone plays the table of the day on Simonis 860. Your own cloth is back in the next game.' : cloth);
  renderDayRow(m);
  renderEnd(m, game);
}

/** What one rack is called: a rack in the rack games, a game in the points games (a game to 50 in 14.1). @param {GameDef} game */
const unit = game => game.showRacks ? 'game' : 'rack';

/** Match stats on the end card, one row each: label, then each player's value. @type {[string, (s: import('../contracts').PlayerStats) => string][]} */
const STAT_ROWS = [
  ['Balls credited', s => String(s.pots)],
  ['Shots with a credited ball', s => `${s.made} of ${s.shots}`],
  ['Best run (balls)', s => String(s.bestRun)],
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
  // shows and nothing takes focus (a hidden Repeat drill under Space would lay the passed lesson out again)
  const st = m.match, over = st.winner != null && m.mode !== 'run' && !st.drill?.key.startsWith('lesson-');
  const card = $('#endcard'), show = $('#endshow'), wrap = $('#tablewrap');
  // Keep the destination on the button itself. Only a played match changes it,
  // so switching drills or editing a draft on the shelf leaves the label accurate.
  const fresh = /** @type {HTMLButtonElement} */ ($('#endnew')), next = $('#endnext');
  if (!st.drill && fresh.value !== st.game) fresh.value = st.game;
  card.hidden = !over; show.hidden = !over;
  if (!over) { wrap.classList.remove('endmin'); delete card.dataset.shown; return; }
  const w = st.players[/** @type {0 | 1} */ (st.winner)], d = st.drill, u = unit(game), day = m.daily?.table ? dayResult(m, m.daily.table) : null;
  const racks = st.players[0].racks + st.players[1].racks;
  const sc = $('#endscore'), stats = $('#statvalues tbody'); sc.innerHTML = ''; stats.innerHTML = '';
  /** @param {string} big @param {string} small @param {boolean} win */
  const cell = (big, small, win) => { const s = el('s', sc); s.classList.toggle('w', win); el('', s, 'b').textContent = big; el('', s, 'span').textContent = small; };
  sc.classList.toggle('one', !!d); $('#endstats').hidden = !!d;
  // A match keeps its stats, points and what comes next folded away; a drill has two lines at most, so they stay in view.
  const notes = $('#endnotes');
  if (d) { if (notes.closest('details')) $('#endstats').after(notes); } else if (!notes.closest('details')) $('#statguide').before(notes);
  // A rematch alternates the break. When Player 1 is next, New match would do the same thing.
  // The table of the day has its Share button instead; Settings still changes the game.
  fresh.hidden = !!day || (!d && m.over && st.breaker === 1);
  const share = $('#endshare'); share.hidden = !day; next.classList.toggle('primary', !day); next.dataset.variant = day ? 'secondary' : 'primary';
  if (d) {
    fresh.textContent = 'Play ' + (fresh.value === 'straight' ? '14.1' : $(`#game option[value="${fresh.value}"]`).textContent);
  }
  if (day) {
    $('#endkick').textContent = day.kick;
    $('#endtitle').textContent = 'Table cleared';
    cell(...day.score, true);
    $('#endcap').textContent = day.cap;
    share.textContent = day.share;
    next.textContent = 'Play again';
  } else if (d) {
    $('#endkick').textContent = `Drill · ${d.name}`;
    $('#endtitle').textContent = 'Drill complete';
    const lineup = d.key === 'lineup', runUnit = lineup ? 'ball' : 'shot';
    cell(String(d.score), lineup ? `${d.score === 1 ? 'ball' : 'balls'} in ${d.of} runs` : `of ${d.of} shots successful`, true);
    $('#endcap').textContent = `${lineup ? 'Best run' : 'Best streak'} · ${d.best} ${runUnit}${d.best === 1 ? '' : 's'}`;
    next.textContent = 'Repeat drill';
  } else {
    // the big numbers: racks (games) won in a race, the points in a single game of a points game
    const big = (/** @type {import('../contracts').Player} */ p) => String(game.showRacks && st.race !== 1 ? p.racks : game.points(p)).replace(/^-/, '−');
    const race = st.race > 1 ? ` · race to ${st.race}` : st.race === 0 ? ' · open play' : '';
    $('#endkick').textContent = m.over ? `${game.name}${race} · match over` : `${game.name} · ${u}\u00a0${racks}${race}`;
    $('#endtitle').textContent = m.over ? `${w.name} wins${st.race > 1 ? ' the match' : ''}` : `${w.name} wins the ${u}`;
    if (st.game === 'straight') el('kick', sc).textContent = st.race === 1 ? 'Points' : 'Games won';
    st.players.forEach((p, i) => { if (i) el('', sc, 'i').textContent = '–'; cell(big(p), p.name, st.winner === i); });
    document.querySelectorAll('#statvalues .h').forEach((th, i) => { th.textContent = st.players[i].name; });
    for (const [label, f] of STAT_ROWS) {
      const row = el('', stats, 'tr'), header = el('', row, 'th');
      header.setAttribute('scope', 'row');
      header.textContent = label;
      for (const p of st.players) el('n', row, 'td').textContent = f(p.stats);
    }
    const nextBreaker = st.players[st.breaker === 0 ? 1 : 0].name;
    next.textContent = m.over ? 'Rematch' : `Next ${u}`;
    fresh.textContent = 'New match';
    const score = st.players.map(p => p.racks).join('–');
    $('#endcap').textContent = m.over
      ? fresh.hidden
        ? `Rematch resets the score and match stats. ${nextBreaker} breaks.`
        : `${nextBreaker} breaks in a rematch. ${st.players[0].name} breaks in a new match. Both reset the score and match stats.`
      : `Next ${u} keeps ${score}. ${nextBreaker} breaks next. New match resets the score to 0–0.`;
  }
  show.textContent = 'Show result';
  $('#endhow').textContent = day ? day.how : st.msg;
  // experience points this rack (a drill set earns time only) and the next unlock (issue #37)
  const x = m.xp, xpEl = $('#endxp'); xpEl.hidden = !x;
  if (x) xpEl.textContent = (x.rack ? `+${x.rack}\u00a0XP ${day ? 'this table' : d ? 'this set' : `this ${u}`}. ` : '') + `${x.xp}\u00a0XP total.` + (x.next ? ` ${x.next.name} unlocks at ${x.next.at}\u00a0XP.` : ' Every cue is unlocked.');
  const shownKey = `${racks}|${d ? d.tries : ''}`;
  if (card.dataset.shown !== shownKey) {   // first render of this result: put focus on the next step
    card.dataset.shown = shownKey;
    $('#endstats').removeAttribute('open');
    $('#statguide').removeAttribute('open');
    $('#endsharenote').hidden = $('#endsharetext').hidden = true;   // what the last result's share said
    // Let a short card scroll its primary action into view before Enter can advance.
    if (!(document.activeElement instanceof HTMLElement && document.activeElement.closest('dialog'))) (day ? share : next).focus();
  }
}
/** @param {string} sel @param {string} v @param {boolean} [disabled] */
function syncValue(sel, v, disabled) {
  const e = /** @type {HTMLSelectElement} */ ($(sel));
  // An opponent can shoot with the picker focused. Move focus before the
  // browser disables it so the keyboard stays in the selected panel.
  if (disabled && document.activeElement === e) {
    $('#settings [role=tab][aria-selected=true]').focus();
  }
  if (disabled !== undefined && e.disabled !== disabled) e.disabled = disabled;
  if (e.value !== v && (disabled || document.activeElement !== e)) e.value = v;
}

/** The key cap for a letter key, by its US position; input sets it from the keyboard's layout (issue #20). */
let capOf = (/** @type {string} */ k) => k.toUpperCase();
/** @param {(k: string) => string} f */
export function setKeyCaps(f) { capOf = f; }

/** @param {Model} m @param {GameDef} game */
function hintText(m, game) {
  const st = m.match, ct = m.callType;
  const step = st.drill?.key;
  if (step?.startsWith('lesson-')) {
    if (st.winner != null) return lessonResult(/** @type {import('../contracts').LessonKey} */ (step));
    if (st.choice || m.mode === 'run') return '';
    if (step === 'lesson-call') return callLessonHint(m);
  }
  if (st.choice) return `${st.choice.prompt} Choose an option.`;
  if (st.winner != null) return m.daily?.table ? 'Table cleared. Share the result, or play it again for practice.' : st.drill ? 'Drill complete. Repeat the drill or choose another in Settings.' : m.over ? 'Match over. Play a rematch, or change the game in Settings.' : `${unit(game) === 'rack' ? 'Rack' : 'Game'} over. Press Next ${unit(game)}.`;
  const pocketName = (/** @type {number} */ i) => m.table.pockets[i].name;
  const parts = [], [I, J, K, L, O, B, C] = ['i', 'j', 'k', 'l', 'o', 'b', 'c'].map(capOf), ijkl = `${I} ${J} ${K} ${L}`;
  if (st.inHand !== 'none') parts.push(st.inHand === 'anywhere' ? `Ball in hand: drag the cue ball anywhere, or move it with ${ijkl}.` : `Ball in hand: drag the cue ball behind the head string (dashed line), or move it with ${ijkl}.`);
  const g = m.pushArmed ? '' : game.hint(st, m.legal); if (g) parts.push(g);
  if (ct === 'pocket') parts.push(m.picks.pocket == null ? (m.aim.hit == null ? `Kick: click a pocket or press ${O} to call it; the first ball the cue ball hits is the called ball.` : `Pocket is called from your aim (click a pocket or press ${O} to choose another).`) : `Called: ${pocketName(m.picks.pocket)}.`);
  const kick = m.aim.hit == null && m.picks.ball == null;
  if (ct === 'ball') parts.push(kick && game.kickNeedsBall ? `Kick: hold ${C} and click a ball, or press ${B}, and click a pocket or press ${O}, to call it.`
    : kick && m.picks.pocket == null ? `Kick: click a pocket or press ${O} to call it; the first ball the cue ball hits is the called ball.`
    : m.picks.pocket == null && m.picks.ball == null ? `Shot is called from your aim (click a pocket or press ${O}; hold ${C} and click a ball, or press ${B}, to choose another).`
    : `Called: ${m.picks.ball ?? m.aim.hit ?? 'the first ball the cue ball hits'} in the ${m.picks.pocket == null ? 'pocket on the aim line' : pocketName(m.picks.pocket)}.`);
  if (m.pushArmed) parts.push('Push out is on for this shot. After a legal push out, your opponent decides who shoots.');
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
      d.style.setProperty('--dot', colorOf(set, id)); d.style.setProperty('--iv', endsOf(set));
    }
    if (ids.length) el('vh', e, 'span').textContent = `, potted ${ids.join(', ')}`;
  });
}

/** @param {string} msg @param {boolean} [quiet] spoken, but off the screen in the standard layout */
export function setStatus(msg, quiet = false) {
  $('#status').textContent = msg;
  $('#status').toggleAttribute('data-quiet', quiet);
  markChoiceMessage();
}

// The rules often send the same text to both surfaces. A later warning
// or an unlock can replace the status without changing the choice.
function markChoiceMessage() {
  const status = $('#status');
  status.toggleAttribute('data-in-choice', !!status.textContent && status.textContent === $('#choiceprompt').textContent);
}

/** Short power readout: cue-ball speed and how it plays. @param {{ V: number, launch: number, fraction: number }} p */
export function powerText(p) {
  if (!p.V) return p.fraction > 0 ? 'Below minimum' : '—';
  const mph = p.launch*2.237;
  return `${mph.toFixed(mph < 10 ? 1 : 0)} mph · ${mph < 3 ? 'soft' : mph < 7 ? 'medium' : mph < 14 ? 'firm' : mph < 22 ? 'power' : 'break'}`;
}

const KICKS = ['kick', 'kick2', 'sweep'];
/** The plays Ask a pro offers, as its buttons name them. @type {Record<import('../app/ai/choices.js').Role, string>} */
export const PLAY_NAMES = { best: 'Best play', safe: 'Safety', pot: 'Go for it', easy: 'Easier pot' };
/** How often a play works, in tenths: 40 strokes cannot say more. @param {number} r */
const often = r => { const n = Math.round(r*10); return n >= 10 ? 'almost every time' : n < 1 ? 'almost never' : `about ${n} ${n === 1 ? 'time' : 'times'} in 10`; };
/** Why the pro offers this play, from what was measured (`Why` in app/ai/choices.js). @param {Extract<import('../app/ai/advisor.js').AdvisorState, { phase: 'ready' }>} s @returns {string} */
function reason({ advice: a, plays }) {
  const w = a.why;
  if (a.kind === 'break') return '';
  if (a.kind === 'pot') {
    const does = w.wins ? `It wins the rack ${often(w.rate)}.` : `It works ${often(w.rate)}.`;
    if (a.role === 'pot') return ` ${does} If it misses, the table is theirs.`;
    return ` ${does}${a.role === 'best' && !w.wins && plays.some(p => p.role === 'easy') ? ' Harder than the easier pot, but it leaves a better table.' : ''}`;
  }
  const leaves = w.hides ? ' Played well, it leaves them no straight way to hit their ball.' : w.left == null ? ''
    : ` Played well, it leaves them ${w.left < 0.05 ? 'no pot' : w.left < 0.6 ? 'only a hard pot' : 'a pot, but no better safety was found'}.`;
  return `${leaves}${w.instead == null ? '' : ` The best pot works ${w.instead < 0.5 ? 'only ' : ''}${often(w.instead)}.`}`;
}
/**
 * The pro's play in words: what to play, how hard, with what spin, why, and the pots planned after it (Ask a pro).
 * @param {import('../app/ai/advisor.js').AdvisorState} s @param {import('../contracts').Table} table @returns {string}
 */
export function adviceText(s, table) {
  if (s.phase === 'thinking') return 'Asking a pro…';
  if (s.phase === 'failed') return 'The pro could not work out a shot. Ask again.';
  if (s.phase !== 'ready') return '';
  const a = s.advice, first = a.paths.objId, ball = a.ball ?? first;
  const pocket = a.pocket == null ? '' : ` in the ${table.pockets[a.pocket].name} pocket`;
  const what = a.kind === 'break' || a.shot === 'break' ? 'break'
    : a.shot === 'move' ? `safety, send the ${ball} toward the ${a.pocket == null ? 'pocket' : table.pockets[a.pocket].name}`
    : a.kind === 'safety' ? (ball == null ? 'safety' : KICKS.includes(a.shot) ? `safety, kick at the ${ball}` : `safety off the ${ball}`)
    : a.shot === 'combo' && first != null && first !== ball ? `pot the ${ball} off the ${first}${pocket}`
    : `${a.shot === 'bank' ? 'bank' : 'pot'} the ${ball}${pocket}`;
  const spin = [a.b > SPIN_SHOWN ? 'follow' : a.b < -SPIN_SHOWN ? 'draw' : '', a.a > SPIN_SHOWN ? 'right spin' : a.a < -SPIN_SHOWN ? 'left spin' : ''].filter(Boolean).join(' and ');
  const then = !a.next ? '' : a.next.length ? ` Then ${a.next.map(n => `the ${n.ball} ${table.pockets[n.pocket].name}`).join(', ')}.` : ' No clear pot after it.';
  const title = a.role === 'safe' ? `S${what.slice(1)}` : `${PLAY_NAMES[a.role]}: ${what}`;
  return `${title}. ${Math.round(a.power*100)}% power, ${spin || 'centre hit'}.${a.place ? ' Place the cue ball in the ring.' : ''}${reason(s)}${then}`;
}
/** Tip offsets under this, as a fraction of the ball's radius, read as a centre hit. */
const SPIN_SHOWN = 0.08;

/** Per-frame writes go through these: an unchanged text, attribute or style is not written again, so a
 *  still HUD costs no style, layout or paint (writing the same textContent still replaces the text node). */
/** @param {Element} e @param {string} v */ const putText = (e, v) => { if (e.textContent !== v) e.textContent = v; };
/** @param {Element} e @param {string} k @param {string} v */ const putAttr = (e, k, v) => { if (e.getAttribute(k) !== v) e.setAttribute(k, v); };
/** @param {HTMLElement} e @param {string} k @param {string} v */ const putStyle = (e, k, v) => { if (e.style.getPropertyValue(k) !== v) e.style.setProperty(k, v); };

/** @param {{ V: number, launch: number, fraction: number }} p
 * @param {Model} m @param {import('../contracts').ToolState} tool @param {number} fineScale */
export function renderPower(p, m, tool, fineScale) {
  const bar = $('#power');
  putStyle(bar, '--f', String(Math.min(1, p.fraction)));
  const percent = Math.round(p.fraction*1000)/10;
  putAttr(bar, 'aria-valuenow', String(percent));
  putAttr(bar, 'aria-valuetext', p.V ? `${percent}%, cue ball ${p.launch.toFixed(1)} m/s`
    : p.fraction ? `${percent}%, below minimum` : 'no power loaded');
  putText($('#pwv'), powerText(p));
  const row = $('#stroke-actions'), hide = m.mode === 'run' || !!m.match.choice || m.match.winner != null;
  if (row.hidden !== hide) row.hidden = hide;
  const fine = $('#finepull').ariaPressed === 'true' || tool.tool === 'power' && tool.fine;
  const label = tool.tool === 'spin' ? 'Spin' : (fine ? '× ' + fineScale + ' · ' : '') + percent + '%';
  putText($('#power-level'), label);
  const idle = m.mode === 'aim';
  $('#lesspower').toggleAttribute('disabled', !idle || !p.fraction);
  $('#morepower').toggleAttribute('disabled', !idle || p.fraction >= 1);
  $('#shoot').toggleAttribute('disabled', !idle || !p.V || hide || !m.balls.some(b => b.id === 0 && b.on));
  if (bar.hasAttribute('data-loaded') !== p.fraction > 0) bar.toggleAttribute('data-loaded', p.fraction > 0);   // shows the hidden power bar
}

/** @param {number} a @param {number} b @param {number} limit @param {readonly number[]} levels */
export function renderTip(a, b, limit, levels) {
  for (const dot of [$('#paddot'), $('#ringdot')]) {
    putStyle(dot, 'left', (50 + a*50) + '%'); putStyle(dot, 'top', (50 - b*50) + '%');
    dot.classList.toggle('bad', Math.hypot(a, b) > limit);
  }
  const side = a < 0 ? 'Left' : 'Right', height = b < 0 ? 'Draw' : 'Follow';
  const level = levels.findIndex(s => Math.abs(Math.hypot(a,b) - s) < 1e-6);
  const preset = !a && !b ? 'Stop' : level < 0 || (a && b) ? '' : a ? side : height;
  for (const button of $('#quick').children) putAttr(button, 'aria-pressed', String(button.textContent === preset));
  const horizontal = a ? side + ' ' + Number(Math.abs(a).toFixed(3)) + ' R' : 'No side spin';
  const vertical = b ? height + ' ' + Number(Math.abs(b).toFixed(3)) + ' R' : 'Centre height';
  const step = level === levels.length - 1 ? 'Next lighter' : 'Next stronger';
  putText($('#tipv'), preset === 'Stop' ? 'Stop · Tip centred' :
    preset ? `${a ? horizontal : vertical} · ${level + 1} of ${levels.length} · ${step}` : horizontal + ' · ' + vertical);
  // Speak fine keyboard steps (0.005 R) even when the compact label rounds to hundredths.
  const x = a ? `${a > 0 ? 'right' : 'left'} ${Math.abs(a).toFixed(3)} R` : 'centred horizontally';
  const y = b ? `${b > 0 ? 'top' : 'bottom'} ${Math.abs(b).toFixed(3)} R` : 'centred vertically';
  // Range inputs snap to their step. Compare at that precision so arbitrary
  // pointer offsets don't trigger another write on every frame.
  const ax = Math.round(a*200)/200, by = Math.round(b*200)/200;
  for (const [h, v] of [['#tipx', '#tipy'], ['#ringx', '#ringy']]) {
    const across = /** @type {HTMLInputElement} */ ($(h)), up = /** @type {HTMLInputElement} */ ($(v));
    if (across.valueAsNumber !== ax) across.valueAsNumber = ax;
    if (up.valueAsNumber !== by) up.valueAsNumber = by;
    putAttr(across, 'aria-valuetext', x + ', ' + y);
    putAttr(up, 'aria-valuetext', y + ', ' + x);
  }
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
  $('#lowercue').toggleAttribute('disabled', deg <= 0);
  $('#raisecue').toggleAttribute('disabled', deg >= Number($('#angle').ariaValueMax));
  putAttr($('#angle'), 'aria-valuenow', deg.toFixed(1));
  putAttr($('#angle'), 'aria-valuetext', jump ? `${v}, jump cue` : v);
  putText($('#elevv'), v);   // the same width in and out of the zone: the dial's 'jump' label and colours say it (review of PR 57)
}
