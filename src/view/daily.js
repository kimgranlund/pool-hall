// The table of the day in the chrome: its row on Settings' Play tab, the table settings it holds, and its end card.
// Reads the model's `daily`; input (src/input/daily.js) owns the buttons.

/** @typedef {import('../app/controller.js').Model} Model */
/** @typedef {NonNullable<NonNullable<Model['daily']>['table']>} DayTable the day on the table */

/** @param {string} sel */
const $ = sel => /** @type {HTMLElement} */ (document.querySelector(sel));
/** @param {number} n @param {string} one */
const count = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;

/** A day as the chrome names it: December 27. @param {string} day YYYY-MM-DD */
export const dayName = day => new Date(`${day}T00:00:00Z`).toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: 'UTC' });
/** The score line's middle: which day, and whether this try counts. @param {DayTable} t */
export const dayLine = t => t.counted ? dayName(t.day) : `${dayName(t.day)} · practice`;

const UNSAVED = ' This browser does not allow saving, so the result lasts until you close the page.';

/** The row on Settings' Play tab and the section below the game: today's table, and the result once there is one. @param {Model} m */
export function renderDayRow(m) {
  const d = m.daily, row = $('#dailyrow');
  row.hidden = !d; if (!d) return;
  const on = d.table?.day === d.today && m.match.winner == null;
  const hint = d.done ? `You cleared today's table in ${count(d.done.visits, 'visit')}. Playing it again is practice.`
    : on ? `Your first try is on the table, visit ${(m.match.drill?.tries ?? 0) + 1}.`
    : 'Nine balls, the same for everyone today. Clear them in as few visits as you can. Your first clear counts.';
  const go = on ? 'Continue' : d.done ? 'Play again' : 'Play';
  // Settings' row, and the section below the game, which the design guide's frames leave out
  for (const [sel, text] of [['#dailyhint', hint], ['#dailybtn', go], ['#pagedayhint', hint], ['#pagedaybtn', go]]) {
    const e = document.querySelector(sel); if (e && e.textContent !== text) e.textContent = text;
  }
  $('#dailyshare').hidden = !d.done;
}

/** The end card's words for a cleared table; `renderEnd` (hud.js) writes the parts every result shares. @param {Model} m @param {DayTable} t */
export function dayResult(m, t) {
  const d = /** @type {import('../contracts').DrillState} */ (m.match.drill);
  const first = t.result ? count(t.result.visits, 'visit') : '';
  return {
    kick: `Table of the day · ${dayName(t.day)}`,
    how: t.counted ? 'Your first clear. This is your result for the day.' : `Practice. Your result for the day is still ${first}.`,
    score: /** @type {[string, string]} */ ([String(d.tries), d.tries === 1 ? 'visit' : 'visits']),
    cap: `${count(m.match.players[0].stats.shots, 'shot')} · best run ${count(d.best, 'ball')}.` + (m.daily?.saved ? '' : UNSAVED),
    share: t.counted ? 'Share result' : 'Share first result',
  };
}
