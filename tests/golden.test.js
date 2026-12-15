// Bit-for-bit lock on the physics: every scenario must reproduce tests/fixtures/physics-golden.json
// exactly. It was first recorded from the pre-module physics.js (tools/golden-from-v1.cjs), and is
// re-recorded only on an intended physics change: GOLDEN_RECORD=1 node --test tests/golden.test.js
// (last: issue #15, slow rails return the ball nearer rolling and keep their speed along the rail; reverse english grips from a lower slip). Each scenario is pinned twice: the stepper, the reference, and the
// event solver in 2 ms calls, which the game plays.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import * as PP from '../src/physics/index.js';
import { advance } from '../src/physics/events.js';
import { VERSION } from '../src/app/shotcode.js';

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

const scen = {
  break8: () => { const w = PP.createWorld({ balls: rackBalls([1,9,2,10,8,3,11,7,14,4,5,13,15,6,12], [1,2,3,4,5]) }); PP.strike(w.params, w.balls[0], { phi: 0.003, theta: 0, a: 0, b: 0.05, V: 8 }); return w; },
  break9side: () => { const w = PP.createWorld({ balls: rackBalls([1,2,3,4,9,5,6,7,8], [1,2,3,2,1]) }); const c = w.balls[0], one = w.balls[1]; c.y = W/2 - 0.073;
    PP.strike(w.params, c, { phi: Math.atan2(one.y - 0.024 - c.y, one.x - 0.049 - c.x), theta: 0, a: 0, b: 0, V: 4 }); return w; },
  masse: () => { const w = PP.createWorld({ balls: [PP.makeBall(0, 0.5, 0.635)] }); PP.strike(w.params, w.balls[0], { phi: 0, theta: 70*Math.PI/180, a: 0.35, b: -0.1, V: 2.5 }); return w; },
  drawCut: () => { const w = PP.createWorld({ balls: [PP.makeBall(0, 0.6, 0.6), PP.makeBall(3, 1.3, 0.75)] }); PP.strike(w.params, w.balls[0], { phi: 0.21, theta: 0.05, a: -0.2, b: -0.4, V: 3 }); return w; },
  englishRails: () => { const w = PP.createWorld({ pockets: PP.POCKETS.protight, balls: [PP.makeBall(0, 0.8, 0.635), PP.makeBall(5, 2.0, 0.3)] }); PP.strike(w.params, w.balls[0], { phi: -1.1, theta: 0, a: 0.45, b: 0.2, V: 5 }); return w; },
  wornCloth: () => { const w = PP.createWorld({ params: PP.withCloth(P0, 'worn'), balls: [PP.makeBall(0, 0.4, 0.4)] }); PP.strike(w.params, w.balls[0], { phi: 0.4, theta: 0, a: 0.1, b: 0.3, V: 4 }); return w; },
};
/**
 * A changed fixture moves where every shared shot's balls stop, so it must come with a new shot-code VERSION
 * (.claude/rules/physics.md). Returns why a re-record is refused, or null.
 * @param {Record<string, unknown>} before @param {Record<string, unknown>} after @param {number} version
 */
export function recordRefusal(before, after, version) {
  const body = (/** @type {Record<string, unknown>} */ g) => JSON.stringify({ ...g, shotCodeVersion: undefined });
  return body(before) !== body(after) && before.shotCodeVersion === version
    ? `the physics changed but shot-code VERSION is still ${version}: bump VERSION in src/app/shotcode.js and say why in its format comment`
    : null;
}
if (process.env.GOLDEN_RECORD === '1') {
  const before = json(golden);
  for (const [k, f] of Object.entries(scen)) { const w = f(); golden[k] = dump(w, run(w)); const e = f(); golden['events:' + k] = dump(e, runEvents(e)); }
  const b = PP.makeBall(0, 1, 0.3); b.vx = 0.7; b.vy = -1.2; b.wx = 10; b.wz = -20; PP.resolveCushion(P0, b, 0, 1);
  golden.cushion = json({ vx: b.vx, vy: b.vy, wx: b.wx, wy: b.wy, wz: b.wz });
  const s = PP.makeBall(0, 1, 0.5); const r = PP.strike(P0, s, { phi: 0.3, theta: 0.2, a: 0.62, b: -0.1, V: 3 });
  golden.strikeMiscue = json({ r, vx: s.vx, vy: s.vy, wx: s.wx, wy: s.wy, wz: s.wz });
  const refused = recordRefusal(before, golden, VERSION);
  if (refused) throw new Error(`not re-recorded: ${refused}`);
  golden.shotCodeVersion = VERSION;
  writeFileSync(FIXTURE, JSON.stringify(golden));
}
test('golden: the fixture was recorded under the current shot-code VERSION', () => assert.equal(golden.shotCodeVersion, VERSION,
  'the fixture and src/app/shotcode.js VERSION disagree: re-record the fixture after bumping VERSION (.claude/rules/physics.md)'));
test('golden: a re-record that changes the physics is refused unless VERSION moved (planted faults)', () => {
  const g = { a: 1, shotCodeVersion: 3 };
  assert.match(recordRefusal(g, { ...g, a: 2 }, 3) ?? '', /bump VERSION/, 'changed physics, same VERSION');
  assert.equal(recordRefusal(g, { ...g, a: 2 }, 4), null, 'changed physics, new VERSION');
  assert.equal(recordRefusal(g, { ...g }, 3), null, 'nothing changed');
  assert.equal(recordRefusal({ a: 1 }, { a: 1, shotCodeVersion: 3 }, 3), null, 'first stamp of the version');
});
for (const [k, f] of Object.entries(scen)) {
  test(`golden: ${k} reproduces the recorded run exactly`, () => { const w = f(); assert.deepEqual(dump(w, run(w)), golden[k]); });
  test(`golden: ${k} in the event solver, as played, reproduces its recorded run exactly`, () => { const w = f(); assert.deepEqual(dump(w, runEvents(w)), golden['events:' + k]); });
}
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
