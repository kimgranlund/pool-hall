// Play-outs for the photo advisor's comparison of plays: one stroke, then both players' visits after it, every stroke struck
// with the player's error in the real physics and settled by the real rules. What the rates in an answer count is the
// rows this returns. Pure and seeded: the same stroke and seed give the same row, on any thread.
//
// After the first stroke each player picks with `quickShot`: a narrow version of the computer player's search
// (plan.js), since a play-out needs a choice every few hundredths of a second, not every second.

import { DEFAULT_PARAMS, cloneBall } from '../../physics/index.js';
import { GAMES } from '../../rules/index.js';
import { seeded } from '../../rng.js';
import { evaluate, leaveOpts, playOut, turnValue } from './evaluate.js';
import { canReach, comboLines, kickAims, planRun, potLines } from './geometry.js';
import { LEVELS, MAX_V, REAL, baseSpeed, gauss, placements } from './plan.js';

/** @typedef {import('./evaluate.js').AiState} AiState */
/** @typedef {import('./evaluate.js').Task} Task */
/** @typedef {import('../../contracts').BallState} BallState */
/** @typedef {import('../../contracts').MatchState} MatchState */
/** @typedef {import('../../contracts').PlayStroke} PlayStroke */
/** @typedef {import('../../contracts').PlayTrial} PlayTrial */
/** @typedef {import('../../contracts').SkillKey} SkillKey */
/** @typedef {import('../../contracts').TrialShot} TrialShot */
/** @typedef {[number, number, number, number]} Sigma */
/**
 * One play-out to run. skills: seat 0's and seat 1's. visits: 1 stops after the first stroke, 2 after the
 * opponent's first, 3 plays this visit, the
 * opponent's and the next. exact: nobody errs, for the line a plan is drawn from. shifted: the balls are first moved by
 * the photo's error and the stroke aimed again for where they are; nobody errs then either, so a failure is the photo's.
 * @typedef {{ stroke: PlayStroke, skills: [SkillKey, SkillKey], seed: number, visits: 1 | 2 | 3, exact?: boolean, shifted?: boolean }} TrialJob
 */

/**
 * Stroke error by skill: aim (rad), cue speed (fraction), tip side and height (fractions of R). `club` is the computer's
 * club level and each level aims twice as well as the one below. Set by hand, not measured on players. The computer player chooses
 * its shots under a wider error than `pro` (`REAL` in plan.js); an answer's odds are for the person, so they are not.
 * @type {Record<SkillKey, Sigma>}
 */
export const ERRORS = {
  beginner: [0.0080, 0.12, 0.08, 0.08],
  club: [...LEVELS.club.sigma],
  strong: [0.0020, 0.045, 0.03, 0.03],
  pro: [0.0010, 0.03, 0.015, 0.015],
};
/** A kick's aim is judged off the cushion, not seen: this many times the aim error. Chosen, not measured; without it every player would know exactly how the cushion throws. */
export const KICK_ERROR = 3;

/** A pot is tried from this chance up (geometry's chance, cut down for the player's aim); below it a player plays safe. */
export const POT_FROM = 0.35;
/** Strokes tried per choice in a play-out. */
const LINES = 3, SPEEDS = [0.8, 1.25], HEIGHTS = [0, 0.4, -0.4], SOFT_V = 1.3, FRACTIONS = [0, 0.5, -0.5, 0.85, -0.85], KICK_V = 3, MAX_KICK = 12;
/** A choice stops at the first pot whose leave, or safety whose reply, has this make chance (geometry's). */
const GOOD_LEAVE = 0.7, GOOD_SAFE = 0.1;
/** A play-out longer than this many strokes is stopped where it stands. */
const MAX_SHOTS = 40;

/** Geometry's make chance, taken as that of the tournament error (`REAL`) and raised to a power for another aim. Chosen, not derived. @param {number} p @param {SkillKey} skill */
const chance = (p, skill) => p**(ERRORS[skill][0]/REAL.aim);

const wrap = (/** @type {number} */ a) => Math.atan2(Math.sin(a), Math.cos(a));
/** The table with the cue ball put at `at`, or as it is. @param {BallState[]} balls @param {[number, number] | null} at */
const cueAt = (balls, at) => at ? balls.map(b => b.id === 0 ? { ...b, x: at[0], y: at[1], on: true, pocket: null } : b) : balls;

/** The likeliest run of pots for the player to shoot, from the best of a few spots with ball in hand, or null when no first pot is worth trying. @param {AiState} s @param {SkillKey} skill @param {number[]} [pockets] */
function bestRun(s, skill, pockets) {
  const opt = { ...leaveOpts(s.match, 1), inHand: false, pockets }, legal = GAMES[s.match.game].legalFirst(s.match, s.balls);
  /** @type {{ place: [number, number] | null, run: import('./geometry.js').Run } | null} */ let best = null;
  for (const place of s.match.inHand === 'none' ? [null] : placements(s, { places: 4 })) {
    const run = planRun(s.params, s.table, cueAt(s.balls, place), legal, opt);
    if (run && (!best || run.value > best.run.value)) best = { place, run };
  }
  return best && chance(best.run.line.p, skill) >= POT_FROM ? best : null;
}

/**
 * Where a photo puts a ball against where it is: normal error on each axis, m. The 14 real test photos had a median of
 * 0.07 ball widths and a 90th percentile of 0.17 (2026-12-30); 0.08 on each axis gives 0.09 and 0.17.
 */
export const SPOT = 0.16*DEFAULT_PARAMS.R;
/** Whether the player to shoot sees no part of any ball they may hit first. @param {AiState} s */
export function hiddenFrom(s) {
  const cue = s.balls.find(b => b.id === 0); if (!cue?.on || s.match.inHand !== 'none') return false;
  const legal = GAMES[s.match.game].legalFirst(s.match, s.balls);
  return s.balls.every(o => !o.on || !legal.includes(o.id) || !canReach(s.params, s.balls, cue.x, cue.y, o));
}

/** @param {Omit<Task, 'theta' | 'refine' | 'noise' | 'ahead'> & { refine?: Task['refine'] }} t @returns {Task} */
const task = t => ({ theta: 0, refine: null, noise: [], ahead: 1, ...t });

/** Soft hits on the nearest ball in reach, or kicks off one and two rails when none is. @param {AiState} s @param {[number, number] | null} place @returns {Task[]} */
function safeties(s, place) {
  const balls = cueAt(s.balls, place), cue = /** @type {BallState} */ (balls.find(b => b.id === 0)), { R } = s.params;
  const legal = GAMES[s.match.game].legalFirst(s.match, balls), far = (/** @type {BallState} */ o) => Math.hypot(o.x - cue.x, o.y - cue.y);
  const objs = balls.filter(b => b.on && legal.includes(b.id)).sort((a, b) => far(a) - far(b));
  const seen = objs.filter(o => canReach(s.params, balls, cue.x, cue.y, o)).slice(0, 1);
  if (seen.length) return seen.flatMap(o => FRACTIONS.map(f => task({
    place, a: 0, b: 0, V: SOFT_V, picks: { ball: o.id, pocket: null }, phi: Math.atan2(o.y - cue.y, o.x - cue.x) + Math.asin(Math.max(-1, Math.min(1, f*2*R/far(o)))),
  })));
  const kicks = objs.slice(0, 3).flatMap(o => /** @type {const} */ ([1, 2]).flatMap(rails => kickAims(s.params, s.table, balls, cue.x, cue.y, o, rails).flatMap(phi => [0, 0.024, -0.024].map(d => task({ place, a: 0, b: 0, V: KICK_V, picks: { ball: o.id, pocket: null }, phi: phi + d })))));
  if (kicks.length) return kicks.slice(0, MAX_KICK);
  const o = objs[0];
  return [task({ place, a: 0, b: 0, V: KICK_V, picks: { ball: o?.id ?? null, pocket: null }, phi: o ? Math.atan2(o.y - cue.y, o.x - cue.x) : 0 })];
}

/**
 * The stroke a player picks in a play-out: a pot at a few speeds and heights of tip when one is worth trying and the
 * physics makes it, else the best of a few safeties or kicks. @param {AiState} s @param {SkillKey} skill @returns {PlayStroke}
 */
export function quickShot(s, skill) {
  /** The best by the table it leaves, or the first good enough: a play-out has no time to look further. */
  const best = (/** @type {Task[]} */ tasks, /** @type {number} */ enough) => {
    /** @type {{ t: Task, r: import('./evaluate.js').TaskResult } | null} */ let top = null;
    for (const t of tasks) { const r = evaluate(s, t); if (!top || r.mean > top.r.mean) top = { t, r }; if (r.mean >= enough) break; }
    return /** @type {NonNullable<typeof top>} */ (top);
  };
  /** @type {ReturnType<typeof best> | null} */ let pick = null;
  let pockets = s.table.pockets.map(p => p.i), go = bestRun(s, skill, pockets);
  const at = go?.place ?? null;
  // a line the physics will not make (along a cushion, past a jaw) is left for the best one to another pocket
  for (let k = 0; k < LINES && go && !pick?.r.kept; k++) {
    const { place, run: { line: l } } = go;
    pick = best(SPEEDS.flatMap(q => HEIGHTS.map(b => task({
      place, phi: l.phi, a: 0, b, V: Math.min(MAX_V, baseSpeed(l.d, l.e, l.cut, false)*q), picks: { ball: l.pot, pocket: l.pocket }, refine: { id: l.obj, dir: l.dir },
    }))), turnValue(GOOD_LEAVE));
    pockets = pockets.filter(p => p !== l.pocket); go = bestRun(s, skill, pockets);
  }
  if (!pick?.r.kept) pick = best(safeties(s, at ?? (s.match.inHand === 'none' ? null : placements(s, { places: 1 })[0] ?? null)), -turnValue(GOOD_SAFE));
  return { place: pick.t.place, phi: pick.r.phi, theta: 0, a: pick.t.a, b: pick.t.b, V: pick.t.V, ...pick.t.picks };
}

/** The table with every ball on it moved by the photo's error (a cue ball in hand is placed afterwards, so its own move does not matter); a ball is left where it was when the move would overlap another or leave the bed. @param {AiState} s @param {() => number} normal @returns {AiState} */
function shift(s, normal) {
  const { R, L, W } = s.params, balls = s.balls.map(cloneBall);
  for (const b of balls) {
    const x = b.x + SPOT*normal(), y = b.y + SPOT*normal(), bed = x > R && x < L - R && y > R && y < W - R;
    if (b.on && bed && balls.every(o => o === b || !o.on || Math.hypot(o.x - x, o.y - y) >= 2*R)) { b.x = x; b.y = y; }
  }
  return { ...s, balls };
}

/** Stroke `t`, chosen on table `s`, aimed again for the same shot on table `now`: the same pot, the same part of the ball, or the same kick. A pot is taken for the line to its pocket nearest in angle, so a hanger played off another ball at an odd angle is aimed as that line. Null when the pot is gone. @param {AiState} s @param {PlayStroke} t @param {AiState} now @returns {PlayStroke | null} */
export function reaim(s, t, now) {
  const at = (/** @type {AiState} */ q) => cueAt(q.balls, t.place), was = at(s), is = at(now);
  const find = (/** @type {BallState[]} */ bs, /** @type {number | null} */ id) => /** @type {BallState} */ (bs.find(b => b.id === id));
  const c0 = find(was, 0), c1 = find(is, 0), o0 = find(was, t.ball), o1 = find(is, t.ball); if (!o0) return t;
  const near = (/** @type {number[]} */ aims, /** @type {number} */ phi) => aims.reduce((/** @type {number | null} */ m, a) => m == null || Math.abs(wrap(a - phi)) < Math.abs(wrap(m - phi)) ? a : m, null);
  if (t.pocket != null) {
    const legal = GAMES[s.match.game].legalFirst(s.match, s.balls), opt = { pockets: [t.pocket] };
    const lines = (/** @type {BallState[]} */ bs, /** @type {BallState} */ c, /** @type {BallState} */ o) => [...(legal.includes(o.id) ? potLines(s.params, s.table, bs, c.x, c.y, o, opt) : []),
      ...bs.filter(b => b.on && b.id !== o.id && legal.includes(b.id)).flatMap(b => comboLines(s.params, s.table, bs, c.x, c.y, b, o, opt))];
    const l0 = lines(was, c0, o0).sort((a, b) => Math.abs(wrap(a.phi - t.phi)) - Math.abs(wrap(b.phi - t.phi)))[0];
    if (l0) {
      const l1 = lines(is, c1, o1).find(l => l.obj === l0.obj); if (!l1) return null;
      return { ...t, phi: evaluate(now, task({ place: t.place, phi: l1.phi, a: t.a, b: t.b, V: t.V, picks: { ball: t.ball, pocket: t.pocket }, refine: { id: l1.obj, dir: l1.dir } })).phi };
    }
  }
  const dir = (/** @type {BallState} */ c, /** @type {BallState} */ o) => Math.atan2(o.y - c.y, o.x - c.x), half = (/** @type {BallState} */ c, /** @type {BallState} */ o) => Math.asin(Math.min(1, 2*s.params.R/Math.hypot(o.x - c.x, o.y - c.y)));
  const off = wrap(t.phi - dir(c0, o0));
  if (Math.abs(off) <= half(c0, o0)) return { ...t, phi: dir(c1, o1) + Math.asin(Math.max(-1, Math.min(1, Math.sin(off)/Math.sin(half(c0, o0))))*Math.sin(half(c1, o1))) };
  const kicks = (/** @type {BallState[]} */ bs, /** @type {BallState} */ c, /** @type {BallState} */ o) => /** @type {const} */ ([1, 2]).flatMap(n => kickAims(s.params, s.table, bs, c.x, c.y, o, n));
  const k0 = near(kicks(was, c0, o0), t.phi), k1 = k0 == null ? null : near(kicks(is, c1, o1), k0);
  return k0 == null || k1 == null ? t : { ...t, phi: t.phi + wrap(k1 - k0) };
}

/**
 * Play one trial out. `seen` is called with the table before each stroke, the stroke as meant, and the table after.
 * @param {AiState} s @param {TrialJob} job @param {(before: AiState, stroke: PlayStroke, after: AiState) => void} [seen] @returns {PlayTrial}
 */
export function playTrial(s, job, seen) {
  const rng = seeded(job.seed), err = (/** @type {number} */ sd) => job.exact || job.shifted ? 0 : gauss(rng)*sd;
  /** @type {TrialShot[]} */ const shots = [];
  let now = job.shifted ? shift(s, () => gauss(rng)) : s, visit = 1;
  const first = job.shifted ? reaim(s, job.stroke, now) : job.stroke;
  /** @type {PlayTrial['winner']} */ let winner = null;
  while (visit <= 3 && shots.length < MAX_SHOTS) {
    const seat = now.match.turn, skill = job.skills[seat], t = shots.length ? quickShot(now, skill) : first; if (!t) break;   // the shot is gone: a row with no stroke
    const sg = ERRORS[skill], kick = t.pocket == null && hiddenFrom(now) ? KICK_ERROR : 1;
    const struck = { phi: t.phi + err(sg[0]*kick), theta: t.theta, a: t.a + err(sg[2]), b: t.b + err(sg[3]), V: Math.max(0.2, t.V*(1 + err(sg[1]))) };
    const out = playOut(now, cueAt(now.balls, t.place), struck, { ball: t.ball, pocket: t.pocket });
    /** @type {AiState} */ const next = { ...now, balls: out.balls, match: out.st };
    const over = out.st.winner != null, kept = over ? out.st.winner === seat : out.st.turn === seat, passed = !over && !kept;
    const hidden = passed && hiddenFrom(next);
    shots.push({ seat, ball: t.ball, pocket: t.pocket, kept, foul: out.st.foul, hidden, open: passed && (out.st.inHand !== 'none' || !!bestRun(next, job.skills[out.st.turn])) });
    seen?.(now, t, next);
    winner = out.st.winner;
    if (over || job.visits === 1 || (job.visits === 2 && seat === 1)) break;
    if (passed) visit++;
    now = next;
  }
  return { seed: job.seed, winner, shots };
}
