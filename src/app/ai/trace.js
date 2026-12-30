// Proof that an answer's numbers are simulated: every rate is counted again from the play-outs that came with it, the
// play-outs and each plan's line are run again from their strokes and seeds, each number must sit where its simulation
// belongs, and a number from anywhere else is named. Not checked: whether a strategy left out had to be (`why`).

import { VARY } from './cautions.js';
import { job, planOf, recommend } from './compare.js';
import { playTrial } from './playahead.js';
import { count, ratesIn } from './rates.js';
import { stateFor } from './situation.js';
import { fits, strategyOf, verdict } from './whatif.js';

/** @typedef {import('../../contracts').PlayComparison} PlayComparison */

const same = (/** @type {unknown} */ a, /** @type {unknown} */ b) => JSON.stringify(a) === JSON.stringify(b);
/** Keys of `v` that are not `known`, as paths. @param {object} v @param {string} at @param {string[]} known */
const extra = (v, at, known) => Object.keys(v).filter(k => !known.includes(k)).map(k => `${at}.${k}: not part of an answer`);
/** What a strategy that is not offered was counted on. */
const WHY = { 'seldom-finishes': 'out', 'leaves-a-shot': 'closed', 'seldom-hides': 'hidden', 'seldom-fouls': 'replyFoul', 'no-pot': null };

/** The play-outs of an answer run again, and every rate in it counted again. @param {import('./evaluate.js').AiState} s @param {import('../../contracts').PlaySituation} situation @param {PlayComparison['batches']} batches @param {unknown} said the answer without its batches @param {number} rows */
function countedFaults(s, situation, batches, said, rows) {
  /** @type {string[]} */ const out = [];
  for (const r of ratesIn(said)) {
    const b = batches[r.batch], n = b && count(b.trials, r.event);
    if (!n || !same([r.hits, r.of], [n.hits, n.of])) out.push(`${r.batch} ${r.event}: says ${r.hits}/${r.of}, counted ${n ? `${n.hits}/${n.of}` : 'nothing'}`);
    out.push(...extra(r, `${r.batch} ${r.event}`, ['batch', 'event', 'hits', 'of']));
  }
  const named = new Set(ratesIn(said).map(r => r.batch));
  for (const [name, b] of Object.entries(batches)) {
    if (!named.has(name)) out.push(`${name}: no rate counts it`);
    out.push(...extra(b, name, ['stroke', 'visits', 'shifted', 'trials']), ...extra(b.stroke, `${name}.stroke`, ['place', 'phi', 'theta', 'a', 'b', 'V', 'ball', 'pocket']));
    b.trials.slice(0, rows).forEach((t, i) => { if (!same(playTrial(s, job(situation, b.stroke, t.seed, b.visits, b.shifted)), t)) out.push(`${name} row ${i}: plays out differently`); });
  }
  return out;
}
/** Whether a plan is the one its play-outs give. @param {import('./evaluate.js').AiState} s @param {import('../../contracts').PlaySituation} situation @param {PlayComparison['batches']} batches @param {import('../../contracts').PlayPlan} p @param {import('../../contracts').StrategyKey} strategy */
function planHolds(s, situation, batches, p, strategy) {
  const rate = (/** @type {string} */ batch, /** @type {import('../../contracts').TrialEvent} */ event) => ({ batch, event, ...count(batches[batch].trials, event) });
  const full = batches[p.win.batch], moved = batches[p.holds.batch];
  return !!full && !!moved && !full.shifted && full.visits === 3 && moved.shifted && same(full.stroke, moved.stroke) && same(planOf(s, situation, { all: batches, rate }, strategy, p.win.batch, p.holds.batch), p);
}

/**
 * The same proof for a play the player asked about, and that its verdict is what its numbers give.
 * @param {import('../../contracts').CheckedLayout} layout @param {PlayComparison} c the comparison it was held against @param {import('../../contracts').WhatIf} w @param {number} [rows]
 */
export function whatIfFaults(layout, c, w, rows = Infinity) {
  const r = c.strategies.find(x => x.strategy === c.recommended), best = r?.on ? r.plan : null, asked = extra(w.ask, 'what if.ask', ['ball', 'pocket', 'kind', 'spin', 'power']);
  if (!best) return ['what if: nothing was recommended to hold it against'];
  if (!w.on) {
    const there = w.ask.ball !== 0 && layout.balls.some(b => b.id === w.ask.ball), is = !there ? 'not-there' : fits(best.stroke, w.ask, best.stroke) ? 'recommended' : null;
    return [...extra(w, 'what if', ['ask', 'on', 'why']), ...asked, ...(is ? w.why !== is : w.why === 'not-there' || w.why === 'recommended') ? [`what if: not off for ${w.why}`] : []];
  }
  const s = stateFor(layout, c.situation), { batches, plan: p } = w, t = p.stroke;
  const out = [...extra(w, 'what if', ['ask', 'on', 'plan', 'verdict', 'because', 'batches']), ...asked, ...countedFaults(s, c.situation, batches, p, rows)];
  if (!batches[p.out.batch] || !planHolds(s, c.situation, batches, p, strategyOf(t, p.out))) out.push('what if: the plan is not the one its play-outs give');
  if (!fits(t, w.ask, best.stroke)) out.push('what if: not the play that was asked about');
  if (!same({ verdict: w.verdict, because: w.because }, verdict(p, best))) out.push('what if: its play-outs give another verdict');
  return out;
}

/**
 * What in an answer its simulations do not bear out, as text; none for a sound answer.
 * @param {import('../../contracts').CheckedLayout} layout @param {PlayComparison} c @param {number} [rows] play-outs run again per batch (all by default)
 */
export function traceFaults(layout, c, rows = Infinity) {
  const s = stateFor(layout, c.situation), { batches, situation, strategies, cautions } = c;
  const out = [...extra(c, 'answer', ['situation', 'strategies', 'recommended', 'runnerUp', 'because', 'cautions', 'batches']),
    ...extra(situation, 'situation', ['game', 'group', 'inHand', 'fouls', 'skill', 'opponent'])];
  out.push(...countedFaults(s, situation, batches, { ...c, batches: null }, rows));
  for (const r of strategies) {
    out.push(...extra(r, r.strategy, r.on ? ['strategy', 'on', 'plan'] : ['strategy', 'on', 'why', 'rate']));
    if (!r.on) { if (r.rate && r.rate.event !== WHY[r.why]) out.push(`${r.strategy}: ${r.why} is not counted by ${r.rate.event}`); continue; }
    if (!planHolds(s, situation, batches, r.plan, r.strategy)) out.push(`${r.strategy}: the plan is not the one its play-outs give`);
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
