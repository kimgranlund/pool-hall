// Watching a plan: each stroke of its line played on the plays screen's own table, one at a time, struck exactly as the
// plan means it. The table before each stroke comes from the same physics and rules the plan was drawn with, so what is
// shown is what the words say. It never touches the match.

import { aimQuery, centreBallSpeed, cloneBall } from '../physics/index.js';
import { playOut } from './ai/evaluate.js';
import { previewPaths } from './preview.js';
import { inThreadSim } from './sim-port.js';
import { soundFrame } from './sound.js';

/** @typedef {import('../contracts').BallState} BallState */
/** @typedef {import('../contracts').PlayPlan} PlayPlan */
/** @typedef {import('../contracts').PlayStroke} PlayStroke */
/** @typedef {import('./ai/evaluate.js').AiState} AiState */
/** @typedef {[number, number]} Spot */
/**
 * A stroke as drawn and said, struck exactly. first: the ball hit first, null when the aim is into a cushion;
 * full: how much of that ball is hit, 0 to 1, and side: which side of it, seen along the aim. launch: the cue ball's speed, m/s.
 * @typedef {{ paths: import('../contracts').PreviewPaths, ghost: { x: number, y: number }, place: Spot | null, launch: number,
 *   first: number | null, full: number, side: 'left' | 'right' }} StrokeSeen
 */
/** One stroke on show. step counts from 0, of `of`; reply: the opponent's; phase: aim before the strike, run, then done. simDt: seconds of play since the last frame.
 * @typedef {{ step: number, of: number, reply: boolean, stroke: PlayStroke, shot: StrokeSeen & { next: null }, phase: 'aim' | 'run' | 'done', balls: readonly BallState[], simDt: number }} WatchModel */

/** Seconds the aim is shown before the cue ball leaves. */
const HOLD = 0.8;

/** The balls with the cue ball put at `to`, or as they lie. @param {BallState[]} balls @param {Spot | null} to */
export const placed = (balls, to) => to ? balls.map(b => b.id === 0 ? { ...b, x: to[0], y: to[1], on: true, pocket: null } : b) : balls;

/** @param {Pick<AiState, 'params' | 'table'>} at @param {BallState[]} balls with the cue ball in place @param {PlayStroke} t @returns {StrokeSeen} */
export function strokeSeen({ params, table }, balls, t) {
  const aim = aimQuery(params, balls, t.phi), paths = previewPaths(params, table, balls, t, 'full');
  // spin bends the cue ball off the aim line, so between two close balls the one really hit first is the one that counts
  const hit = aim.hit == null ? undefined : balls.find(b => b.id === (paths.objId ?? aim.hit));
  // how far the ball's centre lies to the right of the aim line, in ball widths: none is a full hit, one a miss
  const off = hit ? ((hit.x - aim.ghost.x)*Math.sin(t.phi) - (hit.y - aim.ghost.y)*Math.cos(t.phi))/(2*params.R) : 0;
  return { paths, ghost: aim.ghost, place: t.place, launch: centreBallSpeed(params, t.V), first: hit?.id ?? null, full: Math.max(0, 1 - Math.abs(off)), side: off > 0 ? 'left' : 'right' };
}

export function createPlayWatch() {
  /** @type {PlayPlan | null} */ let plan = null;
  /** The table before each stroke, as far as it is worked out. @type {AiState[]} */ let tables = [];
  const sim = inThreadSim();
  /** @type {WatchModel | null} */ let now = null;
  let held = 0, played = 0;
  /** @param {number} i */
  const before = i => {
    for (let k = tables.length; k <= i; k++) {
      const s = tables[k - 1], t = /** @type {PlayPlan} */ (plan).line[k - 1].stroke, out = playOut(s, placed(s.balls, t.place), t, { ball: t.ball, pocket: t.pocket });
      tables.push({ ...s, balls: out.balls, match: out.st });
    }
    return tables[i];
  };
  return {
    /** Play stroke `i` of a plan from its start. @param {AiState} s the table the plan was worked out on @param {PlayPlan} p @param {number} i */
    play(s, p, i) {
      if (plan !== p) { plan = p; tables = [s]; }
      const step = Math.max(0, Math.min(p.line.length - 1, i)), at = before(step), { stroke, seat } = p.line[step], balls = placed(at.balls, stroke.place).map(cloneBall);
      sim.load(at.params, at.table, balls); held = played = 0;
      now = { step, of: p.line.length, reply: seat === 1, stroke, shot: { ...strokeSeen(at, balls, stroke), next: null }, phase: 'aim', balls, simDt: 0 };
    },
    stop() { now = null; },
    /** Move on by wall seconds. Gives what is heard, or null when nothing moved. @param {number} dt */
    frame(dt) {
      if (!now || !plan || now.phase === 'done') return null;
      if (now.phase === 'aim') {
        if ((held += dt) < HOLD) return null;
        sim.strike(now.stroke); now = { ...now, phase: 'run' };
      }
      const r = sim.advance(dt, 1); played += r.simDt;
      now = { ...now, balls: r.balls, simDt: r.simDt, phase: r.moving ? 'run' : 'done' };
      return soundFrame(r.sounds, r.balls, tables[0].params, 1, played);
    },
    model: () => now,
  };
}
