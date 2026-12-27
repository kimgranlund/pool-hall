// Smooth playback (app/playback.js): a frame shows the balls at its exact time, between two of the shot's 2 ms samples.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as PP from '../src/physics/index.js';
import { pack, STRIDE } from '../src/physics/shot.js';
import { showBetween } from '../src/app/playback.js';
import { handle } from '../src/app/sim-worker.js';
import { workerSim } from '../src/app/worker-sim.js';
import { createReplay } from '../src/app/replay.js';
import { must } from './builders.js';

const P = PP.DEFAULT_PARAMS;
/** One sample of these balls. @param {import('../src/contracts').BallState[]} balls @returns {[Float32Array, number]} */
const sampleOf = balls => { const d = new Float32Array(balls.length*STRIDE); pack(d, 0, balls); return [d, 0]; };
/** A ball turned by angle `t` about the x axis. @param {number} id @param {number} x @param {number} t */
const turnedBall = (id, x, t) => { const b = PP.makeBall(id, x, 0.5); b.Q = [1, 0, 0, 0, Math.cos(t), -Math.sin(t), 0, Math.sin(t), Math.cos(t)]; return b; };

test('playback: between two samples a ball is part of the way along and part of the way round', () => {
  const a = turnedBall(1, 1, 0), b = turnedBall(1, 1.016, 0.56); b.z = 0.01;   // the most a ball turns in 2 ms on a hard break
  const into = [PP.makeBall(1, 0, 0)];
  showBetween(sampleOf([a]), sampleOf([b]), 0.5, into);
  assert.ok(Math.abs(into[0].x - 1.008) < 1e-6 && Math.abs(into[0].z - 0.005) < 1e-6);
  const Q = into[0].Q, want = turnedBall(1, 1, 0.28).Q;
  Q.forEach((v, i) => assert.ok(Math.abs(v - want[i]) < 1e-6, `Q[${i}] ${v}, not ${want[i]}: a rotation, not a shrunken blend`));
});

test('playback: a resting ball, a ball on the sample and one with no next sample are the sample exactly', () => {
  const a = [turnedBall(1, 1, 0.7), turnedBall(2, 1.5, 0.3)], b = [turnedBall(1, 1, 0.7), turnedBall(2, 1.51, 0.4)];
  const exact = [PP.makeBall(1, 0, 0), PP.makeBall(2, 0, 0)], into = [PP.makeBall(1, 0, 0), PP.makeBall(2, 0, 0)];
  showBetween(sampleOf(a), null, 0.5, exact);
  showBetween(sampleOf(a), sampleOf(b), 0.3, into);
  assert.deepEqual(into[0], exact[0], 'the ball at rest is not redrawn for rounding');
  assert.notDeepEqual(into[1], exact[1]);
  showBetween(sampleOf(a), sampleOf(b), 0, into);
  assert.deepEqual(into, exact);
});

test('playback: a ball that drops before the next sample stays where it was until then', () => {
  const a = PP.makeBall(1, 1, 0.5), b = PP.makeBall(1, 1.01, 0.5); b.on = false; b.pocket = 2;
  const into = [PP.makeBall(1, 0, 0)];
  showBetween(sampleOf([a]), sampleOf([b]), 0.9, into);
  assert.equal(into[0].on, true); assert.equal(into[0].x, 1); assert.equal(into[0].pocket, null);
});

/** Largest difference of one frame's step from the mean of the five round it, as a fraction. @param {number[]} xs */
function unevenness(xs) {
  const s = xs.slice(1).map((x, i) => x - xs[i]); let worst = 0;
  assert.ok(s.length > 40, `${s.length} steps`);
  for (let i = 2; i < s.length - 2; i++) worst = Math.max(worst, Math.abs(s[i]*5/(s[i-2] + s[i-1] + s[i] + s[i+1] + s[i+2]) - 1));
  return worst;
}

test('playback: a rolling ball moves evenly from frame to frame, live and in slow motion, at 60 and 120 Hz', () => {
  // showing the last sample instead made one step up to 10% (live, 60 Hz), 19% (live, 120 Hz) and 67% (¼ speed, 120 Hz) out
  const rolling = (/** @type {readonly import('../src/contracts').BallState[]} */ b) => b[0].x < 2.3 && b[0].vx > 0.3;
  for (const hz of [60, 120]) {
    /** @type {import('../src/app/worker-sim.js').WorkerLike} */
    const w = { onmessage: null, onerror: null, postMessage(m) { handle(structuredClone(m), r => must(w.onmessage)(new MessageEvent('message', { data: r }))); }, terminate() {} };
    const replay = createReplay(), sim = workerSim({ spawn: () => w, onShot: t => replay.record(t) });
    const world = PP.createWorld({ balls: [PP.makeBall(0, 0.3, P.W/2)] });
    sim.load(P, world.table, world.balls); sim.strike({ phi: 0, theta: 0, a: 0, b: 0, V: 2 });
    /** @type {number[]} */ const live = [];
    for (let f = sim.advance(1/hz, 1); rolling(f.balls); f = sim.advance(1/hz, 1)) live.push(f.balls[0].x);
    assert.ok(unevenness(live) < 0.02, `live at ${hz} Hz: ${unevenness(live)}`);
    replay.play(0, 0.25);
    /** @type {number[]} */ const slow = [], none = /** @type {any} */ ({});
    for (let m = must(replay.frame(none, 1/hz)); rolling(m.balls); m = must(replay.frame(none, 1/hz))) slow.push(m.balls[0].x);
    assert.ok(unevenness(slow) < 0.02, `quarter speed at ${hz} Hz: ${unevenness(slow)}`);
  }
});
