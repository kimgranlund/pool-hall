// The computer player: geometry, aim correction, the search, and the driver playing through the
// controller. Search tests use set-up tables, so each answer is checkable by hand.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as PP from '../src/physics/index.js';
import { newGame } from '../src/rules/index.js';
import { seeded } from '../src/rng.js';
import { potLines, leave } from '../src/app/ai/geometry.js';
import { evaluate, playOut } from '../src/app/ai/evaluate.js';
import { LEVELS, chooseOption, noiseRows, plan, planSigma } from '../src/app/ai/plan.js';
import { evalLocal, createPool } from '../src/app/ai/pool.js';
import { createDriver, pullFor } from '../src/app/ai/driver.js';
import { handleAi } from '../src/app/ai-worker.js';
import { createController, cueSpeed } from '../src/app/controller.js';

const P = PP.DEFAULT_PARAMS, { R, L, W } = P, table = PP.buildTable(P, PP.POCKETS.regulation);
/** A 9-ball table after the break with these balls, Player 2 to shoot. */
function nineState(/** @type {[number, number, number][]} */ spec, over = {}) {
  const m = newGame('nine', { params: P, rng: seeded(1) }, table).state;
  const balls = spec.map(([id, x, y]) => PP.makeBall(id, x, y));
  return { params: P, table, balls, match: { ...m, brk: false, inHand: 'none', turn: 1, ...over } };
}
const corner = table.pockets.find(p => p.kind === 'corner' && p.x > L/2 && p.y > W/2);

test('ai geometry: a straight-in pot is found, ghost one ball width short of the object ball', () => {
  const o = PP.makeBall(1, corner.mx - 0.5/Math.SQRT2, corner.my - 0.5/Math.SQRT2), cx = o.x - 0.6/Math.SQRT2, cy = o.y - 0.6/Math.SQRT2;
  const lines = potLines(P, table, [PP.makeBall(0, cx, cy), o], cx, cy, o);
  const l = lines.find(l => l.pocket === corner.i && l.kind === 'direct');
  assert.ok(l, 'line to the corner');
  assert.ok(l.cut < 0.02 && Math.abs(Math.hypot(l.ghost[0] - o.x, l.ghost[1] - o.y) - 2*R) < 1e-9 && l.p > 0.7, `cut ${l.cut}, p ${l.p}`);
});

test('ai geometry: a ball in the way blocks the pot', () => {
  const o = PP.makeBall(1, corner.mx - 0.5/Math.SQRT2, corner.my - 0.5/Math.SQRT2), cx = o.x - 0.6/Math.SQRT2, cy = o.y - 0.6/Math.SQRT2;
  const block = PP.makeBall(5, o.x + 0.25/Math.SQRT2, o.y + 0.25/Math.SQRT2);
  assert.ok(!potLines(P, table, [PP.makeBall(0, cx, cy), o, block], cx, cy, o).some(l => l.pocket === corner.i && l.kind === 'direct'));
});

test('ai geometry: ball in hand leaves more than a long thin cut', () => {
  const s = nineState([[0, 0.3, 0.2], [1, 2.0, 1.0], [9, 1.5, 0.6]]);
  assert.ok(leave(P, table, s.balls, [1], { inHand: true }) > leave(P, table, s.balls, [1]));
});

test('ai aim: with side spin, the corrected aim sends the object ball along the wanted line', () => {
  const s = nineState([[0, 1.0, 0.4], [1, 1.6, 0.7], [9, 0.5, 1.0]]);
  const o = s.balls[1], dir = /** @type {[number, number]} */ ([Math.SQRT1_2, Math.SQRT1_2]);
  const gx = o.x - 2*R*dir[0], gy = o.y - 2*R*dir[1], phi0 = Math.atan2(gy - 0.4, gx - 1.0);
  const t = { place: null, phi: phi0, theta: 0, a: 0.4, b: 0.2, V: 2, picks: { ball: 1, pocket: null }, refine: { id: 1, dir }, noise: [] };
  const r = evaluate(s, t);
  // departure with the raw and the corrected aim
  const dep = phi => { const w = PP.createWorld({ params: P, table, balls: s.balls.map(PP.cloneBall) }); PP.strike(P, w.balls[0], { ...t, phi });
    while (!w.events.some(e => e.type === 'ball')) PP.step(w); const b = w.balls[1]; return Math.atan2(b.vy, b.vx) - Math.PI/4; };
  assert.ok(Math.abs(dep(r.phi)) < 1e-4 && Math.abs(dep(phi0)) > 3e-3, `raw error ${dep(phi0).toExponential(2)} rad, corrected ${dep(r.phi).toExponential(2)} rad`);
});

test('ai search: with an easy 1 in the corner it plays the pot and keeps the table', async () => {
  const s = nineState([[0, corner.mx - 1.0, corner.my - 0.5], [1, corner.mx - 0.45, corner.my - 0.25], [9, 1.2, 0.3], [5, 0.6, 1.0]]);
  const p = await plan(s, 'club', evalLocal, seeded(3));
  assert.equal(p.picks.ball, 1);
  const { st } = playOut(s, s.balls.map(PP.cloneBall), p, p.picks);
  assert.ok(p.kind === 'pot' && st.turn === 1 && st.winner == null, `${p.kind}: ${st.msg}`);
});

test('ai search: the 9 on a straight line wins the rack', async () => {
  const s = nineState([[0, corner.mx - 0.9, corner.my - 0.45], [9, corner.mx - 0.4, corner.my - 0.2]]);
  const p = await plan(s, 'club', evalLocal, seeded(4));
  // the plan's value is a mean over six fresh strokes at club error (652 to 1000 over search seeds 1 to 12), so its
  // worth is checked on 200 strokes: the stroke struck exactly wins, and struck with club error it wins 85% or more
  const { st } = playOut(s, s.balls.map(PP.cloneBall), p, p.picks);
  assert.ok(p.picks.ball === 9 && p.value > 500 && st.winner === 1, `value ${p.value}: ${st.msg}`);
  const [r] = await evalLocal(s, [{ ...p, refine: null, noise: noiseRows(planSigma(LEVELS.club, p.V), 201, seeded(9)).slice(1) }]);
  assert.ok(r.kept >= 0.85, `won ${r.kept} of 200 strokes`);
});

test('ai search: a hidden 1 is reached legally, not fouled', async () => {
  // cue frozen behind a wall of balls, 1 on the far side
  const wall = [2, 3, 4, 5, 6, 7].map((id, i) => /** @type {[number, number, number]} */ ([id, 1.0, 0.52 + (i - 2.5)*2.05*R]));
  const s = nineState([[0, 0.8, 0.52], ...wall, [1, 1.3, 0.52], [9, 2.2, 1.0]]);
  const p = await plan(s, 'club', evalLocal, seeded(5));
  const { st } = playOut(s, s.balls.map(PP.cloneBall), p, p.picks);
  assert.ok(!/foul/i.test(st.msg), `${p.kind}, phi ${p.phi.toFixed(3)}: ${st.msg}`);
});

test('ai search: ball in hand is placed inside the zone and used', async () => {
  const s = nineState([[0, 0.3, 0.3], [1, 1.8, 0.9], [9, 1.0, 0.4]], { inHand: 'kitchen' });
  const p = await plan(s, 'club', evalLocal, seeded(6));
  assert.ok(p.place && p.place[0] <= L/4 && p.place[0] >= R, `placed at ${p.place}`);
});

test('ai choices: every offered option is answered with one of its ids', () => {
  const s = nineState([[0, 0.3, 0.3], [1, 1.8, 0.9]], { choice: { prompt: 'Shoot or give?', options: [{ id: 'take', label: 'Shoot' }, { id: 'give', label: 'Give' }] } });
  assert.ok(['take', 'give'].includes(chooseOption(s)));
});

test('ai driver: the pull it sets gives the planned cue speed', () => {
  for (const V of [0.5, 1.7, 4.2, 6]) assert.ok(Math.abs(cueSpeed(pullFor(V, false), false) - V) < 1e-6, `V ${V}`);
  assert.ok(Math.abs(cueSpeed(pullFor(9.5, true), true) - 9.5) < 1e-6);
});

test('ai worker protocol: the worker answers a batch in order, and errors come back as errors', () => {
  const s = nineState([[0, 0.8, 0.4], [1, 1.6, 0.7], [9, 0.5, 1.0]]);
  const t = (phi) => ({ place: null, phi, theta: 0, a: 0, b: 0, V: 1.5, picks: { ball: 1, pocket: null }, refine: null, noise: [] });
  const r = handleAi(structuredClone({ id: 7, state: s, tasks: [t(0.3), t(2)] }));
  assert.ok('results' in r && r.id === 7 && r.results.length === 2);
  const bad = handleAi({ id: 8, state: /** @type {any} */ ({}), tasks: [t(0)] });
  assert.ok('error' in bad);
});

test('ai pool: with no worker it evaluates on this thread', async () => {
  const pool = createPool();
  assert.equal(pool.kind(), 'thread');
  const s = nineState([[0, 0.8, 0.4], [1, 1.6, 0.7], [9, 0.5, 1.0]]);
  const r = await pool.evalBatch(s, [{ place: null, phi: 0.36, theta: 0, a: 0, b: 0, V: 1.5, picks: { ball: 1, pocket: null }, refine: null, noise: [] }]);
  assert.equal(r.length, 1);
});

test('ai driver: Player 2 breaks, then shoots on its turns through the controller', async () => {
  const c = createController({ game: 'nine', seed: 21 });
  const d = createDriver(c, { evalBatch: evalLocal, seat: 1, showMs: 0, wait: async () => {} });
  c.setAim(0.002); c.beginPull(); c.setPull(0.45); c.endPull();   // Player 1 breaks
  while (c.model().mode === 'run') c.tick(1/30);
  d.setLevel('club');
  let p2shots = 0;
  for (let i = 0; i < 400 && p2shots < 3; i++) {
    const m = c.model();
    if (m.match.winner != null) break;
    if (m.match.turn === 0) {   // Player 1 just taps the lowest ball softly
      if (m.match.choice) { c.choose(m.match.choice.options[0].id); continue; }
      const cue = m.balls.find(b => b.id === 0), lo = m.balls.filter(b => b.on && b.id).sort((a, b) => a.id - b.id)[0];
      c.setAim(Math.atan2(lo.y - cue.y, lo.x - cue.x)); c.setPull(0.08); c.fire(); while (c.model().mode === 'run') c.tick(1/30); continue;
    }
    d.tick(); for (let k = 0; k < 2000 && d.thinking(); k++) await new Promise(r => setTimeout(r, 1));
    if (c.model().mode === 'run') { p2shots++; while (c.model().mode === 'run') c.tick(1/30); }
  }
  assert.ok(p2shots >= 1 || c.model().match.winner != null, `Player 2 shot ${p2shots} times: ${c.model().match.msg}`);
  d.setLevel(null); assert.equal(d.thinking(), false);
});

test('ai driver: a plan dropped while it thinks or shows its aim is never played, and the next tick plans again', async () => {
  for (const stage of ['thinking', 'showing']) {
    const c = createController({ game: 'nine', seed: 21 });
    /** @type {() => void} */ let drop = () => {};
    const evalBatch = (/** @type {any} */ s, /** @type {any} */ t) => { if (stage === 'thinking') drop(); return evalLocal(s, t); };
    const d = createDriver(c, { evalBatch, seat: 0, showMs: 0, wait: async () => { if (stage === 'showing') drop(); } });
    const settle = async () => { for (let k = 0; k < 4000 && d.thinking(); k++) await new Promise(r => setTimeout(r, 1)); };
    let dropped = 0; drop = () => { dropped++; d.drop(); };
    d.setLevel('club'); d.tick(); await settle();
    assert.ok(dropped > 0 && !d.thinking(), stage); assert.equal(c.model().mode, 'aim', `dropped while ${stage}, not played`);
    drop = () => {}; d.tick(); await settle();
    assert.equal(c.model().mode, 'run', `played after a drop while ${stage}`);
  }
});

test('ai driver: a jump cue left in hand by the last cue angle is put down before planning, so it fires the cue it planned with', async () => {
  const c = createController({ game: 'nine', seed: 21 });
  const planned = new Set(); const spy = (/** @type {any} */ st, /** @type {any} */ tasks) => { planned.add(st.params.cueOz); return evalLocal(st, tasks); };
  const d = createDriver(c, { evalBatch: spy, seat: 1, showMs: 0, wait: async () => {} });
  c.setAim(0.002); c.beginPull(); c.setPull(0.45); c.endPull(); while (c.model().mode === 'run') c.tick(1/30);
  for (let i = 0; i < 20 && c.model().match.turn !== 1; i++) {   // Player 1 taps until Player 2 is to shoot
    const m = c.model(); if (m.match.choice) { c.choose(m.match.choice.options[0].id); continue; }
    c.setAim(Math.PI); c.setPull(0.02); c.fire(); while (c.model().mode === 'run') c.tick(1/30);
  }
  assert.equal(c.model().match.turn, 1);
  c.setElevation(30); assert.equal(c.model().cueSlot, 'jump', 'the jump cue is in hand');
  d.setLevel('club'); d.tick(); for (let k = 0; k < 4000 && d.thinking(); k++) await new Promise(r => setTimeout(r, 1));
  const s = c.model().lastStrike;
  assert.ok(s && s.slot !== 'jump', `fired with ${s?.cue} (${s?.slot})`);
  assert.deepEqual([...planned], [c.model().params.cueOz], `planned with ${[...planned]} oz, fired with ${c.model().params.cueOz} oz`);
  d.setLevel(null);
});
