// Shot replay: keeps the last shots as the samples the shot worker already produced, and plays
// one back at any rate (slow motion), paused or scrubbed. During a replay the view gets
// `model(live)`: the live model with that shot's balls, table and timing swapped in, so nothing
// in the view changes. No physics runs: a replay is the recorded samples, exactly as played.

import { decodeShot, encodeShot, replayShot } from './shotcode.js';
import { cloneBall, H } from '../physics/index.js';
import { SAMPLE_EVERY, STRIDE } from '../physics/shot.js';
import { showBetween } from './playback.js';
import { createSoundTrack, eventsUpTo, soundFrame, silence } from './sound.js';

/** @typedef {import('../contracts').BallState} BallState */
/** @typedef {import('../contracts').Params} Params */
/** @typedef {import('../contracts').Table} Table */
/** @typedef {import('../contracts').ShotChunk} ShotChunk */
/** @typedef {import('../contracts').ShotEnd} ShotEnd */
/** One recorded shot; `pockets` names the pocket size, for its share code; `strike` the stroke's cue speed and miscue, for its sound (a tape from a shot link has none, and sounds the cue ball's launch speed). @typedef {{ params: Params, table: Table, balls: BallState[], chunks: ShotChunk[], end: ShotEnd, pockets?: import('../contracts').PocketKey, strike?: { V: number, miscue: boolean } }} ShotTape */
/** @typedef {import('./controller.js').Model} Model */
/** @typedef {{ active: boolean, revision: number, index: number, count: number, t: number, duration: number, rate: number, paused: boolean }} ReplayState */

/** Shots kept. A break is about 4.6 MB of samples, an ordinary shot 1 to 2 MB. */
export const KEEP = 10;
/** Seconds the last frame holds before a replay ends by itself. */
const HOLD = 0.8;
const TRACE_EVERY = 0.012;

export function createReplay() {
  /** @type {ShotTape[]} */ const tapes = [];
  /** @type {ShotTape | null} */ let tape = null;
  // Index and count both repeat once the buffer fills. Identify the session
  // so an interrupted seek or late clipboard response cannot edit a new one.
  let revision = 0;
  let index = -1, t = 0, rate = 1, paused = false, held = 0, traceT = 0;
  /** @type {BallState[]} */ let shown = [];
  let lastK = 0, ec = 0;
  /** @type {import('./sound.js').SoundTrack | null} */ let track = null;

  const duration = (/** @type {ShotTape} */ s) => s.end.steps*H;
  const samples = (/** @type {ShotTape} */ s) => s.chunks.reduce((n, c) => n + c.count, 0);
  /** @param {ShotTape} s @param {number} k @returns {[Float32Array, number]} */
  const at = (s, k) => { for (const c of s.chunks) if (k < c.start + c.count) return [c.data, k - c.start]; const c = /** @type {ShotChunk} */ (s.chunks.at(-1)); return [c.data, c.count - 1]; };
  const sampleOf = (/** @type {ShotTape} */ s, /** @type {number} */ time) => Math.min(samples(s) - 1, Math.floor(time/(SAMPLE_EVERY*H) + 1e-9));
  /** a fresh sound track at time t: from the start it sounds the stroke, from a seek only what follows */
  const listen = (/** @type {ShotTape} */ s) => {
    track = createSoundTrack({ params: s.params, table: s.table, ids: s.balls.map(b => b.id) });
    // from the start every event plays, a contact at the strike's instant too; after a seek only those past the sample
    ec = 0; if (t > 0) while (ec < s.end.events.length && s.end.events[ec].t <= lastK*SAMPLE_EVERY*H + 1e-9) ec++;
    if (t === 0) { const c = s.balls.find(b => b.id === 0); if (c) track.strike(s.strike?.miscue ?? false, s.strike?.V ?? Math.hypot(c.vx, c.vy), c.x, c.y); }
  };
  const draw = () => {
    if (!tape) return;
    if (t >= duration(tape)) { shown = tape.end.balls.map(cloneBall); return; }
    const k = sampleOf(tape, t);
    showBetween(at(tape, k), k + 1 < samples(tape) ? at(tape, k + 1) : null, t/(SAMPLE_EVERY*H) - k, shown);
  };

  // A lesson example holds its setup first. The four stroke lessons then play
  // a temporary tape. Index -1 keeps every example outside the player's history.
  /** @typedef {{ model: Model, power: ReturnType<import('./controller.js').Controller['power']> }} Example */
  /** @type {Example | null} */ let example = null;
  let previousRate = rate;
  let lead = 0, elapsed = 0;
  const total = () => lead + (tape ? duration(tape) : 0);
  /** @param {ShotTape | null} shot @param {number} i @param {number} r @param {Example | null} setup */
  function start(shot, i, r, setup) {
    revision++;
    if (setup && !example) previousRate = rate;
    example = setup; lead = setup ? 2 : 0; elapsed = 0;
    tape = shot; index = i; t = 0; rate = r; paused = false; held = 0; traceT = 0; lastK = 0;
    if (tape) { shown = tape.balls.map(cloneBall); draw(); listen(tape); }
  }

  const api = {
    example: () => example,
    /** Play a lesson, or one stroke of a plan, without adding it to the buffer. @param {{ setup: Example | null, shot: ShotTape | null }} demo setup: held before the shot; null: only the shot */
    demonstrate({ setup, shot }) { start(shot, -1, 1, setup); },
    /** Record a finished shot (called by the worker SimPort). @param {ShotTape} s */
    record(s) { tapes.push(s); if (tapes.length > KEEP) tapes.shift(); revision++; },
    count: () => tapes.length,
    /** Start replaying shot i (default: the last one). @param {number} [i] @param {number} [r] rate, 1 = real time */
    play(i = tapes.length - 1, r = rate) {
      if (i < 0 || i >= tapes.length) return false;
      start(tapes[i], i, r, null);
      return true;
    },
    /** The share code for shot i (default: the last one), or null. @param {number} [i] */
    code(i = tapes.length - 1) { const s = tapes[i]; return s ? encodeShot(s, s.pockets ?? 'regulation') : null; },
    /**
     * Open a share code: run the shot again here, keep it with the others and play it. `same` says
     * whether every ball stopped within 1 mm of where it did when the shot was recorded. Throws on a bad code.
     * @param {string} code @param {number} [r] rate
     */
    open(code, r = rate) {
      const d = decodeShot(code), { tape: s, same, worst, older } = replayShot(d);
      api.record({ ...s, pockets: d.pockets }); api.play(tapes.length - 1, r);
      return { same, worst, older };
    },
    pause() { paused = true; },
    resume() { paused = false; },
    /** @param {number} r */
    setRate(r) { rate = Math.max(0.01, Math.min(4, r)); },
    /** Jump to a fraction of the shot. @param {number} f */
    seek(f) {
      if (!tape && !example) return;
      const target = Math.max(0, Math.min(1, f))*total();
      elapsed = Math.min(lead, target); t = target - elapsed; held = 0;
      if (tape) { lastK = sampleOf(tape, t); draw(); listen(tape); }
    },
    stop() { if (tape || example) revision++; if (example) rate = previousRate; tape = example = null; elapsed = lead = 0; index = -1; },
    /** @returns {ReplayState} */
    state: () => ({ active: !!tape || !!example, revision, index, count: tapes.length, t: elapsed + t, duration: total(), rate, paused }),
    /**
     * Advance by wall seconds; returns what the view should draw, or null when no replay is on.
     * @param {Model} live @param {number} dt
     * @returns {Model | null}
     */
    frame(live, dt) {
      if (example) {
        if (live.match.drill?.key !== example.model.match.drill?.key) { api.stop(); return null; }
        if (elapsed < lead) {
          if (!paused) elapsed = Math.min(lead, elapsed + dt*rate);
          return { ...example.model, canUndo: false, canRedo: false };
        }
        if (!tape) { api.stop(); return null; }
      }
      if (!tape) return null;
      const s = tape, d = duration(s), t0 = t;
      if (!paused) { t = Math.min(d, t + dt*rate); if (t >= d && (held += dt) > HOLD) { api.stop(); return null; } }
      draw();
      // cue trace, as in live play: one point per 12 ms of play while the cue ball moves
      /** @type {{x: number, y: number}[]} */ const cuePath = [];
      const k = sampleOf(s, t), ci = s.balls.findIndex(b => b.id === 0), n = s.balls.length, dt2 = SAMPLE_EVERY*H;
      for (let j = lastK + 1; j <= k; j++) {
        const [dd, i] = at(s, j), o = (i*n + ci)*STRIDE;
        if (ci >= 0 && dd[o+16] === 1 && (dd[o+2] || dd[o+3]) && (traceT += dt2) > TRACE_EVERY) { traceT = 0; cuePath.push({ x: dd[o], y: dd[o+1] }); }
        const [pd, pi] = at(s, j - 1), [es, next] = eventsUpTo(s.end.events, ec, j*dt2); ec = next;
        track?.interval([pd, pi*n*STRIDE], [dd, i*n*STRIDE], es, j*dt2);
      }
      // at the end of the shot, any event logged after the last sample
      if (t >= d && track && ec < s.end.events.length) { const [pd, pi] = at(s, k); track.interval([pd, pi*n*STRIDE], [pd, pi*n*STRIDE], s.end.events.slice(ec), d); ec = s.end.events.length; }
      lastK = k;
      const sounds = paused ? silence(rate, t) : soundFrame(track ? track.take() : [], shown, s.params, rate, t);
      return { ...(example?.model ?? live), params: s.params, table: s.table, balls: shown, mode: 'run', canUndo: false, canRedo: false, simDt: t - t0, cuePath, sounds };
    },
  };
  return api;
}
/** @typedef {ReturnType<typeof createReplay>} Replay */
