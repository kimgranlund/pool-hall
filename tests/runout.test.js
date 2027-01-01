// The run-out planner (src/app/ai/runout.js): a plan is what the physics and the rules do, shot after shot, and not a sketch.
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { runChance } from '../src/app/ai/runchance.js';
import { planRunOut } from '../src/app/ai/runout.js';
import { stateFor } from '../src/app/ai/situation.js';
import { leaveOpts, playOut } from '../src/app/ai/evaluate.js';
import { nodePool } from '../tools/ai-node-pool.js';

/** @import { PlaySituation } from '../src/contracts.js' */
const pool = nodePool(2);
after(() => pool.close());

const NINE = /** @type {PlaySituation} */ ({ game: 'nine', group: null, inHand: false, fouls: [0, 0], skill: 'strong', opponent: null });
/** An open table with three balls left. */
const OPEN = [{ id: 0, x: 0.7, y: 0.6 }, { id: 3, x: 1.9, y: 0.3 }, { id: 7, x: 0.9, y: 1.0 }, { id: 9, x: 2.1, y: 0.9 }];
const table = (/** @type {typeof OPEN} */ balls, q = NINE) => stateFor({ checked: true, size: '9ft', balls }, q);

test('run-out: the whole rack is planned in order, each shot from where the one before leaves the cue ball, and played again it runs out', async () => {
  const s = table(OPEN);
  /** @type {number[]} */ const told = [];
  const plan = await planRunOut(s, 'strong', pool.evalBatch, { step: x => { told.push(x.length); } });
  assert.deepEqual([plan.done, plan.stops, plan.shots.map(x => x.stroke.ball), told], [true, null, [3, 7, 9], [1, 2, 3]]);
  let now = s;
  for (const [i, shot] of plan.shots.entries()) {
    const cue = now.balls.find(b => b.id === 0); assert.deepEqual([cue?.x, cue?.y], shot.from);
    const out = playOut(now, now.balls, shot.stroke, shot.stroke), ball = out.balls.find(b => b.id === shot.stroke.ball), end = out.balls.find(b => b.id === 0);
    assert.ok(ball && !ball.on && ball.pocket === shot.stroke.pocket, `shot ${i + 1} goes where the plan says`); assert.deepEqual([end?.x, end?.y], shot.to);
    assert.ok(Math.hypot(shot.cue[shot.cue.length - 1][0] - shot.to[0], shot.cue[shot.cue.length - 1][1] - shot.to[1]) < 1e-3, 'the path drawn ends where the cue ball does');
    assert.ok(shot.made.of === 40 && shot.made.hits > 0 && shot.made.hits <= 40, `tries are counted: ${shot.made.hits}`);
    now = { ...now, balls: out.balls, match: out.st };
  }
  assert.equal(now.match.winner, 0);
});

test('run-out: a ball the player wants in a pocket goes there, and with no pot the plan says which ball stops it', async () => {
  const s = table(OPEN), plan = await planRunOut(s, 'pro', pool.evalBatch, { wish: { pockets: { 3: 3 } } });
  assert.equal(plan.shots[0].stroke.pocket, 3);
  // the 1 in a ring of balls: nothing reaches it
  const ring = [2, 3, 4, 5, 6, 7, 8, 9].map((id, k) => ({ id, x: 1.27 + 0.078*Math.cos(k*Math.PI/4), y: 0.635 + 0.078*Math.sin(k*Math.PI/4) }));
  assert.deepEqual(await planRunOut(table([{ id: 0, x: 0.4, y: 0.4 }, { id: 1, x: 1.27, y: 0.635 }, ...ring]), 'pro', pool.evalBatch), { shots: [], done: false, stops: 1 });
});

test('run-out: the chance to finish is higher from a better place and for a better player, and certain with nothing left', () => {
  const s = table(OPEN), opt = leaveOpts(s.match, 1), chance = (/** @type {typeof s.balls} */ balls, k = 1) => runChance(s.params, s.table, balls, opt, k);
  const at = (/** @type {number} */ x, /** @type {number} */ y) => s.balls.map(b => b.id === 0 ? { ...b, x, y } : b);
  assert.ok(chance(at(1.7, 0.45)) > chance(at(0.1, 1.2))); assert.ok(chance(s.balls, 0.5) > chance(s.balls, 1));
  assert.equal(chance(s.balls.filter(b => b.id === 0)), 1); assert.equal(chance(s.balls.map(b => b.id === 0 ? { ...b, on: false } : b)), 0);
});
