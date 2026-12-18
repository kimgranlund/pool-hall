// The computer player chooses shots a real player would play: a ball that drops by luck earns nothing, and every
// shot is chosen under at least a real player's stroke error. Each test carries its own control.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as PP from '../src/physics/index.js';
import { GAMES, newGame } from '../src/rules/index.js';
import { seeded } from '../src/rng.js';
import { turnValue, evaluate, lucky, passedValue, playOut, scoreOutcome } from '../src/app/ai/evaluate.js';
import { leave } from '../src/app/ai/geometry.js';
import { LEVELS, REAL, plan, planSigma } from '../src/app/ai/plan.js';
import { evalLocal } from '../src/app/ai/pool.js';

const P = PP.DEFAULT_PARAMS, { R, L, W } = P, table = PP.buildTable(P, PP.POCKETS.regulation);
const corner = table.pockets.find(p => p.kind === 'corner' && p.x > L/2 && p.y > W/2);
/** A 9-ball table after the break with these balls, Player 2 to shoot. */
function nineState(/** @type {[number, number, number][]} */ spec) {
  const m = newGame('nine', { params: P, rng: seeded(1) }, table).state;
  return { params: P, table, balls: spec.map(([id, x, y]) => PP.makeBall(id, x, y)), match: { ...m, brk: false, inHand: 'none', turn: 1 } };
}

/** The 1 straight in to the corner, with an easy 2 left for the shot after: a full hit drops the 1. */
function straightIn() {
  const u = Math.SQRT1_2, o = [corner.mx - 0.4*u, corner.my - 0.4*u];
  return nineState([[0, o[0] - 0.5*u, o[1] - 0.5*u], [1, o[0], o[1]], [2, 1.3, 0.4], [9, 0.6, 1.0]]);
}

test('ai realism: a ball dropped by a shot not played for it earns nothing; the same stroke played as the pot keeps the table', () => {
  const s = straightIn(), c = s.balls[0], o = s.balls[1], phi = Math.atan2(o.y - c.y, o.x - c.x);
  const stroke = { place: null, phi, theta: 0, a: 0, b: 0, V: 2, refine: null, noise: [] };
  const called = evaluate(s, { ...stroke, picks: { ball: 1, pocket: corner.i } });
  const safety = evaluate(s, { ...stroke, picks: { ball: 1, pocket: null } });
  const wrongPocket = evaluate(s, { ...stroke, picks: { ball: 1, pocket: (corner.i + 1) % table.pockets.length } });
  assert.equal(called.kept, 1, 'control: the called pot keeps the table');
  assert.ok(called.mean > 60, `called pot scores ${called.mean}`);
  assert.equal(safety.kept, 0); assert.equal(wrongPocket.kept, 0);
  assert.ok(safety.mean <= 0 && wrongPocket.mean <= 0, `luck scored ${safety.mean}, ${wrongPocket.mean}`);
});

test('ai realism: luck is a kept turn from an unplanned ball; the break, a miss and a called pot are not luck', () => {
  const s = straightIn(), m = s.match, rest = s.balls.map(b => b.id === 1 ? { ...b, on: false, pocket: corner.i } : b);
  const kept = { ...m, turn: m.turn }, passed = { ...m, turn: m.turn === 0 ? 1 : 0 };
  assert.ok(lucky(s, kept, rest, { ball: 1, pocket: null }));
  assert.ok(!lucky(s, kept, rest, { ball: 1, pocket: corner.i }));
  assert.ok(!lucky(s, /** @type {any} */ (passed), rest, { ball: 1, pocket: null }), 'a lost turn is not luck');
  assert.ok(!lucky({ ...s, match: { ...m, brk: true } }, kept, rest, { ball: null, pocket: null }), 'the break is played for whatever drops');
  assert.ok(lucky({ ...s, match: { ...m, brk: true } }, kept, rest, { ball: 1, pocket: null }), 'a safety on the opening shot is not the break');
  assert.ok(!lucky(s, kept, s.balls, { ball: 1, pocket: null }), 'kept by rule with nothing potted');
});

test('ai realism: every level plans under at least the tournament stroke error; a looser level keeps its own', () => {
  for (const [name, L] of Object.entries(LEVELS)) {
    const sg = planSigma(L, 2);
    assert.ok(sg[0] >= REAL.aim && sg[0] >= L.sigma[0] && sg[2] >= REAL.tip && sg[1] >= REAL.speed/2, `${name}: ${sg}`);
  }
  assert.equal(planSigma(LEVELS.pro, 2)[0], REAL.aim, 'pro strikes tighter than the floor, so it plans at the floor');
  assert.equal(planSigma(LEVELS.club, 2)[0], LEVELS.club.sigma[0], 'club strikes looser, so it plans at its own error');
  assert.ok(Math.abs(REAL.aim - 0.0021817) < 1e-6 && Math.abs(REAL.tip*R - 0.0005) < 1e-9);
});

test('ai realism: a lucky keep scores what the passed table is worth to the other player, a lucky win nothing, and a bad result in full', () => {
  const s = straightIn(), m = s.match, rest = s.balls.map(b => b.id === 1 ? { ...b, on: false, pocket: corner.i } : b);
  const op = /** @type {0 | 1} */ (m.turn === 0 ? 1 : 0), passed = { ...m, turn: op };
  const theirs = -turnValue(leave(P, table, rest, GAMES.nine.legalFirst(passed, rest), { next: bs => GAMES.nine.legalFirst(passed, bs) }));
  assert.ok(theirs < -10, `the 2 is left easy for them: ${theirs}`);
  assert.equal(passedValue(s, m, rest, 150), theirs);
  assert.equal(passedValue(s, { ...m, winner: m.turn }, rest, 1000), 0);
  assert.equal(passedValue(s, m, rest, theirs - 50), theirs - 50, 'never raises a score');
  // a missed pot is a lost turn: not luck, so it keeps its full (negative) score
  const c = s.balls[0], o = s.balls[1], stroke = { place: null, phi: Math.atan2(o.y - c.y, o.x - c.x) + 0.08, theta: 0, a: 0, b: 0, V: 2, refine: null, noise: [] };
  const r = evaluate(s, { ...stroke, picks: { ball: 1, pocket: corner.i } }), { st, balls } = playOut(s, s.balls.map(PP.cloneBall), stroke, { ball: 1, pocket: corner.i });
  assert.ok(st.turn !== m.turn && r.kept === 0, `the cut should miss: ${st.msg}`);
  assert.ok(r.mean < 0); assert.equal(r.mean, scoreOutcome(s, st, balls));
});

test('ai realism: the search replays its finalists with at least the tournament stroke error (control: pro strikes tighter)', async () => {
  const s = straightIn();
  /** @type {import('../src/app/ai/evaluate.js').Task[][]} */ const batches = [];
  await plan(s, 'pro', async (st, tasks) => { batches.push(tasks); return evalLocal(st, tasks); }, seeded(9));
  const rows = batches[1].flatMap(t => t.noise.slice(1)), sd = Math.sqrt(rows.reduce((a, r) => a + r[0]*r[0], 0)/rows.length);
  assert.ok(rows.length >= 40 && sd > 0.7*REAL.aim, `aim deviation ${sd.toExponential(2)} rad over ${rows.length} strokes`);
  assert.ok(sd > 2*LEVELS.pro.sigma[0], 'control: wider than the pro level strikes');
});
