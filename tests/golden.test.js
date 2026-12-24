// Bit-for-bit lock on the physics: every scenario must reproduce tests/fixtures/physics-golden.json
// exactly, except each ball's orientation Q, which may be Q_TOL off (issue #174): it only draws the ball, and
// Math.sin and cos round their last bit differently on arm64 and x64. The fixture was first recorded from the pre-module physics.js (tools/golden-from-v1.cjs), and is
// re-recorded only on an intended physics change: GOLDEN_RECORD=1 node --test tests/golden.test.js, after bumping the
// shot-link VERSION (.claude/rules/physics.md; recordRefusal in tests/helpers.js refuses otherwise)
// (last: shot-link version 10 for lower jumps, jumpKeep, issue #11, which moved the masse, drawCut and the elevated miscue;
// before it, version 9 for the ball-ball touch floor, issue #58, which moved none of these scenarios). Each scenario is pinned twice: the stepper, the reference, and the
// event solver in 2 ms calls, which the game plays.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import * as PP from '../src/physics/index.js';
import { advance } from '../src/physics/events.js';
import { VERSION } from '../src/app/shotcode.js';
import { recordRefusal } from './helpers.js';

const FIXTURE = new URL('./fixtures/physics-golden.json', import.meta.url);
const golden = JSON.parse(readFileSync(FIXTURE, 'utf8'));
const P0 = PP.DEFAULT_PARAMS, { R, L, W } = P0;

/** @param {number[]} order @param {number[]} rows */
function rackBalls(order, rows) {
  const balls = [PP.makeBall(0, L/4, W/2)], gap = 5e-5;
  let i = 0; rows.forEach((n, r) => { for (let j = 0; j < n; j++) { const id = order[i++]; if (id != null) balls.push(PP.makeBall(id, 3*L/4 + r*Math.sqrt(3)*(R+gap), W/2 + (j - (n-1)/2)*2*(R+gap))); } });
  return balls;
}
function run(w, maxT = 40) { let n = 0; while (PP.anyMoving(w) && n < maxT/PP.H) { PP.step(w); n++; } return n; }
/** The same scenario as the game plays it (issue #13): the event solver in 2 ms calls. */
function runEvents(w, maxT = 40) { let n = 0; while (PP.anyMoving(w) && n < maxT/PP.H) { advance(w, 4*PP.H); n += 4; } return n; }
// JSON round trip: the fixture is JSON, which stores -0 as 0
const json = v => JSON.parse(JSON.stringify(v));
const dump = (w, n) => json({ steps: n, balls: w.balls.map(b => ({ id: b.id, x: b.x, y: b.y, vx: b.vx, vy: b.vy, wx: b.wx, wy: b.wy, wz: b.wz, Q: b.Q, on: b.on, pocket: b.pocket })), events: w.events.map(e => ({ type: e.type, t: e.t, ids: e.ids, pocket: e.type === 'pocket' ? e.pocket : null })) });

/** How far an orientation entry may be from the recorded one. The arm64 rounding is under 1e-15 today; the
 * rest is headroom for a longer run, whose turns add up. */
const Q_TOL = 1e-12;
/** A run with every orientation that is within Q_TOL of the recorded one replaced by it, so deepEqual holds the rest exactly. */
const settleQ = (run, want) => ({ ...run, balls: run.balls.map((b, i) => {
  const q = want.balls[i]?.Q;
  return q?.length === b.Q.length && b.Q.every((v, k) => typeof v === 'number' && Math.abs(v - q[k]) <= Q_TOL) ? { ...b, Q: q } : b;
}) });
const sameRun = (run, want) => assert.deepEqual(settleQ(run, want), want);

const scen = {
  break8: () => { const w = PP.createWorld({ balls: rackBalls([1,9,2,10,8,3,11,7,14,4,5,13,15,6,12], [1,2,3,4,5]) }); PP.strike(w.params, w.balls[0], { phi: 0.003, theta: 0, a: 0, b: 0.05, V: 8 }); return w; },
  break9side: () => { const w = PP.createWorld({ balls: rackBalls([1,2,3,4,9,5,6,7,8], [1,2,3,2,1]) }); const c = w.balls[0], one = w.balls[1]; c.y = W/2 - 0.073;
    PP.strike(w.params, c, { phi: Math.atan2(one.y - 0.024 - c.y, one.x - 0.049 - c.x), theta: 0, a: 0, b: 0, V: 4 }); return w; },
  masse: () => { const w = PP.createWorld({ balls: [PP.makeBall(0, 0.5, 0.635)] }); PP.strike(w.params, w.balls[0], { phi: 0, theta: 70*Math.PI/180, a: 0.35, b: -0.1, V: 2.5 }); return w; },
  drawCut: () => { const w = PP.createWorld({ balls: [PP.makeBall(0, 0.6, 0.6), PP.makeBall(3, 1.3, 0.75)] }); PP.strike(w.params, w.balls[0], { phi: 0.21, theta: 0.05, a: -0.2, b: -0.4, V: 3 }); return w; },
  englishRails: () => { const w = PP.createWorld({ pockets: PP.POCKETS.protight, balls: [PP.makeBall(0, 0.8, 0.635), PP.makeBall(5, 2.0, 0.3)] }); PP.strike(w.params, w.balls[0], { phi: -1.1, theta: 0, a: 0.45, b: 0.2, V: 5 }); return w; },
  wornCloth: () => { const w = PP.createWorld({ params: PP.withCloth(P0, 'worn'), balls: [PP.makeBall(0, 0.4, 0.4)] }); PP.strike(w.params, w.balls[0], { phi: 0.4, theta: 0, a: 0.1, b: 0.3, V: 4 }); return w; },
};
if (process.env.GOLDEN_RECORD === '1') {
  const before = json(golden);
  for (const [k, f] of Object.entries(scen)) { const w = f(); golden[k] = dump(w, run(w)); const e = f(); golden['events:' + k] = dump(e, runEvents(e)); }
  const b = PP.makeBall(0, 1, 0.3); b.vx = 0.7; b.vy = -1.2; b.wx = 10; b.wz = -20; PP.resolveCushion(P0, b, 0, 1);
  golden.cushion = json({ vx: b.vx, vy: b.vy, wx: b.wx, wy: b.wy, wz: b.wz });
  const s = PP.makeBall(0, 1, 0.5); const r = PP.strike(P0, s, { phi: 0.3, theta: 0.2, a: 0.62, b: -0.1, V: 3 });
  golden.strikeMiscue = json({ r, vx: s.vx, vy: s.vy, wx: s.wx, wy: s.wy, wz: s.wz });
  golden.table = json(PP.buildTable(P0, PP.POCKETS.tv));   // the geometry test below reads it, so a re-record keeps it too
  const refused = recordRefusal(before, golden, VERSION);
  if (refused) throw new Error(`not re-recorded: ${refused}`);
  golden.shotCodeVersion = VERSION;
  writeFileSync(FIXTURE, JSON.stringify(golden));
}
for (const [k, f] of Object.entries(scen)) {
  test(`golden: ${k} reproduces the recorded run`, () => { const w = f(); sameRun(dump(w, run(w)), golden[k]); });
  test(`golden: ${k} in the event solver, as played, reproduces its recorded run`, () => { const w = f(); sameRun(dump(w, runEvents(w)), golden['events:' + k]); });
}
test('golden: only the orientation has a tolerance, and a small one', () => {
  const want = golden.break8, off = f => { const g = json(want); f(g.balls[0]); return g; };
  const next = v => v + Math.abs(v)*2**-52;   // one or two last-bit steps away, as arm64 rounds
  assert.notEqual(next(want.balls[0].Q[0]), want.balls[0].Q[0]);
  sameRun(off(b => { b.Q[0] = next(b.Q[0]); }), want);
  assert.throws(() => sameRun(off(b => { b.Q[0] += 1e-11; }), want), assert.AssertionError);
  const flat = json(want); flat.balls[0].Q[0] = 0;   // a NaN is null in JSON, and null - 0 is 0
  assert.throws(() => sameRun(off(b => { b.Q[0] = null; }), flat), assert.AssertionError);
  for (const k of ['x', 'y']) assert.throws(() => sameRun(off(b => { b[k] = next(b[k]); }), want), assert.AssertionError, k);
  assert.throws(() => sameRun(off(b => { b.wz = 1e-15; }), want), assert.AssertionError);
});
test('golden: no physics reads the orientation, so its tolerance hides nothing that moves a ball', () => {
  const rest = d => ({ ...d, balls: d.balls.map(b => ({ ...b, Q: null })) });
  for (const go of [run, runEvents]) {
    const w = scen.break8(), turned = scen.break8();
    for (const b of turned.balls) b.Q = [0, -1, 0, 1, 0, 0, 0, 0, 1];
    const a = dump(w, go(w)), t = dump(turned, go(turned));
    assert.notDeepEqual(t.balls[0].Q, a.balls[0].Q);
    assert.deepEqual(rest(t), rest(a));
  }
});
test('golden: cushion impact and miscue strike are unchanged', () => {
  const b = PP.makeBall(0, 1, 0.3); b.vx = 0.7; b.vy = -1.2; b.wx = 10; b.wz = -20; PP.resolveCushion(P0, b, 0, 1);
  assert.deepEqual(json({ vx: b.vx, vy: b.vy, wx: b.wx, wy: b.wy, wz: b.wz }), golden.cushion);
  const s = PP.makeBall(0, 1, 0.5); const r = PP.strike(P0, s, { phi: 0.3, theta: 0.2, a: 0.62, b: -0.1, V: 3 });
  assert.deepEqual(json({ r, vx: s.vx, vy: s.vy, wx: s.wx, wy: s.wy, wz: s.wz }), golden.strikeMiscue);
});
test('golden: table geometry is unchanged', () => {
  const t = json(PP.buildTable(P0, PP.POCKETS.tv)), g = golden.table;
  assert.deepEqual(t.segs, g.segs); assert.deepEqual(t.outline, g.outline); assert.deepEqual(t.arcs, g.arcs); assert.deepEqual(t.points, g.points);
  assert.deepEqual(t.pockets, g.pockets);
});
