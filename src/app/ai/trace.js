// Proof that an answer's numbers are simulated: every rate is counted again from the play-outs that came with it, the
// play-outs and each plan's line are run again from their strokes and seeds, each number must sit where its simulation
// belongs, and a number from anywhere else is named. Not checked: whether a strategy left out had to be (`why`).

import { VARY } from './cautions.js';
import { job, planOf, recommend } from './compare.js';
import { playTrial } from './playahead.js';
import { count, ratesIn } from './rates.js';
import { stateFor } from './situation.js';

/** @typedef {import('../../contracts').PlayComparison} PlayComparison */

const same = (/** @type {unknown} */ a, /** @type {unknown} */ b) => JSON.stringify(a) === JSON.stringify(b);
/** Keys of `v` that are not `known`, as paths. @param {object} v @param {string} at @param {string[]} known */
const extra = (v, at, known) => Object.keys(v).filter(k => !known.includes(k)).map(k => `${at}.${k}: not part of an answer`);
/** What a strategy that is not offered was counted on. */
const WHY = { 'seldom-finishes': 'out', 'leaves-a-shot': 'closed', 'seldom-hides': 'hidden', 'seldom-fouls': 'replyFoul', 'no-pot': null };

/**
 * What in an answer its simulations do not bear out, as text; none for a sound answer.
 * @param {import('../../contracts').CheckedLayout} layout @param {PlayComparison} c @param {number} [rows] play-outs run again per batch (all by default)
 */
export function traceFaults(layout, c, rows = Infinity) {
  const s = stateFor(layout, c.situation), { batches, situation, strategies, cautions } = c;
  const out = [...extra(c, 'answer', ['situation', 'strategies', 'recommended', 'runnerUp', 'because', 'cautions', 'batches']),
    ...extra(situation, 'situation', ['game', 'group', 'inHand', 'fouls', 'skill', 'opponent'])];
  for (const r of ratesIn({ ...c, batches: null })) {
    const b = batches[r.batch], n = b && count(b.trials, r.event);
    if (!n || !same([r.hits, r.of], [n.hits, n.of])) out.push(`${r.batch} ${r.event}: says ${r.hits}/${r.of}, counted ${n ? `${n.hits}/${n.of}` : 'nothing'}`);
    out.push(...extra(r, `${r.batch} ${r.event}`, ['batch', 'event', 'hits', 'of']));
  }
  const named = new Set(ratesIn([strategies, cautions]).map(r => r.batch));
  for (const [name, b] of Object.entries(batches)) {
    if (!named.has(name)) out.push(`${name}: no rate counts it`);
    out.push(...extra(b, name, ['stroke', 'visits', 'shifted', 'trials']), ...extra(b.stroke, `${name}.stroke`, ['place', 'phi', 'theta', 'a', 'b', 'V', 'ball', 'pocket']));
    b.trials.slice(0, rows).forEach((t, i) => { if (!same(playTrial(s, job(situation, b.stroke, t.seed, b.visits, b.shifted)), t)) out.push(`${name} row ${i}: plays out differently`); });
  }
  const rate = (/** @type {string} */ batch, /** @type {import('../../contracts').TrialEvent} */ event) => ({ batch, event, ...count(batches[batch].trials, event) });
  for (const r of strategies) {
    out.push(...extra(r, r.strategy, r.on ? ['strategy', 'on', 'plan'] : ['strategy', 'on', 'why', 'rate']));
    if (!r.on) { if (r.rate && r.rate.event !== WHY[r.why]) out.push(`${r.strategy}: ${r.why} is not counted by ${r.rate.event}`); continue; }
    const p = r.plan, full = batches[p.win.batch], moved = batches[p.holds.batch];
    if (!full || !moved || full.shifted || full.visits !== 3 || !moved.shifted || !same(full.stroke, moved.stroke) || !same(planOf(s, situation, { all: batches, rate }, r.strategy, p.win.batch, p.holds.batch), p)) out.push(`${r.strategy}: the plan is not the one its play-outs give`);
  }
  const plans = strategies.flatMap(r => r.on ? [r.plan] : []), { best, second, because } = recommend(plans);
  if (!same([c.recommended, c.runnerUp, c.because], [best.strategy, second?.strategy ?? null, because])) out.push('answer: the play-outs recommend something else');
  const does = best.stroke.pocket != null ? best.kept : best.strategy === 'hook' ? best.hidden : best.closed;
  for (const w of cautions) {
    const t = batches[w.rate.batch]?.stroke, bad = (/** @type {string} */ what) => out.push(`${w.kind}: ${what}`);
    out.push(...extra(w, w.kind, { spin: ['kind', 'spin', 'rate', 'plan'], power: ['kind', 'power', 'rate', 'plan'], scratch: ['kind', 'rate'], 'tight-position': ['kind', 'ball', 'rate', 'plan'], simpler: ['kind', 'stroke', 'rate', 'plan'] }[w.kind]));
    if (w.kind === 'scratch') { if (!same(w.rate, best.scratch)) bad('not the scratches of the plan'); continue; }
    if (!same(w.plan, does)) bad('not held against the rate of the plan');
    if (w.kind === 'tight-position') { if (w.ball !== best.line[1]?.stroke.ball || !same(w.rate, best.two)) bad('not the next ball of the plan'); continue; }
    const v = VARY.find(x => x.kind === 'spin' ? w.kind === 'spin' && x.spin === w.spin : w.kind === 'power' && x.power === w.power);
    const tried = !t || w.rate.event !== does.event ? false : w.kind === 'simpler' ? same(w.stroke, t) : v?.kind === 'spin' ? t.a === v.a && t.b === v.b && t.V === best.stroke.V : v?.kind === 'power' && (t.V > best.stroke.V) === (v.k > 1) && t.a === best.stroke.a && t.b === best.stroke.b;
    if (!tried) bad('not the stroke that was tried');
  }
  return out;
}
