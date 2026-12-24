// The audio layer: plays a frame's sound events on the Web Audio clock. Reads only the SoundFrame the app reports
// (`Model.sounds`), as the view reads the Model; imports nothing outside src/audio/ (`tests/boundaries.test.js`).
//
// Timing: an event at play time t in a frame whose playhead is p plays at now + lookahead - (p - t)/timeScale, so a
// contact lands at its own time inside the frame, not on the frame's edge, and gaps stretch in slow motion while the
// pitch stays. Browsers start an AudioContext suspended until a user gesture, so the context is made in `unlock()`,
// which input calls on the first pointerdown or keydown; nothing plays before it.

import { createRoom } from './room.js';
import { PAN, onScreen, panOf, rollSides } from './stage.js';
import { RECIPES, levelOf, impacts } from './voices.js';

/** @typedef {import('../contracts').SoundFrame} SoundFrame */
/** @typedef {import('../contracts').SoundEvent} SoundEvent */
/**
 * The part of an AudioContext this layer uses; the tests pass a recording fake.
 * @typedef {Pick<AudioContext, 'currentTime' | 'state' | 'sampleRate' | 'destination' | 'resume' | 'suspend' | 'createGain' | 'createBiquadFilter' | 'createBufferSource' | 'createBuffer' | 'createStereoPanner' | 'createDynamicsCompressor' | 'createConvolver'>} AudioContextLike
 */

/** Most voices sounding at once; past it the quietest is cut, or the new one dropped if it is quieter still. */
export const MAX_VOICES = 24;
/** One frame at 60 Hz: how far ahead of now a frame's sounds are placed, s. */
export const LOOKAHEAD = 1/60;
/** Master level at volume 1. */
export const MASTER = 0.6;
/** Rolling stays well below even a light contact. The power of both sides together. */
export const ROLL_LEVEL = 0.12;
/** Sum of the balls' rolling speeds, m/s, that gives the full rolling level. */
export const ROLL_FULL = 4;
export { KNOCK } from './voices.js';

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
  /** the rolling noise's level on the left and on the right @type {[GainNode, GainNode] | null} */ let roll = null;
  /** @type {BiquadFilterNode[]} */ let rollFilters = [];
  let volume = opts.volume ?? 1, enabled = opts.enabled ?? true, hidden = false, scheduled = 0;
  /** @type {{ end: number, level: number, side: number, stop: (at: number) => void }[]} */ let voices = [];

  /** @type {ConvolverNode | null} */ let reflections = null;
  /** @type {(() => void) | null} */ let stopRoom = null;
  let roomWanted = false;

  function syncRoom() {
    if (ctx && master && roomWanted && enabled && volume > 0 && !hidden) {
      stopRoom ??= createRoom(ctx, master);
    } else {
      stopRoom?.();
      stopRoom = null;
    }
  }

  const level = () => enabled ? MASTER*volume : 0;

  function build() {
    const c = /** @type {AudioContextLike} */ (ctx);
    // Overlapping contacts can exceed full scale on the break. Limit the combined signal.
    const limit = c.createDynamicsCompressor();
    limit.threshold.value = -3; limit.knee.value = 0; limit.ratio.value = 20; limit.attack.value = 0.001; limit.release.value = 0.1;
    // The compressor adds makeup gain and can overshoot on a sharp break.
    // Reserve another 6 dB after it, independently of the player's volume.
    const output = c.createGain();
    output.gain.value = .5;
    limit.connect(output); output.connect(c.destination);
    master = c.createGain(); master.gain.value = level(); master.connect(limit);
    // one second of white noise, from a fixed seed so tests see the same buffer
    const noise = c.createBuffer(1, Math.round(c.sampleRate), c.sampleRate);
    const d = noise.getChannelData(0); let s = 0x9e3779b9;
    for (let i = 0; i < d.length; i++) { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; d[i] = ((s >>> 0)/0xffffffff)*2 - 1; }
    // The room outlasts the impact. Diffuse returns build under the early reflections.
    const rate = c.sampleRate, impulse = c.createBuffer(1, Math.round(.36*rate), rate);
    const tail = impulse.getChannelData(0), start = Math.round(.006*rate);
    const gain = .032*Math.sqrt(44100/rate);
    for (let i = start; i < tail.length; i++) {
      const t = (i-start)/rate;
      tail[i] = d[i]*gain*Math.exp(-t/.064);
    }
    tail[Math.round(.008*rate)] += .15;
    tail[Math.round(.014*rate)] += .11;
    tail[Math.round(.024*rate)] -= .085;
    reflections = c.createConvolver();
    reflections.normalize = false;
    reflections.buffer = impulse;
    reflections.connect(master);
    // rolling: looped noise through a low band-pass on each side, its level set each frame. The sides start at different
    // places in the loop: the same noise on both would merge into one sound between them.
    /** @param {number} pan @param {number} offset s */
    const side = (pan, offset) => {
      const src = c.createBufferSource(); src.buffer = noise; src.loop = true;
      const band = c.createBiquadFilter(); band.type = 'bandpass'; band.frequency.value = 180; band.Q.value = 0.8;
      const cloth = c.createBiquadFilter(); cloth.type = 'lowpass'; cloth.frequency.value = 660;
      const g = c.createGain(), p = c.createStereoPanner(); g.gain.value = 0; p.pan.value = pan;
      src.connect(band); band.connect(cloth); cloth.connect(g); g.connect(p); p.connect(/** @type {GainNode} */ (master));
      src.start(0, offset); rollFilters.push(band); return g;
    };
    roll = [side(-PAN, 0), side(PAN, 0.37)];
  }

  /** The rolling noise's levels, left and right. @param {readonly [number, number]} sides @param {number} fade s */
  function setRoll(sides, fade) {
    if (ctx && roll) for (let i = 0; i < 2; i++) roll[i].gain.setTargetAtTime(ROLL_LEVEL*sides[i], ctx.currentTime, fade);
  }

  /** @param {SoundEvent} e @param {number} when @param {boolean} turned */
  function voice(e, when, turned) {
    const c = /** @type {AudioContextLike} */ (ctx);
    const out = c.createStereoPanner(); out.pan.value = panOf(e, turned);
    // one gain for the whole voice, so a voice cut for the cap fades in 2 ms instead of clicking
    const env = c.createGain(); env.connect(out); out.connect(/** @type {GainNode} */ (master));
    if (reflections) out.connect(reflections);
    const sources = impacts(e, c.sampleRate).map(({samples, delay}) => {
      const buffer = c.createBuffer(1, samples.length, c.sampleRate);
      buffer.getChannelData(0).set(samples);
      const source = c.createBufferSource(), start = when + delay, end = start + samples.length/c.sampleRate;
      source.buffer = buffer;
      source.connect(env); source.start(start); source.stop(end);
      return {source, end};
    });
    // A pocket can have a second contact. The longer liner tail must finish too.
    const last = sources.reduce((a, b) => a.end >= b.end ? a : b);
    last.source.onended = () => { env.disconnect(); out.disconnect(); };
    return { end: last.end, side: onScreen(e, turned).side, level: levelOf(RECIPES[e.kind], e.speed), stop: (/** @type {number} */ at) => {
      env.gain.setTargetAtTime(0, at, 0.002);
      for (const {source} of sources) { try { source.stop(at + 0.015); } catch { /* already stopped */ } }
    } };
  }

  const api = {
    /** Make or wake the context; call from a user gesture. Safe to call again. */
    unlock() {
      if (!ctx) { try { ctx = create(); } catch { ctx = null; } if (!ctx) return; build(); syncRoom(); }
      // suspended before a gesture; 'interrupted' on iOS after a call or another app took the audio
      if (ctx.state !== 'running' && ctx.state !== 'closed' && !hidden) ctx.resume().catch(() => {});
    },
    /** Only the welcome and setup screens request the room. @param {boolean} on */
    setRoom(on) { roomWanted = on; syncRoom(); },
    /** Sound on or off (the Settings switch and the mute key). @param {boolean} on */
    setEnabled(on) { enabled = on; if (master && ctx) master.gain.setTargetAtTime(level(), ctx.currentTime, 0.02); if (!on) api.hush(); syncRoom(); },
    /** 0 to 1. @param {number} v */
    setVolume(v) { volume = Math.max(0, Math.min(1, v)); if (master && ctx) master.gain.setTargetAtTime(level(), ctx.currentTime, 0.02); syncRoom(); },
    /** Stop every sounding voice now (a new shot, a replay stopped, sound turned off). */
    hush() { if (ctx) for (const v of voices) v.stop(ctx.currentTime); voices = []; setRoll([0, 0], 0.02); },
    /** The page was hidden or shown: a hidden page lets the audio hardware sleep. @param {boolean} isHidden */
    setHidden(isHidden) {
      hidden = isHidden; syncRoom(); if (!ctx) return;
      if (isHidden) { api.hush(); ctx.suspend().catch(() => {}); } else ctx.resume().catch(() => {});
    },
    /** Schedule one frame's sound. @param {SoundFrame} f @param {boolean} [turned] the table is drawn standing upright */
    play(f, turned = false) {
      if (!ctx || !master || !roll || hidden || ctx.state !== 'running') return;
      const now = ctx.currentTime;
      setRoll(enabled ? rollSides(f.rolling, turned, ROLL_FULL) : [0, 0], 0.05);
      for (const band of rollFilters) band.frequency.setTargetAtTime(f.sliding ? 320 : 180, now, 0.05);
      if (!enabled || !f.events.length) return;
      voices = voices.filter(v => v.end > now);
      const scale = f.timeScale > 0 ? f.timeScale : 1;
      for (const e of f.events) {
        const when = Math.max(now, now + LOOKAHEAD - (f.playhead - e.t)/scale);
        if (voices.length >= MAX_VOICES) {
          // by level, not speed: the kinds reach full level at different speeds
          const lv = levelOf(RECIPES[e.kind], e.speed);
          let q = 0; for (let i = 1; i < voices.length; i++) if (voices[i].level < voices[q].level) q = i;
          if (voices[q].level >= lv) continue;
          voices[q].stop(when); voices.splice(q, 1);
        }
        const v = voice(e, when, turned); if (v) { voices.push(v); scheduled++; }
      }
    },
    /** For tests and the settings row. */
    state: () => ({ unlocked: !!ctx, rate: ctx?.sampleRate, room: !!stopRoom, running: !!ctx && ctx.state === 'running', voices: voices.length, levels: voices.map(v => v.level), sides: voices.map(v => v.side), scheduled, enabled, volume, hidden }),
  };
  return api;
}
/** @typedef {ReturnType<typeof createAudio>} Audio */
