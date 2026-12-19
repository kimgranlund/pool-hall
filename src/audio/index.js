// The audio layer: plays a frame's sound events on the Web Audio clock. Reads only the SoundFrame the app reports
// (`Model.sounds`), as the view reads the Model; imports nothing outside src/audio/ (`tests/boundaries.test.js`).
//
// Timing: an event at play time t in a frame whose playhead is p plays at now + lookahead - (p - t)/timeScale, so a
// contact lands at its own time inside the frame, not on the frame's edge, and gaps stretch in slow motion while the
// pitch stays. Browsers start an AudioContext suspended until a user gesture, so the context is made in `unlock()`,
// which input calls on the first pointerdown or keydown; nothing plays before it.

import { voiceOf } from './voices.js';

/** @typedef {import('../contracts').SoundFrame} SoundFrame */
/** @typedef {import('../contracts').SoundEvent} SoundEvent */
/**
 * The part of an AudioContext this layer uses; the tests pass a recording fake.
 * @typedef {Pick<AudioContext, 'currentTime' | 'state' | 'sampleRate' | 'destination' | 'resume' | 'suspend' | 'createGain' | 'createOscillator' | 'createBiquadFilter' | 'createBufferSource' | 'createBuffer' | 'createStereoPanner' | 'createDynamicsCompressor'>} AudioContextLike
 */

/** Most voices sounding at once; past it the quietest is cut, or the new one dropped if it is quieter still. */
export const MAX_VOICES = 24;
/** One frame at 60 Hz: how far ahead of now a frame's sounds are placed, s. */
export const LOOKAHEAD = 1/60;
/** Master level at volume 1. */
export const MASTER = 0.6;
/** Rolling noise at full rolling speed, against a contact at full level: kept to a fifth. */
export const ROLL_LEVEL = 0.2;
/** Sum of the balls' rolling speeds, m/s, that gives the full rolling level. */
export const ROLL_FULL = 4;
/** How far a sound pans left or right at the table's ends (-1 to 1 is the full field). */
export const PAN = 0.6;

/**
 * @param {{ create?: () => AudioContextLike | null, volume?: number, enabled?: boolean }} [opts] `create` makes the context
 *   (default: a new AudioContext, or null where there is none)
 */
export function createAudio(opts = {}) {
  const create = opts.create ?? (() => {
    /** @type {any} */ const g = globalThis; const C = g.AudioContext ?? g.webkitAudioContext;
    return C ? /** @type {AudioContextLike} */ (new C({ latencyHint: 'interactive' })) : null;
  });
  /** @type {AudioContextLike | null} */ let ctx = null;
  /** @type {GainNode | null} */ let master = null;
  /** @type {GainNode | null} */ let roll = null;
  /** @type {BiquadFilterNode | null} */ let rollFilter = null;
  /** @type {AudioBuffer | null} */ let noise = null;
  let volume = opts.volume ?? 1, enabled = opts.enabled ?? true, hidden = false, scheduled = 0;
  /** @type {{ end: number, speed: number, stop: (at: number) => void }[]} */ let voices = [];

  const level = () => enabled ? MASTER*volume : 0;

  function build() {
    const c = /** @type {AudioContextLike} */ (ctx);
    // the break's first contacts sum past full scale (tools/sound-render.js measures about 2.7 times it), so the master
    // runs into a limiter: a fast compressor at -3 dB, ratio 20
    const limit = c.createDynamicsCompressor();
    limit.threshold.value = -3; limit.knee.value = 0; limit.ratio.value = 20; limit.attack.value = 0.001; limit.release.value = 0.1;
    limit.connect(c.destination);
    master = c.createGain(); master.gain.value = level(); master.connect(limit);
    // one second of white noise, from a fixed seed so tests see the same buffer
    noise = c.createBuffer(1, Math.round(c.sampleRate), c.sampleRate);
    const d = noise.getChannelData(0); let s = 0x9e3779b9;
    for (let i = 0; i < d.length; i++) { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; d[i] = ((s >>> 0)/0xffffffff)*2 - 1; }
    // rolling: looped noise through a low band-pass, its level set each frame
    const src = c.createBufferSource(); src.buffer = noise; src.loop = true;
    rollFilter = c.createBiquadFilter(); rollFilter.type = 'bandpass'; rollFilter.frequency.value = 180; rollFilter.Q.value = 0.8;
    roll = c.createGain(); roll.gain.value = 0;
    src.connect(rollFilter); rollFilter.connect(roll); roll.connect(master); src.start();
  }

  /** @param {SoundEvent} e @param {number} when */
  function voice(e, when) {
    const c = /** @type {AudioContextLike} */ (ctx), v = voiceOf(e.kind, e.speed);
    const out = c.createStereoPanner(); out.pan.value = (e.x*2 - 1)*PAN; out.connect(/** @type {GainNode} */ (master));
    /** @type {AudioScheduledSourceNode[]} */ const sources = [];
    for (const p of v.partials) {
      if (p.amp < 1e-4) continue;
      const o = c.createOscillator(), g = c.createGain();
      o.frequency.value = p.f;
      g.gain.setValueAtTime(p.amp, when);
      g.gain.setTargetAtTime(0, when, p.decay);
      o.connect(g); g.connect(out); o.start(when); o.stop(when + 7*p.decay); sources.push(o);
    }
    if (v.noise && v.noise.amp >= 1e-4) {
      const n = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
      n.buffer = noise; f.type = 'bandpass'; f.frequency.value = v.noise.f; f.Q.value = 1.2;
      g.gain.setValueAtTime(v.noise.amp, when);
      g.gain.setTargetAtTime(0, when, v.noise.len/4);
      n.connect(f); f.connect(g); g.connect(out); n.start(when); n.stop(when + v.noise.len); sources.push(n);
    }
    // a drop into a pocket that already holds balls knocks against them a moment later
    if (e.kind === 'pocket' && (e.depth ?? 0) > 0) {
      const k = voiceOf('ball', Math.min(1.5, e.speed*0.5)), t = when + 0.05;
      for (const p of k.partials) {
        const o = c.createOscillator(), g = c.createGain(); o.frequency.value = p.f;
        g.gain.setValueAtTime(p.amp*0.5, t); g.gain.setTargetAtTime(0, t, p.decay);
        o.connect(g); g.connect(out); o.start(t); o.stop(t + 7*p.decay); sources.push(o);
      }
    }
    if (!sources.length) { out.disconnect(); return null; }
    const end = when + v.length + (e.kind === 'pocket' ? 0.1 : 0);
    sources[sources.length - 1].onended = () => out.disconnect();
    return { end, speed: e.speed, stop: (/** @type {number} */ at) => { for (const s of sources) { try { s.stop(at); } catch { /* already stopped */ } } } };
  }

  const api = {
    /** Make or wake the context; call from a user gesture. Safe to call again. */
    unlock() {
      if (!ctx) { try { ctx = create(); } catch { ctx = null; } if (!ctx) return; build(); }
      if (ctx.state === 'suspended' && !hidden) ctx.resume().catch(() => {});
    },
    /** Sound on or off (the Settings switch and the mute key). @param {boolean} on */
    setEnabled(on) { enabled = on; if (master && ctx) master.gain.setTargetAtTime(level(), ctx.currentTime, 0.02); if (!on) api.hush(); },
    /** 0 to 1. @param {number} v */
    setVolume(v) { volume = Math.max(0, Math.min(1, v)); if (master && ctx) master.gain.setTargetAtTime(level(), ctx.currentTime, 0.02); },
    /** Stop every sounding voice now (a new shot, a replay stopped, sound turned off). */
    hush() { if (ctx) for (const v of voices) v.stop(ctx.currentTime); voices = []; if (roll && ctx) roll.gain.setTargetAtTime(0, ctx.currentTime, 0.02); },
    /** The page was hidden or shown: a hidden page lets the audio hardware sleep. @param {boolean} isHidden */
    setHidden(isHidden) {
      hidden = isHidden; if (!ctx) return;
      if (isHidden) { api.hush(); ctx.suspend().catch(() => {}); } else ctx.resume().catch(() => {});
    },
    /** Schedule one frame's sound. @param {SoundFrame} f */
    play(f) {
      if (!ctx || !master || !roll || !rollFilter || hidden || ctx.state !== 'running') return;
      const now = ctx.currentTime;
      roll.gain.setTargetAtTime(enabled ? ROLL_LEVEL*Math.min(1, f.rolling/ROLL_FULL) : 0, now, 0.05);
      rollFilter.frequency.setTargetAtTime(f.sliding ? 320 : 180, now, 0.05);
      if (!enabled || !f.events.length) return;
      voices = voices.filter(v => v.end > now);
      const scale = f.timeScale > 0 ? f.timeScale : 1;
      for (const e of f.events) {
        const when = Math.max(now, now + LOOKAHEAD - (f.playhead - e.t)/scale);
        if (voices.length >= MAX_VOICES) {
          let q = 0; for (let i = 1; i < voices.length; i++) if (voices[i].speed < voices[q].speed) q = i;
          if (voices[q].speed >= e.speed) continue;
          voices[q].stop(when); voices.splice(q, 1);
        }
        const v = voice(e, when); if (v) { voices.push(v); scheduled++; }
      }
    },
    /** For tests and the settings row. */
    state: () => ({ unlocked: !!ctx, running: !!ctx && ctx.state === 'running', voices: voices.length, scheduled, enabled, volume, hidden }),
  };
  return api;
}
/** @typedef {ReturnType<typeof createAudio>} Audio */
