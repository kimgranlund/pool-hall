// The three table sizes: the bed's measures against their sources, the same pockets and rails on every size, and every
// game's rack set, broken and refereed inside the bed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as PP from '../src/physics/index.js';
import { runShot } from '../src/physics/shot.js';
import { GAMES, newGame } from '../src/rules/index.js';
import { seeded } from '../src/rng.js';

/** @typedef {import('../src/contracts').TableSize} TableSize */
const SIZES = /** @type {TableSize[]} */ (Object.keys(PP.TABLE_SIZES)), INCH = 0.0254;
/** The published bed length, inches: 9 ft WPA; the others Alciatore (drdavepoolinfo.com/faq/table/sizes/). @type {Record<TableSize, [number, number]>} */
const LONG = { '9ft': [100, 100], '8ft': [88, 88], '7ft': [74, 78] };

test('table size: each bed is as long as its source says, and twice as long as wide', () => {
  for (const s of SIZES) {
    const P = PP.withTableSize(PP.DEFAULT_PARAMS, s), [lo, hi] = LONG[s];
    assert.equal(P.size, s); assert.ok(P.L/INCH > lo - 1e-9 && P.L/INCH < hi + 1e-9, `${s}: ${P.L/INCH} in`); assert.ok(Math.abs(P.L - 2*P.W) < 1e-12, s);
  }
  assert.throws(() => PP.withTableSize(PP.DEFAULT_PARAMS, /** @type {any} */ ('6ft')), /unknown table size/);
});

test('table size: 9 ft is the default to the last bit, and a cloth or a cue keeps the size', () => {
  assert.deepEqual(PP.withTableSize(PP.DEFAULT_PARAMS, '9ft'), PP.DEFAULT_PARAMS);
  const P = PP.withCue(PP.withCloth(PP.withTableSize(PP.DEFAULT_PARAMS, '7ft'), 'worn'), 'ld');
  assert.deepEqual([P.size, P.L, P.cloth, P.cue], ['7ft', PP.TABLE_SIZES['7ft'].L, 'worn', 'ld']);
});

test('table size: only the lengths between the pockets change; every mouth, shelf, hole and jaw is the 9 ft table\'s', () => {
  const nine = PP.buildTable(PP.DEFAULT_PARAMS);
  for (const s of SIZES) {
    const P = PP.withTableSize(PP.DEFAULT_PARAMS, s), t = PP.buildTable(P);
    t.pockets.forEach((p, i) => {
      const q = nine.pockets[i], ends = (/** @type {number} */ v, /** @type {number} */ full) => v > full*0.75 ? v - full : v > full*0.25 ? v - full/2 : v;
      for (const k of /** @type {const} */ (['r', 'ax', 'ay', 'shelf', 'half', 'kind', 'name'])) assert.equal(p[k], q[k], `${s} ${p.name} ${k}`);
      for (const [k, full, was] of /** @type {const} */ ([['x', P.L, 2.54], ['mx', P.L, 2.54], ['y', P.W, 1.27], ['my', P.W, 1.27]])) assert.ok(Math.abs(ends(p[k], full) - ends(q[k], was)) < 1e-12, `${s} ${p.name} ${k}`);
    });
    assert.deepEqual(t.segs.filter(g => g.kind).map(g => +g.len.toFixed(9)), nine.segs.filter(g => g.kind).map(g => +g.len.toFixed(9)));
  }
});

test('table size: every rack fits its bed, and a hard break leaves every ball on the bed or in a pocket', () => {
  for (const s of SIZES) for (const game of /** @type {const} */ (['eight', 'nine', 'ten', 'straight', 'onepocket', 'bank'])) {
    assert.ok(GAMES[game], game);
    const P = PP.withTableSize(PP.DEFAULT_PARAMS, s), table = PP.buildTable(P), { balls } = newGame(game, { params: P, rng: seeded(3) }, table);
    const on = balls.filter(b => b.on), inside = (/** @type {{ x: number, y: number }} */ b) => b.x >= P.R - 1e-9 && b.x <= P.L - P.R + 1e-9 && b.y >= P.R - 1e-9 && b.y <= P.W - P.R + 1e-9;
    assert.ok(on.every(inside), `${s} ${game}: rack outside the bed`);
    for (const a of on) for (const b of on) if (a.id < b.id) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= 2*P.R, `${s} ${game}: ${a.id} and ${b.id} overlap`);
    const w = PP.createWorld({ params: P, table, balls }), cue = w.balls.find(b => b.id === 0); assert.ok(cue);
    PP.strike(P, cue, { phi: 0.004, theta: 0, a: 0, b: 0, V: 9 }); runShot(w, () => {});
    // a ball can hang in a mouth, a little past the nose line
    for (const b of w.balls) assert.ok(!b.on ? b.pocket != null : b.x > -P.R && b.x < P.L + P.R && b.y > -P.R && b.y < P.W + P.R, `${s} ${game}: ball ${b.id} at ${b.x}, ${b.y}`);
  }
});
