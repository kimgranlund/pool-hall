// Problem balls: in 8-ball a player's balls with no lane to a pocket count against them, so the computer breaks its own
// out and leaves the other player's tied up. Each test carries a control.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as PP from '../src/physics/index.js';
import { GAMES, newGame } from '../src/rules/index.js';
import { seeded } from '../src/rng.js';
import { problems, target } from '../src/app/ai/geometry.js';
import { scoreOutcome } from '../src/app/ai/evaluate.js';

const P = PP.DEFAULT_PARAMS, { R } = P, table = PP.buildTable(P, PP.POCKETS.regulation);
const balls = (/** @type {[number, number, number][]} */ spec) => spec.map(([id, x, y]) => PP.makeBall(id, x, y));

/** Ball 3 boxed in: a ball one width off it toward every pocket. */
function boxed() {
  const c = [1.27, 0.55], out = /** @type {[number, number, number][]} */ ([[3, c[0], c[1]]]);
  table.pockets.forEach((pk, i) => { const [tx, ty] = target(pk, R), d = Math.hypot(tx - c[0], ty - c[1]); out.push([10 + i, c[0] + 2.05*R*(tx - c[0])/d, c[1] + 2.05*R*(ty - c[1])/d]); });
  return out;
}

test('ai problem balls: a ball with no lane to any pocket counts one, a free ball none', () => {
  const b = balls([[0, 0.3, 0.3], ...boxed(), [5, 0.5, 1.0]]);
  assert.equal(problems(P, table, b, [3]), 1);
  assert.equal(problems(P, table, b, [5]), 0, 'control: a ball in the open');
  assert.equal(problems(P, table, balls([[0, 0.3, 0.3], [3, 1.27, 0.55], [5, 0.5, 1.0]]), [3]), 0, 'control: the same ball unboxed');
});

test('ai problem balls: in 8-ball a problem ball in my group lowers my table, one in theirs raises it (control: 9-ball ignores it)', () => {
  const m = newGame('eight', { params: P, rng: seeded(1) }, table).state;
  const players = /** @type {any} */ (m.players.map((p, i) => ({ ...p, group: i === 1 ? 'solids' : 'stripes' })));
  // my solid 3 boxed in by stripes and the 8; a stripe 9 free; the cue far from everything
  const box = boxed().map(([id, x, y]) => /** @type {[number, number, number]} */ ([id === 3 ? 3 : id === 10 ? 8 : id, x, y]));
  const spec = /** @type {[number, number, number][]} */ ([[0, 0.25, 0.25], ...box, [9, 0.6, 1.05], [1, 2.3, 0.2]]);
  const s = { params: P, table, balls: balls(spec), match: { ...m, players, brk: false, inHand: /** @type {const} */ ('none'), turn: /** @type {0 | 1} */ (1) } };
  const free = balls(spec.map(([id, x, y]) => /** @type {[number, number, number]} */ (id === 3 ? [3, 2.0, 1.0] : [id, x, y])));
  const asMine = scoreOutcome(s, s.match, s.balls), asMineFree = scoreOutcome(s, s.match, free);
  assert.ok(asMine < asMineFree - 5, `boxed ${asMine.toFixed(1)}, free ${asMineFree.toFixed(1)}`);
  const swapped = { ...s, match: { ...s.match, players: /** @type {any} */ ([players[1], players[0]]) } };
  const theirsBoxed = scoreOutcome(swapped, swapped.match, s.balls), theirsFree = scoreOutcome(swapped, swapped.match, free);
  assert.ok(theirsBoxed > theirsFree + 5, `their 3 boxed ${theirsBoxed.toFixed(1)}, free ${theirsFree.toFixed(1)}`);
  // 9-ball: every ball is both players', so the same box costs neither
  assert.deepEqual(GAMES.nine.legalFirst({ ...newGame('nine', { params: P, rng: seeded(1) }, table).state, turn: 0 }, s.balls), GAMES.nine.legalFirst({ ...newGame('nine', { params: P, rng: seeded(1) }, table).state, turn: 1 }, s.balls));
});
