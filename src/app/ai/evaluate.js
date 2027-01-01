// Evaluate candidate strokes for the computer player: simulate each to rest with the real
// physics, referee it with the real rules, and score the result for the shooter (rack won or
// lost, points, keeping the table, and how good the leave is for whoever shoots next).
// Pure and synchronous: the AI worker runs it, and so do the tests.

import { advance, aimQuery, anyMoving, cloneBall, createWorld, strike, toRest } from '../../physics/index.js';
import { GAMES, buildCall, resolve, shotRecord } from '../../rules/index.js';
import { seeded } from '../../rng.js';
import { BREAK, breakBall, breakShot, freshRack, leave, moveLeave, problemBalls, target } from './geometry.js';
import { runChance } from './runchance.js';
import { TRI15, slots } from '../../rules/layout.js';

/** @typedef {import('../../contracts').Params} Params */
/** @typedef {import('../../contracts').Table} Table */
/** @typedef {import('../../contracts').BallState} BallState */
/** @typedef {import('../../contracts').MatchState} MatchState */
/** @typedef {import('../../contracts').ShotInput} ShotInput */
/** @typedef {import('../../contracts').World} World */

/** The table as the shooter sees it before a stroke. @typedef {{ params: Params, table: Table, balls: BallState[], match: MatchState }} AiState */
/**
 * One stroke to try. `refine` corrects `phi` first so ball `id` leaves along `dir` (throw, squirt
 * and swerve included). Each `noise` row [dphi rad, dV fraction, da, db] is one execution of it. `run`: score it only by the
 * chance to run out after it, 0 to 1, for a player who aims that much wider than `makeChance` assumes (runchance.js).
 * @typedef {{ place: [number, number] | null, phi: number, theta: number, a: number, b: number, V: number,
 *   picks: { ball: number | null, pocket: number | null }, refine: { id: number, dir: [number, number] } | null,
 *   noise: [number, number, number, number][], field?: number, ahead?: number, run?: number }} Task
 */
/** `after`: the table the exact (first) execution leaves, for a deeper look. */
/** @typedef {{ phi: number, values: number[], mean: number, kept: number, after: { balls: BallState[], match: MatchState } | null }} TaskResult */

const MAX_SECONDS = 60;
const WIN = 1000;

/**
 * Scoring weights. A table at rest is worth `turn*(lv - even)` to whoever shoots next, and the same with the sign
 * turned to the other player (pool is zero-sum), where `lv` is the shooter's best make chance (`leave`). Below `even`
 * the shooter is worse off than the player sitting down: they have no shot and must play safe or kick. So a safety
 * that hides the cue ball is worth something, and a pot is worth trying only when its chance beats a good safety's
 * value: with a typical leave of 0.7 after a make and 0.6 for the other player after a miss, against 0.1 after a
 * safety, the break-even make chance is 0.5/(1.3 - 2*even) = 0.56, a little less with `ball` for the progress of a
 * pot. (Since pattern play, `leave` scales each pot by its shape on the ball after, 0.7 to 1 of its chance, so these
 * leaves read a little lower and the break-even is approximate; `choose` in plan.js has the last word.)
 * PickPocket, the 2006 Computer Olympiad winner, played safe below a make chance of 0.5 (Smith, Artificial
 * Intelligence 171, 2007). `inHand`: extra cost of giving ball in hand; `point`: per point in the games that count
 * points; `ball`: per ball potted on a kept turn; `free`: per problem ball of mine a shot frees, in 8-ball (`freed`);
 * `move`: in one-pocket, a full `moveLeave` (a ball at the next shooter's pocket with a straight push on it) to whoever shoots next.
 */
export const W8 = { turn: 150, even: 0.2, inHand: 20, point: 15, ball: 10, free: 12, move: 25 };
/** What a table with leave `lv` is worth to the player shooting next. @param {number} lv */
export const turnValue = lv => W8.turn*(lv - W8.even);

/** @param {AiState} s @param {[number, number] | null} place */
function startBalls(s, place) {
  const balls = s.balls.map(cloneBall);
  if (place) { const c = balls.find(b => b.id === 0); if (c) Object.assign(c, { x: place[0], y: place[1], on: true, pocket: null, vx: 0, vy: 0, wx: 0, wy: 0, wz: 0 }); }
  return balls;
}

/** Departure angle of ball `id` just after the cue ball first hits something, or null if it hits another ball first. */
function departure(/** @type {AiState} */ s, /** @type {BallState[]} */ balls, /** @type {ShotInput} */ input, /** @type {number} */ id) {
  const w = createWorld({ params: s.params, table: s.table, balls: balls.map(cloneBall) });
  const cue = w.balls.find(b => b.id === 0); if (!cue) return null;
  strike(w.params, cue, input);
  // the event solver stops right after the cue ball's first ball contact, so the velocity read is the one it left with
  const first = () => w.events.find(e => e.type === 'ball' && e.ids.includes(0));
  advance(w, 4, { stop: () => !!first() || !anyMoving(w) });
  const e = first();
  if (!e || !e.ids.includes(id)) return null;
  const o = /** @type {BallState} */ (w.balls.find(b => b.id === id)); return Math.atan2(o.vy, o.vx);
}
const wrap = (/** @type {number} */ a) => Math.atan2(Math.sin(a), Math.cos(a));

/** Correct the aim so ball `id` leaves along `dir`: two secant steps on the simulated departure. */
function refineAim(/** @type {AiState} */ s, /** @type {BallState[]} */ balls, /** @type {Task} */ t) {
  if (!t.refine) return t.phi;
  const want = Math.atan2(t.refine.dir[1], t.refine.dir[0]), id = t.refine.id;
  const f = (/** @type {number} */ phi) => { const d = departure(s, balls, { phi, theta: t.theta, a: t.a, b: t.b, V: t.V }, id); return d == null ? null : wrap(d - want); };
  let p0 = t.phi, f0 = f(p0); if (f0 == null) return t.phi;
  let p1 = p0 + 1e-3, f1 = f(p1); if (f1 == null) return t.phi;
  for (let k = 0; k < 3 && Math.abs(f1) > 2e-5; k++) {
    const slope = (f1 - f0)/(p1 - p0); if (!isFinite(slope) || Math.abs(slope) < 1e-6) break;
    const p2 = p1 - Math.max(-0.05, Math.min(0.05, f1/slope)), f2 = f(p2); if (f2 == null) break;
    p0 = p1; f0 = f1; p1 = p2; f1 = f2;
  }
  return Math.abs(f1) <= Math.abs(f0) ? p1 : p0;
}

/**
 * One-pocket position: each ball near my pocket is worth up to `w`, each near theirs costs the
 * same, falling off over about 0.4 m. A ball that sits by a pocket tends to end up in it.
 * @param {AiState} s @param {MatchState} st @param {BallState[]} balls @param {number} w
 */
export function field(s, st, balls, w) {
  const me = s.match.turn, op = me === 0 ? 1 : 0, pm = st.players[me].pocket, po = st.players[op].pocket;
  if (st.game !== 'onepocket' || pm == null || po == null || !w) return 0;
  const [mx, my] = target(s.table.pockets[pm], s.params.R), [ox, oy] = target(s.table.pockets[po], s.params.R);
  let v = 0;
  for (const b of balls) if (b.on && b.id !== 0) v += Math.exp(-Math.hypot(b.x - mx, b.y - my)/0.4) - Math.exp(-Math.hypot(b.x - ox, b.y - oy)/0.4);
  return w*v;
}

/**
 * Credit for my problem balls freed by the shot (`problemBalls`), in games where each player has balls of their own:
 * one freed is worth `W8.free`, one made a problem costs it. Only my own balls and only the change, so a table's
 * standing clusters do not tilt the choice between shots.
 * @param {AiState} s @param {MatchState} st @param {BallState[]} balls
 */
function freed(s, st, balls) {
  const me = s.match.turn, op = me === 0 ? 1 : 0, g = GAMES[st.game], free = W8.free;
  const mine = g.legalFirst({ ...s.match, turn: me }, s.balls), theirs = g.legalFirst({ ...s.match, turn: op }, s.balls);
  if (mine.join() === theirs.join()) return 0;
  const ids = mine.filter(id => id !== 8);   // the 8 alone is not broken out (`breakoutTasks`), so not credited either
  let before = stuckBefore.get(s.balls); if (before == null) stuckBefore.set(s.balls, before = problemBalls(s.params, s.table, s.balls, ids).length);
  return free*(before - problemBalls(s.params, s.table, balls, ids).length);
}
/** Problem balls of the shooter before the shot, once per searched table, not once per stroke. @type {WeakMap<readonly BallState[], number>} */
const stuckBefore = new WeakMap();

/** Weight of a break ball in straight pool's leave while 2 to `KEEP_AT` balls are left before the rerack. */
export const KEEP = 0.25, KEEP_AT = 4;
/**
 * Straight pool's leave around the rerack. Fresh rack with one ball loose: the break shot on it (`breakShot`), or a
 * pot that leaves the rack closed, worth `1 - BREAK` of its chance. With 2 to `KEEP_AT` balls left: the leave scaled
 * by (1 - KEEP + KEEP*q), q the best break ball still on the table (`breakBall`), so a run keeps one for the next rack;
 * at `KEEP_AT` + 1 balls with half the weight.
 * @param {AiState} s @param {MatchState} st @param {BallState[]} balls @param {number} lv the plain leave
 */
export function straightLeave(s, st, balls, lv) {
  const P = s.params, rack = slots(P, TRI15), objs = balls.filter(b => b.on && b.id !== 0), cue = balls.find(b => b.id === 0), fresh = freshRack(P, balls, rack);
  if (fresh) {
    if (st.inHand !== 'none' || !cue || !cue.on || !fresh.loose) return lv;
    return Math.max(breakShot(P, s.table, balls, cue.x, cue.y, fresh.loose, fresh.racked), lv*(1 - BREAK));
  }
  if (objs.length < 2 || objs.length > KEEP_AT + 1) return lv;
  const k = objs.length > KEEP_AT ? KEEP/2 : KEEP;   // half weight one ball earlier, so a pot from 5 to 4 balls meets no cliff
  const q = objs.reduce((m, b) => Math.max(m, breakBall(P, s.table, balls, b, rack)), 0);
  return lv*(1 - k + k*q);
}

/**
 * Object balls on the table before the shot and off it after; in one-pocket, not those in the other player's pocket,
 * which score for them. @param {AiState} s @param {BallState[]} balls
 */
function potted(s, balls) {
  const theirs = s.match.game === 'onepocket' ? s.match.players[s.match.turn === 0 ? 1 : 0].pocket : null;
  return balls.filter(b => b.id !== 0 && !b.on && (theirs == null || b.pocket !== theirs) && s.balls.some(q => q.id === b.id && q.on)).length;
}

/** What the player shooting next may play, for `leave` and `planRun`. @param {MatchState} st @param {number} ahead balls planned after the next one */
export function leaveOpts(st, ahead) {
  const p = st.players[st.turn].pocket;
  return { inHand: st.inHand !== 'none', pockets: st.game === 'onepocket' && p != null ? [p] : undefined, banks: st.game === 'bank' || st.game === 'onepocket', directs: st.game !== 'bank',
    next: (/** @type {readonly BallState[]} */ bs) => GAMES[st.game].legalFirst(st, bs), ahead };
}

/**
 * Score a table at rest for `me`, after the rules have refereed the shot.
 * @param {AiState} s state before the shot @param {MatchState} st after @param {BallState[]} balls after
 * @param {number} [w] weight of the one-pocket position term @param {number} [ahead] balls planned after the next one
 */
export function scoreOutcome(s, st, balls, w = 0, ahead = 1) {
  const me = s.match.turn, op = me === 0 ? 1 : 0;
  if (st.winner != null) return st.winner === me ? WIN : -WIN;
  const pts = ((st.players[me].score - s.match.players[me].score) - (st.players[op].score - s.match.players[op].score))*W8.point;
  if (st.choice) return pts - 20;
  const shooter = st.turn, g = GAMES[st.game];
  const opt = leaveOpts(st, ahead);
  let lv = leave(s.params, s.table, balls, g.legalFirst(st, balls), opt), pos = field(s, st, balls, w);
  if (st.game === 'straight') lv = straightLeave(s, st, balls, lv);
  const fr = freed(s, st, balls), nextPocket = st.players[shooter].pocket;
  if (st.game === 'onepocket' && nextPocket != null && w) pos += (shooter === me ? 1 : -1)*W8.move*moveLeave(s.params, s.table, balls, nextPocket, opt.inHand);
  if (shooter === me) return pts + pos + fr + turnValue(lv) + W8.ball*potted(s, balls);
  return pts + pos + fr - turnValue(lv) - (st.inHand !== 'none' ? W8.inHand : 0);
}

/** Simulate one stroke to rest and referee it. @param {AiState} s @param {BallState[]} balls @param {ShotInput} input @param {Task['picks']} picks */
export function playOut(s, balls, input, picks) {
  const g = GAMES[s.match.game];
  const call = buildCall(g, s.match, balls, aimQuery(s.params, balls, input.phi), picks, false, s.table.pockets);
  const w = createWorld({ params: s.params, table: s.table, balls: balls.map(cloneBall) });
  const cue = /** @type {BallState} */ (w.balls.find(b => b.id === 0));
  strike(w.params, cue, input);
  toRest(w, MAX_SECONDS);
  for (const b of w.balls) b.vx = b.vy = b.wx = b.wy = b.wz = 0;
  const out = resolve(s.match, w.balls, shotRecord(w.events, s.match, call), { params: s.params, rng: seeded(1) });
  return { st: out.state, balls: out.balls };
}

/**
 * Whether a good result came by luck: the shooter kept the turn or won the rack from a ball the shot was not played
 * for. A pot is played for its called ball in its called pocket; a safety, a kick or the hidden sweep is played for no
 * pot at all. The break stroke itself (no ball picked) is exempt: it is played for whatever drops.
 * @param {AiState} s @param {MatchState} st @param {BallState[]} rest @param {Task['picks']} picks
 */
export function lucky(s, st, rest, picks) {
  const me = s.match.turn;
  if ((s.match.brk && picks.ball == null) || !(st.winner === me || (st.winner == null && st.turn === me && !st.choice))) return false;
  const dropped = rest.filter(b => b.id !== 0 && !b.on && s.balls.some(q => q.id === b.id && q.on));
  if (!dropped.length) return false;   // kept by rule, not by a pot
  return !(picks.ball != null && picks.pocket != null && dropped.some(b => b.id === picks.ball && b.pocket === picks.pocket));
}

/**
 * Credit only what was called: a lucky result is scored as if the turn had passed on the table it left (a lucky
 * win as nothing), never above what it really scored, so the search never picks a shot for its slop. A bad result
 * counts in full.
 * @param {AiState} s @param {MatchState} st @param {BallState[]} rest @param {number} v @param {number} [ahead]
 */
export function passedValue(s, st, rest, v, ahead = 1) {
  if (st.winner != null) return Math.min(v, 0);
  return Math.min(v, scoreOutcome(s, { ...st, turn: s.match.turn === 0 ? 1 : 0 }, rest, 0, ahead));
}

/** @param {AiState} s @param {Task} t @returns {TaskResult} */
export function evaluate(s, t) {
  const balls = startBalls(s, t.place);
  const phi = refineAim(s, balls, t);
  const values = [], me = s.match.turn; let kept = 0;
  /** @type {TaskResult['after']} */ let after = null;
  for (const [dp, dv, da, db] of t.noise.length ? t.noise : [[0, 0, 0, 0]]) {
    const { st, balls: rest } = playOut(s, balls, { phi: phi + dp, theta: t.theta, a: t.a + da, b: t.b + db, V: Math.max(0.2, t.V*(1 + dv)) }, t.picks);
    const luck = lucky(s, st, rest, t.picks), keeps = !luck && (st.winner === me || (st.winner == null && st.turn === me && !st.choice));
    if (!after) after = { balls: rest, match: st };
    if (keeps) kept++;
    if (t.run != null) { values.push(!keeps ? 0 : st.winner === me ? 1 : runChance(s.params, s.table, rest, leaveOpts(st, 1), t.run)); continue; }
    const raw = scoreOutcome(s, st, rest, t.field ?? 0, t.ahead); values.push(luck ? passedValue(s, st, rest, raw, t.ahead) : raw);
  }
  return { phi, values, mean: values.reduce((a, b) => a + b, 0)/values.length, kept: kept/values.length, after };
}
