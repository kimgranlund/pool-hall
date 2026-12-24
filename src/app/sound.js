// Sound events from a shot: the physics event log plus the 2 ms samples, turned into what the audio layer plays.
// Physics logs when and which balls, not how hard; how hard is read here from the samples either side of each event:
// the larger of the normal closing speed before it and the normal parting speed after it (for a pair, or a ball and
// a cushion or jaw), and a ball's speed at a drop. The sample before alone reads 0 for a contact that an earlier one in
// the same 2 ms set going (the rack's second row in a break); the parting speed is the closing speed times the
// restitution, so the larger of the two is the closing speed or a little under it. Landings from the air
// are found in the samples, since the solver logs none. Every port that plays a shot (the in-thread and worker
// SimPorts, the replay) feeds its sample intervals to one `createSoundTrack` and reads `take()` once a frame.

import { motionState, H } from '../physics/index.js';
import { STRIDE, SAMPLE_EVERY } from '../physics/shot.js';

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
/** A point on the table as fractions of its length and width, held to the bed. @param {Params} P @param {number} x @param {number} y */
const tablePoint = (P, x, y) => ({ x: Math.max(0, Math.min(1, x/P.L)), y: Math.max(0, Math.min(1, y/P.W)) });

/**
 * @param {{ params: Params, table: Table, ids: readonly number[] }} opts the balls' ids in sample order
 */
export function createSoundTrack(opts) {
  const { params: P, table } = opts, n = opts.ids.length;
  const index = new Map(opts.ids.map((id, j) => [id, j]));
  /** @type {SoundEvent[]} */ let out = [];
  /** last sound per kind and balls, for merging @type {Map<string, SoundEvent>} */ const last = new Map();

  const off = (/** @type {Sample} */ s, /** @type {number} */ id) => { const j = index.get(id); return j === undefined ? -1 : s[1] + j*STRIDE; };
  const at = (/** @type {number} */ x, /** @type {number} */ y) => tablePoint(P, x, y);

  /** @param {SoundEvent} e */
  function push(e) {
    if (e.kind !== 'off' && e.kind !== 'pocket' && e.speed < MIN_SPEED) return;
    const key = e.kind + ':' + e.ids.slice().sort((a, b) => a - b).join(',');
    const prev = last.get(key);
    if (prev && Math.abs(e.t - prev.t) <= MERGE) { prev.speed = Math.max(prev.speed, e.speed); return; }
    last.set(key, e); out.push(e);
  }

  /** Closing speed of a pair along the line of centres in sample s (negative when parting). @param {Sample} s @param {number} id0 @param {number} id1 */
  function closing(s, id0, id1) {
    const d = s[0], a = off(s, id0), b = off(s, id1); if (a < 0 || b < 0) return 0;
    const dx = d[b] - d[a], dy = d[b+1] - d[a+1], r = Math.hypot(dx, dy) || 1;
    return ((d[a+2] - d[b+2])*dx + (d[a+3] - d[b+3])*dy)/r;
  }
  /** The normal of the cushion segment or jaw point nearest (x, y). @param {'cushion' | 'jaw'} type @param {number} x @param {number} y @returns {[number, number]} */
  function normal(type, x, y) {
    let best = Infinity, nx = 0, ny = 0;
    if (type === 'cushion') for (const g of table.segs) {
      const tx = g.bx - g.ax, ty = g.by - g.ay, L2 = tx*tx + ty*ty;
      const u = L2 > 0 ? Math.max(0, Math.min(1, ((x - g.ax)*tx + (y - g.ay)*ty)/L2)) : 0;
      const dd = Math.hypot(x - g.ax - u*tx, y - g.ay - u*ty);
      if (dd < best) { best = dd; nx = g.nx; ny = g.ny; }
    } else for (const p of table.points) {
      // nearest surface, not nearest centre: the jaw tips' radii differ
      const dd = Math.hypot(x - p.x, y - p.y);
      if (dd - p.r < best) { best = dd - p.r; nx = (x - p.x)/(dd || 1); ny = (y - p.y)/(dd || 1); }
    }
    return [nx, ny];
  }

  /** @param {PhysicsEvent} e @param {Sample} s the sample before it @param {Sample} s1 the sample after it */
  function contact(e, s, s1) {
    const d = s[0];
    if (e.type === 'ball') {
      const a = off(s, e.ids[0]), b = off(s, e.ids[1]); if (a < 0 || b < 0) return;
      const speed = Math.max(0, closing(s, e.ids[0], e.ids[1]), -closing(s1, e.ids[0], e.ids[1]));
      push({ kind: 'ball', t: e.t, speed, ...at((d[a] + d[b])/2, (d[a+1] + d[b+1])/2), ids: [e.ids[0], e.ids[1]] });
      return;
    }
    const o = off(s, e.ids[0]); if (o < 0) return;
    const x = d[o], y = d[o+1], vx = d[o+2], vy = d[o+3];
    if (e.type === 'cushion' || e.type === 'jaw') {
      // the normal where the ball was before; the speed into it before, or out of it after if that is larger
      const [nx, ny] = normal(e.type, x, y), d1 = s1[0], o1 = off(s1, e.ids[0]);
      push({ kind: e.type, t: e.t, speed: Math.max(Math.abs(vx*nx + vy*ny), Math.abs(d1[o1+2]*nx + d1[o1+3]*ny)), ...at(x, y), ids: [e.ids[0]] });
    } else if (e.type === 'pocket') {
      let depth = 0;
      for (let j = 0; j < n; j++) { const q = s[1] + j*STRIDE; if (d[q+17] === e.pocket && opts.ids[j] !== e.ids[0]) depth++; }
      push({ kind: 'pocket', t: e.t, speed: Math.hypot(vx, vy, d[o+19]), ...at(x, y), ids: [e.ids[0]], depth });
    } else {
      push({ kind: 'off', t: e.t + FALL, speed: G*FALL, ...at(x, y), ids: [e.ids[0]] });
    }
  }

  return {
    /** The stroke: cue speed V, m/s, at the cue ball. @param {boolean} miscue @param {number} V @param {number} x @param {number} y */
    strike(miscue, V, x, y) { out.push({ kind: miscue ? 'miscue' : 'strike', t: 0, speed: V, ...at(x, y), ids: [0] }); },
    /**
     * One sample interval: `before` and `after` are consecutive samples, `events` the physics events logged between
     * them (after `before`'s time, up to `after`'s), `t` the time of `after`.
     * @param {Sample} before @param {Sample} after @param {readonly PhysicsEvent[]} events @param {number} t
     */
    interval(before, after, events, t) {
      for (const e of events) contact(e, before, after);
      const a = before[0], b = after[0];
      for (let j = 0; j < n; j++) {
        const p = before[1] + j*STRIDE, q = after[1] + j*STRIDE;
        if (a[p+16] !== 1 || b[q+16] !== 1) continue;
        // falling at the sample before, not falling at the one after: it reached the slate in between
        if (a[p+18] > 0 && a[p+19] < 0 && b[q+19] >= 0 && -a[p+19] >= MIN_LANDING)
          push({ kind: 'land', t: t - DT/2, speed: -a[p+19], ...at(b[q], b[q+1]), ids: [opts.ids[j]] });
      }
    },
    /**
     * The sound events found since the last call, at most `MAX_PER_FRAME` (the quietest go). Copies: a contact merged
     * into one already taken raises only the kept record, since the one taken has been scheduled.
     * @returns {SoundEvent[]}
     */
    take() {
      let e = out; out = [];
      if (e.length > MAX_PER_FRAME) e = e.slice().sort((p, q) => q.speed - p.speed).slice(0, MAX_PER_FRAME).sort((p, q) => p.t - q.t);
      return e.map(x => ({ ...x, ids: x.ids.slice() }));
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
 * The frame's sound: its sound events (thinned when a replay runs fast) and the balls rolling now.
 * @param {SoundEvent[]} events @param {readonly BallState[]} balls @param {Params} P @param {number} timeScale
 * @param {number} playhead seconds of play since the strike at the end of the frame
 * @returns {SoundFrame}
 */
export function soundFrame(events, balls, P, timeScale, playhead) {
  /** @type {import('../contracts').RollingBall[]} */ const rolling = [];
  let sliding = false;
  if (timeScale >= ROLL_MIN) for (const b of balls) {
    if (!b.on || b.z > 0) continue;
    const v = Math.hypot(b.vx, b.vy); if (!v) continue;
    rolling.push({ ...tablePoint(P, b.x, b.y), speed: v }); if (!sliding && motionState(P, b) === 'sliding') sliding = true;
  }
  const kept = timeScale > FAST_RATE ? events.filter(e => e.speed >= FAST_MIN || e.kind === 'strike' || e.kind === 'miscue') : events;
  return { events: kept, rolling, sliding, timeScale, playhead };
}

/** No sound this frame. @returns {SoundFrame} */
export const silence = (/** @type {number} */ timeScale = 1, /** @type {number} */ playhead = 0) => ({ events: [], rolling: [], sliding: false, timeScale, playhead });
