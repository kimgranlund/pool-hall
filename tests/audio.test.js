// The audio layer (src/audio/) against a fake AudioContext that records what was scheduled and when. No sound device:
// the checks are on the schedule (times, voices, levels), and the synthesis numbers are computed, not heard.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createAudio, DIRECT, MAX_VOICES, LOOKAHEAD, KNOCK, MASTER, ROLL_LEVEL } from '../src/audio/index.js';
import { AZIMUTH, FAR, MAKEUP, NEAR, around, onScreen, rollSides } from '../src/audio/stage.js';
import { RECIPES, pulseGain, pulseLength, voiceOf, levelOf, contact } from '../src/audio/voices.js';

/** A fake context: every node is a plain object; started sources land in `started` with their start time. */
function fakeContext() {
  const param = v => ({ value: v, calls: [], setValueAtTime(x, t) { this.calls.push(['set', x, t]); }, setTargetAtTime(x, t, k) { this.calls.push(['target', x, t, k]); } });
  const node = extra => ({ connect() {}, disconnect() {}, ...extra });
  const c = {
    currentTime: 10, state: 'suspended', sampleRate: 8000, destination: node({}),
    started: [], sources: [], panners: [], leans: [], resumed: 0, suspended: 0, gains: [],
    resume() { c.resumed++; c.state = 'running'; return Promise.resolve(); },
    suspend() { c.suspended++; c.state = 'suspended'; return Promise.resolve(); },
    createGain() { const g = node({ gain: param(1) }); c.gains.push(g); return g; },
    createStereoPanner() { const p = node({ pan: param(0), cut: false, disconnect() { p.cut = true; } }); c.leans.push(p); return p; },
    createPanner() { const p = node({ positionX: param(0), positionY: param(0), positionZ: param(0), panningModel: 'equalpower', cut: false, disconnect() { p.cut = true; } }); c.panners.push(p); return p; },
    createConvolver() { c.reflections = node({ normalize: true, buffer: null }); return c.reflections; },
    createDynamicsCompressor() { c.limiter = node({ threshold: param(-24), knee: param(30), ratio: param(12), attack: param(0.003), release: param(0.25) }); return c.limiter; },
    createBiquadFilter() { return node({ type: '', frequency: param(350), Q: param(1) }); },
    createBuffer(ch, n) { const d = Array.from({ length: ch }, () => new Float32Array(n)); return { numberOfChannels: ch, getChannelData: i => d[i] }; },
    createBufferSource() { const s = node({ buffer: null, loop: false, start(t = 0, offset = 0) { s.offset = offset; c.started.push({ kind: 'buffer', loop: s.loop, t }); }, stop(t) { s.stopped = t; }, onended: null }); c.sources.push(s); return s; },
  };
  return c;
}
const frame = (events, more = {}) => ({ events, rolling: [], sliding: false, timeScale: 1, playhead: 0.016, ...more });
const click = (t, speed = 2, kind = 'ball') => ({ kind, t, speed, x: 0.5, y: 0.5, ids: [1, 2] });

test('audio: nothing is made or played before the first gesture unlocks it', () => {
  let made = 0; const a = createAudio({ create: () => { made++; return fakeContext(); } });
  a.play(frame([click(0.01)]));
  assert.equal(made, 0);
  a.unlock(); a.unlock();
  assert.equal(made, 1, 'one context, made on the first unlock');
  assert.equal(a.state().running, true);
});

test('audio: the master runs into a fast compressor set as a limiter', () => {
  const c = fakeContext(), a = createAudio({ create: () => c }); a.unlock();
  assert.equal(c.gains[0].gain.value, 0.5, '6 dB of output headroom');
  assert.ok(c.limiter && c.limiter.threshold.value <= -1 && c.limiter.ratio.value >= 20 && c.limiter.attack.value <= 0.002, JSON.stringify(c.limiter?.threshold));
});

test('audio: room reflections leave the direct attack clear and decay after the first taps', () => {
  const c = fakeContext(), a = createAudio({ create: () => c }); a.unlock();
  const [left, right] = [0, 1].map(ear => c.reflections.buffer.getChannelData(ear).map(x => x*DIRECT*Math.SQRT2));   // per unit of the direct sound
  const peak = samples => Math.max(...samples.map(Math.abs));
  assert.equal(c.reflections.normalize, false);
  for (const response of [left, right]) {
    assert.equal(peak(response.slice(0, .006*c.sampleRate)), 0);
    assert.ok(peak(response) > .1 && peak(response) < .25);
    assert.ok(peak(response.slice(.25*c.sampleRate)) < .005);
  }
  const dot = (p, q) => p.reduce((s, x, i) => s + x*q[i], 0);
  assert.ok(Math.abs(dot(left, right)) < .3*Math.sqrt(dot(left, left)*dot(right, right)), 'each ear hears its own reflections');
});

test('audio: an event plays at its own time inside the frame, stretched by the time scale', () => {
  const c = fakeContext(), a = createAudio({ create: () => c }); a.unlock();
  const base = c.started.length;
  a.play(frame([click(0.010)], { playhead: 0.016 }));
  const t1 = c.started.slice(base).map(s => s.t);
  assert.ok(t1.length > 0 && t1.every(t => Math.abs(t - (10 + LOOKAHEAD - 0.006)) < 1e-12), `${t1}`);
  const at = c.started.length;
  a.play(frame([click(0.010)], { playhead: 0.016, timeScale: 0.5 }));
  const t2 = c.started.slice(at).map(s => s.t);
  assert.ok(t2.every(t => Math.abs(t - (10 + LOOKAHEAD - 0.012)) < 1e-12), `half speed: ${t2}`);
  // a sound from long ago is not scheduled in the past
  const late = c.started.length;
  a.play(frame([click(0.0)], { playhead: 1 }));
  assert.ok(c.started.slice(late).every(s => s.t >= 10));
});

test('audio: no more than the voice cap sound at once, and the quietest are the ones dropped', () => {
  const c = fakeContext(), a = createAudio({ create: () => c }); a.unlock();
  const events = Array.from({ length: 40 }, (_, i) => click(0.01, 0.1 + i*0.1));
  a.play(frame(events));
  const kept = a.state().levels, floor = Math.min(...kept);
  assert.equal(kept.length, MAX_VOICES);
  assert.ok(floor >= levelOf(RECIPES.ball, 0.1 + 16*0.1) - 1e-12, 'the 24 loudest of the 40 are the ones kept');
  // a quieter one is dropped: nothing new starts
  let n = c.started.length; a.play(frame([click(0.012, 0.05)]));
  assert.equal(c.started.length, n); assert.deepEqual(a.state().levels, kept);
  // a louder one replaces the quietest: it starts, the quietest fades and stops, the count stays
  n = c.started.length; a.play(frame([click(0.013, 10)]));
  assert.ok(c.started.length > n, 'the loud one starts');
  assert.equal(a.state().voices, MAX_VOICES);
  assert.ok(Math.min(...a.state().levels) > floor && a.state().levels.includes(1), 'the quietest went, the loud one is in');
  // the cap compares level, not speed: a full cap of ball clicks at 0.3 m/s, then a ball off the table landing at
  // 0.25 m/s, slower but louder (each kind reaches full level at its own speed): it is played, not dropped
  const c2 = fakeContext(), b = createAudio({ create: () => c2 }); b.unlock();
  b.play(frame(Array.from({ length: MAX_VOICES }, () => click(0.01, 0.3))));
  assert.ok(levelOf(RECIPES.off, 0.25) > levelOf(RECIPES.ball, 0.3));
  const m = c2.started.length; b.play(frame([click(0.01, 0.25, 'off')]));
  assert.ok(c2.started.length > m, 'the louder, slower sound is played');
});

test('audio: a voice lasts as long as its longest partial, and its nodes go only when that one ends', () => {
  for (const kind of ['ball', 'cushion', 'pocket', 'miscue']) {
    const c = fakeContext(), a = createAudio({ create: () => c }); a.unlock();
    const from = c.sources.length;
    const event = { ...click(0.01, 2, kind), depth: 1 };
    a.play(frame([event]));
    const mine = c.sources.slice(from), longest = Math.max(...mine.map(s => s.stopped));
    const hooked = mine.filter(s => s.onended);
    assert.equal(hooked.length, 1, `${kind}: one source frees the voice`);
    assert.equal(hooked[0].stopped, longest, `${kind}: the one that stops last (${hooked[0].stopped} of ${mine.map(s => s.stopped)})`);
    const nodes = [c.panners.at(-1), c.leans.at(-1)]; assert.ok(nodes.every(n => !n.cut));
    hooked[0].onended(); assert.ok(nodes.every(n => n.cut), `${kind}: freed when it ends`);
  }
});

test('audio: a voice ends at its own time, and hush stops every voice now', () => {
  const c = fakeContext(), a = createAudio({ create: () => c }); a.unlock();
  a.play(frame([click(0.01), click(0.012)]));
  assert.equal(a.state().voices, 2);
  const from = c.sources.length;
  c.currentTime += 1; a.play(frame([click(0.01)]));
  assert.equal(a.state().voices, 1, 'the two from a second ago have ended');
  a.hush();
  assert.equal(a.state().voices, 0);
  assert.ok(c.sources.slice(from).every(s => s.stopped <= c.currentTime + 0.02), 'stopped within a fade of now');
});

test('audio: a pocket that holds balls knocks after the drop; volume and off set the master', () => {
  const c = fakeContext(), a = createAudio({ create: () => c }); a.unlock();
  const drop = depth => { const n = c.started.length; a.play(frame([{ kind: 'pocket', t: 0.016, speed: 2, x: 1, y: 0.5, ids: [3], depth }], { playhead: 0.016 })); return c.started.slice(n); };
  const empty = drop(0), full = drop(1), at = 10 + LOOKAHEAD;
  assert.ok(empty.every(s => Math.abs(s.t - at) < 1e-12), 'an empty pocket: the drop only');
  assert.ok(full.some(s => Math.abs(s.t - (at + KNOCK)) < 1e-12) && full.length > empty.length, 'a ball already there: a knock after it');
  const master = c.gains[1];
  a.setVolume(0.5); assert.ok(Math.abs(master.gain.calls.at(-1)[1] - MASTER*0.5) < 1e-12);
  a.setEnabled(false); assert.equal(master.gain.calls.at(-1)[1], 0);
});

test('audio: off, hidden or muted schedules nothing; hidden suspends the context and shown resumes it', () => {
  const c = fakeContext(), a = createAudio({ create: () => c }); a.unlock();
  let n = c.started.length;
  a.setEnabled(false); a.play(frame([click(0.01)])); assert.equal(c.started.length, n, 'sound off');
  a.setEnabled(true); a.setHidden(true);
  assert.equal(c.suspended, 1); assert.equal(c.state, 'suspended');
  a.play(frame([click(0.01)])); assert.equal(c.started.length, n, 'hidden');
  a.setHidden(false); assert.equal(c.state, 'running');
  a.play(frame([click(0.01)])); assert.ok(c.started.length > n, 'shown again');
  n = c.started.length; a.setVolume(0); a.play(frame([click(0.01)]));
  assert.ok(c.started.length > n, 'volume 0 still schedules (the master gain is 0); only off skips');

  a.setRoom(true);
  assert.equal(a.state().room, false, 'zero volume avoids starting the room');
  a.setVolume(1);
  assert.equal(a.state().room, true);
  const room = c.sources.slice(-3);
  n = c.started.length;
  a.setRoom(true); a.unlock();
  assert.equal(c.started.length, n, 'repeated gestures do not layer rooms');
  a.setHidden(true);
  assert.equal(a.state().room, false);
  assert.ok(room.every(s => s.stopped <= c.currentTime + .05));
  for (const source of room) source.onended();
  assert.equal(c.started.length, n, 'no next shot after stopping');
  a.setHidden(false);
  assert.equal(a.state().room, true, 'the visible welcome screen resumes');
  a.setRoom(false);
  assert.equal(a.state().room, false);
});

test('audio: rolling noise follows the balls\' speed, and is silent at rest', () => {
  const c = fakeContext(), a = createAudio({ create: () => c }); a.unlock();
  const [left, right] = c.gains.slice(2, 4), heard = (rolling, turned) => { a.play(frame([], { rolling }), turned); return [left, right].map(g => g.gain.calls.at(-1)[1]/ROLL_LEVEL/MAKEUP); };
  const loops = c.sources.filter(s => s.loop);
  assert.ok(loops.length === 2 && loops[0].offset !== loops[1].offset, 'each side has its own noise, or the two merge into one source');
  const head = { x: 0, y: 0.5, speed: 2 }, foot = { ...head, x: 1 };
  const near = (got, want) => got.forEach((g, i) => assert.ok(Math.abs(g - want[i]) < 1e-9, `${got} for ${want}`));
  near(heard([head]), [0.5, 0]); near(heard([foot]), [0, 0.5]);
  near(heard([foot], true), [0.5*Math.SQRT1_2*MAKEUP/FAR, 0.5*Math.SQRT1_2*MAKEUP/FAR]);   // the far end of a turned table: both sides alike, and quieter
  near(heard([head, foot]), [Math.SQRT1_2, Math.SQRT1_2]);           // one at each end: both sides, not silence
  near(heard([]), [0, 0]);
  const [l, r] = rollSides([{ x: 0.3, y: 0.5, speed: 1 }, { x: 0.8, y: 0.5, speed: 2 }], false, 4);
  assert.ok(Math.abs(l*l + r*r - (3/4)**2) < 1e-12, 'at one depth the loudness is the summed speed, whichever side the balls are');
});

test('audio: a contact sits around the listener where it is on screen, flat or turned', () => {
  const c = fakeContext(), a = createAudio({ create: () => c }); a.unlock();
  const at = (x, y, turned) => {
    a.play(frame([{ ...click(0.01), x, y }]), turned);
    const p = c.panners.at(-1), v = [p.positionX.value, p.positionY.value, p.positionZ.value];
    assert.equal(p.panningModel, 'HRTF');
    assert.equal(Math.sign(c.leans.at(-1).pan.value), Math.sign(v[0]), 'the pan after the head model leans the same way');
    return { angle: Math.atan2(v[0], -v[2])*180/Math.PI, up: v[1], d: Math.hypot(...v) };
  };
  const near = (got, angle, d) => assert.ok(Math.abs(got.angle - angle) < 1e-9 && Math.abs(got.d - d) < 1e-9 && got.up < 0, `${JSON.stringify(got)}, not ${angle} degrees at ${d}`);
  // flat: the foot rail is on the right, and world y 1 is the far rail
  near(at(0, 0), -AZIMUTH, NEAR); near(at(1, 0), AZIMUTH, NEAR); near(at(1, 1), AZIMUTH, FAR);
  // turned: world y 1 is on the left, both ends of a long rail sound from the same side, and the foot is far
  near(at(0, 1, true), -AZIMUTH, NEAR); near(at(1, 1, true), -AZIMUTH, FAR); near(at(1, 0, true), AZIMUTH, FAR);
  assert.ok(Math.abs(MAKEUP*NEAR/Math.hypot(...around({ side: 0, far: 0.5 })) - 1) < 1e-12, 'the middle of the table plays at its own level');
});

test('voices: the pulse spectrum: a half-sine reaches low frequencies fully and almost nothing past 1.5/T', () => {
  assert.equal(pulseGain(0, 0.001), 1);
  assert.ok(Math.abs(pulseGain(500, 0.001) - Math.PI/4) < 1e-9, 'the limit at f T = 1/2');
  assert.ok(pulseGain(3000, 0.001) < 0.05 && pulseGain(3000, 0.00028) > 0.3, 'a 1 ms pulse barely reaches 3 kHz; a 0.28 ms one does');
});

test('voices: a harder hit is shorter, brighter and louder; the cue strike is duller than a ball click', () => {
  const soft = voiceOf('ball', 0.5), hard = voiceOf('ball', 5);
  assert.ok(pulseLength(RECIPES.ball, 5) < pulseLength(RECIPES.ball, 0.5));
  const share = v => { const hi = v.partials.filter(p => p.f > 2000).reduce((s, p) => s + p.amp, 0), all = v.partials.reduce((s, p) => s + p.amp, 0); return hi/all; };
  assert.ok(hard.partials[0].amp > soft.partials[0].amp, 'louder');
  const centroid = v => v.partials.reduce((s, p) => s + p.f*p.amp, 0)/v.partials.reduce((s, p) => s + p.amp, 0);
  assert.ok(centroid(hard) > centroid(soft) + 200, `brighter: centroid ${centroid(soft).toFixed(0)} Hz soft, ${centroid(hard).toFixed(0)} Hz hard`);
  assert.ok(share(voiceOf('strike', 3)) < share(voiceOf('ball', 3)), 'the strike has less above 2 kHz');
  assert.ok(levelOf(RECIPES.ball, 50) === 1 && levelOf(RECIPES.ball, 1e-9) === Math.pow(10, RECIPES.ball.floor/20), 'clamped');
});

test('generated contacts: replay repeats a hit, other hits vary and the pocket settles after the crack', () => {
  for (const rate of [44100, 48000]) {
    const hit = (kind, seed = 17) => contact(kind, 4, rate, seed);
    const rms = (data, start, end) => {
      const span = data.slice(start*rate, end*rate);
      return Math.sqrt(span.reduce((sum, x) => sum + x*x, 0)/span.length);
    };
    for (const kind of Object.keys(RECIPES)) {
      const a = hit(kind);
      assert.ok(a.every(Number.isFinite) && rms(a, 0, .003) > .05, kind);
      assert.deepEqual(a, hit(kind));
      assert.notDeepEqual(a, hit(kind, 18));
    }
    const ball = hit('ball'), pocket = hit('pocket');
    assert.ok(rms(ball, 0, .003) > 6*rms(ball, .008, .012), 'short direct ball crack');
    assert.ok(rms(pocket, .072, .08) > 5*rms(pocket, .058, .068), 'liner rebound');
    assert.ok(rms(ball, 0, .003) > rms(contact('ball', 1, rate, 17), 0, .003)*2);
  }
});
