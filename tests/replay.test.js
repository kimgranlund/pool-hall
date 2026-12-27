// Shot replay: what it shows is what live play showed, at any rate, and it scrubs and ends cleanly.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handle } from '../src/app/sim-worker.js';
import { workerSim } from '../src/app/worker-sim.js';
import { createReplay, KEEP } from '../src/app/replay.js';
import { createController } from '../src/app/controller.js';
import { must, playOut } from './builders.js';

/** A controller on a synchronous stand-in worker, recording into a replay. */
function setup(seed = 3) {
  const replay = createReplay();
  /** @type {import('../src/app/worker-sim.js').WorkerLike} */
  const w = { onmessage: null, onerror: null, postMessage(m) { handle(structuredClone(m), r => must(w.onmessage)(new MessageEvent('message', { data: structuredClone(r) }))); }, terminate() {} };
  const c = createController({ game: 'nine', seed, sim: workerSim({ spawn: () => w, onShot: t => replay.record(t) }) });
  return { c, replay };
}
// float32: replay holds the 2 ms samples in float32; live play shows the exact rest state at the end
const xy = (/** @type {readonly import('../src/contracts').BallState[]} */ balls) => balls.map(b => [b.id, Math.fround(b.x), Math.fround(b.y), b.on]);

test('replay: at 1x it shows the same frames live play showed', () => {
  const { c, replay } = setup();
  c.setAim(0.002); c.beginPull(); c.setPull(0.4); c.endPull();
  /** @type {ReturnType<typeof xy>[]} */ const live = [];
  while (c.model().mode === 'run') { c.tick(1/60); live.push(xy(c.model().balls)); }
  assert.equal(replay.count(), 1);
  assert.ok(replay.play(0, 1));
  const m = c.model(), shown = [];
  for (let i = 0; i < live.length; i++) shown.push(xy(must(replay.frame(m, 1/60)).balls));
  // the last live frame is the exact rest state, which replay shows from the end too
  assert.deepEqual(shown.at(-1), live.at(-1));
  // before it, between two samples: live and replay add their frame times up in a different order, so the last bit may differ
  shown.forEach((f, i) => f.forEach(([id, x, y, on], j) => {
    const [lid, lx, ly, lon] = live[i][j];
    assert.deepEqual([id, on], [lid, lon], `frame ${i}`);
    assert.ok(Math.hypot(Number(x) - Number(lx), Number(y) - Number(ly)) < 1e-6, `frame ${i} ball ${id}`);
  }));
});

test('replay: quarter speed takes four times the frames, and the end matches the table at rest', () => {
  const { c, replay } = setup(4);
  c.setAim(0.002); c.beginPull(); c.setPull(0.4); c.endPull();
  let n1 = 0; while (c.model().mode === 'run') { c.tick(1/60); n1++; }
  replay.play(0, 0.25);
  let n4 = 0, last; for (let f; (f = replay.frame(c.model(), 1/60)); n4++) last = f;
  assert.ok(Math.abs(n4 - 4*n1) <= 4 + 0.8*60, `${n1} live frames, ${n4} at quarter speed`);
  assert.deepEqual(xy(must(last).balls), xy(c.model().balls));
  assert.equal(replay.state().active, false, 'ends by itself');
});

test('replay: pause holds the frame, seek jumps, stop returns to live', () => {
  const { c, replay } = setup(5);
  c.setAim(0.002); c.beginPull(); c.setPull(0.4); c.endPull();
  playOut(c);
  replay.play(); replay.frame(c.model(), 0.5);
  replay.pause(); const a = xy(must(replay.frame(c.model(), 0.5)).balls), b = xy(must(replay.frame(c.model(), 0.5)).balls);
  assert.deepEqual(a, b); assert.ok(Math.abs(replay.state().t - 0.5) < 1e-9);
  replay.seek(0.5); const st = replay.state(); assert.ok(Math.abs(st.t - st.duration/2) < 1e-9);
  replay.seek(0); assert.notDeepEqual(xy(must(replay.frame(c.model(), 0)).balls), xy(c.model().balls), 'the start differs from the rest state');
  replay.stop(); assert.equal(replay.frame(c.model(), 1/60), null);
});

test(`replay: keeps the last ${KEEP} shots`, () => {
  const { c, replay } = setup(6);
  for (let i = 0; i < KEEP + 2; i++) {
    if (c.model().match.winner != null) c.nextRack();
    if (c.model().match.choice) c.choose(must(c.model().match.choice).options[0].id);
    c.setAim(i*0.7); c.setPull(0.05); c.fire(); while (c.model().mode === 'run') c.tick(1/30);
  }
  assert.equal(replay.count(), KEEP);
  assert.equal(replay.play(KEEP), false);
});
