// Sound events from the physics (src/app/sound.js): how hard each contact was, read from the samples, through both
// SimPorts and the replay. Expected speeds come from the shot as set up (a ball sent at a known speed), not from
// the code under test.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as PP from '../src/physics/index.js';
import { handle } from '../src/app/sim-worker.js';
import { workerSim } from '../src/app/worker-sim.js';
import { inThreadSim } from '../src/app/sim-port.js';
import { createController } from '../src/app/controller.js';
import { createReplay } from '../src/app/replay.js';
import { MAX_PER_FRAME, FALL, MERGE, soundFrame, FAST_MIN, createSoundTrack } from '../src/app/sound.js';
import { pack, STRIDE } from '../src/physics/shot.js';

const P = PP.DEFAULT_PARAMS, { R, L, W } = P;
/** a worker that answers at once, so a test can play a shot frame by frame */
const syncWorker = () => { const w = { onmessage: null, onerror: null, postMessage(m) { handle(structuredClone(m), r => w.onmessage({ data: structuredClone(r) })); }, terminate() {} }; return w; };
const ports = { thread: () => inThreadSim(), worker: () => workerSim({ spawn: syncWorker }) };

/** Strike `balls` (cue ball first) with `input` through `port`, play to rest at 60 fps, and return every frame's sounds. */
function play(port, balls, input, scale = 1) {
  port.load(P, PP.buildTable(P, PP.POCKETS.regulation), balls);
  port.strike(input);
  const frames = []; let f, n = 0;
  do { f = port.advance(1/60, scale); frames.push(f.sounds); } while (f.moving && n++ < 20000);
  return frames;
}
const all = frames => frames.flat();

for (const [name, mk] of Object.entries(ports)) {
  test(`sound (${name} port): a head-on hit sounds at the speed the cue ball arrives with`, () => {
    // the object ball 1 mm away, so the cue ball reaches it within one sample of the strike at about its launch speed
    for (const V of [1, 3]) {
      const balls = [PP.makeBall(0, 1, W/2), PP.makeBall(1, 1 + 2*R + 0.001, W/2)];
      const port = mk(); port.load(P, PP.buildTable(P, PP.POCKETS.regulation), balls);
      const launch = port.strike({ phi: 0, theta: 0, a: 0, b: 0, V }).launch;
      const s = []; let f; do { f = port.advance(1/60, 1); s.push(...f.sounds); } while (f.moving);
      const hit = s.find(e => e.kind === 'ball');
      assert.ok(hit, 'a ball contact sounds');
      assert.ok(Math.abs(hit.speed - launch)/launch < 0.02, `V ${V}: ${hit.speed.toFixed(3)} m/s against a launch of ${launch.toFixed(3)}`);
      assert.deepEqual(hit.ids.slice().sort(), [0, 1]);
      assert.ok(Math.abs(hit.x - (1 + R)/L) < 0.01, `pan ${hit.x}`);
      assert.equal(s[0].kind, 'strike'); assert.equal(s[0].t, 0); assert.equal(s[0].speed, V);
    }
  });

  test(`sound (${name} port): a harder stroke never sounds quieter`, () => {
    let prev = 0;
    for (const V of [0.5, 1, 1.5, 2, 3, 4, 5, 6]) {
      const hit = all(play(mk(), [PP.makeBall(0, 0.8, W/2), PP.makeBall(1, 1.4, W/2)], { phi: 0, theta: 0, a: 0, b: 0, V })).find(e => e.kind === 'ball');
      assert.ok(hit && hit.speed > prev, `V ${V}: ${hit?.speed} after ${prev}`);
      prev = hit.speed;
    }
  });

  test(`sound (${name} port): a ball sent straight at a cushion sounds at its speed into it`, () => {
    // straight up the table at the foot cushion, from 0.1 m away: it loses little to rolling before it gets there
    const balls = [PP.makeBall(0, L - R - 0.1, W/2)], port = mk();
    port.load(P, PP.buildTable(P, PP.POCKETS.regulation), balls);
    const launch = port.strike({ phi: 0, theta: 0, a: 0, b: 0, V: 2 }).launch;
    const s = []; let f; do { f = port.advance(1/60, 1); s.push(...f.sounds); } while (f.moving);
    const c = s.find(e => e.kind === 'cushion');
    assert.ok(c && c.speed < launch && c.speed > 0.9*launch, `${c?.speed} m/s against a launch of ${launch}`);
    assert.ok(c.x > 0.95, `pan ${c.x}`);
  });

  test(`sound (${name} port): a jump shot lands, and its landings are not merged into one`, () => {
    const s = all(play(mk(), [PP.makeBall(0, 0.5, 0.635), PP.makeBall(1, 0.75, 0.635)], { phi: 0, theta: 45*Math.PI/180, a: 0, b: 0, V: 5 }));
    const lands = s.filter(e => e.kind === 'land');
    assert.ok(lands.length >= 2 && lands.every(e => e.speed > 0), `${lands.length} landings`);
    assert.ok(lands[0].speed > lands[1].speed, 'each bounce is softer than the one before');
  });
}

test('sound: a pocket drop sounds, and counts the balls already in that pocket', () => {
  // the 1 sent straight down a corner pocket's axis by a cue ball behind it, with the 2 already in that pocket
  const p = PP.buildTable(P, PP.POCKETS.regulation).pockets[0];
  const at = d => [p.mx - p.ax*d, p.my - p.ay*d];
  const one = PP.makeBall(1, ...at(0.25)), cue = PP.makeBall(0, ...at(0.45)), two = PP.makeBall(2, p.x, p.y);
  two.on = false; two.pocket = p.i;
  const port = inThreadSim(), s = all(play(port, [cue, one, two], { phi: Math.atan2(p.ay, p.ax), theta: 0, a: 0, b: 0, V: 2 }));
  assert.ok(port.events().some(e => e.type === 'pocket' && e.ids[0] === 1), 'the 1 drops');
  const drop = s.find(e => e.kind === 'pocket' && e.ids[0] === 1);
  assert.ok(drop && drop.speed > 0.2, `drop at ${drop?.speed} m/s`);
  assert.equal(drop.depth, 1, 'the 2 is already there');
});

test('sound: contacts of one pair inside 3 ms are one sound at the harder speed; a ball off the table lands a fall later', () => {
  const a = PP.makeBall(1, 1, 0.5), b = PP.makeBall(2, 1 + 2*R, 0.5); a.vx = 1;
  const d = new Float32Array(2*STRIDE); pack(d, 0, [a, b]);
  const tr = createSoundTrack({ params: P, table: PP.buildTable(P, PP.POCKETS.regulation), ids: [1, 2] });
  tr.interval([d, 0], [d, 0], [{ type: 'ball', t: 0.010, ids: [1, 2] }, { type: 'ball', t: 0.010 + MERGE*0.9, ids: [2, 1] }, { type: 'ball', t: 0.010 + MERGE*2, ids: [1, 2] }, { type: 'off', t: 0.02, ids: [1] }], 0.02);
  const s = tr.take();
  assert.deepEqual(s.map(e => e.kind), ['ball', 'ball', 'off'], 'the second contact merges, the third, 6 ms on, does not');
  assert.ok(Math.abs(s[0].speed - 1) < 1e-6);
  assert.ok(Math.abs(s[2].t - (0.02 + FALL)) < 1e-12 && FALL > 0.38 && FALL < 0.40, `fall ${FALL} s`);
});

test('sound: the 9-ball break sounds through the worker port as through this thread, under the per-frame cap', () => {
  const run = sim => {
    const c = createController({ game: 'nine', seed: 5, sim }); c.setAim(0.002); c.beginPull(); c.setPull(0.4); c.endPull();
    const frames = []; let n = 0; while (c.model().mode === 'run' && n++ < 40000) { c.tick(1/60); frames.push(c.model().sounds); }
    return frames;
  };
  const a = run(inThreadSim()), b = run(workerSim({ spawn: syncWorker }));
  for (const fr of [a, b]) assert.ok(fr.every(f => f.events.length <= MAX_PER_FRAME), `most in a frame: ${Math.max(...fr.map(f => f.events.length))}`);
  const ea = a.flatMap(f => f.events), eb = b.flatMap(f => f.events);
  assert.ok(ea.filter(e => e.kind === 'ball').length > 10, `${ea.filter(e => e.kind === 'ball').length} ball contacts`);
  assert.deepEqual(eb.map(e => [e.kind, e.ids, e.t]), ea.map(e => [e.kind, e.ids, e.t]), 'same sounds at the same times');
  // the worker's samples are float32, so its speeds agree to float32 rounding
  eb.forEach((e, i) => assert.ok(Math.abs(e.speed - ea[i].speed) <= 1e-4*Math.max(1, ea[i].speed), `${e.kind} ${e.speed} vs ${ea[i].speed}`));
  // each sound plays in the frame whose play passed its time: none sounds before its frame, none later
  assert.ok(a.some(f => f.rolling > 0), 'the balls roll');
  for (const fr of [a, b]) {
    let prev = 0;
    for (const f of fr) {
      assert.ok(f.playhead >= prev, 'the playhead never runs back'); prev = f.playhead;
      // a sound is reported in the frame whose play passed its time: after the last frame's playhead, by this one's
      for (const e of f.events) if (e.kind !== 'off') assert.ok(e.t <= f.playhead + 1e-9, `${e.kind} at ${e.t} s, playhead ${f.playhead}`);
    }
  }
  const settled = createController({ game: 'nine', seed: 5 }); settled.tick(1/60);
  assert.deepEqual(settled.model().sounds.events, [], 'silent at rest');
});

test('sound: a replay sounds what live play sounded, at the same play times, at any rate', () => {
  /** @type {any[]} */ const tapes = [];
  const sim = workerSim({ spawn: syncWorker, onShot: t => tapes.push(t) }), c = createController({ game: 'nine', seed: 7, sim });
  c.setAim(0.002); c.beginPull(); c.setPull(0.4); c.endPull();
  const live = []; let n = 0; while (c.model().mode === 'run' && n++ < 40000) { c.tick(1/60); live.push(...c.model().sounds.events); }
  const r = createReplay(); r.record(tapes[0]);
  const at = rate => {
    r.play(0, rate); const m = c.model(), out = []; let f, frames = 0;
    while ((f = r.frame(m, 1/60))) { out.push(f.sounds); frames++; }
    return { events: out.flatMap(s => s.events), frames: out };
  };
  const one = at(1), half = at(0.5);
  // the playhead runs on play time, so every sound lies at or before the playhead of the frame that carries it
  for (const run of [one, half]) for (const f of run.frames) for (const e of f.events) assert.ok(e.t <= f.playhead + 1e-9 || e.kind === 'off', `${e.kind} at ${e.t} after the playhead ${f.playhead}`);
  assert.deepEqual(one.events.map(e => [e.kind, e.ids, e.t]), live.map(e => [e.kind, e.ids, e.t]), 'replay at 1x');
  assert.deepEqual(half.events.map(e => [e.kind, e.ids, e.t]), live.map(e => [e.kind, e.ids, e.t]), 'replay at 0.5x: the same play times');
  assert.ok(half.frames.length > 1.8*one.frames.length && half.frames.every(f => f.timeScale === 0.5), 'over twice the frames, each at half speed');
  assert.equal(one.events[0].kind, 'strike');
});

test('sound: a fast replay keeps only the louder contacts, and a very slow one mutes the rolling', () => {
  const ball = PP.makeBall(1, 1, 0.5); ball.vx = 1; ball.wy = 1/R;
  const ev = [{ kind: 'ball', t: 0.1, speed: 0.1, x: 0.5, ids: [1, 2] }, { kind: 'ball', t: 0.2, speed: 2, x: 0.5, ids: [1, 3] }];
  assert.equal(soundFrame(ev, [ball], P, 1, 0).events.length, 2);
  assert.deepEqual(soundFrame(ev, [ball], P, 3, 0).events.map(e => e.speed), [2]);
  assert.ok(ev.filter(e => e.speed >= FAST_MIN).length === 1);
  assert.ok(soundFrame([], [ball], P, 1, 0).rolling > 0.99);
  assert.equal(soundFrame([], [ball], P, 0.2, 0).rolling, 0);
});
