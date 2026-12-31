// Matches on a 7 or 8 ft table: starting one, undo, the next rack, the table of the day (always 9 ft), the saved game,
// the drills and lessons, and the computer player.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createController } from '../src/app/controller.js';
import { createDaily } from '../src/app/daily.js';
import { GAME_VERSION, parseGame } from '../src/app/savedgame.js';
import { plan, strokeWithError } from '../src/app/ai/plan.js';
import { playOut as strike } from '../src/app/ai/evaluate.js';
import { evalLocal } from '../src/app/ai/pool.js';
import { TABLE_SIZES, makeBall } from '../src/physics/index.js';
import { DRILLS } from '../src/rules/drills.js';
import { seeded } from '../src/rng.js';
import { must, playOut } from './builders.js';

/** @typedef {import('../src/app/controller.js').Controller} Controller */
/** @typedef {import('../src/contracts').TableSize} TableSize */
/** The bed as the model, the physics and the drawn table all have it. @param {Controller} c @param {TableSize} size */
const on = (c, size) => {
  const { params: P, table, balls } = c.model(), bed = TABLE_SIZES[size];
  assert.deepEqual([P.size, P.L, P.W], [size, bed.L, bed.W]);
  assert.ok(Math.abs(Math.max(...table.pockets.map(p => p.mx)) + Math.min(...table.pockets.map(p => p.mx)) - bed.L) < 1e-9, 'the pockets are the bed\'s');
  for (const b of balls) if (b.on) assert.ok(b.x >= P.R - 1e-9 && b.x <= bed.L - P.R + 1e-9 && b.y >= P.R - 1e-9 && b.y <= bed.W - P.R + 1e-9, `ball ${b.id} at ${b.x}, ${b.y}`);
};
const lie = (/** @type {Controller} */ c) => JSON.stringify(c.model().balls.map(b => [b.id, b.x, b.y, b.on]));

test('table size: a new game takes the size asked for, keeps it when none is, and Undo brings the old table back', () => {
  const c = createController({ game: 'nine', seed: 3 }); on(c, '9ft'); const nine = lie(c);
  c.setPockets('tv'); c.setCloth('worn');
  c.newGame('eight', undefined, { size: '7ft' }); on(c, '7ft'); const seven = lie(c);
  assert.deepEqual([c.model().pockets, c.model().params.cloth, c.model().table.cfg.name], ['tv', 'worn', 'TV arena'], 'the player\'s own pockets and cloth stay');
  assert.ok(c.undo()); on(c, '9ft'); assert.equal(lie(c), nine); assert.ok(c.redo()); on(c, '7ft'); assert.equal(lie(c), seven);
  c.setPower(0.9); assert.ok(c.fire()); playOut(c); assert.equal(c.model().params.size, '7ft');
  c.setCloth('t760'); c.setPockets('regulation'); assert.equal(c.model().params.L, TABLE_SIZES['7ft'].L);
  c.restart(); on(c, '7ft'); c.newGame('ten'); on(c, '7ft'); c.newGame('ten', undefined, { size: '8ft' }); on(c, '8ft');
});

test('table size: one that is not offered is refused and changes nothing', () => {
  const c = createController({ game: 'nine', seed: 3 }), before = JSON.stringify(c.snapshot());
  assert.throws(() => c.newGame('nine', undefined, { size: /** @type {any} */ ('6ft') }), /unknown table size/);
  assert.equal(JSON.stringify(c.snapshot()), before); assert.equal(c.model().canUndo, false);
});

test('table size: the table of the day is the same 9 ft one from any table, and the player\'s own size comes back after it', () => {
  const daily = () => createDaily({ storage: null, url: 'https://example.test/', today: () => '2026-12-27', warn: () => {} });
  const from = (/** @type {TableSize} */ size) => createController({ game: 'nine', seed: 3, size, daily: daily() }), a = from('9ft'), b = from('7ft');
  for (const c of [a, b]) { c.newGame('drill', undefined, { drill: 'daily' }); on(c, '9ft'); }
  assert.equal(lie(b), lie(a), 'the same balls for everyone');
  b.newGame('nine'); on(b, '7ft'); assert.ok(b.undo()); on(b, '9ft'); assert.ok(b.redo()); on(b, '7ft');
  b.undo(); b.newGame('nine', undefined, { size: '8ft' }); on(b, '8ft');
});

test('table size: a saved game comes back on its own table; one saved before there were sizes is a 9 ft one', () => {
  const c = createController({ game: 'nine', seed: 3, size: '7ft' });
  const save = () => JSON.parse(JSON.stringify({ v: GAME_VERSION, snap: c.snapshot(), level: null, rackXp: 0 }));
  const back = createController({ game: 'eight' }); back.restore(must(parseGame(JSON.stringify(save()))).snap); on(back, '7ft'); assert.equal(lie(back), lie(c));
  const off = save(); off.snap.balls[1].x = 2.2; assert.equal(parseGame(JSON.stringify(off)), null, 'a ball past the end of a 7 ft bed');
  off.snap.size = '9ft'; assert.ok(parseGame(JSON.stringify(off)), 'control: on the 9 ft bed it is on the table');
  const odd = save(); odd.snap.size = '6ft'; assert.equal(parseGame(JSON.stringify(odd)), null);
  c.newGame('nine', undefined, { size: '9ft' }); const old = save(); delete old.snap.size;
  back.restore(must(parseGame(JSON.stringify(old))).snap); on(back, '9ft'); assert.equal(lie(back), lie(c));
});

test('table size: every drill and lesson is set inside a smaller bed', () => {
  for (const size of /** @type {const} */ (['7ft', '8ft'])) for (let seed = 1; seed <= 12; seed++) {
    const c = createController({ game: 'nine', seed, size });
    for (const drill of /** @type {import('../src/contracts').DrillKey[]} */ (Object.keys(DRILLS))) {
      if (drill === 'daily') continue;
      c.newGame('drill', undefined, { drill }); on(c, size);
      const { drill: d } = c.model().match, { L, W } = c.model().params; if (d?.target) assert.ok(d.target.x > 0 && d.target.x < L && d.target.y > 0 && d.target.y < W, `${drill}: the ring`);
    }
  }
});

test('table size: the computer player runs three open balls on a 7 ft table', async () => {
  const c = createController({ game: 'nine', seed: 3, size: '7ft' }), { params, table, match } = c.model(), { L, W } = params, rng = seeded(4), hand = seeded(5);
  /** @type {import('../src/app/ai/evaluate.js').AiState} */
  let s = { params, table, balls: [makeBall(0, L*0.4, W*0.5), makeBall(7, L*0.7, W*0.25), makeBall(8, L*0.3, W*0.8), makeBall(9, L*0.75, W*0.75)], match: { ...structuredClone(match), brk: false, inHand: 'none', turn: 0 } };
  for (let i = 0; i < 3; i++) {
    const at = s, p = await plan(at, 'pro', evalLocal, rng), r = strike(at, at.balls.map(b => ({ ...b })), strokeWithError(p, 'pro', hand), p.picks);
    if (r.st.winner === 0) return;
    assert.equal(r.st.turn, 0, `shot ${i + 1}: ${r.st.msg}`); s = { ...s, balls: r.balls, match: r.st };
  }
  assert.fail(`the rack was not won: ${s.match.msg}`);
});
