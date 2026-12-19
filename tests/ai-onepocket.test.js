// The computer player in one-pocket: the table value counts the other player's banks and moves, a move is weighed
// against the safeties on value, and the break is the one-pocket break. Each check names what it would catch.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as PP from '../src/physics/index.js';
import { newGame } from '../src/rules/index.js';
import { seeded } from '../src/rng.js';
import { leave, moveLeave } from '../src/app/ai/geometry.js';
import { W8, field, scoreOutcome, turnValue } from '../src/app/ai/evaluate.js';
import { LEVELS, choose, kindOf, onePocketBreak } from '../src/app/ai/plan.js';

const P = PP.DEFAULT_PARAMS, { R, W } = P, table = PP.buildTable(P, PP.POCKETS.regulation);
/** Foot pockets: 1 bottom-right is Player 2's (the shooter), 3 top-right is Player 1's. */
const MINE = 1, THEIRS = 3;
/** A one-pocket table after the break with these balls, Player 2 to shoot. @param {[number, number, number][]} spec */
function state(spec, over = {}) {
  const m = newGame('onepocket', { params: P, rng: seeded(1) }, table).state;
  const players = m.players.map((p, i) => ({ ...p, pocket: i === 1 ? MINE : THEIRS }));
  return { params: P, table, balls: spec.map(([id, x, y]) => PP.makeBall(id, x, y)), match: { ...m, brk: false, inHand: 'none', choice: null, turn: 1, players, ...over } };
}
const pk = table.pockets[THEIRS];

test('ai one-pocket moveLeave: a ball by the pocket with a straight push on it counts; far or cut away counts less', () => {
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
  const s = state([[0, 2.0, 0.35], [1, 2.1, 0.15]]), passed = { ...s.match, turn: 0 };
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
  assert.ok(v(up) > v(down) + 10, `up the table ${v(up).toFixed(1)}, down by the ball ${v(down).toFixed(1)}`);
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

test('ai one-pocket break: from the kitchen near the rail on the breaker\'s side, into the second ball on that side', () => {
  const g = newGame('onepocket', { params: P, rng: seeded(3) }, table), m = g.state;
  for (const mine of [1, 3]) {
    const players = m.players.map((p, i) => ({ ...p, pocket: i === m.turn ? mine : 4 - mine }));
    const s = { params: P, table, balls: g.balls, match: { ...m, choice: null, players } };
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
