// Dry diagnostic mix using the same generated contacts as the game. Omits room reflections,
// the master compressor and rolling. The browser never loads audio from this tool.
import { impacts } from '../src/audio/voices.js';
import { MASTER } from '../src/audio/index.js';
import { onScreen } from '../src/audio/stage.js';
import { createController } from '../src/app/controller.js';

/** @typedef {import('../src/contracts').SoundEvent} SoundEvent */

export const RATE = 44100;
/** A plain stereo pan stands in for the page's HRTF panner: how far the table's ends go to each side. */
const PAN = 0.6;

/**
 * Mix sound events into a stereo buffer. @param {readonly SoundEvent[]} events times in seconds from the start
 * @param {number} seconds length @returns {[Float32Array, Float32Array]}
 */
export function render(events, seconds) {
  const n = Math.ceil(seconds*RATE), L = new Float32Array(n), R = new Float32Array(n);
  for (const e of events) {
    const p = onScreen(e, false).side*PAN;
    // equal-power pan, as a StereoPannerNode does for a mono input
    const a = (p + 1)*Math.PI/4, gl = Math.cos(a)*MASTER, gr = Math.sin(a)*MASTER, i0 = Math.round(e.t*RATE);
    for (const {samples, delay} of impacts(e, RATE)) {
      const offset = i0 + Math.round(delay*RATE);
      for (let i = 0; i < samples.length && offset + i < n; i++) {
        L[offset+i] += samples[i]*gl;
        R[offset+i] += samples[i]*gr;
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
  for (const [kind, speeds] of kinds) for (const speed of speeds) { out.push({ kind, t, speed, x: 0.5, y: 0.5, ids: [1] }); t += 0.6; }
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
  const sheet = voiceSheet(), brk = breakSounds();
  for (const [title, events] of [['Voice sheet', sheet], ['9-ball break', brk]]) {
    const mix = render(events, Math.max(...events.map(e => e.t)) + 1);
    console.log(`${title} · ${events.length} contacts · dry peak ${peakOf(mix).toFixed(2)} of full scale`);
  }
  console.log('Listen live in /design-system/#sound');
}
