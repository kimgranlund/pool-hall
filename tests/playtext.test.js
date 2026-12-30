// The plays screen's words (src/view/playtext.js): plain words never hold a digit, and each sentence uses the rate it names.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cautionText, headline, notOnText, partText, planText, tipWords, whatIfText, whyText } from '../src/view/playtext.js';

/** @import { Caution, NotOn, PlayComparison, PlayPlan, Rate, StrategyKey } from '../src/contracts.d.ts' */
/** @import { Line } from '../src/view/playtext.js' */
/** @import { ShownShot } from '../src/app/plays.js' */

const KEYS = /** @type {const} */ (['run-out', 'safety', 'hook', 'next-shots']);
/** @returns {Rate} */ const r = (/** @type {Rate['event']} */ event, /** @type {number} */ hits) => ({ batch: 'final 0', event, hits, of: 100 });
/** @returns {PlayPlan} */
const plan = (/** @type {StrategyKey} */ strategy) => ({
  strategy, stroke: { place: null, phi: KEYS.indexOf(strategy), theta: 0, a: 0, b: 0.45, V: 2, ball: 4, pocket: strategy === 'safety' || strategy === 'hook' ? null : 3 }, line: [], rest: [],
  win: r('win', 11), loss: r('loss', 12), out: r('out', 13), kept: r('kept', 14), two: r('two', 15), three: r('three', 16), scratch: r('scratch', 17), hidden: r('hidden', 18), closed: r('closed', 19),
  replyFoul: r('replyFoul', 20), replyKept: r('replyKept', 21), ends: { ball: 9, rate: r('ends:9', 22) }, holds: { ...r('kept', 23), batch: 'shifted 0' }, fragile: true,
});
/** @returns {PlayComparison} */
const answer = (/** @type {StrategyKey} */ recommended, /** @type {StrategyKey | null} */ runnerUp, /** @type {PlayComparison['because']} */ because, /** @type {Caution[]} */ cautions = []) => ({
  situation: { game: 'nine', group: null, inHand: false, fouls: [0, 0], skill: 'club', opponent: null }, strategies: KEYS.map(k => ({ strategy: k, on: true, plan: plan(k) })), recommended, runnerUp, because, cautions, batches: {} });
/** @type {ShownShot} */ const shot = { paths: { cue: [], obj: null, objId: 1, V: 2 }, ghost: { x: 0, y: 0 }, place: [1, 1], launch: 2, first: 1, full: 0.5, side: 'left', next: [{ ball: 5, pocket: 2, from: [0, 0], ghost: [0, 0], way: [] }, { ball: 6, pocket: null, from: [0, 0], ghost: [0, 0], way: [] }], ends: [], reply: { ball: 4, pocket: null, cushion: true } };
const text = (/** @type {Line} */ l) => { for (const p of l) if (typeof p === 'string') assert.doesNotMatch(p, /\d/, 'words hold no number'); return l.map(p => partText(p, i => `pocket-${'abcdef'[i]}`)).join(''); };
/** @type {Caution[]} */ const CAUTIONS = [
  { kind: 'spin', spin: 'left', rate: r('kept', 1), plan: r('kept', 14) }, { kind: 'power', power: 'softer', rate: r('kept', 2), plan: r('kept', 14) }, { kind: 'scratch', rate: r('scratch', 17) },
  { kind: 'tight-position', ball: 5, rate: r('two', 15), plan: r('kept', 14) }, { kind: 'simpler', stroke: { ...plan('run-out').stroke, V: 1, b: 0 }, rate: r('kept', 13), plan: r('kept', 14) }];

test('play words: why the best play is best, with the rates it rests on', () => {
  assert.equal(text(whyText(answer('run-out', 'safety', 'wins'))), 'At club level it wins 11% of racks and loses 12% by your next visit. The safety wins 11% of racks and loses 12%.');
  assert.match(text(whyText(answer('hook', 'next-shots', 'make'))), /too close to call on racks won against potting the next ball\. They foul on the reply 20% of the time\. The pot goes only 14%/);
  assert.match(text(whyText(answer('safety', null, 'only'))), /^Nothing else .* It leaves them no shot 19% of the time\.$/);
});

test('play words: each strategy says the shot, how to hit it, what follows and what to watch', () => {
  for (const k of KEYS) {
    const says = planText(answer(k, null, 'only', CAUTIONS), plan(k), shot); assert.ok(says);
    for (const l of [says.say, says.how, says.after ?? [], ...says.watch]) text(l);
    assert.ok(says.best); assert.equal(says.watch.length, CAUTIONS.length + 1);
    assert.match(text(says.watch[0]), /works only 23%/, 'a fragile plan says so first');
    for (const { label, rate } of says.rows) assert.equal(partText({ rate }, String), `${rate.hits}%`, label);
  }
  const run = planText(answer('run-out', null, 'only'), plan('run-out'), shot); assert.ok(run);
  assert.equal(text(run.say), 'Pot the 4 off the 1 in the pocket-d pocket.');
  assert.equal(text(run.how), 'Put the cue ball where it is shown. Speed 4.5 mph · medium, with plenty of follow. Hit the first ball about half full, on its left side as you look at it.');
  assert.equal(text(run.after ?? []), 'Then the 5 in the pocket-c, then a safety off the 6. If the run breaks down, it is most often on the 9.');
  assert.match(text(planText(answer('run-out', null, 'only'), plan('hook'), shot)?.after ?? []), /Their best answer we found: kick at the 4 off a cushion\./);
  assert.deepEqual(planText(answer('run-out', null, 'only', CAUTIONS), plan('hook'), shot)?.watch.length, 1, 'the cautions are about the best play alone');
});

test('play words: cautions and strategies left out name the rate they hold', () => {
  const said = CAUTIONS.map(w => text(cautionText(w, plan('run-out'))));
  assert.equal(said[0], 'With plenty of left spin instead, you make it 1% of the time, not 14%.');
  assert.equal(said[1], 'Hit much softer, you make it 2% of the time, not 14%.');
  assert.match(said[3], /make this shot 14% of the time, but this and then the 5 only 15%/);
  assert.match(said[4], /pot the 4 in the pocket-d, softer, with a centre hit\. It works 13% of the time, against 14%/);
  for (const why of /** @type {NotOn[]} */ (['no-pot', 'seldom-finishes', 'leaves-a-shot', 'seldom-hides', 'seldom-fouls'])) for (const rate of [null, r('out', 3), { ...r('out', 0), of: 0 }]) {
    const s = text(notOnText({ strategy: 'run-out', on: false, why, rate })); assert.ok(s.endsWith('.') && !s.includes('NaN'), s); assert.equal(s.includes('3%'), rate?.hits === 3 && why !== 'no-pot');
  }
  assert.deepEqual(KEYS.map(k => headline(plan(k)).rate.event), ['out', 'closed', 'replyFoul', 'kept']);
});

test('play words: the tip', () => {
  assert.equal(tipWords({ a: 0, b: 0.05 }), 'a centre hit'); assert.equal(tipWords({ a: -0.3, b: -0.45 }), 'plenty of draw and a little left spin');
});

test('play words: a what-if says how it stands against the best play, or why there is none', () => {
  const ask = { ball: 6, pocket: null, kind: null, spin: null, power: null }, on = (/** @type {'better' | 'worse' | 'close'} */ verdict, /** @type {'wins' | 'make' | 'close'} */ because) => text(whatIfText({ ask, on: true, plan: plan('next-shots'), verdict, because, batches: {} }));
  assert.equal(on('worse', 'wins'), 'Worse than the best play, on racks won and lost.'); assert.equal(on('better', 'make'), 'Better than the best play, though close on racks won.'); assert.match(on('close', 'close'), /^Too close/);
  for (const why of /** @type {const} */ (['not-there', 'not-first', 'no-way'])) assert.match(text(whatIfText({ ask, on: false, why })), /the 6/i, why);
});
