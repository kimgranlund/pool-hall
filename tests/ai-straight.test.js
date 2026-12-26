// Straight pool break balls: the computer keeps a ball it can pot with the cue ball going on into the next rack, and
// after a rerack values the break shot by whether the cue ball can open the rack. Each test carries a control.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as PP from '../src/physics/index.js';
import { newGame } from '../src/rules/index.js';
import { TRI15, slots } from '../src/rules/layout.js';
import { seeded } from '../src/rng.js';
import { BREAK, breakBall, breakShot, freshRack, potLines } from '../src/app/ai/geometry.js';
import { KEEP, straightLeave } from '../src/app/ai/evaluate.js';
import { LEVELS, breakoutTasks } from '../src/app/ai/plan.js';

/** @import { BallState } from '../src/contracts' */

const P = PP.DEFAULT_PARAMS, table = PP.buildTable(P, PP.POCKETS.regulation), rack = slots(P, TRI15);
const bestPot = (/** @type {BallState[]} */ balls, /** @type {number} */ cx, /** @type {number} */ cy, /** @type {BallState} */ o) => Math.max(0, ...potLines(P, table, balls, cx, cy, o, { banks: false }).map(l => l.p));

test('ai straight pool: a ball beside the rack spot is a break ball; one far up table or on the spot is not', () => {
  const at = (/** @type {number} */ x, /** @type {number} */ y) => { const b = PP.makeBall(1, x, y); return breakBall(P, table, [PP.makeBall(0, 0.5, 0.5), b], b, rack); };
  assert.ok(at(1.75, 0.3) > 0.8, 'below the rack, a lane to the side pocket');
  assert.equal(at(0.6, 0.6), 0, 'control: up table, no cue-ball path reaches the rack');
  assert.equal(at(2.0, 0.64), 0, 'control: inside the rack, where a rerack would move it');
});

test('ai straight pool: after a rerack the break shot is worth its full chance only when the cue ball goes on into the rack', () => {
  const bb = PP.makeBall(1, 1.75, 0.3), racked = rack.slice(1).map((q, i) => PP.makeBall(2 + i, q.x, q.y));
  const value = (/** @type {number} */ cx, /** @type {number} */ cy) => { const balls = [PP.makeBall(0, cx, cy), bb, ...racked]; return [breakShot(P, table, balls, cx, cy, bb, racked), bestPot(balls, cx, cy, bb)]; };
  const [open, p] = value(1.3, 0.25);
  assert.ok(Math.abs(open - p) < 1e-9 && p > 0.8, `cue ball into the rack: ${open} of ${p}`);
  const [closed, q] = value(1.4, 0.5);
  assert.ok(Math.abs(closed - q*(1 - BREAK)) < 1e-9, `control: the cue ball goes away from the rack: ${closed} of ${q}`);
  assert.deepEqual(freshRack(P, [PP.makeBall(0, 1.3, 0.25), bb, ...racked], rack)?.loose?.id, 1);
});

test('ai straight pool: with a few balls left, a table that keeps a break ball is worth more (control: one with none)', () => {
  const m = newGame('straight', { params: P, rng: seeded(1) }, table).state;
  const tableWith = (/** @type {[number, number, number][]} */ spec) => {
    const balls = spec.map(([id, x, y]) => PP.makeBall(id, x, y));
    const s = { params: P, table, balls, match: { ...m, brk: false, inHand: /** @type {const} */ ('none'), turn: /** @type {0 | 1} */ (0) } };
    return straightLeave(s, s.match, balls, 1);
  };
  const keeps = tableWith([[0, 0.5, 0.5], [1, 1.75, 0.3], [2, 0.6, 0.6], [3, 0.4, 0.9]]);
  const none = tableWith([[0, 0.5, 0.5], [1, 0.8, 0.3], [2, 0.6, 0.6], [3, 0.4, 0.9]]);
  assert.ok(keeps > 0.95 && Math.abs(none - (1 - KEEP)) < 1e-9, `with a break ball ${keeps}, without ${none}`);
  // control: a table with more balls left is left as it was
  const full = Array.from({ length: 8 }, (_, i) => /** @type {[number, number, number]} */ ([i + 1, 0.3 + 0.2*i, 0.3]));
  assert.equal(tableWith([[0, 0.5, 0.8], ...full]), 1);
});

test('ai straight pool: on a fresh rack the leave is the break shot, ball in hand is left alone, and break strokes are tried only where the cue ball opens the rack', () => {
  const m = newGame('straight', { params: P, rng: seeded(1) }, table).state;
  const racked = rack.slice(1).map((q, i) => /** @type {[number, number, number]} */ ([2 + i, q.x, q.y]));
  const at = (/** @type {number} */ cx, /** @type {number} */ cy, inHand = /** @type {'none' | 'kitchen-rerack'} */ ('none')) => {
    const balls = [[0, cx, cy], [1, 1.75, 0.3], ...racked].map(([id, x, y]) => PP.makeBall(id, x, y));
    const s = { params: P, table, balls, match: { ...m, brk: false, inHand, turn: /** @type {0 | 1} */ (0) } };
    const lines = potLines(P, table, balls, cx, cy, /** @type {BallState} */ (balls[1]), { banks: false }).sort((a, b) => b.p - a.p);
    return { lv: straightLeave(s, s.match, balls, 0.2), p: bestPot(balls, cx, cy, /** @type {BallState} */ (balls[1])), tasks: breakoutTasks(s, LEVELS.pro, null, balls, lines) };
  };
  const open = at(1.3, 0.25), closed = at(1.4, 0.5);
  assert.ok(Math.abs(open.lv - open.p) < 1e-9, `open: ${open.lv} of ${open.p}`);
  assert.ok(Math.abs(closed.lv - closed.p*(1 - BREAK)) < 1e-9, `control: closed: ${closed.lv} of ${closed.p}`);
  assert.equal(at(1.3, 0.25, 'kitchen-rerack').lv, 0.2, 'control: ball in hand keeps the plain leave');
  assert.ok(open.tasks.length > 0 && open.tasks.every(t => t.picks.ball === 1 && t.tag.breakout), `${open.tasks.length} break strokes`);
  assert.equal(closed.tasks.length, 0, 'control: no break strokes where the cue ball goes away from the rack');
});

test('ai straight pool: a fresh rack is 14 racked balls and at most one loose (controls: two loose, a spread table)', () => {
  const racked = rack.slice(1).map((q, i) => PP.makeBall(2 + i, q.x, q.y)), cue = PP.makeBall(0, 0.5, 0.5);
  assert.equal(freshRack(P, [cue, PP.makeBall(1, 1.75, 0.3), ...racked], rack)?.racked.length, 14);
  const two = [cue, PP.makeBall(1, 1.75, 0.3), ...racked.slice(1), PP.makeBall(2, 0.9, 0.9)];
  assert.equal(freshRack(P, two, rack), null);
  assert.equal(freshRack(P, [cue, ...racked.map((b, i) => PP.makeBall(b.id, 0.2 + 0.15*i, 0.3 + 0.05*(i % 3)))], rack), null);
});
