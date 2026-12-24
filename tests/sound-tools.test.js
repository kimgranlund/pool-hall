// The sound tools: the analyser finds the resonances the renderer put in (a round trip on known modes), and the
// renderer writes a WAV the analyser reads back. Neither is heard here; the device check is the A/B listening.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { render, wav, voiceSheet, breakSounds, peakOf, RATE } from '../tools/sound-render.js';
import { analyse, readWav } from '../tools/sound-spectrum.js';
import { RECIPES, voiceOf } from '../src/audio/voices.js';

test('sound tools: a rendered cushion hit reads back with its modes and their decays', () => {
  const [Lc] = render([{ kind: 'cushion', t: 0.05, speed: 2, x: 0.5, y: 0.5, ids: [1] }], 0.4);
  const got = analyse(readWav(wav([Lc])).x, RATE, 3), want = voiceOf('cushion', 2).partials.filter(p => p.amp > 0.01);
  for (const p of want) {
    const m = got.modes.find(([f]) => Math.abs(f - p.f)/p.f < 0.03);
    assert.ok(m, `${p.f} Hz found among ${JSON.stringify(got.modes)}`);
    assert.ok(Math.abs(m[1] - p.decay)/p.decay < 0.35, `${p.f} Hz: decay ${m[1]} s against ${p.decay} s`);
  }
  assert.ok(Math.abs(got.onset - 0.05) < 0.002, `onset ${got.onset}`);
  // control: a mode that is not there is not reported
  assert.ok(!got.modes.some(([f]) => Math.abs(f - 3000) < 200));
});

test('sound tools: a ball click reads back with the ball\'s first mode, and the voice sheet and the break render', () => {
  const [L] = render([{ kind: 'ball', t: 0.02, speed: 3, x: 0.5, y: 0.5, ids: [1, 2] }], 0.1);
  const got = analyse(L, RATE, 2), f0 = RECIPES.ball.modes[0][0];
  assert.ok(got.modes.some(([f]) => Math.abs(f - f0)/f0 < 0.03), JSON.stringify(got.modes));
  const sheet = voiceSheet();
  assert.ok(new Set(sheet.map(e => e.kind)).size === Object.keys(RECIPES).length, 'every voice on the sheet');
  const brk = breakSounds();
  assert.ok(brk.filter(e => e.kind === 'ball').length > 10 && brk[0].kind === 'strike', `${brk.length} break sounds`);
  const peak = peakOf(render(brk, 1));
  // the break's first contacts pile up past full scale: the page's master limiter (src/audio/index.js) is what holds it
  assert.ok(peak > 1, `break peak ${peak}`);
});
