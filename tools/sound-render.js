// Render the synthesized table sounds to WAV files, to listen to and to A/B against a recording: every voice at a
// soft, medium and hard speed, and a whole 9-ball break as the page would sound it (its sound events through
// src/app/sound.js, each voice from src/audio/voices.js). The mix is the same arithmetic the audio layer asks Web
// Audio for: each partial a sine whose gain falls with its decay time constant (setTargetAtTime), the noise bursts
// band-passed white noise. The rolling noise is left out.
//
//   node tools/sound-render.js <out-folder>      writes voices.wav and break.wav (44.1 kHz, 16-bit, stereo)

import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { voiceOf } from '../src/audio/voices.js';
import { PAN, MASTER } from '../src/audio/index.js';
import { createController } from '../src/app/controller.js';

/** @typedef {import('../src/contracts').SoundEvent} SoundEvent */

export const RATE = 44100;

/** A fixed-seed white noise source, -1 to 1. */
function noiseSource(seed = 0x9e3779b9) {
  let s = seed >>> 0;
  return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0)/0xffffffff)*2 - 1; };
}

/**
 * Mix sound events into a stereo buffer. @param {readonly SoundEvent[]} events times in seconds from the start
 * @param {number} seconds length @returns {[Float32Array, Float32Array]}
 */
export function render(events, seconds) {
  const n = Math.ceil(seconds*RATE), L = new Float32Array(n), R = new Float32Array(n), rnd = noiseSource();
  for (const e of events) {
    const v = voiceOf(e.kind, e.speed), p = (e.x*2 - 1)*PAN;
    // equal-power pan, as a StereoPannerNode does for a mono input
    const a = (p + 1)*Math.PI/4, gl = Math.cos(a)*MASTER, gr = Math.sin(a)*MASTER, i0 = Math.round(e.t*RATE);
    for (const q of v.partials) {
      const len = Math.min(n - i0, Math.ceil(7*q.decay*RATE)), w = 2*Math.PI*q.f/RATE, k = Math.exp(-1/(q.decay*RATE));
      let g = q.amp;
      for (let i = 0; i < len; i++, g *= k) { const s = g*Math.sin(w*i); L[i0 + i] += s*gl; R[i0 + i] += s*gr; }
    }
    if (v.noise) {
      // a two-pole band-pass (RBJ cookbook, constant peak gain), Q 1.2, as the audio layer's BiquadFilter
      const w0 = 2*Math.PI*v.noise.f/RATE, al = Math.sin(w0)/(2*1.2), a0 = 1 + al;
      const b0 = al/a0, b2 = -al/a0, a1 = -2*Math.cos(w0)/a0, a2 = (1 - al)/a0;
      let x1 = 0, x2 = 0, y1 = 0, y2 = 0, g = v.noise.amp;
      const len = Math.min(n - i0, Math.ceil(v.noise.len*RATE)), k = Math.exp(-4/(v.noise.len*RATE));
      for (let i = 0; i < len; i++, g *= k) {
        const x = rnd(), y = b0*x + b2*x2 - a1*y1 - a2*y2; x2 = x1; x1 = x; y2 = y1; y1 = y;
        L[i0 + i] += y*g*gl; R[i0 + i] += y*g*gr;
      }
    }
  }
  return [L, R];
}

/** The largest sample in any channel. @param {Float32Array[]} ch */
export const peakOf = ch => ch.reduce((m, c) => c.reduce((n, s) => Math.max(n, Math.abs(s)), m), 0);

/** 16-bit PCM WAV bytes from one or two channels, clipped at full scale. @param {Float32Array[]} ch */
export function wav(ch) {
  const n = ch[0].length, c = ch.length, buf = Buffer.alloc(44 + n*c*2);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n*c*2, 4); buf.write('WAVEfmt ', 8); buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20); buf.writeUInt16LE(c, 22); buf.writeUInt32LE(RATE, 24); buf.writeUInt32LE(RATE*c*2, 28);
  buf.writeUInt16LE(c*2, 32); buf.writeUInt16LE(16, 34); buf.write('data', 36); buf.writeUInt32LE(n*c*2, 40);
  for (let i = 0, o = 44; i < n; i++) for (let j = 0; j < c; j++, o += 2) buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, ch[j][i]))*32767), o);
  return buf;
}

/** Every voice at three speeds, 0.6 s apart, centred. @returns {SoundEvent[]} */
export function voiceSheet() {
  /** @type {[import('../src/contracts').SoundKind, number[]][]} */
  const kinds = [['ball', [0.5, 2, 6]], ['cushion', [0.5, 1.5, 4]], ['jaw', [0.5, 1.5, 3]], ['pocket', [0.5, 1.5, 3]], ['strike', [1, 3, 8]], ['miscue', [2, 4, 6]], ['land', [0.3, 1, 2.5]], ['off', [3.8]]];
  /** @type {SoundEvent[]} */ const out = []; let t = 0.2;
  for (const [kind, speeds] of kinds) for (const speed of speeds) { out.push({ kind, t, speed, x: 0.5, ids: [1] }); t += 0.6; }
  return out;
}

/** The 9-ball break's sound events, as the page would schedule them, from an in-thread controller. @param {number} seed */
export function breakSounds(seed = 5) {
  const c = createController({ game: 'nine', seed });
  c.setAim(0.002); c.beginPull(); c.setPull(0.42); c.endPull();
  /** @type {SoundEvent[]} */ const out = []; let n = 0;
  while (c.model().mode === 'run' && n++ < 40000) { c.tick(1/60); out.push(...c.model().sounds.events); }
  return out;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const dir = process.argv[2];
  if (!dir) { console.error('usage: node tools/sound-render.js <out-folder>'); process.exit(1); }
  mkdirSync(dir, { recursive: true });
  const sheet = voiceSheet(), brk = breakSounds();
  const lenOf = (/** @type {SoundEvent[]} */ es) => Math.max(...es.map(e => e.t)) + 1;
  writeFileSync(join(dir, 'voices.wav'), wav(render(sheet, lenOf(sheet))));
  // the page's master limiter holds the break under full scale; here it is scaled down to 0.9 instead
  const mix = render(brk.map(e => ({ ...e, t: e.t + 0.2 })), lenOf(brk) + 0.2), peak = peakOf(mix);
  writeFileSync(join(dir, 'break.wav'), wav(mix.map(c => c.map(s => s*Math.min(1, 0.9/peak)))));
  console.log(`break peak before scaling: ${peak.toFixed(2)} of full scale`);
  console.log(`voices.wav: ${sheet.length} sounds (each kind soft, medium, hard; ${sheet.map(e => e.kind).filter((k, i, a) => a.indexOf(k) === i).join(', ')})`);
  console.log(`break.wav: ${brk.length} sound events, ${brk.filter(e => e.kind === 'ball').length} ball contacts`);
}
