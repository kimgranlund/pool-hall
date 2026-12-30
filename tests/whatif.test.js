// A play the player asks about (src/app/ai/whatif.js): simulated as asked, refused with a reason when there is no such
// play, and every number in the answer proved from its play-outs.
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { comparePlays } from '../src/app/ai/compare.js';
import { whatIfFaults } from '../src/app/ai/trace.js';
import { verdict, whatIf } from '../src/app/ai/whatif.js';
import { LAYOUTS, asked } from './compare-layouts.js';
import { nodePool } from '../tools/ai-node-pool.js';

/** @import { PlayPlan, Rate, WhatIf, WhatIfAsk } from '../src/contracts.d.ts' */

const pool = nodePool(2);
after(() => pool.close());
const find = (/** @type {string} */ name) => { const l = LAYOUTS.find(x => x.name === name); assert.ok(l, name); return asked(l); };
/** @returns {WhatIfAsk} */ const ask = (/** @type {number} */ ball, /** @type {Partial<WhatIfAsk>} */ more = {}) => ({ ball, pocket: null, kind: null, spin: null, power: null, ...more });
const at = find('last ball'), sound = comparePlays(at.layout, at.situation, pool);
const best = async () => { const c = await sound, r = c.strategies.find(x => x.strategy === c.recommended); assert.ok(r?.on); return r.plan; };
const run = async (/** @type {WhatIfAsk} */ a) => whatIf(at.layout, await sound, a, pool);
/** @returns {Extract<WhatIf, { on: true }>} */ const on = (/** @type {WhatIf} */ w) => { assert.ok(w.on, JSON.stringify(w)); return w; };

test('what if: the play asked for is the one simulated, with its numbers proved', async () => {
  const c = await sound, { stroke } = await best();
  const safe = on(await run(ask(9, { kind: 'safety' })));
  assert.equal(safe.plan.stroke.pocket, null); assert.equal(safe.plan.strategy, 'safety'); assert.equal(safe.verdict, 'worse', 'the last ball is there to be made');
  assert.deepEqual(whatIfFaults(at.layout, c, safe, 6), []);
  const hard = on(await run(ask(9, { spin: 'draw', power: 'harder' })));
  assert.ok(hard.plan.stroke.b < 0 && hard.plan.stroke.V > 1.2*stroke.V && hard.plan.stroke.pocket != null);
  assert.deepEqual(whatIfFaults(at.layout, c, hard, 6), []);
  assert.deepEqual(await run(ask(9, { spin: 'draw', power: 'harder' })), hard, 'the same question gets the same answer');
});

test('what if: 8-ball, another of the player’s balls first', async () => {
  const { layout, situation } = find('two solids and the 8'), c = { ...await sound, situation };   // held against another layout's plan: only which strokes are played matters here
  const w = on(await whatIf(layout, c, ask(5), pool)); assert.equal(w.plan.stroke.ball, 5); assert.ok(w.plan.stroke.pocket != null);
  assert.deepEqual(whatIfFaults(layout, c, w, 2), []);
  assert.deepEqual(await whatIf(layout, c, ask(11), pool), { ask: ask(11), on: false, why: 'not-first' }, 'a stripe is not a solids player’s to hit');
});

test('what if: no such play is said, not guessed', async () => {
  const { layout, situation } = find('easy 1, whole rack left'), c = { ...await sound, situation }, why = async (/** @type {WhatIfAsk} */ a) => { const w = await whatIf(layout, c, a, pool); return w.on ? 'on' : w.why; };
  assert.equal(await why(ask(12)), 'not-there'); assert.equal(await why(ask(0)), 'not-there', 'the cue ball is not a ball to play');
  assert.equal(await why(ask(6, { kind: 'safety' })), 'not-first', 'the 1 is lowest');
  const stuck = find('8 on the short rail'); assert.deepEqual(await whatIf(stuck.layout, { ...await sound, situation: stuck.situation }, ask(8, { kind: 'pot' }), pool), { ask: ask(8, { kind: 'pot' }), on: false, why: 'no-way' });
  assert.deepEqual(await run(ask(9)), { ask: ask(9), on: false, why: 'recommended' }, 'the recommended play is that already');
});

/** What the search puts forward for an ask, with nothing simulated: no stroke keeps the table. @param {string} name @param {WhatIfAsk} a @param {boolean} [inHand] */
async function proposed(name, a, inHand = false) {
  const { layout, situation } = find(name), c = { ...await sound, situation: { ...situation, inHand } };
  /** @type {import('../src/app/ai/evaluate.js').Task[]} */ const tasks = [];
  const w = await whatIf(layout, c, { ...a, kind: 'pot' }, { evalBatch: async (_, t) => { tasks.push(...t); return t.map(() => ({ mean: 0, kept: 0, phi: 0, values: [0], after: null })); }, trialBatch: async () => [] });
  return { tasks, why: w.on ? null : w.why };
}
test('what if: strokes are found for any ball that can be played: with ball in hand, and by a combination', async () => {
  for (const ball of [2, 5]) { const { tasks } = await proposed('two solids and the 8', ask(ball), true); assert.ok(tasks.length > 50 && tasks.every(t => t.place && t.picks.ball === ball), `the ${ball}`); }
  const { tasks, why } = await proposed('wall beside the 1', ask(7)); assert.ok(tasks.length && tasks.every(t => t.picks.ball === 7 && t.refine?.id === 1)); assert.equal(why, 'not-first');
});

test('what if: a stroke the comparison had for that ball competes', async () => {
  const c = structuredClone(await sound), r = c.strategies.find(x => x.strategy === c.recommended); assert.ok(r?.on);
  const mine = { ...r.plan.stroke, a: 0.123 }; r.plan.stroke.ball = 1;   // the recommended play is on another ball, and another strategy's is this one
  c.strategies = [r, { strategy: 'safety', on: true, plan: { ...r.plan, strategy: 'safety', stroke: mine } }];
  /** @type {number[]} */ const played = [];
  await whatIf(at.layout, c, ask(9), { evalBatch: pool.evalBatch, trialBatch: (s, jobs) => { played.push(jobs[0].stroke.a); return pool.trialBatch(s, jobs.slice(0, 2)); } });
  assert.ok(played.includes(0.123));
});

test('what if: better, worse or too close, by the rule of the comparison', () => {
  /** @returns {Rate} */ const rate = (/** @type {number} */ hits) => ({ batch: 'b', event: 'win', hits, of: 40 });
  const p = (/** @type {PlayPlan['strategy']} */ strategy, /** @type {number} */ win, /** @type {number} */ loss, /** @type {number} */ kept) => /** @type {PlayPlan} */ (/** @type {unknown} */ ({ strategy, win: rate(win), loss: rate(loss), kept: rate(kept), stroke: { phi: `${strategy} ${win} ${kept}` } }));
  const says = (/** @type {PlayPlan} */ a, /** @type {PlayPlan} */ b) => { const v = verdict(a, b); return `${v.verdict} ${v.because}`; };
  assert.equal(says(p('next-shots', 25, 2, 30), p('next-shots', 5, 5, 31)), 'better wins');
  assert.equal(says(p('next-shots', 5, 5, 30), p('safety', 25, 2, 0)), 'worse wins');
  assert.equal(says(p('next-shots', 5, 5, 30), p('safety', 5, 5, 0)), 'better make'); assert.equal(says(p('safety', 5, 5, 0), p('next-shots', 5, 5, 30)), 'worse make');
  assert.equal(says(p('next-shots', 6, 5, 30), p('next-shots', 5, 5, 31)), 'close close', 'the same kind of play and no clear difference');
});

test('what if (control): a made-up number, play or verdict is caught', async () => {
  const c = await sound, w = on(await run(ask(9, { kind: 'safety' })));
  /** @type {[RegExp, (w: Extract<WhatIf, { on: true }>) => void][]} */ const lies = [
    [/win: says/, x => { x.plan.win.hits++; }], [/plan is not the one/, x => { x.plan.stroke.V += 0.1; }], [/plays out differently/, x => { const s = x.batches['what if'].trials[0].shots[0]; s.hidden = !s.hidden; }],
    [/what if.odds/, x => { Object.assign(x, { odds: 0.62 }); }], [/another verdict/, x => { x.verdict = 'better'; }], ...[ask(9, { kind: 'pot' }), ask(9, { spin: 'left' }), ask(1)].map(a => /** @type {[RegExp, (x: typeof w) => void]} */ ([/not the play that was asked/, x => { x.ask = a; }])),
    [/ask.odds/, x => { Object.assign(x.ask, { odds: 0.62 }); }],
  ];
  for (const [said, lie] of lies) { const x = structuredClone(w); lie(x); assert.match(whatIfFaults(at.layout, c, x, 1).join('; '), said); }
  for (const [a, why, sure] of /** @type {const} */ ([[ask(9), 'recommended', true], [ask(4), 'not-there', true], [ask(9), 'no-way', false], [ask(9, { kind: 'safety' }), 'recommended', false], [ask(4), 'not-first', false]]))
    assert.equal(whatIfFaults(at.layout, c, { ask: a, on: false, why }).length, sure ? 0 : 1, `${a.ball} ${why}`);
});
