// Shot replay: keeps the last shots as the samples the shot worker already produced, and plays
// one back at any rate (slow motion), paused or scrubbed. During a replay the view gets
// `model(live)`: the live model with that shot's balls, table and timing swapped in, so nothing
// in the view changes. No physics runs: a replay is the recorded samples, exactly as played.

import { decodeShot, encodeShot, replayShot } from './shotcode.js';
import { cloneBall, H } from '../physics/index.js';
import { unpack, SAMPLE_EVERY, STRIDE } from '../physics/shot.js';

/** @typedef {import('../contracts').BallState} BallState */
/** @typedef {import('../contracts').Params} Params */
/** @typedef {import('../contracts').Table} Table */
/** @typedef {import('../contracts').ShotChunk} ShotChunk */
/** @typedef {import('../contracts').ShotEnd} ShotEnd */
/** One recorded shot; `pockets` names the pocket size, for its share code. @typedef {{ params: Params, table: Table, balls: BallState[], chunks: ShotChunk[], end: ShotEnd, pockets?: import('../contracts').PocketKey }} ShotTape */
/** @typedef {import('./controller.js').Model} Model */
/** @typedef {{ active: boolean, index: number, count: number, t: number, duration: number, rate: number, paused: boolean }} ReplayState */

/** Shots kept. A break is about 4.6 MB of samples, an ordinary shot 1 to 2 MB. */
export const KEEP = 10;
/** Seconds the last frame holds before a replay ends by itself. */
const HOLD = 0.8;
const TRACE_EVERY = 0.012;

export function createReplay() {
  /** @type {ShotTape[]} */ const tapes = [];
  /** @type {ShotTape | null} */ let tape = null;
  let index = -1, t = 0, rate = 1, paused = false, held = 0, traceT = 0;
  /** @type {BallState[]} */ let shown = [];
  let lastK = 0;

  const duration = (/** @type {ShotTape} */ s) => s.end.steps*H;
  const samples = (/** @type {ShotTape} */ s) => s.chunks.reduce((n, c) => n + c.count, 0);
  /** @param {ShotTape} s @param {number} k @returns {[Float32Array, number]} */
  const at = (s, k) => { for (const c of s.chunks) if (k < c.start + c.count) return [c.data, k - c.start]; const c = /** @type {ShotChunk} */ (s.chunks.at(-1)); return [c.data, c.count - 1]; };
  const sampleOf = (/** @type {ShotTape} */ s, /** @type {number} */ time) => Math.min(samples(s) - 1, Math.floor(time/(SAMPLE_EVERY*H) + 1e-9));
  const draw = () => {
    if (!tape) return;
    if (t >= duration(tape)) { shown = tape.end.balls.map(cloneBall); return; }
    const [d, i] = at(tape, sampleOf(tape, t)); unpack(d, i, shown);
  };

  const api = {
    /** Record a finished shot (called by the worker SimPort). @param {ShotTape} s */
    record(s) { tapes.push(s); if (tapes.length > KEEP) tapes.shift(); },
    count: () => tapes.length,
    /** Start replaying shot i (default: the last one). @param {number} [i] @param {number} [r] rate, 1 = real time */
    play(i = tapes.length - 1, r = rate) {
      if (i < 0 || i >= tapes.length) return false;
      tape = tapes[i]; index = i; t = 0; rate = r; paused = false; held = 0; traceT = 0; lastK = 0;
      shown = tape.balls.map(cloneBall); draw();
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
    seek(f) { if (!tape) return; t = Math.max(0, Math.min(1, f))*duration(tape); held = 0; lastK = sampleOf(tape, t); draw(); },
    stop() { tape = null; index = -1; },
    /** @returns {ReplayState} */
    state: () => ({ active: !!tape, index, count: tapes.length, t, duration: tape ? duration(tape) : 0, rate, paused }),
    /**
     * Advance by wall seconds; returns what the view should draw, or null when no replay is on.
     * @param {Model} live @param {number} dt
     * @returns {Model | null}
     */
    frame(live, dt) {
      if (!tape) return null;
      const s = tape, d = duration(s), t0 = t;
      if (!paused) { t = Math.min(d, t + dt*rate); if (t >= d && (held += dt) > HOLD) { api.stop(); return null; } }
      draw();
      // cue trace, as in live play: one point per 12 ms of play while the cue ball moves
      /** @type {{x: number, y: number}[]} */ const cuePath = [];
      const k = sampleOf(s, t), ci = s.balls.findIndex(b => b.id === 0);
      for (let j = lastK + 1; j <= k && ci >= 0; j++) {
        const [dd, i] = at(s, j), o = (i*s.balls.length + ci)*STRIDE;
        if (dd[o+16] === 1 && (dd[o+2] || dd[o+3]) && (traceT += SAMPLE_EVERY*H) > TRACE_EVERY) { traceT = 0; cuePath.push({ x: dd[o], y: dd[o+1] }); }
      }
      lastK = k;
      return { ...live, params: s.params, table: s.table, balls: shown, mode: 'run', simDt: t - t0, cuePath };
    },
  };
  return api;
}
/** @typedef {ReturnType<typeof createReplay>} Replay */
