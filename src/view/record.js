// Player 1's record, a page over Settings: racks won and lost, best run and break and runs for each game against the
// opponent picked, and each drill's best set. Drawn when it opens and when the pick changes, never per frame.

import { el } from './scene.js';

/** @typedef {ReturnType<import('../app/record.js').RecordBook['read']>} RecordNow */
/** @typedef {import('../app/record.js').GameLine} GameLine */

/** @param {string} sel */
const $ = sel => /** @type {HTMLElement} */ (document.querySelector(sel));
/** A game's or drill's name as the game picker writes it. @param {string} value */
const nameOf = value => $(`#game option[value="${value}"]`).textContent ?? value;
/** @param {number} n @param {string} one @param {string} many */
const count = (n, one, many) => `${n}\u00a0${n === 1 ? one : many}`;

/** Lines for one game against several opponents, as one: counts add up, the best run is the highest. @param {GameLine[]} lines @returns {GameLine} */
export function sumLines(lines) {
  const out = { won: 0, lost: 0, matchesWon: 0, matchesLost: 0, bestRun: 0, breakAndRuns: 0 };
  for (const l of lines) {
    for (const k of /** @type {const} */ (['won', 'lost', 'matchesWon', 'matchesLost', 'breakAndRuns'])) out[k] += l[k];
    out.bestRun = Math.max(out.bestRun, l.bestRun);
  }
  return out;
}

/** @param {HTMLElement} body @param {string} name @param {number[]} values */
function row(body, name, values) {
  const tr = el('', body, 'tr'), th = el('', tr, 'th');
  th.setAttribute('scope', 'row'); th.textContent = name;
  for (const v of values) el('n', tr, 'td').textContent = String(v);
}

/** @param {RecordNow} record @param {string} against an opponent, or 'all' */
export function renderRecord(record, against) {
  const books = Object.entries(record.games).filter(([o]) => against === 'all' || o === against).map(([, g]) => g);
  const games = [...new Set(books.flatMap(g => Object.keys(g)))].map(k => ({ k, l: sumLines(books.flatMap(g => g[/** @type {keyof typeof g} */ (k)] ?? [])) }))
    .filter(({ l }) => l.won || l.lost || l.bestRun);   // a line that undo emptied is no line
  const body = $('#recordgames tbody'), drills = $('#recorddrills tbody'); body.innerHTML = drills.innerHTML = '';
  for (const { k, l } of games) row(body, nameOf(k), [l.won, l.lost, l.bestRun, l.breakAndRuns]);
  const all = sumLines(games.map(g => g.l)), matches = all.matchesWon + all.matchesLost, played = all.won + all.lost;
  $('#recordgames').hidden = !games.length;
  $('#recordsum').textContent = !games.length ? (against === 'all' ? 'No racks yet. Your first pot or finished rack starts the record.' : 'No racks against this opponent yet.')
    : `You won ${all.won} of ${count(played, 'rack', 'racks')}${matches ? ` and ${all.matchesWon} of ${count(matches, 'match', 'matches')}` : ''}.`;
  const sets = Object.entries(record.drills).filter(([, d]) => d.sets);
  for (const [k, d] of sets) row(drills, nameOf(`drill:${k}`), [d.sets, d.score, d.best]);
  $('#recorddrillset').hidden = !sets.length;
  const since = record.since ? `Kept on this device since ${new Date(`${record.since}T12:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })}.` : '';
  $('#recordnote').textContent = record.saved ? since : 'This browser does not allow saving, so the record lasts until you close the page.';
}
