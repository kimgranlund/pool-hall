// The computer player and a ball hanging in a pocket's jaws: it pots a plain hanger, and it drops one with another
// ball, off a cushion or by a carom, at every level. The first table is one Kim sent (2026-12-27), where it played safe.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as PP from '../src/physics/index.js';
import { newGame } from '../src/rules/index.js';
import { seeded } from '../src/rng.js';
import { aimPoint, hanging, potLines, target } from '../src/app/ai/geometry.js';
import { evaluate } from '../src/app/ai/evaluate.js';
import { LEVELS, hangerTasks, noiseRows, plan, steadied } from '../src/app/ai/plan.js';
import { evalLocal } from '../src/app/ai/pool.js';

/** @import { AiState } from '../src/app/ai/evaluate.js' */
/** @import { Cand, Level } from '../src/app/ai/plan.js' */

const P = PP.DEFAULT_PARAMS, { R } = P, table = PP.buildTable(P, PP.POCKETS.regulation), corner = table.pockets[3];
const levels = /** @type {Level[]} */ (['club', 'strong', 'pro']);
/** A table after the break, Player 2 to shoot. @param {[number, number, number][]} spec @param {AiState['match']['game']} [game] @param {Partial<AiState['match']>} [over] @returns {AiState} */
function state(spec, game = 'nine', over = {}) {
  const m = newGame(game, { params: P, rng: seeded(1) }, table).state;
  return { params: P, table, balls: spec.map(([id, x, y]) => PP.makeBall(id, x, y)), match: { ...m, brk: false, inHand: 'none', turn: 1, ...over } };
}
/** A spot `d` m past the corner's mouth chord. */
const past = (/** @type {number} */ d) => /** @type {[number, number]} */ ([corner.mx + corner.ax*d, corner.my + corner.ay*d]);
/** Kim's table, read from the screenshot: the 9 hangs, the 7 is by the side cushion below it. */
const kims = () => state([[0, 2.272, 0.967], [7, 2.513, 1.143], [9, 2.523, 1.245]]);

for (const level of levels) test(`ai hangers: ${level} drops the hanging 9 with the 7 on Kim's table, and wins with its own stroke error`, async () => {
  const s = kims(), p = await plan(s, level, evalLocal, seeded(1));
  assert.deepEqual([p.kind, p.tag.shot, p.picks.ball, p.picks.pocket], ['pot', 'combo', 9, 3]);
  const e = evaluate(s, { ...p, refine: null, noise: noiseRows(LEVELS[level].sigma, 40, seeded(9)) });
  assert.ok(e.kept >= 0.8, `won ${e.kept} of the strokes`);
});

test('ai hangers (control): without the hanger shots the same table is played safe', async () => {
  const was = LEVELS.pro.fans; LEVELS.pro.fans = 0;
  try { assert.equal((await plan(kims(), 'pro', evalLocal, seeded(1))).kind, 'safety'); } finally { LEVELS.pro.fans = was; }
});

test('ai hangers: a ball past the usual aim point still has a pot line, into the hole (control: a ball short of the mouth is aimed as before)', () => {
  const [x, y] = past(0.027), s = state([[0, 2.0, 0.8], [9, x, y]]), [cue, nine] = s.balls;
  const [tx, ty] = target(corner, R); assert.ok((tx - x)*corner.ax + (ty - y)*corner.ay < 0, 'the ball lies past the usual aim point');
  assert.ok(potLines(P, table, s.balls, cue.x, cue.y, nine).some(l => l.pocket === 3 && l.dir[0]*corner.ax + l.dir[1]*corner.ay > 0.99));
  const [fx, fy] = past(-0.2), far = { x: fx, y: fy };
  assert.equal(hanging(corner, R, far), false); assert.deepEqual(aimPoint(corner, R, far), target(corner, R));
});

for (const level of levels) test(`ai hangers: ${level} pots a plain hanger`, async () => {
  const [x, y] = past(0.027), p = await plan(state([[0, 2.0, 0.8], [7, x, y], [9, 0.6, 0.4]]), level, evalLocal, seeded(1));
  assert.deepEqual([p.kind, p.picks.ball, p.picks.pocket], ['pot', 7, 3]);
});

test('ai hangers: in 8-ball only a hanger of the shooter\'s own group is played for, and in bank pool none', () => {
  const [x, y] = past(0.02), m = newGame('eight', { params: P, rng: seeded(1) }, table).state;
  const spec = /** @type {[number, number, number][]} */ ([[0, 2.0, 0.8], [3, 2.45, 0.95], [11, x, y], [8, 0.6, 0.4]]);
  const [a, b] = m.players, as = (/** @type {'solids' | 'stripes'} */ mine) => state(spec, 'eight', { players: [{ ...a, group: mine === 'solids' ? 'stripes' : 'solids' }, { ...b, group: mine }] });
  const n = (/** @type {AiState} */ s) => hangerTasks(s, LEVELS.pro, null, s.balls).length;
  assert.equal(n(as('solids')), 0); assert.ok(n(as('stripes')) > 0);
  assert.equal(n(state(spec, 'bank')), 0); assert.ok(n(state(spec)) > 0);
});

test('ai hangers: the middle of a run of working strokes ranks above its edge and above one that works alone', () => {
  const s = kims(), tasks = /** @type {Cand[]} */ (hangerTasks(s, LEVELS.pro, null, s.balls)).slice(0, 13), wins = [2, 6, 7, 8];
  const r = steadied(tasks, tasks.map((t, i) => ({ phi: 0, values: [], mean: wins.includes(i) ? 1000 : 0, kept: 0, after: null }))).map(q => q.mean);
  assert.ok(r[7] > r[6] && r[6] > r[2] && r[2] > r[0], r.join());
});
