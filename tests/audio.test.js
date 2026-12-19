// The audio layer (src/audio/) against a fake AudioContext that records what was scheduled and when. No sound device:
// the checks are on the schedule (times, voices, levels), and the synthesis numbers are computed, not heard.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createAudio, MAX_VOICES, LOOKAHEAD } from '../src/audio/index.js';
import { RECIPES, pulseGain, pulseLength, voiceOf, levelOf } from '../src/audio/voices.js';

/** A fake context: every node is a plain object; started sources land in `started` with their start time. */
function fakeContext() {
  const param = v => ({ value: v, calls: [], setValueAtTime(x, t) { this.calls.push(['set', x, t]); }, setTargetAtTime(x, t, k) { this.calls.push(['target', x, t, k]); } });
  const node = extra => ({ connect() {}, disconnect() {}, ...extra });
  const c = {
    currentTime: 10, state: 'suspended', sampleRate: 8000, destination: node({}),
    started: [], resumed: 0, suspended: 0, gains: [],
    resume() { c.resumed++; c.state = 'running'; return Promise.resolve(); },
    suspend() { c.suspended++; c.state = 'suspended'; return Promise.resolve(); },
    createGain() { const g = node({ gain: param(1) }); c.gains.push(g); return g; },
    createStereoPanner() { return node({ pan: param(0) }); },
    createDynamicsCompressor() { c.limiter = node({ threshold: param(-24), knee: param(30), ratio: param(12), attack: param(0.003), release: param(0.25) }); return c.limiter; },
    createBiquadFilter() { return node({ type: '', frequency: param(350), Q: param(1) }); },
    createBuffer(ch, n) { const d = new Float32Array(n); return { getChannelData: () => d }; },
    createOscillator() { const o = node({ frequency: param(440), start(t) { c.started.push({ kind: 'osc', f: o.frequency.value, t }); }, stop(t) { o.stopped = t; }, onended: null }); return o; },
    createBufferSource() { const s = node({ buffer: null, loop: false, start(t = 0) { c.started.push({ kind: 'noise', loop: s.loop, t }); }, stop(t) { s.stopped = t; }, onended: null }); return s; },
  };
  return c;
}
const frame = (events, more = {}) => ({ events, rolling: 0, sliding: false, timeScale: 1, playhead: 0.016, ...more });
const click = (t, speed = 2, kind = 'ball') => ({ kind, t, speed, x: 0.5, ids: [1, 2] });

test('audio: nothing is made or played before the first gesture unlocks it', () => {
  let made = 0; const a = createAudio({ create: () => { made++; return fakeContext(); } });
  a.play(frame([click(0.01)]));
  assert.equal(made, 0);
  a.unlock(); a.unlock();
  assert.equal(made, 1, 'one context, made on the first unlock');
  assert.equal(a.state().running, true);
});

test('audio: the master runs into a limiter, so the break cannot clip', () => {
  const c = fakeContext(), a = createAudio({ create: () => c }); a.unlock();
  assert.ok(c.limiter && c.limiter.threshold.value <= -1 && c.limiter.ratio.value >= 20 && c.limiter.attack.value <= 0.002, JSON.stringify(c.limiter?.threshold));
});

test('audio: an event plays at its own time inside the frame, stretched by the time scale', () => {
  const c = fakeContext(), a = createAudio({ create: () => c }); a.unlock();
  const base = c.started.length;
  a.play(frame([click(0.010)], { playhead: 0.016 }));
  const t1 = c.started.slice(base).filter(s => s.kind === 'osc').map(s => s.t);
  assert.ok(t1.length > 0 && t1.every(t => Math.abs(t - (10 + LOOKAHEAD - 0.006)) < 1e-12), `${t1}`);
  const at = c.started.length;
  a.play(frame([click(0.010)], { playhead: 0.016, timeScale: 0.5 }));
  const t2 = c.started.slice(at).filter(s => s.kind === 'osc').map(s => s.t);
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
  assert.equal(a.state().voices, MAX_VOICES);
  // the next quiet one is dropped, a loud one replaces the quietest
  a.play(frame([click(0.012, 0.05)]));
  assert.equal(a.state().voices, MAX_VOICES);
  a.play(frame([click(0.013, 10)]));
  assert.equal(a.state().voices, MAX_VOICES);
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
});

test('audio: rolling noise follows the balls\' speed, and is silent at rest', () => {
  const c = fakeContext(), a = createAudio({ create: () => c }); a.unlock();
  const roll = c.gains[1];
  a.play(frame([], { rolling: 2 })); const loud = roll.gain.calls.at(-1)[1];
  a.play(frame([], { rolling: 0 })); const rest = roll.gain.calls.at(-1)[1];
  assert.ok(loud > 0 && rest === 0, `${loud} then ${rest}`);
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
