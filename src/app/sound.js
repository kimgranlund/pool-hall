// Sound events from a shot: the physics event log plus the 2 ms samples, turned into what the audio layer plays.
// Physics logs when and which balls, not how hard; how hard is read here from the sample before each event (the
// normal closing speed of a pair, a ball's speed into a cushion or jaw, its speed at a drop). Landings from the air
// are found in the samples, since the solver logs none. Every port that plays a shot (the in-thread and worker
// SimPorts, the replay) feeds its sample intervals to one `createSoundTrack` and reads `take()` once a frame.

import { motionState } from '../physics/index.js';
import { STRIDE, SAMPLE_EVERY } from '../physics/shot.js';
import { H } from '../physics/index.js';

/** @typedef {import('../contracts').PhysicsEvent} PhysicsEvent */
/** @typedef {import('../contracts').SoundEvent} SoundEvent */
/** @typedef {import('../contracts').SoundFrame} SoundFrame */
/** @typedef {import('../contracts').Params} Params */
/** @typedef {import('../contracts').Table} Table */
/** @typedef {import('../contracts').BallState} BallState */
/** One sample of every ball: the array and the offset of its first ball. @typedef {[Float32Array, number]} Sample */

/** Seconds between samples. */
export const DT = SAMPLE_EVERY*H;
/** Contacts of the same kind and balls closer together than this are one sound, s. */
export const MERGE = 0.003;
/** Most sound events handed on in one frame; the quietest go first. The audio layer caps its voices too. */
export const MAX_PER_FRAME = 24;
/** Contacts slower than this make no sound, m/s (a resting touch the solver still logs). */
export const MIN_SPEED = 0.02;
/** A landing slower than this is the ball settling, not a knock, m/s. */
export const MIN_LANDING = 0.1;
/** Height of a table bed above the floor, m, and the fall it gives a ball that leaves the table. */
export const BED_HEIGHT = 0.75;
const G = 9.81;
export const FALL = Math.sqrt(2*BED_HEIGHT/G);
/** Above this replay rate only contacts at least `FAST_MIN` m/s play; below `ROLL_MIN` the rolling is silent. */
export const FAST_RATE = 2, FAST_MIN = 0.5, ROLL_MIN = 0.25;

/**
 * @param {{ params: Params, table: Table, ids: readonly number[] }} opts the balls' ids in sample order
 */
export function createSoundTrack(opts) {
  const { params: P, table } = opts, n = opts.ids.length;
  const index = new Map(opts.ids.map((id, j) => [id, j]));
  /** @type {SoundEvent[]} */ let out = [];
  /** last sound per kind and balls, for merging @type {Map<string, SoundEvent>} */ const last = new Map();

  const off = (/** @type {Sample} */ s, /** @type {number} */ id) => { const j = index.get(id); return j === undefined ? -1 : s[1] + j*STRIDE; };
  const pan = (/** @type {number} */ x) => Math.max(0, Math.min(1, x/P.L));

  /** @param {SoundEvent} e */
  function push(e) {
    if (e.kind !== 'off' && e.kind !== 'pocket' && e.speed < MIN_SPEED) return;
    const key = e.kind + ':' + e.ids.slice().sort((a, b) => a - b).join(',');
    const prev = last.get(key);
    if (prev && Math.abs(e.t - prev.t) <= MERGE) { prev.speed = Math.max(prev.speed, e.speed); return; }
    last.set(key, e); out.push(e);
  }

  /** @param {PhysicsEvent} e @param {Sample} s the sample before it */
  function contact(e, s) {
    const d = s[0];
    if (e.type === 'ball') {
      const a = off(s, e.ids[0]), b = off(s, e.ids[1]); if (a < 0 || b < 0) return;
      const dx = d[b] - d[a], dy = d[b+1] - d[a+1], r = Math.hypot(dx, dy) || 1;
      const closing = ((d[a+2] - d[b+2])*dx + (d[a+3] - d[b+3])*dy)/r;
      push({ kind: 'ball', t: e.t, speed: Math.max(0, closing), x: pan((d[a] + d[b])/2), ids: [e.ids[0], e.ids[1]] });
      return;
    }
    const o = off(s, e.ids[0]); if (o < 0) return;
    const x = d[o], y = d[o+1], vx = d[o+2], vy = d[o+3];
    if (e.type === 'cushion') {
      let best = Infinity, nx = 0, ny = 0;
      for (const g of table.segs) {
        const tx = g.bx - g.ax, ty = g.by - g.ay, L2 = tx*tx + ty*ty;
        const u = L2 > 0 ? Math.max(0, Math.min(1, ((x - g.ax)*tx + (y - g.ay)*ty)/L2)) : 0;
        const dd = Math.hypot(x - g.ax - u*tx, y - g.ay - u*ty);
        if (dd < best) { best = dd; nx = g.nx; ny = g.ny; }
      }
      push({ kind: 'cushion', t: e.t, speed: Math.abs(vx*nx + vy*ny), x: pan(x), ids: [e.ids[0]] });
    } else if (e.type === 'jaw') {
      let best = Infinity, nx = 0, ny = 0;
      for (const p of table.points) { const dd = Math.hypot(x - p.x, y - p.y); if (dd < best) { best = dd; nx = (x - p.x)/(dd || 1); ny = (y - p.y)/(dd || 1); } }
      push({ kind: 'jaw', t: e.t, speed: Math.abs(vx*nx + vy*ny), x: pan(x), ids: [e.ids[0]] });
    } else if (e.type === 'pocket') {
      let depth = 0;
      for (let j = 0; j < n; j++) { const q = s[1] + j*STRIDE; if (d[q+17] === e.pocket && opts.ids[j] !== e.ids[0]) depth++; }
      push({ kind: 'pocket', t: e.t, speed: Math.hypot(vx, vy, d[o+19]), x: pan(x), ids: [e.ids[0]], depth });
    } else {
      push({ kind: 'off', t: e.t + FALL, speed: G*FALL, x: pan(x), ids: [e.ids[0]] });
    }
  }

  return {
    /** The stroke: cue speed V, m/s, at the cue ball's x. @param {boolean} miscue @param {number} V @param {number} x */
    strike(miscue, V, x) { out.push({ kind: miscue ? 'miscue' : 'strike', t: 0, speed: V, x: pan(x), ids: [0] }); },
    /**
     * One sample interval: `before` and `after` are consecutive samples, `events` the physics events logged between
     * them (after `before`'s time, up to `after`'s), `t` the time of `after`.
     * @param {Sample} before @param {Sample} after @param {readonly PhysicsEvent[]} events @param {number} t
     */
    interval(before, after, events, t) {
      for (const e of events) contact(e, before);
      const a = before[0], b = after[0];
      for (let j = 0; j < n; j++) {
        const p = before[1] + j*STRIDE, q = after[1] + j*STRIDE;
        if (a[p+16] !== 1 || b[q+16] !== 1) continue;
        // falling at the sample before, not falling at the one after: it reached the slate in between
        if (a[p+18] > 0 && a[p+19] < 0 && b[q+19] >= 0 && -a[p+19] >= MIN_LANDING)
          push({ kind: 'land', t: t - DT/2, speed: -a[p+19], x: pan(b[q]), ids: [opts.ids[j]] });
      }
    },
    /** The sound events found since the last call, loudest first if there are too many. @returns {SoundEvent[]} */
    take() {
      let e = out; out = [];
      if (e.length > MAX_PER_FRAME) e = e.slice().sort((p, q) => q.speed - p.speed).slice(0, MAX_PER_FRAME).sort((p, q) => p.t - q.t);
      return e;
    },
  };
}
/** @typedef {ReturnType<typeof createSoundTrack>} SoundTrack */

/**
 * Events of the flat log `events` from index `from` whose time is at most `t`; returns them and the next index.
 * The log is in time order but for a drop logged at the end of its step, so a cut at `t` is close enough for sound.
 * @param {readonly PhysicsEvent[]} events @param {number} from @param {number} t @returns {[PhysicsEvent[], number]}
 */
export function eventsUpTo(events, from, t) {
  let i = from; while (i < events.length && events[i].t <= t + 1e-9) i++;
  return [events.slice(from, i), i];
}

/**
 * The frame's sound: its sound events (thinned when a replay runs fast) and the rolling level of the balls now.
 * @param {SoundEvent[]} events @param {readonly BallState[]} balls @param {Params} P @param {number} timeScale
 * @param {number} playhead seconds of play since the strike at the end of the frame
 * @returns {SoundFrame}
 */
export function soundFrame(events, balls, P, timeScale, playhead) {
  let rolling = 0, sliding = false;
  if (timeScale >= ROLL_MIN) for (const b of balls) {
    if (!b.on || b.z > 0) continue;
    const v = Math.hypot(b.vx, b.vy); if (!v) continue;
    rolling += v; if (!sliding && motionState(P, b) === 'sliding') sliding = true;
  }
  const kept = timeScale > FAST_RATE ? events.filter(e => e.speed >= FAST_MIN || e.kind === 'strike' || e.kind === 'miscue') : events;
  return { events: kept, rolling, sliding, timeScale, playhead };
}

/** No sound this frame. @returns {SoundFrame} */
export const silence = (/** @type {number} */ timeScale = 1, /** @type {number} */ playhead = 0) => ({ events: [], rolling: 0, sliding: false, timeScale, playhead });
