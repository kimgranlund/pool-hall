// The computer player in one-pocket: the table value counts the other player's banks and moves, a move is weighed
// against the safeties on value, and the break is the one-pocket break. Each check names what it would catch.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as PP from '../src/physics/index.js';
import { newGame } from '../src/rules/index.js';
import { seeded } from '../src/rng.js';
import { leave, moveLeave } from '../src/app/ai/geometry.js';
import { W8, field, scoreOutcome, turnValue } from '../src/app/ai/evaluate.js';
import { LEVELS, choose, kindOf, onePocketBreak, plan } from '../src/app/ai/plan.js';

/** @import { AiState } from '../src/app/ai/evaluate.js' */

const P = PP.DEFAULT_PARAMS, { R, W } = P, table = PP.buildTable(P, PP.POCKETS.regulation);
/** Foot pockets: 1 bottom-right is Player 2's (the shooter), 3 top-right is Player 1's. */
const MINE = 1, THEIRS = 3;
/** A one-pocket table after the break with these balls, Player 2 to shoot.
 * @param {[number, number, number][]} spec @param {Partial<AiState['match']>} over @returns {AiState} */
function state(spec, over = {}) {
  const m = newGame('onepocket', { params: P, rng: seeded(1) }, table).state;
  const [one, two] = m.players;
  return { params: P, table, balls: spec.map(([id, x, y]) => PP.makeBall(id, x, y)), match: { ...m, brk: false, inHand: 'none', choice: null, turn: 1, players: [{ ...one, pocket: THEIRS }, { ...two, pocket: MINE }], ...over } };
}
const pk = table.pockets[THEIRS];

test('ai one-pocket moveLeave: a ball by the pocket with a straight move on it counts; far or cut away counts less', () => {
  const o = [pk.mx - 0.3/Math.SQRT2, pk.my - 0.3/Math.SQRT2], u = [Math.SQRT1_2, Math.SQRT1_2];
  const at = (/** @type {number} */ back) => [PP.makeBall(0, o[0] - u[0]*back, o[1] - u[1]*back), PP.makeBall(1, o[0], o[1])];
  const close = moveLeave(P, table, at(0.3), THEIRS, false), far = moveLeave(P, table, at(1.4), THEIRS, false);
  const behind = moveLeave(P, table, [PP.makeBall(0, o[0] + 0.15, o[1] - 0.2), PP.makeBall(1, o[0], o[1])], THEIRS, false);
  assert.ok(close > 0.4, `close ${close.toFixed(3)}`);
  assert.ok(far < 0.5*close && behind < 0.5*close, `far ${far.toFixed(3)}, cut away ${behind.toFixed(3)}`);
  assert.ok(moveLeave(P, table, at(1.4), THEIRS, true) > close, 'ball in hand: the best push on the table');
});

test('ai one-pocket value: a table that leaves the other player only a bank into their pocket costs the bank', () => {
  // the 1 on the bottom rail, the cue ball just above it: no straight shot into the top-right corner, a bank off the bottom rail
  const s = state([[0, 2.0, 0.35], [1, 2.1, 0.15]]);
  /** @type {AiState['match']} */ const passed = { ...s.match, turn: 0 };
  assert.equal(leave(P, table, s.balls, [1], { pockets: [THEIRS] }), 0, 'no straight shot');
  const bank = leave(P, table, s.balls, [1], { pockets: [THEIRS], banks: true });
  assert.ok(bank > 0.3, `bank ${bank.toFixed(3)}`);
  const noShot = field(s, passed, s.balls, LEVELS.pro.field) - W8.move*moveLeave(P, table, s.balls, THEIRS, false) - turnValue(0);
  const v = scoreOutcome(s, passed, s.balls, LEVELS.pro.field);
  // control: before banks counted in one-pocket's leave, v was exactly noShot
  assert.ok(noShot - v > 0.5*W8.turn*bank, `scored ${v.toFixed(1)}, ${(noShot - v).toFixed(1)} below a table with no shot`);
});

test('ai one-pocket value: the cue ball sent up the table after a safety is worth more than one left by a ball at their pocket', () => {
  const ball = [pk.mx - 0.35/Math.SQRT2, pk.my - 0.35/Math.SQRT2];
  const at = (/** @type {number} */ x, /** @type {number} */ y) => state([[0, x, y], [1, ball[0], ball[1]], [2, 1.3, 0.2]]);
  const down = at(ball[0] - 0.45, ball[1] - 0.45), up = at(0.15, 0.25);
  const v = (/** @type {ReturnType<typeof state>} */ s) => scoreOutcome(s, { ...s.match, turn: 0 }, s.balls, LEVELS.pro.field);
  const gap = v(up) - v(down), move = W8.move;
  W8.move = 0; const without = v(up) - v(down); W8.move = move;
  assert.ok(gap > 10, `up the table ${v(up).toFixed(1)}, down by the ball ${v(down).toFixed(1)}`);
  // control: the move term adds to it, beyond the straight pot the cue ball leaves from down there (the pot is most of
  // the gap: by a pocket, a move and a pot are nearly the same stroke)
  assert.ok(gap - without > 0.2*W8.move, `gap ${gap.toFixed(1)}, ${without.toFixed(1)} with no move term`);
});

test('ai one-pocket choice: a move is weighed against the safeties on value, not held to a pot\'s make rate', () => {
  const tag = /** @type {const} */ ({ shot: 'move' }), base = { place: null, phi: 0, theta: 0, a: 0, b: 0, V: 1.5, picks: { ball: 1, pocket: MINE }, refine: { id: 1, dir: /** @type {[number, number]} */ ([1, 0]) }, noise: [] };
  assert.equal(kindOf({ ...base, tag }), 'safety');
  assert.equal(kindOf({ ...base, tag: { shot: 'direct' } }), 'pot');
  const move = { ...base, value: 50, kept: 0, kind: kindOf({ ...base, tag }), tag }, safe = { ...base, refine: undefined, value: 35, kept: 0, kind: 'safety', tag: /** @type {const} */ ({ shot: 'safety' }) };
  assert.equal(choose([move, safe]).tag.shot, 'move', 'the better move is played');
  // control: as a pot (the old kind) the same move lost to a safety 15 worse
  assert.equal(choose([{ ...move, kind: 'pot' }, safe]).tag.shot, 'safety');
});

test('ai one-pocket choice: the search plays a move worth more than every safety (plan uses kindOf)', async () => {
  const s = state([[0, 1.0, 0.6], [1, 1.7, 0.45], [2, 1.3, 1.0], [3, 0.6, 0.3]]);
  // a stand-in for the physics: every move scores 50 and keeps nothing, every safety 35, anything else 0
  const score = (/** @type {any} */ t) => t.tag?.shot === 'move' ? 50 : t.refine == null && t.tag?.shot !== 'break' ? 35 : 0;
  /** @type {import('../src/app/ai/plan.js').EvalBatch} */
  const evalBatch = async (_, tasks) => tasks.map(t => ({ phi: t.phi, values: [score(t)], mean: score(t), kept: 0, after: null }));
  const p = await plan(s, 'strong', evalBatch, seeded(4));
  assert.equal(p.tag.shot, 'move', `played ${p.tag.shot}`);
  assert.equal(p.kind, 'safety');
});

test('ai one-pocket break: from the kitchen near the side cushion on the breaker\'s side, into the second ball on that side', () => {
  const g = newGame('onepocket', { params: P, rng: seeded(3) }, table), m = g.state;
  for (const mine of [1, 3]) {
    const [one, two] = m.players, theirs = 4 - mine;
    /** @type {AiState} */ const s = { params: P, table, balls: g.balls, match: { ...m, choice: null,
      players: [{ ...one, pocket: m.turn === 0 ? mine : theirs }, { ...two, pocket: m.turn === 1 ? mine : theirs }] } };
    const tasks = onePocketBreak(s, LEVELS.pro), side = table.pockets[mine].y < W/2 ? -1 : 1;
    const objs = s.balls.filter(b => b.on && b.id !== 0).sort((a, b) => a.x - b.x), head = objs[0];
    assert.ok(tasks.length >= 9, `${tasks.length} strokes`);
    for (const t of tasks) {
      assert.ok(t.place && t.place[0] < P.L/4 && side*(t.place[1] - W/2) > W/2 - 0.35, `placed at ${t.place}`);
      assert.equal(t.picks.ball, null, 'played for whatever drops');
      // the aim passes the head ball on the breaker's side: it heads for the second row, not the apex
      const hy = t.place[1] + Math.tan(t.phi)*(head.x - t.place[0]);
      assert.ok(side*(hy - head.y) > -R, `aim line at the head ball's x: ${hy.toFixed(3)} against ${head.y.toFixed(3)}`);
    }
  }
});

test('ai one-pocket value: a ball sent into the other player\'s pocket earns no credit for the ball on a kept turn', () => {
  const s = state([[0, 1.0, 0.6], [1, 2.2, 0.3], [2, 2.2, 1.0]]);
  const rest = s.balls.map(b => b.id === 1 ? { ...b, on: false, pocket: MINE } : b.id === 2 ? { ...b, on: false, pocket: THEIRS } : b);
  const [one, two] = s.match.players;
  /** @type {AiState['match']} */ const after = { ...s.match, players: [{ ...one, score: one.score + 1 }, { ...two, score: two.score + 1 }], turn: 1 };
  const ball = W8.ball;
  const v = scoreOutcome(s, after, rest, LEVELS.pro.field);
  W8.ball = 0; const none = scoreOutcome(s, after, rest, LEVELS.pro.field); W8.ball = ball;
  assert.equal(v - none, W8.ball, 'one ball counted: the one in my pocket');
});
