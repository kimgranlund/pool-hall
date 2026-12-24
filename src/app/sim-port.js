// In-thread SimPort: advances the world on the frame clock in 2 ms samples, on the event solver, with the same
// calls the worker's runShot makes, so both end bit for bit alike.

import { anyMoving, createWorld, isMoving, strike, cloneBall, H, advance } from '../physics/index.js';
import { SAMPLE_EVERY, STRIDE, pack } from '../physics/shot.js';
import { createSoundTrack } from './sound.js';

/** @typedef {import('../contracts').SimPort} SimPort */
/** @typedef {import('../contracts').World} World */

const MAX_STEPS_PER_FRAME = 600, DT = SAMPLE_EVERY*H;
const TRACE_EVERY = 0.012;

/** @returns {SimPort} */
export function inThreadSim() {
  /** @type {World | null} */ let world = null;
  let acc = 0, traceT = 0, seen = 0;
  /** @type {import('./sound.js').SoundTrack | null} */ let track = null;
  // the samples before and after each 2 ms call, for the sound of what it logged
  let before = new Float32Array(0), after = new Float32Array(0);
  const need = () => { if (!world) throw new Error('sim used before load'); return world; };
  return {
    load(params, table, balls) {
      world = createWorld({ params, table, balls: balls.map(cloneBall) });
      acc = 0; traceT = 0;
    },
    strike(input) {
      const w = need(), cue = w.balls.find(b => b.id === 0);
      if (!cue || !cue.on) throw new Error('strike without a cue ball on the table');
      w.events = []; seen = 0;
      const r = strike(w.params, cue, input);
      track = createSoundTrack({ params: w.params, table: w.table, ids: w.balls.map(b => b.id) });
      track.strike(r.miscue, input.V, cue.x, cue.y);
      before = new Float32Array(w.balls.length*STRIDE); after = new Float32Array(w.balls.length*STRIDE);
      return { ...r, launch: Math.hypot(cue.vx, cue.vy) };
    },
    advance(dt, scale) {
      const w = need(), cue = w.balls.find(b => b.id === 0);
      /** @type {{x: number, y: number}[]} */ const cuePath = [];
      acc += dt*scale; let n = 0;
      while (acc >= DT - 1e-12 && n < MAX_STEPS_PER_FRAME) {
        if (track) pack(before, 0, w.balls);
        advance(w, DT); acc -= DT; n += SAMPLE_EVERY;
        if (track) { pack(after, 0, w.balls); track.interval([before, 0], [after, 0], w.events.slice(seen), w.time); seen = w.events.length; }
        if (cue && cue.on && isMoving(cue) && (traceT += DT) > TRACE_EVERY) { traceT = 0; cuePath.push({ x: cue.x, y: cue.y }); }
      }
      const moving = anyMoving(w);
      if (!moving) acc = 0;
      return { balls: w.balls, moving, simDt: n*H, cuePath, sounds: track ? track.take() : [] };
    },
    events() { return need().events; },
  };
}
