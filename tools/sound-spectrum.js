// Measure a recorded impact's resonances, to set a voice's modes in src/audio/voices.js from a recording rather than
// by ear: find the strongest onset, take the spectrum of the 40 ms after it, pick the strongest peaks, and fit each
// peak's decay time constant from how its level falls over the following frames. Prints the peaks as `modes` rows
// ([frequency Hz, decay s, weight]) ready to paste into a recipe.
//
//   node tools/sound-spectrum.js <recording.wav> [peaks]     a PCM 16-bit or 32-bit float WAV, any rate, mono or stereo

import { readFileSync } from 'node:fs';

/** Mono samples and the rate from WAV bytes (PCM 16, PCM 24, or float 32). @param {Buffer} b */
export function readWav(b) {
  if (b.toString('ascii', 0, 4) !== 'RIFF' || b.toString('ascii', 8, 12) !== 'WAVE') throw new Error('not a WAV file');
  let o = 12, fmt = null, data = null;
  while (o + 8 <= b.length) {
    const id = b.toString('ascii', o, o + 4), len = b.readUInt32LE(o + 4);
    if (id === 'fmt ') fmt = { tag: b.readUInt16LE(o + 8), ch: b.readUInt16LE(o + 10), rate: b.readUInt32LE(o + 12), bits: b.readUInt16LE(o + 22) };
    if (id === 'data') data = { at: o + 8, len: Math.min(len, b.length - o - 8) };
    o += 8 + len + (len & 1);
  }
  if (!fmt || !data) throw new Error('WAV without fmt or data');
  const { ch, rate, bits } = fmt, tag = fmt.tag === 0xfffe ? (bits === 32 ? 3 : 1) : fmt.tag, step = bits/8, n = Math.floor(data.len/(step*ch));
  const read = /** @type {(at: number) => number} */ (tag === 3 && bits === 32 ? at => b.readFloatLE(at) : bits === 16 ? at => b.readInt16LE(at)/32768 : bits === 24 ? at => b.readIntLE(at, 3)/8388608 : null);
  if (!read) throw new Error(`unsupported WAV: format ${tag}, ${bits} bits`);
  const x = new Float32Array(n);
  for (let i = 0; i < n; i++) { let s = 0; for (let c = 0; c < ch; c++) s += read(data.at + (i*ch + c)*step); x[i] = s/ch; }
  return { x, rate };
}

/** In-place radix-2 FFT. @param {Float64Array} re @param {Float64Array} im */
function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) { let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let len = 2; len <= n; len <<= 1) {
    const a = -2*Math.PI/len, wr = Math.cos(a), wi = Math.sin(a);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < len/2; k++) {
        const p = i + k, q = p + len/2, tr = re[q]*cr - im[q]*ci, ti = re[q]*ci + im[q]*cr;
        re[q] = re[p] - tr; im[q] = im[p] - ti; re[p] += tr; im[p] += ti;
        const t = cr*wr - ci*wi; ci = cr*wi + ci*wr; cr = t;
      }
    }
  }
}

/** Magnitude spectrum of `x` from `at`, `n` samples (a power of two), Hann-windowed. @param {Float32Array} x @param {number} at @param {number} n */
function spectrum(x, at, n) {
  const re = new Float64Array(n), im = new Float64Array(n);
  for (let i = 0; i < n; i++) re[i] = (x[at + i] ?? 0)*(0.5 - 0.5*Math.cos(2*Math.PI*i/(n - 1)));
  fft(re, im);
  const m = new Float64Array(n/2); for (let i = 0; i < n/2; i++) m[i] = Math.hypot(re[i], im[i]);
  return m;
}

/**
 * The strongest onset's resonances. @param {Float32Array} x @param {number} rate @param {number} [count] peaks wanted
 * @returns {{ onset: number, modes: [number, number, number][] }} onset in seconds; modes as [Hz, decay s, weight], strongest first
 */
export function analyse(x, rate, count = 4) {
  let at = 0, best = 0; for (let i = 0; i < x.length; i++) if (Math.abs(x[i]) > best) { best = Math.abs(x[i]); at = i; }
  // back, a millisecond at a time, to where the envelope first rose past a tenth of the peak (not a sample: a low
  // mode crosses zero every few milliseconds)
  const ms = Math.max(1, Math.round(rate/1000)), env = (/** @type {number} */ i) => { let e = 0; for (let j = Math.max(0, i - ms); j < i; j++) e = Math.max(e, Math.abs(x[j])); return e; };
  while (at > 0 && env(at) > best*0.1) at = Math.max(0, at - ms);
  const N = 1 << Math.ceil(Math.log2(rate*0.04)), m = spectrum(x, at, N), hz = rate/N;
  /** @type {number[]} */ const peaks = [];
  for (let i = 2; i < m.length - 2; i++) if (m[i] > m[i-1] && m[i] >= m[i+1] && m[i] > m[i-2] && m[i] >= m[i+2] && i*hz > 40) peaks.push(i);
  peaks.sort((a, b) => m[b] - m[a]);
  /** @type {number[]} */ const kept = [];
  for (const p of peaks) { if (kept.every(k => Math.abs(k - p)*hz > Math.max(60, 0.08*p*hz))) kept.push(p); if (kept.length === count) break; }
  // each peak's decay: its level in short frames after the onset, fitted as a straight line in log level
  const F = 1 << Math.ceil(Math.log2(rate*0.008)), hop = F/2, frames = 16;
  const levels = Array.from({ length: frames }, (_, k) => spectrum(x, at + k*hop, F));
  const top = m[kept[0]] || 1;
  return { onset: at/rate, modes: kept.map(p => {
    // parabolic interpolation of the peak bin gives the frequency between bins
    const a = Math.log(m[p-1] || 1e-12), b = Math.log(m[p] || 1e-12), c = Math.log(m[p+1] || 1e-12), d = (a - c)/(2*(a - 2*b + c) || 1);
    const f = (p + d)*hz, bin = Math.round(f/(rate/F));
    const pts = levels.map((s, k) => [k*hop/rate, Math.log(Math.max(s[bin], s[bin-1] ?? 0, s[bin+1] ?? 0) || 1e-12)]).filter(([, y], k, all) => y > all[0][1] - 9);
    const mt = pts.reduce((s, [t]) => s + t, 0)/pts.length, my = pts.reduce((s, [, y]) => s + y, 0)/pts.length;
    const slope = pts.reduce((s, [t, y]) => s + (t - mt)*(y - my), 0)/(pts.reduce((s, [t]) => s + (t - mt)**2, 0) || 1);
    const decay = slope < 0 ? -1/slope : Infinity;
    return /** @type {[number, number, number]} */ ([Math.round(f), +decay.toFixed(4), +(m[p]/top).toFixed(2)]);
  }) };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const file = process.argv[2];
  if (!file) { console.error('usage: node tools/sound-spectrum.js <recording.wav> [peaks]'); process.exit(1); }
  const { x, rate } = readWav(readFileSync(file)), r = analyse(x, rate, Number(process.argv[3] ?? 4));
  console.log(`onset at ${r.onset.toFixed(3)} s; modes ([Hz, decay s, weight]), strongest first:`);
  console.log(JSON.stringify(r.modes));
}
