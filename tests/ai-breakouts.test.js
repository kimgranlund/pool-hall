// Problem balls: in 8-ball a ball of my group with no lane to a pocket, or tied up against another ball, is a problem
// ball; the search tries pots played firmer into it (break-outs) and credits a shot for each of mine it frees. Each test
// carries a control.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as PP from '../src/physics/index.js';
import { newGame } from '../src/rules/index.js';
import { seeded } from '../src/rng.js';
import { potLines, problemBalls, target } from '../src/app/ai/geometry.js';
import { W8, scoreOutcome } from '../src/app/ai/evaluate.js';
import { LEVELS, breakoutTasks } from '../src/app/ai/plan.js';

const P = PP.DEFAULT_PARAMS, { R } = P, table = PP.buildTable(P, PP.POCKETS.regulation);
const balls = (/** @type {[number, number, number][]} */ spec) => spec.map(([id, x, y]) => PP.makeBall(id, x, y));

/** Ball `id` at (cx, cy) boxed in: a stripe one ball width off it toward every pocket. */
function boxed(id = 3, cx = 1.27, cy = 0.55) {
  const out = /** @type {[number, number, number][]} */ ([[id, cx, cy]]);
  table.pockets.forEach((pk, i) => { const [tx, ty] = target(pk, R), d = Math.hypot(tx - cx, ty - cy); out.push([9 + i, cx + 2.05*R*(tx - cx)/d, cy + 2.05*R*(ty - cy)/d]); });
  return out;
}
/** A state in `game` with these balls, Player 2 to shoot; in 8-ball Player 2 has solids. */
function state(/** @type {'eight' | 'nine'} */ game, /** @type {[number, number, number][]} */ spec, open = false) {
  const m = newGame(game, { params: P, rng: seeded(1) }, table).state;
  const players = /** @type {any} */ (m.players.map((p, i) => game === 'eight' && !open ? { ...p, group: i === 1 ? 'solids' : 'stripes' } : p));
  return { params: P, table, balls: balls(spec), match: { ...m, players, brk: false, inHand: /** @type {const} */ ('none'), turn: /** @type {0 | 1} */ (1) } };
}

test('ai problem balls: a ball boxed in is a problem ball, the same ball in the open is not', () => {
  const b = balls([[0, 0.3, 0.3], ...boxed(), [5, 0.5, 1.0]]);
  assert.deepEqual(problemBalls(P, table, b, [3, 5]).map(o => o.id), [3]);
  assert.deepEqual(problemBalls(P, table, balls([[0, 0.3, 0.3], [3, 1.27, 0.55], [5, 0.5, 1.0]]), [3, 5]), [], 'control: unboxed');
});

test('ai problem balls: in 8-ball a shot that frees my boxed ball is credited W8.free (control: none in 9-ball)', () => {
  const spec = /** @type {[number, number, number][]} */ ([[0, 0.25, 0.25], ...boxed(), [1, 2.3, 0.2], [2, 0.6, 1.0]]);
  const after = balls(spec.map(([id, x, y]) => /** @type {[number, number, number]} */ (id === 3 ? [3, 2.0, 1.0] : [id, x, y])));
  const gain = (/** @type {'eight' | 'nine'} */ game, open = false) => {
    const s = state(game, spec, open), keep = W8.free;
    const on = scoreOutcome(s, s.match, after); W8.free = 0; const off = scoreOutcome(s, s.match, after); W8.free = keep;
    return on - off;
  };
  assert.equal(gain('eight'), W8.free);
  assert.equal(gain('nine'), 0, 'control: in 9-ball every ball is both players\', so nothing is credited');
  assert.equal(gain('eight', true), 0, 'control: an open 8-ball table, no groups yet');
});

test('ai problem balls: break-out strokes are tried on a pot whose cue ball heads into my boxed ball, not without one', () => {
  // the 1 to the bottom-right corner from the left: the cue ball goes on toward the boxed 3
  const spec = /** @type {[number, number, number][]} */ ([[0, 0.45, 0.5], [1, 0.8, 0.5], ...boxed(3, 1.45, 0.62)]);
  const run = (/** @type {'eight' | 'nine'} */ game, /** @type {[number, number, number][]} */ sp) => {
    const s = state(game, sp), cue = /** @type {any} */ (s.balls[0]), one = /** @type {any} */ (s.balls.find(b => b.id === 1));
    const lines = potLines(P, table, s.balls, cue.x, cue.y, one).sort((a, b) => b.p - a.p);
    return breakoutTasks(s, LEVELS.pro, null, s.balls, lines);
  };
  const t = run('eight', spec);
  assert.ok(t.length > 0 && t.every(x => x.picks.ball === 1 && x.V > 1.5), `${t.length} strokes`);
  assert.equal(run('eight', spec.map(([id, x, y]) => /** @type {[number, number, number]} */ (id === 3 ? [3, 2.2, 1.1] : [id, x, y]))).length, 0, 'control: the 3 in the open');
  assert.equal(run('nine', spec).length, 0, 'control: 9-ball');
  // the same boxed 3 behind the cue ball: no pot line sends the cue ball back to it
  assert.equal(run('eight', spec.map(([id, x, y]) => /** @type {[number, number, number]} */ (id === 0 || id === 1 ? [id, x + 0.3, y] : [id, x - 1.15, y]))).length, 0, 'control: the boxed 3 behind');
});
