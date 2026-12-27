// Option C, stage one: the whole shot simulated ahead (physics/shot.js), sent through the worker
// protocol (app/sim-worker.js) and played back by the worker SimPort (app/worker-sim.js).
// The checks: the end state through the worker path is the same event-solver run in this thread bit for bit
// (2 ms advance calls, as runShot makes them), every sample is the in-thread state at that time, and a match played through the worker port ends exactly where
// the in-thread port ends; each chunk carries the events logged in its samples, and joined they are the end's.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as PP from '../src/physics/index.js';
import { runShot, unpack, SAMPLE_EVERY } from '../src/physics/shot.js';
import { handle } from '../src/app/sim-worker.js';
import { workerSim } from '../src/app/worker-sim.js';
import { inThreadSim } from '../src/app/sim-port.js';
import { createController } from '../src/app/controller.js';

const golden = JSON.parse(readFileSync(new URL('./fixtures/physics-golden.json', import.meta.url), 'utf8'));
const P0 = PP.DEFAULT_PARAMS, { R, L, W } = P0;
const json = v => JSON.parse(JSON.stringify(v));

/** same racks and strokes as tests/golden.test.js */
function rackBalls(order, rows) {
  const balls = [PP.makeBall(0, L/4, W/2)], gap = 5e-5;
  let i = 0; rows.forEach((n, r) => { for (let j = 0; j < n; j++) { const id = order[i++]; if (id != null) balls.push(PP.makeBall(id, 3*L/4 + r*Math.sqrt(3)*(R+gap), W/2 + (j - (n-1)/2)*2*(R+gap))); } });
  return balls;
}
const scen = {
  break8: () => { const w = PP.createWorld({ balls: rackBalls([1,9,2,10,8,3,11,7,14,4,5,13,15,6,12], [1,2,3,4,5]) }); PP.strike(w.params, w.balls[0], { phi: 0.003, theta: 0, a: 0, b: 0.05, V: 8 }); return w; },
  break9side: () => { const w = PP.createWorld({ balls: rackBalls([1,2,3,4,9,5,6,7,8], [1,2,3,2,1]) }); const c = w.balls[0], one = w.balls[1]; c.y = W/2 - 0.073;
    PP.strike(w.params, c, { phi: Math.atan2(one.y - 0.024 - c.y, one.x - 0.049 - c.x), theta: 0, a: 0, b: 0, V: 4 }); return w; },
  masse: () => { const w = PP.createWorld({ balls: [PP.makeBall(0, 0.5, 0.635)] }); PP.strike(w.params, w.balls[0], { phi: 0, theta: 70*Math.PI/180, a: 0.35, b: -0.1, V: 2.5 }); return w; },
  englishRails: () => { const w = PP.createWorld({ pockets: PP.POCKETS.protight, balls: [PP.makeBall(0, 0.8, 0.635), PP.makeBall(5, 2.0, 0.3)] }); PP.strike(w.params, w.balls[0], { phi: -1.1, theta: 0, a: 0.45, b: 0.2, V: 5 }); return w; },
};
const dump = end => json({ steps: end.steps, balls: end.balls.map(b => ({ id: b.id, x: b.x, y: b.y, vx: b.vx, vy: b.vy, wx: b.wx, wy: b.wy, wz: b.wz, Q: b.Q, on: b.on, pocket: b.pocket })), events: end.events.map(e => ({ type: e.type, t: e.t, ids: e.ids, pocket: e.type === 'pocket' ? e.pocket : null })) });

/** Run a request through the worker handler, with a structured clone each way as postMessage does. */
function viaWorker(w) {
  const chunks = [];
  handle(structuredClone({ job: 1, params: w.params, table: w.table, balls: w.balls }), r => { assert.ok(!('error' in r), r.error); chunks.push(structuredClone(r.chunk)); });
  return chunks;
}

/** The same shot in this thread: the event solver in 2 ms calls until nothing moves. */
const inThread = (/** @type {() => any} */ f) => { const w = f(); let steps = 0; while (PP.anyMoving(w)) { PP.advance(w, SAMPLE_EVERY*PP.H); steps += SAMPLE_EVERY; } return { steps, balls: w.balls, events: w.events }; };
for (const [k, f] of Object.entries(scen)) {
  test(`shot worker: ${k} ends exactly where the in-thread run ends`, () => {
    const chunks = viaWorker(f()), end = chunks.at(-1).end;
    assert.ok(end, 'last chunk carries the end');
    assert.deepEqual(dump(end), dump(inThread(f)));
    // and near the fixed-step golden run (the solvers agree to a few mm on a break, which is chaotic)
    const g = golden[k], gap = Math.max(...end.balls.map((/** @type {any} */ b, /** @type {number} */ i) => b.on !== g.balls[i].on ? Infinity : b.on ? Math.hypot(b.x - g.balls[i].x, b.y - g.balls[i].y) : 0));
    assert.ok(gap < (k.startsWith('break') ? 0.05 : 0.002), `${k}: ${(gap*1000).toFixed(2)} mm from the stepper's golden run`);
    assert.ok(chunks.slice(0, -1).every(c => c.end === null), 'only the last chunk ends the shot');
    let s = 0; for (const c of chunks) { assert.equal(c.start, s); s += c.count; }
  });
}

// Each chunk carries the events up to its last sample, so the page can sound the break while it is still being simulated.
const jump = () => { const w = PP.createWorld({ balls: [PP.makeBall(0, 0.5, 0.635), PP.makeBall(1, 0.75, 0.635)] }); PP.strike(w.params, w.balls[0], { phi: 0, theta: 45*Math.PI/180, a: 0, b: 0, V: 5 }); return w; };
for (const [k, f] of Object.entries({ ...scen, jump })) {
  test(`shot worker: ${k}: the chunks' events, joined in order, are the end's events, each in the chunk its time falls in`, () => {
    // as the worker sends them, and in chunks of 3 samples so that many chunk edges fall beside a contact
    const tiny = []; runShot(f(), c => tiny.push(structuredClone(c)), { first: 2, size: 3 });
    for (const chunks of [viaWorker(f()), tiny]) {
      const end = chunks.at(-1).end, dt = SAMPLE_EVERY*PP.H;
      assert.ok(chunks.every(c => Array.isArray(c.events)), 'every chunk has an events list');
      assert.deepEqual(json(chunks.flatMap(c => c.events)), json(end.events));
      let before = -Infinity;
      for (const c of chunks) {
        const last = c.end ? Infinity : (c.start + c.count - 1)*dt;
        for (const e of c.events) assert.ok(e.t > before - 1e-9 && e.t <= last + 1e-9, `${e.type} at ${e.t} s in samples ${c.start} to ${c.start + c.count - 1}`);
        before = last;
      }
      assert.ok(end.events.length > 0, 'the shot logged events');
    }
  });
}

test('shot worker: the break\'s first contacts arrive before the shot has finished simulating', () => {
  const chunks = viaWorker(scen.break8()), at = chunks.findIndex(c => c.events.some(e => e.type === 'ball'));
  assert.ok(at >= 0 && at < chunks.length - 1, `first ball contact in chunk ${at} of ${chunks.length}`);
  // control: the end alone, as before this change, carries them only with the last chunk
  assert.ok(chunks.at(-1).end.events.some(e => e.type === 'ball'));
});

test('shot worker: sample k is the in-thread state after k*4 substeps (float32)', () => {
  const chunks = viaWorker(scen.break8()), ref = scen.break8(), into = ref.balls.map(PP.cloneBall);
  const f = Math.fround; let steps = 0, checked = 0;
  for (const c of chunks) for (let i = 0; i < c.count; i++) {
    const k = c.start + i, target = Math.min(k*SAMPLE_EVERY, chunks.at(-1).end.steps);
    while (steps < target) { PP.advance(ref, SAMPLE_EVERY*PP.H); steps += SAMPLE_EVERY; }
    if (k % 37 && k !== c.start) continue;          // every 37th sample and every chunk start
    unpack(c.data, i, into);
    ref.balls.forEach((b, j) => {
      const s = into[j];
      assert.deepEqual([s.x, s.y, s.vx, s.vy, s.wx, s.wy, s.wz, ...s.Q, s.on, s.pocket], [f(b.x), f(b.y), f(b.vx), f(b.vy), f(b.wx), f(b.wy), f(b.wz), ...b.Q.map(f), b.on, b.pocket], `sample ${k} ball ${b.id}`);
    });
    checked++;
  }
  assert.ok(checked > 20, `${checked} samples checked`);
});

test('shot worker: the first chunk is small, so playback can start at once', () => {
  const chunks = viaWorker(scen.break8());
  assert.ok(chunks[0].count <= 16 && chunks.length > 3, `first ${chunks[0].count} samples, ${chunks.length} chunks`);
});

/** A stand-in Worker: runs the real handler a tick later, with cloned messages. */
function fakeWorker() {
  const w = { onmessage: null, onerror: null, dead: false,
    postMessage(m) { const req = structuredClone(m); setImmediate(() => { if (!w.dead) handle(req, r => setImmediate(() => !w.dead && w.onmessage?.({ data: structuredClone(r) }))); }); },
    terminate() { w.dead = true; } };
  return w;
}
const tickUntilRest = async c => { let n = 0; while (c.model().mode === 'run' && n++ < 40000) { c.tick(1/60); await new Promise(r => setImmediate(r)); } return n; };
const tickSync = c => { let n = 0; while (c.model().mode === 'run' && n++ < 40000) c.tick(1/60); };
const breakShot = c => { c.setAim(0.002); c.beginPull(); c.setPull(0.4); return c.endPull(); };
const pos = c => c.model().balls.map(b => [b.id, b.x, b.y, b.on, b.pocket]);

test('worker port: a match plays to the same table and referee call as the in-thread port', async () => {
  for (const game of ['nine', 'eight']) {
    const a = createController({ game, seed: 11, sim: inThreadSim() });
    const sim = workerSim({ spawn: fakeWorker }), b = createController({ game, seed: 11, sim });
    assert.equal(sim.kind(), 'worker');
    for (let shot = 0; shot < 3; shot++) {
      assert.ok(breakShot(a) && breakShot(b), `${game} shot ${shot} struck`);
      tickSync(a); await tickUntilRest(b);
      assert.deepEqual(pos(b), pos(a), `${game} shot ${shot}: balls at rest`);
      assert.deepEqual(json(b.model().match), json(a.model().match), `${game} shot ${shot}: match state`);
      if (a.model().match.winner != null || a.model().match.choice) break;
    }
  }
});

test('worker port: waits without skipping while the worker has sent nothing', () => {
  const held = { onmessage: null, onerror: null, postMessage() {}, terminate() {} };
  const sim = workerSim({ spawn: () => held }), c = createController({ game: 'nine', seed: 2, sim });
  breakShot(c);
  for (let i = 0; i < 5; i++) c.tick(1/60);
  const m = c.model();
  assert.equal(m.mode, 'run'); assert.equal(m.simDt, 0);
});

test('worker port: no worker, or a failing one, falls back to this thread', async () => {
  const none = workerSim(), c1 = createController({ game: 'nine', seed: 3, sim: none });
  assert.equal(none.kind(), 'thread');
  breakShot(c1); tickSync(c1); assert.equal(c1.model().mode, 'aim');

  const warn = console.warn; console.warn = () => {};
  try {
    const bad = { onmessage: null, onerror: null, postMessage() { setImmediate(() => bad.onerror?.({ preventDefault() {} })); }, terminate() {} };
    const sim = workerSim({ spawn: () => bad }), c2 = createController({ game: 'nine', seed: 3, sim }), ref = createController({ game: 'nine', seed: 3 });
    breakShot(c2); breakShot(ref); tickSync(ref);
    await tickUntilRest(c2);
    assert.equal(sim.kind(), 'thread');
    assert.deepEqual(pos(c2), pos(ref));
  } finally { console.warn = warn; }
});

test('worker port: every frame shows the balls at its exact time, between two samples, and simDt is the play covered', () => {
  const sync = { onmessage: null, onerror: null, postMessage(m) { handle(structuredClone(m), r => sync.onmessage({ data: r })); }, terminate() {} };
  const w0 = scen.break8(), sim = workerSim({ spawn: () => sync });
  // load the resting rack, strike as the controller does, then compare each frame with a reference world
  const rest = scen.break8(); rest.balls[0].vx = rest.balls[0].vy = rest.balls[0].wx = rest.balls[0].wy = rest.balls[0].wz = 0;
  sim.load(w0.params, w0.table, rest.balls);
  sim.strike({ phi: 0.003, theta: 0, a: 0, b: 0.05, V: 8 });
  // the reference: the same shot at every sample, `now` the last one at or before the frame and `next` the one after
  const ref = scen.break8(), DT = SAMPLE_EVERY*PP.H, state = () => ref.balls.map(b => ({ x: b.x, y: b.y, on: b.on }));
  let now = state(), next = now, k = -1, pos = 0, time = 0, frames = 0, fr;
  do {
    const scale = frames % 3 ? 1 : 0.2;
    fr = sim.advance(1/60, scale); time += scale/60;
    pos += Math.round(fr.simDt/PP.H); frames++;
    if (!fr.moving) break;
    assert.ok(Math.abs(pos*PP.H - time) < PP.H + 1e-9, `frame ${frames}: simDt adds up to the time played`);
    while (k < Math.floor(time/DT + 1e-9)) { now = next; if (PP.anyMoving(ref)) PP.advance(ref, DT); next = state(); k++; }
    const f = time/DT - k;
    now.forEach((b, j) => {
      const s = fr.balls[j], e = next[j], held = !b.on || !e.on;
      assert.equal(s.on, b.on, `frame ${frames} ball ${j}`);
      const x = held ? b.x : b.x + (e.x - b.x)*f, y = held ? b.y : b.y + (e.y - b.y)*f;
      assert.ok(Math.hypot(s.x - x, s.y - y) < 1e-6, `frame ${frames} ball ${j}: ${s.x}, ${s.y} is not ${x}, ${y}`);
    });
  } while (frames < 5000);
  assert.ok(!fr.moving && frames > 100, `${frames} frames`);
  while (PP.anyMoving(ref)) PP.advance(ref, DT);
  assert.deepEqual(fr.balls.map(b => [b.x, b.y, b.on]), ref.balls.map(b => [b.x, b.y, b.on]), 'and it ends exactly at rest');
});
