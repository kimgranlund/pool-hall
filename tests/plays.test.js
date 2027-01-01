// The plays screen's session (src/app/plays.js): what it asks, stopping, and that the shot it draws is the plan's own.
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { aimQuery } from '../src/physics/index.js';
import { createPlays, gamesOf, inLots, shownShot } from '../src/app/plays.js';
import { stateFor } from '../src/app/ai/situation.js';
import { comparePlays, planOf } from '../src/app/ai/compare.js';
import { quickShot } from '../src/app/ai/playahead.js';
import { LAYOUTS, asked } from './compare-layouts.js';
import { nodePool } from '../tools/ai-node-pool.js';

/** @import { CheckedLayout } from '../src/contracts.d.ts' */

const pool = nodePool(2);
after(() => pool.close());
const find = (/** @type {string} */ name) => { const l = LAYOUTS.find(x => x.name === name); assert.ok(l, name); return asked(l); };
/** @returns {CheckedLayout} */ const balls = (/** @type {number[]} */ ...ids) => ({ checked: true, size: '9ft', balls: ids.map((id, i) => ({ id, x: 0.3 + 0.2*i, y: 0.6 })) });
const session = () => createPlays({ runner: pool, size: () => 2 });
const model = (/** @type {ReturnType<typeof session>} */ p) => { const m = p.model(); assert.ok(m); return m; };

test('plays: only what the layout leaves open is asked', () => {
  assert.deepEqual(gamesOf(balls(0, 8, 9)), ['eight', 'nine']);
  assert.deepEqual(gamesOf(balls(0, 8, 9, 12)), ['eight'], 'a ball over 9 rules out 9-ball');
  assert.deepEqual(gamesOf(balls(0, 3, 9)), ['nine'], 'no 8, so not 8-ball');
  assert.deepEqual(gamesOf(balls(0, 3, 12)), [], 'neither last ball is on');
  const p = session();
  p.open(balls(0, 8, 9)); assert.deepEqual([model(p).answers.game, model(p).needs], ['nine', []], 'the 9 is on and no ball is over it');
  p.answer({ game: 'eight', skill: 'club' }); assert.deepEqual(model(p).needs, ['group']);
  p.answer({ group: 'open' }); assert.deepEqual(model(p).needs, []);
  p.open(balls(3, 9)); const m = model(p);
  assert.deepEqual([m.needs, m.answers.game, m.cueMissing, m.answers.inHand], [[], 'nine', true, true], 'answers stay, and no cue ball means ball in hand');
});

test('plays: nothing is compared until everything needed is said', async () => {
  const p = session(); p.open(balls(0, 8, 12));
  assert.equal(await p.compare(), false); assert.equal(model(p).phase, 'asking');
});

test('plays: work in small lots gives the comparison the whole batches give, and the first shot drawn is the plan’s', async () => {
  const { layout, situation: q } = find('last ball'), /** @type {string[]} */ told = [], p = createPlays({ runner: pool, size: () => 2, step: k => told.push(k), answered: () => told.push('answered'), stopped: () => told.push('stopped') });
  p.open(layout); p.answer({ game: q.game, skill: q.skill }); assert.equal(await p.compare(), true);
  const m = model(p), r = m.ready; assert.ok(r && m.played > 100); assert.ok(r.strokes > 10); assert.deepEqual(told, ['shots', 'playouts', 'best', 'answered']);
  assert.deepEqual(r.comparison, await comparePlays(layout, q, pool));
  for (const s of r.comparison.strategies) {
    /** @type {import('../src/app/plays.js').ShownShot | undefined} */ const shot = r.shots[s.strategy]; assert.equal(!!shot, s.on); if (!s.on || !shot) continue;
    const to = s.plan.line[0].to, end = shot.paths.cue.at(-1); assert.ok(to && end);
    assert.ok(Math.hypot(end[0] - to[0], end[1] - to[1]) < 1e-3, `${s.strategy}: the drawn cue ball stops where the plan says`);
    assert.equal(shot.first, 9); assert.ok(shot.full > 0 && shot.full <= 1);
  }
  // the same question again is answered without simulating
  p.ask(); assert.equal(await p.compare(), true); assert.equal(model(p).ready?.comparison, r.comparison); assert.deepEqual(told.slice(4), ['answered']);
});

test('plays: the shots drawn after the first are the plan’s own line', () => {
  for (const [name, strategy] of /** @type {const} */ ([['three open balls', 'run-out'], ['1 on the rail, wall in front', 'hook']])) {
    const { layout, situation: q } = find(name), s = stateFor(layout, q), stroke = quickShot(s, q.skill);
    const L = { all: { b: { stroke, visits: /** @type {const} */ (3), shifted: false, trials: [] } }, rate: (/** @type {string} */ batch, /** @type {any} */ event) => ({ batch, event, hits: 0, of: 0 }) };
    const plan = planOf(s, q, L, strategy, 'b', 'b'), shot = shownShot(s, plan), theirs = plan.line.find(l => l.seat === 1), mine = plan.line.filter(l => l.seat === 0).slice(1, 4);
    assert.deepEqual(shot.next.map(n => [n.ball, n.pocket, ...n.from]), mine.map(l => [l.stroke.ball, l.stroke.pocket, ...l.from]), name);
    assert.equal(shot.reply?.ball, theirs?.stroke.ball, name);
    if (strategy === 'run-out') assert.ok(mine.length, 'there is a second shot to draw');
    else { assert.ok(shot.reply); assert.ok(shot.ends.some(b => b.id === 0), 'where the cue ball ends is marked'); }
  }
});

test('plays: stopping ends the work at the lots under way, and a new comparison is not touched by the old one', async () => {
  let ran = 0; const slow = { evalBatch: pool.evalBatch, trialBatch: (/** @type {Parameters<typeof pool.trialBatch>} */ ...a) => { ran += a[1].length; return pool.trialBatch(...a); } };
  const p = createPlays({ runner: slow, size: () => 2, changed: () => { if (ran > 20 && !stopped) { stopped = true; p.ask(); } } }); let stopped = false;
  const { layout, situation: q } = find('last ball');
  p.open(layout); p.answer({ game: q.game, skill: q.skill });
  assert.equal(await p.compare(), false); assert.equal(model(p).phase, 'asking'); assert.equal(model(p).ready, null);
  const at = ran; await new Promise(r => setTimeout(r, 300)); assert.equal(ran, at, 'nothing more was sent');
  assert.equal(await p.compare(), true); assert.equal(model(p).phase, 'ready');
});

test('plays: a comparison that throws says so, and the player can go back', async () => {
  const p = createPlays({ runner: { evalBatch: () => Promise.reject(new Error('planted')), trialBatch: pool.trialBatch }, size: () => 1 });
  p.open(find('last ball').layout); p.answer({ skill: 'club' });
  const warn = console.warn; console.warn = () => {};
  try { assert.equal(await p.compare(), false); } finally { console.warn = warn; }
  assert.equal(model(p).phase, 'failed'); p.ask(); assert.equal(model(p).phase, 'asking');
});

test('plays: lots keep their order and count every stroke', async () => {
  let n = 0; const lots = inLots({ evalBatch: async (_, t) => /** @type {any} */ (t), trialBatch: async (_, j) => { await new Promise(r => setTimeout(r, 5*Math.random())); return /** @type {any} */ (j); } }, 2, k => { n += k; });
  const jobs = /** @type {any} */ (Array.from({ length: 50 }, (_, i) => i));
  assert.deepEqual(await lots.runner.trialBatch(/** @type {any} */ (null), jobs), jobs); assert.equal(n, 50);
});

test('plays: how full the first ball is hit, and on which side, as the player sees it', () => {
  const /** @type {CheckedLayout} */ layout = { checked: true, size: '9ft', balls: [{ id: 0, x: 0.6, y: 0.6 }, { id: 9, x: 1.4, y: 0.6 }] }, { situation } = find('last ball'), s = stateFor(layout, situation);
  const shot = (/** @type {number} */ phi) => { const stroke = { place: null, phi, theta: 0, a: 0, b: 0, V: 1, ball: 9, pocket: 2 }; return shownShot(s, /** @type {any} */ ({ stroke, rest: [], line: [{ seat: 0, stroke }] })); };
  assert.ok(shot(0).full > 0.999);
  const half = Math.asin(s.params.R/0.8), left = shot(half), right = shot(-half);   // the line passes one radius to the ball's side
  assert.ok(Math.abs(left.full - 0.5) < 1e-6 && Math.abs(right.full - 0.5) < 1e-6);
  assert.deepEqual([left.side, right.side], ['left', 'right'], 'aimed to its left as seen from the cue ball, up the table');
  assert.equal(shot(Math.PI).first, null, 'a cushion first');
});

test('plays: the ball named is the one really hit first, when spin bends the cue ball past the one the aim line meets', () => {
  const { layout, situation } = find('two fouls and a 1-9'), s = stateFor(layout, situation); let bent = 0;
  for (let phi = -1.7; phi < -1.2; phi += 0.002) {
    const stroke = { place: null, phi, theta: 0, a: -0.3, b: 0.1, V: 2.4, ball: 1, pocket: 0 }, aim = aimQuery(s.params, s.balls, phi).hit;
    const shot = shownShot(s, /** @type {any} */ ({ stroke, rest: [], line: [] })); if (aim == null || aim === shot.paths.objId || shot.paths.objId == null) continue;
    bent++; assert.equal(shot.first, shot.paths.objId);
  }
  assert.ok(bent, 'some aim meets one ball and hits another');
});

test('plays: a what-if is kept with the answer it follows, once, and is shown and played like a strategy; stopping it leaves nothing', async () => {
  const { layout, situation: q } = find('last ball'), p = session(), ask = /** @type {const} */ ({ ball: 9, pocket: null, kind: 'safety', spin: null, power: null }), on = () => new AbortController().signal;
  p.open(layout); assert.equal(await p.whatIf(ask, on()), null, 'there is no answer to follow yet'); assert.equal(p.known(String), null);
  p.answer({ game: q.game, skill: q.skill }); await p.compare();
  const halt = new AbortController(), going = p.whatIf(ask, halt.signal); halt.abort(); await assert.rejects(going); assert.equal(model(p).ready?.tried.length, 0);
  assert.equal(await p.whatIf(ask, on()), 'what-if-1'); assert.equal(await p.whatIf({ ...ask }, on()), 'what-if-1', 'the same question is not run again');
  assert.equal(await p.whatIf({ ...ask, ball: 4 }, on()), 'what-if-2');
  p.show('what-if-1'); assert.equal(model(p).now?.plan.stroke.pocket, null); assert.equal(p.chosen()?.plan, model(p).now?.plan); assert.ok(model(p).now?.shot.launch);
  p.show('what-if-2'); assert.equal(model(p).now, null, 'the 4 is not on the table'); assert.equal(p.chosen(), null);
  assert.deepEqual(p.known(String)?.tried.map(t => [t.key, t.result.on]), [['what-if-1', true], ['what-if-2', false]]);
  const late = p.whatIf({ ...ask, spin: 'draw' }, on()); p.open(layout); p.answer({ skill: 'pro' }); await Promise.all([p.compare(), late]); assert.ok(!model(p).ready?.tried.length, 'an answer to the old question is not kept with the new one');
});
