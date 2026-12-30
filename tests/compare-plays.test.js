// The play comparison (src/app/ai/compare.js): four of the fixed layouts in full, and the proof that its numbers
// are simulated. `node tools/compare-plays.js` runs all the layouts; they take minutes.
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { comparePlays, recommend } from '../src/app/ai/compare.js';
import { traceFaults } from '../src/app/ai/trace.js';
import { LAYOUTS, asked } from './compare-layouts.js';
import { nodePool } from '../tools/ai-node-pool.js';

/** @import { PlayComparison, PlayPlan, Rate } from '../src/contracts.d.ts' */

const pool = nodePool(2);
after(() => pool.close());
const find = (/** @type {string} */ name) => { const l = LAYOUTS.find(x => x.name === name); assert.ok(l, name); return l; };
/** @type {Map<string, Promise<PlayComparison>>} */ const asking = new Map();
const answer = (/** @type {string} */ name) => { const q = asked(find(name)), got = asking.get(name) ?? comparePlays(q.layout, q.situation, pool); asking.set(name, got); return got; };

for (const name of ['last ball', '1 into a hanging 9', '8 on the short rail', 'last solid on the long rail']) test(`compare plays: ${name}: the strategy written beforehand`, async () => {
  const c = await answer(name);
  assert.equal(c.recommended, find(name).expect);
  assert.deepEqual(c.strategies.map(r => r.strategy), ['run-out', 'safety', 'hook', 'next-shots'], 'every strategy is answered for');
  for (const r of c.strategies) assert.ok(r.on || r.why, r.strategy);
});

test('compare plays: every number in an answer comes from its play-outs', async () => {
  const { layout } = asked(find('8 on the short rail')), c = await answer('8 on the short rail');
  assert.ok(c.cautions.length && Object.keys(c.batches).length > 1, 'the answer has cautions and batches to trace');
  assert.deepEqual(traceFaults(layout, c, 8), []);
});

test('compare plays (control): a made-up number anywhere in an answer is caught', async () => {
  const { layout } = asked(find('8 on the short rail')), sound = await answer('8 on the short rail');
  const plan = (/** @type {PlayComparison} */ c) => { const r = c.strategies.find(x => x.on); assert.ok(r?.on); return r.plan; };
  /** @type {[string, (c: PlayComparison) => void][]} */ const lies = [
    ['a rate', c => { plan(c).win.hits++; }],
    ['a rate with its row changed to match', c => { const p = plan(c), t = c.batches[p.win.batch].trials[0]; t.winner = t.winner === 0 ? null : 0; const n = c.batches[p.win.batch].trials.filter(x => x.winner === 0).length; for (const r of c.strategies) if (r.on) r.plan.win.hits = n; }],
    ['the speed', c => { plan(c).stroke.V += 0.1; }],
    ['where a ball stops', c => { plan(c).rest[0].x += 0.01; }],
    ['a number beside the plans', c => { Object.assign(c, { winChance: 0.62 }); }],
    ['a number in a plan', c => { Object.assign(plan(c), { odds: 0.62 }); }],
    ['a number in a strategy', c => { Object.assign(c.strategies[0], { odds: 0.62 }); }],
    ['a number in a rate', c => { Object.assign(plan(c).win, { percent: 62 }); }],
    ['a caution', c => { Object.assign(c.cautions[0], { odds: 0.62 }); }],
  ];
  for (const [what, lie] of lies) { const c = structuredClone(sound); lie(c); assert.notDeepEqual(traceFaults(layout, c, 1), [], what); }
});

test('compare plays: the same question gets the same answer', async () => {
  const { layout, situation } = asked(find('8 on the short rail'));
  assert.deepEqual(await comparePlays(layout, situation, pool), await answer('8 on the short rail'));
});

test('compare plays: racks won decide when they differ clearly, else a pot made often enough, else the safety', () => {
  /** @returns {Rate} */ const r = (/** @type {number} */ hits) => ({ batch: 'b', event: 'win', hits, of: 40 });
  const p = (/** @type {PlayPlan['strategy']} */ strategy, /** @type {number} */ win, /** @type {number} */ loss, /** @type {number} */ kept) => /** @type {PlayPlan} */ (/** @type {unknown} */ ({ strategy, win: r(win), loss: r(loss), kept: r(kept), stroke: { phi: win + kept/100 } }));
  const pick = (/** @type {PlayPlan[]} */ ...ps) => { const { best, because } = recommend(ps); return `${best.strategy} ${because}`; };
  assert.equal(pick(p('next-shots', 5, 5, 30), p('hook', 20, 2, 0)), 'hook wins');
  assert.equal(pick(p('next-shots', 5, 5, 30), p('safety', 5, 5, 0)), 'next-shots make');
  assert.equal(pick(p('next-shots', 5, 5, 10), p('safety', 5, 5, 0)), 'safety make');
  assert.equal(pick(p('safety', 5, 5, 0)), 'safety only');
});
