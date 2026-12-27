// Worker SimPort (option C, stage one): the stroke is struck here, the worker runs the whole shot
// to rest and streams it back in 2 ms samples, and `advance` only plays those samples on the
// frame clock. No physics steps on the main thread, so the break's cluster solves no longer land
// in a frame. Same four calls as `inThreadSim`, so the controller, rules and view do not change.
//
// With no worker (none could start, or it failed to load) each shot goes to `inThreadSim`, which
// steps on the frame clock as before. A worker that fails during a shot is replaced for that shot
// by the same `runShot` on this thread.

import { cloneBall, createWorld, strike, H } from '../physics/index.js';
import { runShot, SAMPLE_EVERY, STRIDE } from '../physics/shot.js';
import { showBetween } from './playback.js';
import { inThreadSim } from './sim-port.js';
import { createSoundTrack, eventsUpTo, DT } from './sound.js';

/** @typedef {import('../contracts').SimPort} SimPort */
/** @typedef {import('../contracts').World} World */
/** @typedef {import('../contracts').BallState} BallState */
/** @typedef {import('../contracts').ShotChunk} ShotChunk */
/** @typedef {import('../contracts').ShotEnd} ShotEnd */
/** @typedef {import('../contracts').ShotReply} ShotReply */
/** @typedef {import('../contracts').ShotRequest} ShotRequest */
/** The part of a Worker this port uses; tests pass a stand-in. */
/** @typedef {{ postMessage(m: ShotRequest): void, terminate(): void, onmessage: ((e: MessageEvent<ShotReply>) => void) | null, onerror: ((e: Event) => void) | null }} WorkerLike */

const MAX_STEPS_PER_FRAME = 600;
const TRACE_EVERY = 0.012;

/**
 * @param {{ spawn?: () => WorkerLike | null, onShot?: (tape: import('./replay.js').ShotTape) => void }} [opts] `spawn` starts the worker;
 *   leave it out to run on this thread. `onShot` gets each finished shot's samples, for replay.
 * @returns {SimPort & { kind(): 'worker' | 'thread' }}
 */
export function workerSim(opts = {}) {
  /** @type {WorkerLike | null} */ let worker = null;
  try { worker = opts.spawn?.() ?? null; } catch { worker = null; }

  /** @type {World | null} */ let world = null;
  let job = 0;
  /** @type {BallState[]} */ let struck = [];      // the table at the strike, kept for a fallback rerun
  /** @type {ShotChunk[]} */ let chunks = [];
  let total = 0;                                     // samples received
  /** @type {ShotEnd | null} */ let end = null;
  /** @type {BallState[]} */ let shown = [];        // what advance returns; overwritten from samples
  let pos = 0, acc = 0, traceT = 0, ci = 0;          // substeps played, unplayed wall time, cue index
  /** @type {import('../contracts').PhysicsEvent[]} */ let evs = [];   // the chunks' events so far, joined
  let ec = 0, heard = 0;                             // next event to sound; last sample interval sounded
  /** @type {import('./sound.js').SoundTrack | null} */ let track = null;
  /** @type {{ V: number, miscue: boolean } | undefined} */ let stroke;

  /** @param {ShotChunk} c */
  const take = c => {
    chunks.push(c); total += c.count; for (const e of c.events) evs.push(e);
    if (c.end) { end = c.end; if (world) opts.onShot?.({ params: world.params, table: world.table, balls: struck, chunks: chunks.slice(), end, strike: stroke }); }
  };
  const local = () => { const w = createWorld({ params: need().params, table: need().table, balls: struck.map(cloneBall) }); runShot(w, take); };
  const fail = () => { if (worker) { worker.terminate(); worker = null; } if (struck.length && !end) { chunks = []; total = 0; evs = []; local(); } };

  if (worker) {
    worker.onmessage = e => {
      const r = e.data; if (r.job !== job) return;
      if ('error' in r) { console.warn('simulation worker failed, running on the main thread:', r.error); fail(); }
      else take(r.chunk);
    };
    worker.onerror = e => { e.preventDefault?.(); console.warn('simulation worker unavailable, running on the main thread'); fail(); };
  }

  const need = () => { if (!world) throw new Error('sim used before load'); return world; };
  /** @param {number} k sample index @returns {[Float32Array, number] | null} */
  function sample(k) {
    for (let i = chunks.length - 1; i >= 0; i--) { const c = chunks[i]; if (k >= c.start && k < c.start + c.count) return [c.data, k - c.start]; }
    return null;
  }
  /** cue ball on the table and moving at sample k */
  const cueMoving = (/** @type {number} */ k) => {
    const s = sample(k); if (!s) return false;
    const o = (s[1]*shown.length + ci)*STRIDE, d = s[0];
    return d[o+16] === 1 && !!(d[o+2] || d[o+3] || d[o+4] || d[o+5] || d[o+6] || d[o+18] || d[o+19]);
  };

  /** @type {SimPort} */
  const ahead = {
    load(params, table, balls) {
      world = createWorld({ params, table, balls: balls.map(cloneBall) });
    },
    strike(input) {
      const w = need(), cue = w.balls.find(b => b.id === 0);
      if (!cue || !cue.on) throw new Error('strike without a cue ball on the table');
      w.events = [];
      const r = strike(w.params, cue, input);
      job++; chunks = []; total = 0; end = null; pos = 0; acc = 0; traceT = 0; evs = []; ec = 0; heard = 0;
      struck = w.balls.map(cloneBall); shown = w.balls.map(cloneBall); ci = w.balls.indexOf(cue);
      track = createSoundTrack({ params: w.params, table: w.table, ids: struck.map(b => b.id) });
      track.strike(r.miscue, input.V, cue.x, cue.y);
      stroke = { V: input.V, miscue: r.miscue };
      if (worker) worker.postMessage({ job, params: w.params, table: w.table, balls: struck });
      else local();
      return { ...r, launch: Math.hypot(cue.vx, cue.vy) };
    },
    advance(dt, scale) {
      /** @type {{x: number, y: number}[]} */ const cuePath = [];
      /** sound every sample interval up to sample k @param {number} k */
      const hear = k => {
        const t = /** @type {import('./sound.js').SoundTrack} */ (track);
        for (; heard < k; heard++) {
          const a = sample(heard), b = sample(heard + 1); if (!a || !b) break;
          const [es, next] = eventsUpTo(evs, ec, (heard + 1)*DT); ec = next;
          t.interval([a[0], a[1]*shown.length*STRIDE], [b[0], b[1]*shown.length*STRIDE], es, (heard + 1)*DT);
        }
      };
      const take = () => track ? track.take() : [];
      acc += dt*scale;
      const want = Math.min(Math.floor(acc/H + 1e-9), MAX_STEPS_PER_FRAME);
      const ready = end ? end.steps : Math.max(0, (total - 1)*SAMPLE_EVERY);
      const n = Math.max(0, Math.min(want, ready - pos));
      acc = n < want ? 0 : acc - n*H;                 // waiting on the worker: no debt, no skip after it
      const from = Math.floor(pos/SAMPLE_EVERY); pos += n;
      if (end && pos >= end.steps) {
        shown = end.balls.map(cloneBall); acc = 0;
        // every interval up to the last sample, then any event logged after it (with the last sample before it)
        const last = total - 1; hear(last); const s = sample(last);
        if (s && ec < evs.length) { const o = s[1]*shown.length*STRIDE; track?.interval([s[0], o], [s[0], o], evs.slice(ec), end.steps*H); ec = evs.length; }
        return { balls: shown, moving: false, simDt: n*H, cuePath, sounds: take() };
      }
      const k = Math.min(Math.floor(pos/SAMPLE_EVERY), total - 1);
      for (let j = from + 1; j <= k; j++) if (cueMoving(j) && (traceT += SAMPLE_EVERY*H) > TRACE_EVERY) {
        traceT = 0; const s = /** @type {[Float32Array, number]} */ (sample(j)), o = (s[1]*shown.length + ci)*STRIDE;
        cuePath.push({ x: s[0][o], y: s[0][o+1] });
      }
      const s = k >= 0 ? sample(k) : null;
      // the frame's exact time, `acc` included (0 while waiting on the worker), falls between samples k and k + 1
      if (s) showBetween(s, sample(k + 1), (pos + acc/H)/SAMPLE_EVERY - k, shown);
      hear(k);
      return { balls: shown, moving: true, simDt: n*H, cuePath, sounds: take() };
    },
    events() { return end ? end.events : []; },
  };
  const thread = inThreadSim();
  let port = ahead;
  return {
    kind: () => worker ? 'worker' : 'thread',
    load(params, table, balls) { port = worker ? ahead : thread; port.load(params, table, balls); },
    strike: input => port.strike(input),
    advance: (dt, scale) => port.advance(dt, scale),
    events: () => port.events(),
  };
}
