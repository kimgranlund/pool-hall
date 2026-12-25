// Pattern play: a leave counts the shape a pot leaves for the ball after it, from the places the cue ball can be sent
// after the pot (stun along the tangent line, follow, draw). Each test carries a control.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as PP from '../src/physics/index.js';
import { GAMES, newGame } from '../src/rules/index.js';
import { seeded } from '../src/rng.js';
import { leave, planRun, potLines, shapeSpots, target } from '../src/app/ai/geometry.js';

const P = PP.DEFAULT_PARAMS, { R, L, W } = P, table = PP.buildTable(P, PP.POCKETS.regulation);
const corner = /** @type {import('../src/contracts').Pocket} */ (table.pockets.find(p => p.kind === 'corner' && p.x > L/2 && p.y > W/2));
const balls = (/** @type {[number, number, number][]} */ spec) => spec.map(([id, x, y]) => PP.makeBall(id, x, y));
const nine = newGame('nine', { params: P, rng: seeded(1) }, table).state, next = (/** @type {readonly any[]} */ bs) => GAMES.nine.legalFirst(nine, bs);

test('ai pattern play: after a cut the cue ball is sent along the tangent line side; straight in, it follows or draws', () => {
  const u = Math.SQRT1_2, o = [corner.mx - 0.6*u, corner.my - 0.6*u];
  // a cut from below-left: the cue ball comes in along +x, the object ball leaves along (u, u)
  const cut = balls([[0, o[0] - 0.7, o[1] - 2*R*u], [1, o[0], o[1]]]);
  const l = /** @type {any} */ (potLines(P, table, cut, cut[0].x, cut[0].y, cut[1]).find(q => q.pocket === corner.i));
  const spots = shapeSpots(P, cut, cut[0].x, cut[0].y, l), [ux, uy] = l.dir, tx = uy, ty = -ux;   // tangent side for this cut
  assert.ok(spots.length >= 6, `${spots.length} spots`);
  assert.deepEqual(spots[0], l.ghost, 'the stop shot');
  for (const [x, y] of spots.slice(1)) assert.ok((x - l.ghost[0])*tx + (y - l.ghost[1])*ty > 0, 'every path leaves on the tangent side');
  // straight in: forward through the object ball's spot, or back toward the shooter
  const straight = balls([[0, o[0] - 0.5*u, o[1] - 0.5*u], [1, o[0], o[1]]]);
  const s = /** @type {any} */ (potLines(P, table, straight, straight[0].x, straight[0].y, straight[1]).find(q => q.pocket === corner.i));
  const along = shapeSpots(P, straight, straight[0].x, straight[0].y, s).slice(1).map(([x, y]) => Math.sign((x - s.ghost[0])*u + (y - s.ghost[1])*u));
  assert.ok(along.includes(1) && along.includes(-1), 'follow and draw');
});

test('ai pattern play: of two equal pots, the one that leaves shape on the next ball scores higher (control: without the next ball they are equal)', () => {
  const u = Math.SQRT1_2, o1 = [corner.mx - 0.5*u, corner.my - 0.5*u], cue = [o1[0] - 0.5*u, o1[1] - 0.5*u];
  // the 2 near a side pocket in the open, or the same 2 boxed in so it has no lane to any pocket
  const two = [L/2 - 0.3, 0.25];
  const boxed = table.pockets.map((pk, i) => { const [tx, ty] = target(pk, R), d = Math.hypot(tx - two[0], ty - two[1]); return /** @type {[number, number, number]} */ ([10 + i, two[0] + 2.05*R*(tx - two[0])/d, two[1] + 2.05*R*(ty - two[1])/d]); });
  const open = balls([[0, cue[0], cue[1]], [1, o1[0], o1[1]], [2, two[0], two[1]], [9, 0.3, 1.1]]);
  const stuck = balls([[0, cue[0], cue[1]], [1, o1[0], o1[1]], [2, two[0], two[1]], [9, 0.3, 1.1], ...boxed]);
  const plain = [open, stuck].map(b => leave(P, table, b, [1]));
  assert.ok(Math.abs(plain[0] - plain[1]) < 1e-12 && plain[0] > 0.6, `control ${plain}`);
  const [a, b] = [open, stuck].map(bs => leave(P, table, bs, [1], { next }));
  assert.ok(a > b + 0.05, `shape on the 2 ${a.toFixed(3)}, the 2 stuck ${b.toFixed(3)}`);
  assert.ok(a <= plain[0] + 1e-12, 'never above the pot itself');
});

test('ai pattern play: the last ball has nothing after it, so its pot is not marked down for shape (control: with a ball after, it is)', () => {
  const u = Math.SQRT1_2, o = [corner.mx - 0.5*u, corner.my - 0.5*u], cue = [o[0] - 0.5*u, o[1] - 0.5*u];
  const last = balls([[0, cue[0], cue[1]], [9, o[0], o[1]]]);
  assert.equal(leave(P, table, last, [9], { next }), leave(P, table, last, [9]));
  // 8-ball: the 8 is legal last; once it is gone the rules still name it, but it is off the table
  const eight = newGame('eight', { params: P, rng: seeded(1) }, table).state, solids = /** @type {any} */ ({ ...eight, players: eight.players.map(p => ({ ...p, group: 'solids' })) });
  const on8 = balls([[0, cue[0], cue[1]], [8, o[0], o[1]]]);
  assert.equal(leave(P, table, on8, [8], { next: bs => GAMES.eight.legalFirst(solids, bs) }), leave(P, table, on8, [8]));
  // a 2 with no lane to any pocket: the pot of the 1 is marked down
  const two = [L/2 - 0.3, 0.25], boxed = table.pockets.map((pk, i) => { const [tx, ty] = target(pk, R), d = Math.hypot(tx - two[0], ty - two[1]); return /** @type {[number, number, number]} */ ([10 + i, two[0] + 2.05*R*(tx - two[0])/d, two[1] + 2.05*R*(ty - two[1])/d]); });
  const notLast = balls([[0, cue[0], cue[1]], [1, o[0], o[1]], [2, two[0], two[1]], ...boxed]);
  assert.ok(leave(P, table, notLast, [1], { next }) < leave(P, table, notLast, [1]) - 0.05, 'control');
});

test('ai pattern play: two balls ahead, a stuck third ball marks the leave down (control: one ball ahead, it changes nothing)', () => {
  const u = Math.SQRT1_2, o1 = [corner.mx - 0.5*u, corner.my - 0.5*u], cue = [o1[0] - 0.5*u, o1[1] - 0.5*u], three = [0.7, 0.8];
  const boxed = table.pockets.map((pk, i) => { const [tx, ty] = target(pk, R), d = Math.hypot(tx - three[0], ty - three[1]); return /** @type {[number, number, number]} */ ([10 + i, three[0] + 2.05*R*(tx - three[0])/d, three[1] + 2.05*R*(ty - three[1])/d]); });
  const base = /** @type {[number, number, number][]} */ ([[0, cue[0], cue[1]], [1, o1[0], o1[1]], [2, 2.0, 0.3], [3, three[0], three[1]], [9, 0.3, 1.1]]);
  const [open, stuck] = [balls(base), balls([...base, ...boxed])];
  const at = (/** @type {any[]} */ bs, /** @type {number} */ ahead) => leave(P, table, bs, [1], { next, ahead });
  assert.ok(Math.abs(at(open, 1) - at(stuck, 1)) < 1e-12, `control ${at(open, 1)} ${at(stuck, 1)}`);
  assert.ok(at(open, 2) > at(stuck, 2) + 0.02, `${at(open, 2)} ${at(stuck, 2)}`);
  /** @type {number[]} */ const order = [];
  for (let r = planRun(P, table, open, [1], { next, ahead: 2 }); r; r = r.then) order.push(r.line.pot);
  assert.deepEqual(order, [1, 2, 3]);
});
