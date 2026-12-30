// Proof that an answer's numbers are simulated: every rate is counted again from the play-outs that came with it, the
// play-outs and each plan's line are run again from their strokes and seeds, and a number from anywhere else is named.

import { job, planOf } from './compare.js';
import { playTrial } from './playahead.js';
import { count, ratesIn } from './rates.js';
import { stateFor } from './situation.js';

/** @typedef {import('../../contracts').PlayComparison} PlayComparison */

/** Where the numbers in a value are, as paths, leaving out rates (counted on their own). @param {unknown} v @param {string} at @returns {string[]} */
const numbers = (v, at) => typeof v === 'number' ? [at] : !v || typeof v !== 'object' || ratesIn(v)[0] === v ? [] : Object.entries(v).flatMap(([k, x]) => numbers(x, `${at}.${k}`));
const same = (/** @type {unknown} */ a, /** @type {unknown} */ b) => JSON.stringify(a) === JSON.stringify(b);

/**
 * What in an answer its simulations do not bear out, as text; none for a sound answer.
 * @param {import('../../contracts').CheckedLayout} layout @param {PlayComparison} c @param {number} [rows] play-outs run again per batch (all by default)
 */
export function traceFaults(layout, c, rows = Infinity) {
  const s = stateFor(layout, c.situation), { batches, situation, strategies, cautions, ...rest } = c;
  /** @type {string[]} */ const out = [];
  for (const r of ratesIn([strategies, cautions])) {
    const b = batches[r.batch], n = b && count(b.trials, r.event);
    if (!n || !same([r.hits, r.of, 4], [n.hits, n.of, Object.keys(r).length])) out.push(`${r.batch} ${r.event}: says ${r.hits}/${r.of}, counted ${n ? `${n.hits}/${n.of}` : 'nothing'}`);
  }
  for (const [name, b] of Object.entries(batches)) b.trials.slice(0, rows).forEach((t, i) => {
    if (!same(playTrial(s, job(situation, b.stroke, t.seed, b.visits, b.shifted)), t)) out.push(`${name} row ${i}: plays out differently`);
  });
  const plans = strategies.flatMap(r => r.on ? [r.plan] : []);
  const rate = (/** @type {string} */ batch, /** @type {import('../../contracts').TrialEvent} */ event) => ({ batch, event, ...count(batches[batch].trials, event) });
  for (const p of plans) if (!batches[p.win.batch] || !batches[p.holds.batch] || !same(planOf(s, situation, { all: batches, rate }, p.strategy, p.win.batch, p.holds.batch), p)) out.push(`${p.strategy}: the plan is not the one its play-outs give`);
  const best = plans.find(p => p.strategy === c.recommended);
  for (const w of cautions) {
    if ('stroke' in w && !same(w.stroke, batches[w.rate.batch]?.stroke)) out.push(`${w.kind}: not the stroke that was tried`);
    if ('ball' in w && w.ball !== best?.line[1]?.stroke.ball) out.push(`${w.kind}: not the plan's next ball`);
  }
  const loose = [...numbers(rest, 'answer'), ...strategies.flatMap(r => numbers(r.on ? { ...r, plan: null } : r, r.strategy)), ...cautions.flatMap(w => numbers({ ...w, stroke: null, ball: null }, w.kind))];
  return [...out, ...loose.map(at => `${at}: a number with no simulation behind it`)];
}
