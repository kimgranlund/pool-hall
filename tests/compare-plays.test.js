// The play comparison (src/app/ai/compare.js): four of the fixed layouts in full (two slower ones in
// compare-plays-pots.test.js), and the proof that its numbers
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

for (const name of ['8 on the short rail', 'last ball']) test(`compare plays: ${name}: every number in the answer comes from its play-outs`, async () => {
  const c = await answer(name);
  assert.equal(pool.size(), 2, 'the workers played them');
  assert.ok(c.cautions.length && Object.keys(c.batches).length > 1, 'the answer has cautions and batches to trace');
  assert.deepEqual(traceFaults(asked(find(name)).layout, c, 8), []);
});

test('compare plays (control): a made-up number anywhere in an answer is caught', async () => {
  const { layout } = asked(find('last ball')), sound = await answer('last ball');
  const plan = (/** @type {PlayComparison} */ c) => { const r = c.strategies.find(x => x.on); assert.ok(r?.on); return r.plan; };
  const fake = { batch: 'x', event: 'win', hits: 62, of: 100 };
  /** @type {[RegExp, (c: PlayComparison) => void][]} */ const lies = [
    [/win: says/, c => { plan(c).win.hits++; }],
    [/row 0: plays out differently/, c => { const t = c.batches[plan(c).win.batch].trials[0]; t.shots[0].hidden = !t.shots[0].hidden; }],
    [/plan is not the one/, c => { plan(c).stroke.V += 0.1; }],
    [/plan is not the one/, c => { plan(c).rest[0].x += 0.01; }],
    [/plan is not the one/, c => { Object.assign(plan(c), { odds: 0.62 }); }],
    [/plan is not the one/, c => { const p = plan(c); p.holds = { ...p.kept }; }],
    [/answer.winChance/, c => { Object.assign(c, { winChance: 0.62 }); }],
    [/x win: says 62\/100, counted nothing/, c => { Object.assign(c, { winChance: fake }); }],
    [/situation.odds/, c => { Object.assign(c.situation, { odds: 0.62 }); }],
    [/final 0.odds/, c => { Object.assign(c.batches['final 0'], { odds: 0.62 }); }],
    [/final 0.stroke.odds/, c => { Object.assign(c.batches['final 0'].stroke, { odds: 0.62 }); }],
    [/madeUp: no rate counts it/, c => { c.batches.madeUp = { ...c.batches['final 0'], trials: [] }; }],
    [/run-out.odds/, c => { Object.assign(c.strategies[0], { odds: 0.62 }); }],
    [/win.percent/, c => { Object.assign(plan(c).win, { percent: 62 }); }],
    [/recommend something else/, c => { c.recommended = 'safety'; }],
    [/\.odds: not part/, c => { Object.assign(c.cautions[0], { odds: 0.62 }); }],
    [/not the stroke that was tried|not the scratches/, c => { for (const w of c.cautions) w.rate = { ...plan(c).win }; }],
    [/not held against/, c => { for (const w of c.cautions) if ('plan' in w) w.plan = { ...plan(c).win }; }],
  ];
  for (const [said, lie] of lies) { const c = structuredClone(sound); lie(c); assert.match(traceFaults(layout, c, 1).join('; '), said); }
});

test('compare plays: the same question gets the same answer', async () => {
  const { layout, situation } = asked(find('8 on the short rail'));
  assert.deepEqual(await comparePlays(layout, situation, pool), await answer('8 on the short rail'));
});

test('compare plays: racks won decide when they differ clearly, else a pot made often enough, else the safety', () => {
  /** @returns {Rate} */ const r = (/** @type {number} */ hits) => ({ batch: 'b', event: 'win', hits, of: 40 });
  const p = (/** @type {PlayPlan['strategy']} */ strategy, /** @type {number} */ win, /** @type {number} */ loss, /** @type {number} */ kept) => /** @type {PlayPlan} */ (/** @type {unknown} */ ({ strategy, win: r(win), loss: r(loss), kept: r(kept), stroke: { phi: `${strategy} ${win} ${kept}` } }));
  const pick = (/** @type {PlayPlan[]} */ ...ps) => { const { best, because } = recommend(ps); return `${best.strategy} ${because}`; };
  assert.equal(pick(p('next-shots', 5, 5, 30), p('hook', 20, 2, 0)), 'hook wins');
  assert.equal(pick(p('next-shots', 5, 5, 30), p('safety', 5, 5, 0)), 'next-shots make');
  assert.equal(pick(p('next-shots', 5, 5, 10), p('safety', 5, 5, 0)), 'safety make');
  assert.equal(pick(p('run-out', 5, 5, 10), p('safety', 5, 5, 0)), 'safety make', 'a run-out seldom started is no better');
  assert.equal(pick(p('safety', 5, 5, 0), p('hook', 5, 5, 0)), 'hook make');
  assert.equal(pick(p('safety', 5, 5, 0)), 'safety only');
});
