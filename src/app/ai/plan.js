// The computer player's shot search. Geometry proposes candidates (pots and one-rail banks to
// every pocket, with a grid of speeds and spins, safeties at several hit fractions, one-rail
// kicks, and cue-ball placements with ball in hand); the physics and the rules score each one
// with `evaluate`; the best few are replayed with execution noise so the choice favours shots
// that still work when struck a little off. That noise is never less than a real player's (REAL),
// so no level chooses a shot only a machine could make. Levels differ in search breadth and in how
// precisely they strike the ball.

import { GAMES, headSpot, placementZone } from '../../rules/index.js';
import { aimPoint, alongRail, canReach, clear, comboLines, freshRack, hanging, kickAims, opensRack, leave, makeChance, potLines, problemBalls, target } from './geometry.js';
import { TRI15, slots } from '../../rules/layout.js';
import { turnValue } from './evaluate.js';

/** @typedef {import('./evaluate.js').AiState} AiState */
/** @typedef {import('./evaluate.js').Task} Task */
/** @typedef {import('./geometry.js').PotLine} PotLine */
/** @typedef {import('../../contracts').Params} Params */
/** @typedef {import('./evaluate.js').TaskResult} TaskResult */
/** @typedef {import('../../contracts').BallState} BallState */
/** @typedef {import('../../contracts').ChoiceId} ChoiceId */
/** @typedef {import('../../contracts').Rng} Rng */
/** @typedef {(s: AiState, tasks: Task[]) => Promise<TaskResult[]>} EvalBatch */
/** @typedef {'club' | 'strong' | 'pro'} Level */
/**
 * @typedef {{ lines: number, speeds: number[], spins: [number, number][], safeties: number, places: number,
 *   finalists: number, samples: number, deep: boolean, ahead: number, combos: number, fans: number, kicks2: boolean, moves: number, field: number, breakouts: number,
 *   sigma: [number, number, number, number] }} LevelDef
 */
/**
 * What a candidate is, for choosing and for reading the choice back: a pot line's kind (direct, bank, combo), a
 * one-pocket move, a safety (a soft hit, a kick off one or two rails, or the hidden sweep), a break, or the fallback;
 * `p` is the geometric make chance of a pot line; `fan` names the row of strokes a hanger shot belongs to (`hangerTasks`).
 * @typedef {{ shot: 'direct' | 'bank' | 'combo' | 'move' | 'safety' | 'kick' | 'kick2' | 'sweep' | 'break' | 'fallback', p?: number, cut?: number, breakout?: boolean, fan?: string }} Tag
 */
/** @typedef {Task & { tag: Tag }} Cand */
/** @typedef {Omit<Task, 'noise' | 'refine'> & { value: number, kept: number, kind: string, tag: Tag }} Plan */

/**
 * lines: pot lines tried; combos: two-ball combinations tried; fans: legal balls hit all across to drop a ball hanging in a pocket; kicks2: two-rail kicks when hidden;
 * moves: one-pocket shots that send a ball toward your pocket without potting it; field: weight of
 * where the balls lie in one-pocket (see evaluate); ahead: balls planned after the next one, so the pro's 2 is this
 * shot and the three after it. sigma: aim (rad), speed (fraction), tip side
 * and tip height (fractions of R), for one stroke. deep (one-shot lookahead) is off at every level:
 * over 40 racks of pro against pro-without-it it went 21-19 and cost about 0.3 s a shot.
 */
/** @type {Record<Level, LevelDef>} */
export const LEVELS = {
  club:   { lines: 4,  speeds: [1],              spins: [[0, 0], [0, 0.35], [0, -0.35]], safeties: 8,  places: 2, finalists: 3, samples: 3, deep: false, ahead: 1, combos: 0, fans: 1, kicks2: false, moves: 2, field: 12, breakouts: 0, sigma: [0.0040, 0.06, 0.04, 0.04] },
  strong: { lines: 7,  speeds: [0.75, 1.25],     spins: [[0, 0], [0, 0.4], [0, -0.4], [0.3, 0.1], [-0.3, 0.1]], safeties: 24, places: 3, finalists: 6, samples: 6, deep: false, ahead: 1, combos: 2, fans: 2, kicks2: true, moves: 3, field: 12, breakouts: 2, sigma: [0.0016, 0.03, 0.02, 0.02] },
  pro:    { lines: 10, speeds: [0.65, 1, 1.45],  spins: [[0, 0], [0, 0.45], [0, -0.45], [0.3, 0.15], [-0.3, 0.15], [0.3, -0.3], [-0.3, -0.3]], safeties: 40, places: 4, finalists: 8, samples: 8, deep: false, ahead: 2, combos: 4, fans: 3, kicks2: true, moves: 5, field: 12, breakouts: 3, sigma: [0.0007, 0.02, 0.01, 0.01] },
};
export const MAX_V = 6;
const HARD_BREAK = ['eight', 'nine', 'ten', 'bank'];
/** Safety strokes tried on each reachable legal ball: hit fractions (of a full ball, + to the left) and cue speeds (m/s). */
export const SAFE_FRACTIONS = [0, 0.35, -0.35, 0.65, -0.65, 0.9, -0.9], SAFE_SPEEDS = [0.7, 1.1, 1.6, 2.3, 3.2];
/** Offsets (rad) tried around each two-rail mirror aim, and the most kick tasks one search adds. */
export const KICK_FAN = [-0.064, -0.048, -0.032, -0.016, 0, 0.016, 0.032, 0.048, 0.064], MAX_KICKS = 140;

/** Standard normal draw. @param {Rng} rng */
export const gauss = rng => Math.sqrt(-2*Math.log(1 - rng()))*Math.cos(2*Math.PI*rng());
/**
 * The error a shot is chosen under: never less than a real player's. The Computer Olympiad's 2006 pool tournament
 * perturbed every stroke by Gaussian noise of 0.125 deg in aim, 0.075 m/s in cue speed and 0.5 mm in tip offset
 * (Smith, "PickPocket: A computer billiards shark", Artificial Intelligence 171, 2007); a level that strikes more
 * precisely still plans as if it struck like that, so it never chooses a shot only a machine could make.
 * Aim (rad), tip (fractions of R). Speed is absolute, so it is a fraction of each stroke's own speed (planSigma).
 */
export const REAL = { aim: 0.125*Math.PI/180, speed: 0.075, tip: 0.0005/0.028575 };
/** The planning error for a stroke of cue speed V. @param {LevelDef} L @param {number} V @returns {LevelDef['sigma']} */
export const planSigma = (L, V) => [Math.max(L.sigma[0], REAL.aim), Math.max(L.sigma[1], REAL.speed/Math.max(V, 0.5)), Math.max(L.sigma[2], REAL.tip), Math.max(L.sigma[3], REAL.tip)];

/** n stroke errors with these deviations, the first one exact. @param {LevelDef['sigma']} sg @param {number} n @param {Rng} rng @returns {Task['noise']} */
export function noiseRows(sg, n, rng) {
  /** @type {Task['noise']} */ const rows = [[0, 0, 0, 0]];
  while (rows.length < n) rows.push([gauss(rng)*sg[0], gauss(rng)*sg[1], gauss(rng)*sg[2], gauss(rng)*sg[3]]);
  return rows;
}

/** Pocket restrictions and shot kinds for a game. @param {AiState} s */
function gameOpts(s) {
  const m = s.match, p = m.players[m.turn].pocket;
  return { pockets: m.game === 'onepocket' && p != null ? [p] : undefined, banks: m.game === 'bank' || m.game === 'straight' || m.game === 'onepocket', directs: m.game !== 'bank' };
}

/** Where to put the cue ball with ball in hand: behind easy pots, a little off straight for position. @param {AiState} s @param {Pick<LevelDef, 'places'>} L */
export function placements(s, L) {
  const { R, L: TL, W } = s.params, zone = placementZone(s.match, s.params), legal = GAMES[s.match.game].legalFirst(s.match, s.balls);
  const opt = gameOpts(s), others = s.balls.filter(b => b.on && b.id !== 0);
  /** @type {{ at: [number, number], p: number }[]} */ const out = [];
  const ok = (/** @type {number} */ x, /** @type {number} */ y) => x > R && x < Math.min(TL - R, zone.maxX - 0.01*R) && y > R && y < W - R && others.every(b => Math.hypot(b.x - x, b.y - y) > 2.1*R);
  for (const id of legal) {
    const o = others.find(b => b.id === id); if (!o) continue;
    for (const pk of s.table.pockets) {
      if (opt.pockets && !opt.pockets.includes(pk.i)) continue;
      const [tx, ty] = aimPoint(pk, R, o), e = Math.hypot(tx - o.x, ty - o.y);
      if (opt.directs === false || !clear(s.balls, R, o.x, o.y, tx, ty, [0, o.id])) continue;
      const [ux, uy] = alongRail(s.params, o, (tx - o.x)/e, (ty - o.y)/e);
      for (const dist of [0.22, 0.45]) for (const ang of [0, 0.25, -0.25]) {
        const c = Math.cos(ang), sn = Math.sin(ang), vx = ux*c - uy*sn, vy = ux*sn + uy*c;
        const x = o.x - 2*R*ux - vx*dist, y = o.y - 2*R*uy - vy*dist;
        if (ok(x, y) && clear(s.balls, R, x, y, o.x - 2*R*ux, o.y - 2*R*uy, [0, o.id])) out.push({ at: [x, y], p: makeChance(Math.abs(ang), dist, e, 'direct') });
      }
    }
  }
  out.sort((a, b) => b.p - a.p);
  const picked = /** @type {[number, number][]} */ ([]);
  for (const c of out) if (picked.length < L.places && picked.every(q => Math.hypot(q[0] - c.at[0], q[1] - c.at[1]) > 0.15)) picked.push(c.at);
  if (!picked.length) {   // nothing pottable: the head spot, or anywhere free in the zone
    const h = headSpot(s.params); for (let dx = 0; dx < 1 && !picked.length; dx += 0.05) if (ok(h.x - dx, h.y)) picked.push([h.x - dx, h.y]);
  }
  return picked;
}

/** Cue speed that sends the object ball about to the pocket. */
export const baseSpeed = (/** @type {number} */ d, /** @type {number} */ e, /** @type {number} */ cut, /** @type {boolean} */ bank) =>
  Math.min(MAX_V, Math.max(0.9, 0.7 + 0.75*d + 1.1*(e*(bank ? 1.4 : 1))/Math.max(Math.cos(cut), 0.35)));

/** Pots and banks from one cue position. @param {AiState} s @param {LevelDef} L @param {[number, number] | null} place @param {BallState[]} balls */
function potTasks(s, L, place, balls) {
  const cue = /** @type {BallState} */ (balls.find(b => b.id === 0)), legal = GAMES[s.match.game].legalFirst(s.match, balls), opt = gameOpts(s);
  const lines = legal.flatMap(id => { const o = balls.find(b => b.id === id && b.on); return o ? potLines(s.params, s.table, balls, cue.x, cue.y, o, opt) : []; });
  lines.sort((a, b) => b.p - a.p);
  const chosen = lines.slice(0, L.lines);
  if (L.combos > 0) {
    const others = balls.filter(b => b.on && b.id !== 0);
    const combos = legal.flatMap(id => { const a = others.find(b => b.id === id); return a ? others.filter(b => b !== a).flatMap(b => comboLines(s.params, s.table, balls, cue.x, cue.y, a, b, opt)) : []; });
    combos.sort((a, b) => b.p - a.p);
    chosen.push(...combos.slice(0, L.combos));
  }
  /** @type {Cand[]} */ const tasks = [];
  for (const l of chosen) {
    const vb = baseSpeed(l.d, l.kind === 'combo' ? 1.25*l.e : l.e, l.cut, l.kind === 'bank');
    for (const k of L.speeds) for (const [a, b] of L.spins) tasks.push({
      place, phi: l.phi, theta: 0, a, b, V: Math.min(MAX_V, vb*k), picks: { ball: l.pot, pocket: l.pocket },
      refine: { id: l.obj, dir: l.dir }, noise: [], field: L.field, tag: { shot: l.kind, p: l.p, cut: l.cut },
    });
  }
  return [...tasks, ...breakoutTasks(s, L, place, balls, chosen), ...moveTasks(s, L, place, balls)];
}

/** A pot line played 1.7 and 2.4 times firmer, with follow, stun or draw: the strokes that send the cue ball on into balls. @param {LevelDef} L @param {[number, number] | null} place @param {PotLine} l @returns {Cand[]} */
function firmer(L, place, l) {
  const vb = baseSpeed(l.d, l.e, l.cut, false), speeds = [...new Set([1.7, 2.4].map(k => Math.min(MAX_V, vb*k)))];
  return speeds.flatMap(V => [0.45, 0, -0.45].map(b => ({
    place, phi: l.phi, theta: 0, a: 0, b, V, picks: { ball: l.pot, pocket: l.pocket },
    refine: { id: l.obj, dir: l.dir }, noise: [], field: L.field, tag: { shot: l.kind, p: l.p, cut: l.cut, breakout: true },
  })));
}
/**
 * Straight pool's break shot: the pot lines on the break ball whose cue ball, after contact, heads into the new rack,
 * played firmer (`firmer`); the search values the spread like any stroke. @param {Params} P @param {LevelDef} L @param {[number, number] | null} place
 * @param {BallState} cue @param {BallState[]} racked @param {PotLine[]} lines
 */
function breakStrokes(P, L, place, cue, racked, lines) {
  return lines.filter(l => l.kind === 'direct' && opensRack(P, cue.x, cue.y, l, racked)).slice(0, 3).flatMap(l => firmer(L, place, l));
}
/**
 * Break-outs: a pot played firmer, with follow, stun or draw, on a line whose cue ball, after the object ball, heads
 * for one of my problem balls (`problemBalls`), in games where each player has balls of their own. The search values
 * the result like any stroke, crediting the balls it frees (`freed` in evaluate.js).
 * @param {AiState} s @param {LevelDef} L @param {[number, number] | null} place @param {BallState[]} balls @param {PotLine[]} chosen
 */
export function breakoutTasks(s, L, place, balls, chosen) {
  const n = L.breakouts;
  const g = GAMES[s.match.game], me = s.match.turn, mine = g.legalFirst(s.match, balls), theirs = g.legalFirst({ ...s.match, turn: me === 0 ? 1 : 0 }, balls);
  const cue = /** @type {BallState} */ (balls.find(b => b.id === 0)), fresh = s.match.game === 'straight' ? freshRack(s.params, balls, slots(s.params, TRI15)) : null;
  if (n && fresh?.loose) return breakStrokes(s.params, L, place, cue, fresh.racked, chosen.filter(l => l.obj === fresh.loose?.id));   // 14.1: the break shot into the new rack
  if (!n || mine.join() === theirs.join()) return [];
  const stuck = problemBalls(s.params, s.table, balls, mine.filter(id => id !== 8)); if (!stuck.length) return [];
  /** @type {Cand[]} */ const tasks = [];
  for (const l of chosen.filter(l => l.kind === 'direct').slice(0, n)) {
    const [gx, gy] = l.ghost, ux = gx - cue.x, uy = gy - cue.y, du = Math.hypot(ux, uy); if (du < 1e-6) continue;
    for (const q of stuck) {
      if (q.id === l.obj) continue;
      const wx = q.x - gx, wy = q.y - gy, dw = Math.hypot(wx, wy);
      // the cue ball goes on into the forward half after contact: follow bends it toward the object ball's line, draw away
      if (dw > 1.6 || (ux*wx + uy*wy)/(du*dw) < -0.2) continue;
      tasks.push(...firmer(L, place, l));
      break;   // one problem ball per line: the strokes are the same, the physics finds which one it frees
    }
  }
  return tasks;
}

/**
 * One-pocket moves: send a ball part of the way toward your pocket without trying to pot it, so
 * it sits where you can score it and the other player can't easily move it. Soft, with the aim
 * corrected like a pot.
 * @param {AiState} s @param {LevelDef} L @param {[number, number] | null} place @param {BallState[]} balls
 */
function moveTasks(s, L, place, balls) {
  const mine = s.match.players[s.match.turn].pocket;
  if (s.match.game !== 'onepocket' || mine == null || L.moves <= 0) return [];
  const { R, L: TL, W } = s.params, cue = /** @type {BallState} */ (balls.find(b => b.id === 0)), pk = s.table.pockets[mine], [tx, ty] = target(pk, R);
  /** @type {{ t: Cand, cost: number }[]} */ const out = [];
  for (const o of balls) {
    if (!o.on || o.id === 0) continue;
    const e = Math.hypot(tx - o.x, ty - o.y); if (e < 0.25) continue;   // close enough already: a pot line covers it
    const ux = (tx - o.x)/e, uy = (ty - o.y)/e, gx = o.x - 2*R*ux, gy = o.y - 2*R*uy;
    if (gx < R || gx > TL - R || gy < R || gy > W - R) continue;
    const vx = gx - cue.x, vy = gy - cue.y, d = Math.hypot(vx, vy); if (d < 1e-6) continue;
    const cut = Math.acos(Math.max(-1, Math.min(1, (vx*ux + vy*uy)/d)));
    if (cut > 1.1 || !clear(balls, R, cue.x, cue.y, gx, gy, [0, o.id])) continue;
    for (const f of [0.45, 0.75]) out.push({ cost: d + e*(1 - f) + cut, t: {
      place, phi: Math.atan2(vy, vx), theta: 0, a: 0, b: 0, V: Math.min(MAX_V, baseSpeed(d, f*e, cut, false)*0.8),
      picks: { ball: o.id, pocket: mine }, refine: { id: o.id, dir: [ux, uy] }, noise: [], field: L.field, tag: { shot: 'move' },
    } });
  }
  out.sort((a, b) => a.cost - b.cost);
  return out.slice(0, L.moves).map(c => c.t);
}

/** Hanger shots: hit fractions of a full ball, side to side, and cue speeds (m/s). */
const FAN = Array.from({ length: 13 }, (_, i) => (i - 6)*0.15), FAN_SPEEDS = [1.2, 1.8, 2.6];
/** How far (m) a legal ball may lie from a hanging ball for a shot off it. */
const FAN_NEAR = 0.6;
/**
 * Shots that drop a ball hanging in a pocket's jaws, for that ball in that pocket. Almost any touch drops one, so the ways in are many and
 * few are straight lines: the first ball off a cushion into it, or the cue ball glancing on into it. So each legal ball near
 * it, or the hanging ball itself when it is legal, is hit all across at a few speeds, and the physics finds which work.
 * @param {AiState} s @param {LevelDef} L @param {[number, number] | null} place @param {BallState[]} balls @returns {Cand[]}
 */
export function hangerTasks(s, L, place, balls) {
  const { R } = s.params, g = GAMES[s.match.game], me = s.match.turn, opt = gameOpts(s); if (opt.directs === false) return [];   // bank pool: a hanger dropped straight in does not count
  const cue = /** @type {BallState} */ (balls.find(b => b.id === 0)), legal = g.legalFirst(s.match, balls);
  const shared = legal.join() === g.legalFirst({ ...s.match, turn: me === 0 ? 1 : 0 }, balls).join();   // balls belong to nobody: any that drops helps
  /** @type {{ o: BallState, h: BallState, pocket: number, d: number }[]} */ const pairs = [];
  for (const h of balls) {
    if (!h.on || h.id === 0 || !(shared || legal.includes(h.id))) continue;
    const pk = s.table.pockets.find(p => hanging(p, R, h)); if (!pk || (opt.pockets && !opt.pockets.includes(pk.i))) continue;
    for (const o of balls) {
      const d = Math.hypot(o.x - h.x, o.y - h.y);
      if (o.on && legal.includes(o.id) && d < FAN_NEAR && canReach(s.params, balls, cue.x, cue.y, o)) pairs.push({ o, h, pocket: pk.i, d });
    }
  }
  pairs.sort((a, b) => a.d - b.d);
  return pairs.slice(0, place ? Math.min(1, L.fans) : L.fans).flatMap(({ o, h, pocket }) => {
    const l = Math.hypot(o.x - cue.x, o.y - cue.y), base = Math.atan2(o.y - cue.y, o.x - cue.x);
    return FAN_SPEEDS.flatMap(V => FAN.map(f => /** @type {Cand} */ ({
      place, phi: base + Math.asin(Math.max(-1, Math.min(1, f*2*R/l))), theta: 0, a: 0, b: 0, V, picks: { ball: h.id, pocket }, refine: null, noise: [], field: L.field,
      tag: { shot: o === h ? 'direct' : 'combo', fan: `${place} ${o.id} ${h.id} ${V}` },
    })));
  });
}

/**
 * Rank a hanger shot with the strokes a little fuller and thinner than it (half its own score, a quarter each side), so
 * the finalists come from the middle of a run of strokes that work, not its edge. @param {Cand[]} tasks @param {TaskResult[]} first @returns {TaskResult[]}
 */
export function steadied(tasks, first) {
  const at = (/** @type {number} */ i, /** @type {number} */ j) => tasks[j]?.tag.fan === tasks[i].tag.fan ? first[j].mean : 0;
  return first.map((r, i) => tasks[i].tag.fan ? { ...r, mean: Math.min(r.mean, (2*r.mean + at(i, i - 1) + at(i, i + 1))/4) } : r);
}

/** Safeties: soft hits on legal balls at several fractions, and one-rail kicks. @param {AiState} s @param {LevelDef} L @param {[number, number] | null} place @param {BallState[]} balls */
function safetyTasks(s, L, place, balls) {
  const { R } = s.params, cue = /** @type {BallState} */ (balls.find(b => b.id === 0)), legal = GAMES[s.match.game].legalFirst(s.match, balls);
  /** @type {Cand[]} */ const tasks = [];
  let reach = false;
  for (const id of legal) {
    const o = balls.find(b => b.id === id && b.on); if (!o) continue;
    const dx = o.x - cue.x, dy = o.y - cue.y, l = Math.hypot(dx, dy), base = Math.atan2(dy, dx);
    if (canReach(s.params, balls, cue.x, cue.y, o)) {
      reach = true;
      // hit fractions from full to thin on both sides, soft to firm, rolling or with draw to hold the cue ball back
      for (const sb of [0, -0.3]) for (const f of SAFE_FRACTIONS) for (const V of SAFE_SPEEDS) {   // spin outermost, so taking every k-th keeps both
        const off = Math.asin(Math.max(-1, Math.min(1, f*2*R/l)));
        tasks.push({ place, phi: base + off, theta: 0, a: 0, b: sb, V, picks: { ball: id, pocket: null }, refine: null, noise: [], field: L.field, tag: { shot: 'safety' } });
      }
    }
    for (const phi of kickAims(s.params, s.table, balls, cue.x, cue.y, o)) for (const V of [1.6, 2.6])
      tasks.push({ place, phi, theta: 0, a: 0, b: 0, V, picks: { ball: id, pocket: null }, refine: null, noise: [], field: L.field, tag: { shot: 'kick' } });
  }
  // spread the budget over balls and kinds: every k-th task
  const pick = tasks.length <= L.safeties ? tasks : Array.from({ length: L.safeties }, (_, i) => tasks[Math.floor(i*tasks.length/L.safeties)]);
  if (!reach) {   // hidden: two-rail kicks by mirrors, then sweep the whole circle and let the physics find the rest
    // the cushions throw a kick off its mirror line (a quarter of aims need more than 0.032 rad, a tenth more than 0.05), so each mirror aim is tried across a fan;
    // firm (3.5 m/s), since slow rail hits come off dead and a soft kick can stop before the second rail
    if (L.kicks2) for (const id of legal) {
      const o = balls.find(b => b.id === id && b.on); if (!o) continue;
      for (const phi of kickAims(s.params, s.table, balls, cue.x, cue.y, o, 2)) for (const dp of KICK_FAN)
        if (pick.length < MAX_KICKS) pick.push({ place, phi: phi + dp, theta: 0, a: 0, b: 0, V: 3.5, picks: { ball: id, pocket: null }, refine: null, noise: [], field: L.field, tag: { shot: 'kick2' } });
    }
    for (let i = 0; i < 90; i++) for (const V of [2.2, 3.4]) pick.push({ place, phi: i*2*Math.PI/90, theta: 0, a: 0, b: 0, V, picks: { ball: legal[0] ?? null, pocket: null }, refine: null, noise: [], field: L.field, tag: { shot: 'sweep' } });
  }
  return pick;
}

/** Opening breaks: full power at the head ball from a few spots. @param {AiState} s */
function breakTasks(s) {
  const { W } = s.params, h = headSpot(s.params), objs = s.balls.filter(b => b.on && b.id !== 0);
  const head = objs.reduce((m, b) => b.x < m.x ? b : m, objs[0]);
  /** @type {Cand[]} */ const tasks = [];
  for (const dy of [0, 0.12*W, -0.12*W]) for (const V of [8.5, 10]) {
    const x = h.x - 0.02, y = h.y + dy;
    tasks.push({ place: [x, y], phi: Math.atan2(head.y - y, head.x - x), theta: 0, a: 0, b: -0.05, V, picks: { ball: null, pocket: null }, refine: null, noise: [], tag: { shot: 'break' } });
  }
  return tasks;
}

/**
 * One-pocket's opening break: from the head string near the side cushion on the breaker's pocket side, into the second
 * ball on that side, with high english either way, at a few speeds. Players break this way to send the second ball
 * and its neighbours toward their own pocket and bring the cue ball off the foot rail back up the table (Rack'em
 * Magazine; the one-pocket notes on billiards.colostate.edu: inside english, head ball thin, second ball fuller, follow
 * to the end rail). The search keeps whichever stroke leaves the best table, and the soft breaks every other game gets
 * stay in the running beside these.
 * @param {AiState} s @param {LevelDef} L
 */
export function onePocketBreak(s, L) {
  const { R, W } = s.params, mine = s.match.players[s.match.turn].pocket, h = headSpot(s.params), objs = s.balls.filter(b => b.on && b.id !== 0);
  if (mine == null || objs.length < 3) return [];   // the pocket is chosen before the break, so this is a guard only
  const side = s.table.pockets[mine].y < W/2 ? -1 : 1, rows = [...objs].sort((a, b) => a.x - b.x);
  // the second row: the balls about one row (sqrt(3) R) behind the head ball; the one on my pocket's side
  const row2 = rows.filter(b => b.x - rows[0].x > R && b.x - rows[0].x < 2.5*R), o = row2.sort((a, b) => side*(b.y - a.y))[0] ?? rows[0];
  /** @type {Cand[]} */ const tasks = [];
  for (const off of [0.09, 0.2, 0.32]) {
    const x = h.x - 0.02, y = side < 0 ? off : W - off, dx = o.x - x, dy = o.y - y, l = Math.hypot(dx, dy);
    for (const f of [0, 0.3*side, -0.3*side]) for (const a of [0.3, -0.3]) for (const V of [4.5, 6, 7.5]) tasks.push({
      place: [x, y], phi: Math.atan2(dy, dx) + Math.asin(f*2*R/l), theta: 0, a, b: 0.25, V,
      picks: { ball: null, pocket: null }, refine: null, noise: [], field: L.field, tag: { shot: 'break' },
    });
  }
  return tasks;
}

/**
 * A finalist's kind for `choose`: a pot line, a break, or a safety. A one-pocket move counts as a safety: it is played
 * for where the ball stops, not to keep the table, so it is weighed on value against the other safeties, not held to
 * a pot's make rate (before, a move had to beat the best safety by `MARGIN` and almost never did).
 * @param {Cand} t
 */
export const kindOf = t => t.tag.shot === 'move' ? 'safety' : t.refine || t.tag.fan ? 'pot' : t.V >= 8 || t.tag.shot === 'break' ? 'break' : 'safety';

/** Cue ball where a task puts it. @param {AiState} s @param {[number, number] | null} place */
function withCue(s, place) {
  if (!place) return s.balls;
  return s.balls.map(b => b.id === 0 ? { ...b, x: place[0], y: place[1], on: true, pocket: null } : b);
}

/** Every stroke worth trying for the shooter in `s`, none simulated yet. @param {AiState} s @param {LevelDef} L @returns {Cand[]} */
export function candidates(s, L) {
  const m = s.match, inHand = m.inHand !== 'none';
  /** @type {Cand[]} */ let tasks;
  if (m.brk && HARD_BREAK.includes(m.game)) tasks = breakTasks(s);
  else {
    const places = inHand ? placements(s, L) : [null];
    tasks = places.flatMap(p => { const b = withCue(s, p); return [...potTasks(s, L, p, b), ...hangerTasks(s, L, p, b), ...safetyTasks(s, L, p, b)]; });
    if (m.brk) tasks = tasks.filter(t => t.V < 3);
    if (m.brk && m.game === 'onepocket') tasks.push(...onePocketBreak(s, L));   // the soft breaks stay in the running
  }
  if (!tasks.length) {   // nothing found at all: a firm hit at the first legal ball
    const c = /** @type {BallState} */ (s.balls.find(b => b.id === 0)), id = GAMES[m.game].legalFirst(m, s.balls)[0], o = s.balls.find(b => b.id === id) ?? c;
    tasks = [{ place: null, phi: Math.atan2(o.y - c.y, o.x - c.x), theta: 0, a: 0, b: 0, V: 2.5, picks: { ball: id ?? null, pocket: null }, refine: null, noise: [], tag: { shot: 'fallback' } }];
  }
  for (const t of tasks) t.ahead = L.ahead;
  return tasks;
}

/** Choose a stroke for the shooter in `s` (match.turn). @param {AiState} s @param {Level} level @param {EvalBatch} evalBatch @param {Rng} rng @returns {Promise<Plan>} */
export const plan = async (s, level, evalBatch, rng) => (await search(s, level, evalBatch, rng)).play;
/**
 * The stroke chosen, and every finalist with the value and rate last found for it, best value first (Ask a pro offers others from them).
 * @param {AiState} s @param {Level} level @param {EvalBatch} evalBatch @param {Rng} rng @returns {Promise<{ play: Plan, struck: Plan[] }>}
 */
export async function search(s, level, evalBatch, rng) {
  const L = LEVELS[level], tasks = candidates(s, L);
  const first = steadied(tasks, await evalBatch(s, tasks));
  const order = finalists(tasks, likely(tasks, first), Math.max(1, L.finalists));
  /** @type {Plan[]} */ let best = [], /** @type {Plan[]} */ struck = [];
  const fin = order.map(i => ({ ...tasks[i], phi: first[i].phi, refine: null, noise: noiseRows(planSigma(L, tasks[i].V), L.samples, rng) }));
  const second = L.samples > 1 ? await evalBatch(s, fin) : order.map(i => first[i]);
  best = fin.map((t, i) => ({ place: t.place, phi: t.phi, theta: t.theta, a: t.a, b: t.b, V: t.V, picks: t.picks, value: second[i].mean, kept: second[i].kept, kind: kindOf(tasks[order[i]]), tag: t.tag }));
  if (L.deep) await deepen(s, best, second, evalBatch);
  if (L.samples > 1 && best.length > 1) {
    // the leaders reached the lead because their few strokes scored high, so those strokes flatter them (a pot that
    // kept the table 12 times in 24 keeps it 1 in 5 struck 240 times): they are struck again, twice as often, and
    // judged on the new strokes alone. Also struck: any pot that looks sure and the best safety, the two `choose` weighs.
    const lead = best.map((p, i) => i).sort((i, j) => best[j].value - best[i].value), safe = lead.find(i => best[i].kind === 'safety');
    const top = lead.filter((i, k) => k < CONFIRM || i === safe || (best[i].kind === 'pot' && best[i].kept >= SURE));
    /** @param {number} n strokes per finalist @param {number[]} ks indices into top */
    const strike = (n, ks) => evalBatch(s, ks.map(k => ({ ...fin[top[k]], noise: noiseRows(planSigma(L, fin[top[k]].V), n + 1, rng).slice(1) })));
    const judge = (/** @type {TaskResult[]} */ rs, /** @type {number[]} */ ks) => ks.map((k, j) => ({ ...best[top[k]], value: rs[j].mean, kept: rs[j].kept, se: sd(rs[j].values)/Math.sqrt(rs[j].values.length), k }));
    const all = top.map((i, k) => k);
    let now = judge(await strike(2*L.samples, all), all).sort((a, b) => b.value - a.value);
    const seen = new Map(now.map(p => [p.k, p]));
    // a pot short of sure and a safety too close to call on those strokes (a pot's strokes either keep the table or
    // give it away, so its value swings most): both are struck `DUEL` times the samples again, judged on those alone
    const c = /** @type {typeof now[number]} */ (choose(now)), sf = now.find(p => p.kind === 'safety');
    if (c.kind === 'pot' && c.kept < SURE && sf && c.value - sf.value < 2*Math.hypot(c.se, sf.se)) {
      // the duel settles it: only the pair and any sure pot (which `choose` prefers anyway) stay in the running, so a
      // plan judged on fewer strokes cannot win because the pair came out low
      const two = [c.k, sf.k], again = judge(await strike(DUEL*L.samples, two), two);
      for (const p of again) seen.set(p.k, p);
      now = [...again, ...now.filter(p => !two.includes(p.k) && p.kind === 'pot' && p.kept >= SURE)];
    }
    struck = [...[...seen.values()].map(({ se, k, ...p }) => p), ...best.filter((p, i) => !top.includes(i))];
    best = now.map(({ se, k, ...p }) => p);   // the choice is among the re-struck; it replaces any `deepen` lookahead too
  }
  best.sort((a, b) => b.value - a.value);
  return { play: choose(best), struck: (struck.length ? struck : best).sort((a, b) => b.value - a.value) };
}

/**
 * Pot or safety, the way a player decides (PickPocket, the 2006 Computer Olympiad winner, considered a safety only when
 * its best shot's chance was below 0.5; Smith, Artificial Intelligence 171, 2007). A pot that keeps the table at least
 * `SURE` of the time is played, never a safety instead, even when it leaves no easy next shot: the next turn can be a
 * safety. A pot that keeps it under `LONG` of the time is played only when it beats the best safety by `MARGIN`
 * (a 9 for the rack does). In between, the better value wins. Kim, 2026-12-17: "played Safety for no reason".
 * `SURE`, `LONG` and `MARGIN` are tuned on saved tables and head-to-head racks, not taken from a source. "Pot" is a
 * plan of kind 'pot': direct, bank and combo; a one-pocket move is of kind 'safety' (`kindOf`).
 * @param {Plan[]} best finalists, best value first @returns {Plan}
 */
export function choose(best) {
  const top = best[0], safe = best.find(p => p.kind === 'safety'), sure = best.find(p => p.kind === 'pot' && p.kept >= SURE);
  if (top.kind === 'safety') return sure ?? top;
  if (top.kind === 'pot' && safe && top.kept < LONG && top.value <= safe.value + MARGIN) return sure ?? safe;
  return top;
}
/** Make rates (under the planning error) above which a pot is always taken and below which it needs a clear edge. */
export const SURE = 0.7, LONG = 0.35, MARGIN = 20;

const mean = (/** @type {number[]} */ v) => v.reduce((a, b) => a + b, 0)/v.length;
const sd = (/** @type {number[]} */ v) => { const m = mean(v); return Math.sqrt(v.reduce((a, b) => a + (b - m)**2, 0)/Math.max(1, v.length - 1)); };
/** How many finalists are struck again before the choice, and how many times the samples a close pot-or-safety call gets. */
export const CONFIRM = 3, DUEL = 8;
/** Pot candidates a shot class may put among the finalists, and the share of finalists kept for safeties. */
const SAME_LINE = 2, SAFE_SHARE = 1/3;
const isPot = (/** @type {Cand} */ t) => t.tag.shot === 'direct' || t.tag.shot === 'bank' || t.tag.shot === 'combo' || t.tag.shot === 'move';

/**
 * The candidates struck again with error: the best by the exact first pass, but at most `SAME_LINE` speeds and spins of
 * one pot line, and a third of the places kept for the best safeties. Struck exactly, a hard pot that drops beats every
 * safety, so without both rules the finalists can be eight versions of one long shot and no safety at all. Safeties,
 * kicks and the sweep are not capped: their strokes on one ball differ in fraction, speed or direction, and leave the
 * cue ball in different places.
 * @param {Cand[]} tasks @param {TaskResult[]} first @param {number} n @returns {number[]} task indices, best first
 */
export function finalists(tasks, first, n) {
  const order = first.map((r, i) => i).sort((i, j) => first[j].mean - first[i].mean);
  const line = (/** @type {Cand} */ t) => `${t.tag.shot} ${t.picks.ball} ${t.picks.pocket} ${t.place}${t.tag.breakout ? ' breakout' : t.tag.fan ? ' fan' : ''}`;   // break-outs and hanger shots keep their own two places
  /** @type {number[]} */ const out = [], per = /** @type {Map<string, number>} */ (new Map());
  const safes = order.filter(i => !isPot(tasks[i])).slice(0, Math.round(n*SAFE_SHARE));
  // the likeliest pot that worked: `choose` plays a sure pot over any safety, so it has to be struck to be known
  const easy = n > 1 ? order.filter(i => tasks[i].tag.p != null && first[i].kept > 0).sort((i, j) => (tasks[j].tag.p ?? 0) - (tasks[i].tag.p ?? 0)).slice(0, 1) : [];
  const held = [...easy, ...safes];
  for (const i of order) {
    if (out.length + held.filter(j => !out.includes(j)).length >= n) break;
    if (!isPot(tasks[i])) { if (!out.includes(i)) out.push(i); continue; }
    const k = line(tasks[i]), c = per.get(k) ?? 0; if (c >= SAME_LINE) continue;
    per.set(k, c + 1); out.push(i);
  }
  for (const j of held) if (out.length < n && !out.includes(j)) out.push(j);
  for (const i of order) if (out.length < n && !out.includes(i)) out.push(i);   // too few lines: fill with the rest
  return out;
}

/** What a missed pot is put at when ranking: about what the other player's table is worth. Chosen, not measured. */
const MISS = -60;
/**
 * The exact first pass, with each pot worth what it is worth on average: struck exactly, a hard pot and an easy one both
 * drop, so the hard ones could fill the finalists and the easy ones never be struck with error at all. `p` is the pot
 * line's geometric make chance. @param {Cand[]} tasks @param {TaskResult[]} first @returns {TaskResult[]}
 */
export function likely(tasks, first) {
  return first.map((r, i) => { const p = tasks[i].tag.p; return p == null || r.mean <= MISS ? r : { ...r, mean: p*r.mean + (1 - p)*MISS }; });
}

/** The next shot's search, narrow and exact, used to look one shot ahead. @type {LevelDef} */
const NEXT = { lines: 3, speeds: [1], spins: [[0, 0], [0, 0.4], [0, -0.4]], safeties: 0, places: 0, finalists: 0, samples: 0, deep: false, ahead: 1, combos: 0, fans: 0, kicks2: false, moves: 0, field: 0, breakouts: 0, sigma: [0, 0, 0, 0] };

/**
 * Look one shot ahead: where a finalist keeps the table, replace the geometric guess at the
 * leave with the value of the best next pot the physics finds from it, weighted by how often the
 * finalist kept the table.
 * @param {AiState} s @param {Plan[]} best @param {TaskResult[]} res @param {EvalBatch} evalBatch
 */
async function deepen(s, best, res, evalBatch) {
  const me = s.match.turn;
  const jobs = best.map((p, i) => {
    const a = res[i].after; if (!a || a.match.winner != null || a.match.turn !== me || a.match.choice || a.match.inHand !== 'none') return null;
    const s2 = { params: s.params, table: s.table, balls: a.balls, match: a.match };
    return { s2, tasks: potTasks(s2, NEXT, null, a.balls), i };
  }).filter(j => j != null);
  const done = await Promise.all(jobs.map(j => j.tasks.length ? evalBatch(j.s2, j.tasks) : Promise.resolve([])));
  jobs.forEach((j, k) => {
    const next = done[k].length ? Math.max(...done[k].map(r => r.mean)) : -turnValue(0.3);
    const g = GAMES[j.s2.match.game], lv = leave(s.params, s.table, j.s2.balls, g.legalFirst(j.s2.match, j.s2.balls), { ...gameOpts(j.s2), next: bs => g.legalFirst(j.s2.match, bs) });
    // the found value already includes the turn after it, so half of it stands in for the guessed leave
    const guessed = turnValue(lv), found = 0.5*Math.max(-200, Math.min(400, next));
    best[j.i].value += best[j.i].kept*(found - guessed);
  });
}

/** Answer a pending choice for the shooter. @param {AiState} s @returns {ChoiceId} */
export function chooseOption(s) {
  const ch = s.match.choice; if (!ch) throw new Error('no choice pending');
  const ids = ch.options.map(o => o.id);
  if (ids.includes('take')) {
    const lv = leave(s.params, s.table, s.balls, GAMES[s.match.game].legalFirst(s.match, s.balls), { inHand: s.match.inHand !== 'none', ...gameOpts(s) });
    return lv > 0.4 ? 'take' : 'give';
  }
  if (ids.includes('accept')) return 'accept';
  return ids[0];
}

/** Execution error for the stroke actually played. @param {Plan} p @param {Level} level @param {Rng} rng */
export function strokeWithError(p, level, rng) {
  const sg = LEVELS[level].sigma;
  return { ...p, phi: p.phi + gauss(rng)*sg[0], V: Math.max(0.2, p.V*(1 + gauss(rng)*sg[1])), a: p.a + gauss(rng)*sg[2], b: p.b + gauss(rng)*sg[3] };
}
