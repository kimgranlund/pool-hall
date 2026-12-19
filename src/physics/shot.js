// A whole shot, run to rest in one call and sampled into flat arrays: the work a worker does
// at the strike so the main thread only plays the result back (option C). Runs on the event solver
// (events.js `advance`), one call per sample; the solver remembers its next event between calls, so
// sampling costs little more than running to rest. The same call sequence in-thread gives a
// bit-identical end state.

import { anyMoving, H } from './world.js';
import { advance } from './events.js';

/** @typedef {import('../contracts').World} World */
/** @typedef {import('../contracts').BallState} BallState */
/** @typedef {import('../contracts').Mat3} Mat3 */
/** @typedef {import('../contracts').ShotChunk} ShotChunk */
/** @typedef {import('../contracts').ShotEnd} ShotEnd */

/** Numbers stored per ball per sample: x y vx vy wx wy wz, Q (9), on, pocket (-1 = none). */
export const STRIDE = 20;
/** Substeps between samples: 4 x 0.5 ms = one sample every 2 ms of play. */
export const SAMPLE_EVERY = 4;
/** Longest shot simulated, seconds of play; anything still moving then is stopped where it is. */
export const MAX_SHOT_SECONDS = 120;

/** Write every ball into `out` from offset `o` (the in-thread port keeps the sample before each call this way). @param {Float32Array} out @param {number} o @param {readonly BallState[]} balls */
export function pack(out, o, balls) {
  for (const b of balls) {
    out[o] = b.x; out[o+1] = b.y; out[o+2] = b.vx; out[o+3] = b.vy; out[o+4] = b.wx; out[o+5] = b.wy; out[o+6] = b.wz;
    for (let k = 0; k < 9; k++) out[o+7+k] = b.Q[k];
    out[o+16] = b.on ? 1 : 0; out[o+17] = b.pocket ?? -1; out[o+18] = b.z; out[o+19] = b.vz;
    o += STRIDE;
  }
}

/**
 * Write sample `i` of a chunk into existing ball objects (same order as when sampled).
 * @param {Float32Array} data @param {number} i sample index inside `data` @param {BallState[]} into
 */
export function unpack(data, i, into) {
  let o = i*into.length*STRIDE;
  for (const b of into) {
    b.x = data[o]; b.y = data[o+1]; b.vx = data[o+2]; b.vy = data[o+3]; b.wx = data[o+4]; b.wy = data[o+5]; b.wz = data[o+6];
    for (let k = 0; k < 9; k++) b.Q[k] = data[o+7+k];
    b.on = data[o+16] === 1; b.pocket = data[o+17] < 0 ? null : data[o+17]; b.z = data[o+18]; b.vz = data[o+19];
    o += STRIDE;
  }
}

/**
 * Run a struck world to rest. Sample 0 is the state at the strike; sample k is the state after
 * k*SAMPLE_EVERY substeps. Chunks go to `emit` as they fill (the first one small, so playback can
 * start within a few milliseconds); the last carries `end` with the exact final balls and events.
 * Each chunk also carries the events logged up to its last sample and after the previous chunk's
 * last sample, so a player can hear the break while it is still being simulated; the chunks'
 * events joined in order are `end.events`.
 * @param {World} world already struck
 * @param {(chunk: ShotChunk) => void} emit
 * @param {{ first?: number, size?: number }} [opts] samples in the first chunk and in each later one
 */
export function runShot(world, emit, opts = {}) {
  const first = opts.first ?? 16, size = opts.size ?? 500, n = world.balls.length, per = n*STRIDE;
  const maxSteps = Math.round(MAX_SHOT_SECONDS/H);
  let cap = first, buf = new Float32Array(cap*per), used = 0, start = 0, steps = 0;
  // `cut`: events already sent; `seen`: events logged when the last sample was packed. A chunk is
  // flushed after the next advance has run, so its events stop at `seen`, not at the log's end.
  let cut = 0, seen = 0;
  const flush = (/** @type {ShotEnd | null} */ end) => {
    const upTo = end ? world.events.length : seen;
    emit({ start, count: used, data: used === cap ? buf : buf.slice(0, used*per), events: world.events.slice(cut, upTo), end });
    start += used; used = 0; cap = size; buf = new Float32Array(cap*per); cut = upTo;
  };
  pack(buf, 0, world.balls); used = 1; seen = world.events.length;
  while (anyMoving(world) && steps < maxSteps) {
    advance(world, SAMPLE_EVERY*H); steps += SAMPLE_EVERY;
    if (used === cap) flush(null);
    pack(buf, used*per, world.balls); used++; seen = world.events.length;
  }
  const stopped = anyMoving(world);
  if (stopped) for (const b of world.balls) { b.vx = b.vy = b.wx = b.wy = b.wz = 0; }
  // the final state always gets its own sample, so playback ends exactly where the world did
  if (stopped) { if (used === cap) flush(null); pack(buf, used*per, world.balls); used++; }
  flush({ steps, balls: world.balls.map(b => ({ ...b, Q: /** @type {Mat3} */ (b.Q.slice()) })), events: world.events.slice() });
}
