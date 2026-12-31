// Watching a plan: each stroke of its line played on the photo's own table, one at a time or as one film that can be held,
// slowed and dragged. Every stroke is struck exactly as the plan means it, recorded once and played back as a replay is.
// The table before each stroke comes from the same physics and rules the plan was drawn with, so what is shown is what the
// words say. It never touches the match.

import { H, aimQuery, centreBallSpeed, cloneBall, createWorld, strike } from '../physics/index.js';
import { runShot } from '../physics/shot.js';
import { playOut } from './ai/evaluate.js';
import { previewPaths } from './preview.js';
import { createReplay } from './replay.js';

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
/** One stroke on show. step counts from 0, of `of`; reply: the opponent's; phase: aim before the strike, run, then done. simDt: seconds of play since the last frame; film: null while strokes are shown one at a time.
 * @typedef {{ step: number, of: number, reply: boolean, stroke: PlayStroke, shot: StrokeSeen & { next: null }, phase: 'aim' | 'run' | 'done', balls: readonly BallState[], simDt: number, film: Film | null }} WatchModel */
/** One recorded stroke: ball, the one it is about, null when it only meets a cushion; at and long: where it starts in the film and how long it takes, s. @typedef {{ stroke: PlayStroke, reply: boolean, shot: StrokeSeen & { next: null }, ball: number | null, balls: BallState[], tape: import('./replay.js').ShotTape, at: number, long: number }} Cut */
/** t and long in seconds of film. @typedef {{ t: number, long: number, cuts: readonly Cut[], paused: boolean, half: boolean }} Film */

/** Seconds the aim is shown before the cue ball leaves. */
const HOLD = 0.8;
/** Seconds the balls lie still before the next stroke of a film. */
const REST = 0.6;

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

/** What the replay hands back around the balls; nothing of it is read here. */
const BARE = /** @type {import('./controller.js').Model} */ (/** @type {unknown} */ ({}));

export function createPlayWatch() {
  /** @type {PlayPlan | null} */ let plan = null;
  /** The table before each stroke, as far as it is worked out. @type {AiState[]} */ let tables = [];
  /** The strokes recorded so far. @type {Cut[]} */ let cuts = [];
  const player = createReplay();
  /** @type {Omit<WatchModel, 'film'> | null} */ let now = null;
  /** Seconds into the stroke on show, its aim included. */ let t = 0;
  /** Whether one stroke runs on into the next. */ let whole = false;
  let paused = false, half = false;
  /** Record the line as far as stroke `i`. @param {number} i */
  const cut = i => {
    const { line } = /** @type {PlayPlan} */ (plan);
    for (let k = cuts.length; k <= i; k++) {
      const { stroke, seat } = line[k], at = tables[k], balls = placed(at.balls, stroke.place).map(cloneBall);
      const world = createWorld({ params: at.params, table: at.table, balls: balls.map(cloneBall) }), cue = world.balls.find(b => b.id === 0), chunks = /** @type {import('../contracts').ShotChunk[]} */ ([]);
      if (!cue) throw new Error('a stroke without a cue ball on the table');
      const { miscue } = strike(at.params, cue, stroke), struck = world.balls.map(cloneBall); runShot(world, c => chunks.push(c));
      const end = /** @type {import('../contracts').ShotEnd} */ (chunks[chunks.length - 1].end), shot = { ...strokeSeen(at, balls, stroke), next: null }, was = cuts.at(-1);
      cuts.push({ stroke, reply: seat === 1, shot, ball: stroke.ball ?? shot.first, balls, tape: { params: at.params, table: at.table, balls: struck, chunks, end, strike: { V: stroke.V, miscue } }, at: was ? was.at + was.long : 0, long: HOLD + end.steps*H + (k + 1 < line.length ? REST : 0) });
      if (k + 1 < line.length) { const out = playOut(at, balls, stroke, { ball: stroke.ball, pocket: stroke.pocket }); tables.push({ ...at, balls: out.balls, match: out.st }); }   // the rules may put a ball back
    }
    return cuts[i];
  };
  /** Stroke `i`, `s` seconds into it. @param {number} i @param {number} s */
  const stand = (i, s) => {
    const { stroke, reply, shot, balls, tape } = cut(i), run = tape.end.steps*H, step = { step: i, of: /** @type {PlayPlan} */ (plan).line.length, reply, stroke, shot, simDt: 0 }; t = s;
    if (s < HOLD) { now = { ...step, phase: 'aim', balls }; return; }
    player.demonstrate({ setup: null, shot: tape }); player.seek(Math.min(1, (s - HOLD)/run));
    now = { ...step, phase: s - HOLD < run ? 'run' : 'done', balls: player.frame(BARE, 0)?.balls ?? tape.end.balls };
  };
  /** @param {AiState} s @param {PlayPlan} p */
  const load = (s, p) => { if (plan !== p) { plan = p; tables = [s]; cuts = []; } paused = false; };
  const over = () => !!now && now.phase === 'done' && (!whole || now.step === now.of - 1);
  return {
    /** Play stroke `i` of a plan from its start, and stop after it. @param {AiState} s the table the plan was worked out on @param {PlayPlan} p @param {number} i */
    play(s, p, i) { load(s, p); whole = half = false; stand(Math.max(0, Math.min(p.line.length - 1, i)), 0); },
    /** Play the whole plan as one film, from its first stroke. @param {AiState} s @param {PlayPlan} p */
    film(s, p) { load(s, p); whole = true; cut(p.line.length - 1); stand(0, 0); },
    /** The film at `s` seconds. @param {number} s */
    seek(s) { if (!now || !whole) return; const i = Math.max(0, cuts.findLastIndex(c => c.at <= s)); stand(i, Math.max(0, Math.min(cuts[i].long, s - cuts[i].at))); },
    /** Hold the film or let it run; at its end it starts over. @param {boolean} [on] */
    hold(on = !paused) { if (over() && !on) stand(0, 0); paused = on; },
    slow() { half = !half; },
    stop() { now = null; player.stop(); },
    /** Move on by wall seconds. Gives what is heard, or null when nothing moved. @param {number} dt */
    frame(dt) {
      if (!now || paused || over()) return null;
      const rate = half ? 0.5 : 1, was = t, c = cuts[now.step]; t += dt*rate;
      if (now.phase === 'done') { if (t >= c.long) stand(now.step + 1, 0); return null; }
      if (t < HOLD) return null;
      if (was < HOLD) player.demonstrate({ setup: null, shot: c.tape });
      player.setRate(rate); const r = player.frame(BARE, Math.min(dt, (t - HOLD)/rate)); if (!r) return null;
      now = { ...now, balls: r.balls, simDt: r.simDt, phase: player.state().t < player.state().duration ? 'run' : 'done' };
      return r.sounds;
    },
    /** @returns {WatchModel | null} */
    model: () => now && { ...now, film: whole ? { t: cuts[now.step].at + Math.min(t, cuts[now.step].long), long: /** @type {Cut} */ (cuts.at(-1)).at + /** @type {Cut} */ (cuts.at(-1)).long, cuts, paused: paused || over(), half } : null },
  };
}
