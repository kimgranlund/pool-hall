// The run-out planner: a whole rack planned ball by ball for one player, for the coach's chat (src/app/agent.js). Where the pro level (plan.js)
// picks one good stroke and weighs safeties, this asks of each stroke only how often it leads to a finished rack. It tries more
// speeds and spins, and aims for the middle of the angles that work: the spot that sends a ball at a pocket's centre is
// often near the edge of them. Pure and seeded.

import { advance, anyMoving, cloneBall, createWorld, strike } from '../../physics/index.js';
import { GAMES } from '../../rules/index.js';
import { seeded } from '../../rng.js';
import { leaveOpts, playOut } from './evaluate.js';
import { comboLines, potLines } from './geometry.js';
import { ERRORS } from './playahead.js';
import { MAX_V, REAL, baseSpeed, noiseRows, placements } from './plan.js';

/** @typedef {import('./evaluate.js').AiState} AiState */
/** @typedef {import('./evaluate.js').Task} Task */
/** @typedef {import('./evaluate.js').TaskResult} TaskResult */
/** @typedef {import('./plan.js').EvalBatch} EvalBatch */
/** @typedef {import('./geometry.js').PotLine} PotLine */
/** @typedef {import('../../contracts').BallState} BallState */
/** @typedef {import('../../contracts').PlayStroke} PlayStroke */
/** @typedef {import('../../contracts').SkillKey} SkillKey */
/** @typedef {[number, number]} Spot */
/**
 * One shot of a plan, struck exactly. from and to: where the cue ball is struck from and stops; cut: how far off straight, rad, and side: which way the ball is cut;
 * cue and way: the paths of the cue ball and of the ball it hits; rails: cushions the cue ball meets after it; bumps: the other balls it moves; rolls: how far it travels after it, m;
 * made: tries that dropped it, of so many struck with the player's own error, none of which chose the stroke.
 * @typedef {{ stroke: PlayStroke & { ball: number, pocket: number }, kind: PotLine['kind'], from: Spot, to: Spot, cut: number, side: 'left' | 'right', cue: Spot[], way: Spot[], rails: number, bumps: number[], rolls: number,
 *   balls: { id: number, x: number, y: number }[], made: { hits: number, of: number } }} RunShot
 */
/** stops: the ball no pot was found for, when the plan ends before the rack does. @typedef {{ shots: RunShot[], done: boolean, stops: number | null }} RunPlan */
/** What the player wants played: these balls in these pockets, and this ball first. @typedef {{ pockets?: Readonly<Record<number, number>>, first?: number }} RunWish */

/** Speeds, as fractions of `baseSpeed`, and tip offsets tried on each line. */
const SPEEDS = [0.5, 0.65, 0.82, 1, 1.25, 1.6];
const SPINS = /** @type {const} */ ([[0, 0], [0, 0.25], [0, 0.5], [0, -0.25], [0, -0.5], [0.35, 0.1], [-0.35, 0.1], [0.3, -0.3], [-0.3, -0.3], [0.3, 0.4], [-0.3, 0.4]]);
/** Lines tried for the shot, those under this share of the best one's chance left out; places with ball in hand. */
const LINES = 4, WORTH = 0.35, PLACES = 3;
/** Strokes whose window of angles is measured; how far apart the angles are, in the player's own error, and how many to each side; how far the aim may move, in steps. */
const WINDOWS = 24, STEP = 0.6, SIDE = 6, MOVE = 3;
/** Strokes kept after that and tries of each, twice, and the fresh tries behind `made`. */
const FINAL = 8, TRIES = 12, LAST = 4, MORE = 24, FRESH = 40;
const LONGEST = 16;
/** Whose stroke each level's plan is made for. A strong player is shown a pro's pattern: one made for their own error plays safe with position and leaves longer shots. */
const PLANS = /** @type {const} */ ({ beginner: 'strong', club: 'strong', strong: 'pro', pro: 'pro' });
/** Of strokes that work about as often the plainest is played: a tip this far off centre (fractions of R), or this much speed over an easy roll (m/s), costs this share. */
const plain = (/** @type {{ a: number, b: number, V: number }} */ { a, b, V }) => 1 - 0.08*Math.abs(a) - 0.03*Math.abs(b) - 0.04*Math.max(0, V - 1.2);
/** A stroke that moves another ball costs this share for each: players leave an open table alone, and where a bumped ball stops is the part of a stroke that repeats worst. */
const BUMP = 0.25;
/** The balls a stroke moves besides the cue ball and the one it pots. @param {AiState} s @param {readonly BallState[]} after @param {number} pot */
const bumped = (s, after, pot) => s.balls.filter(b => b.on && b.id !== 0 && b.id !== pot).filter(b => { const o = after.find(x => x.id === b.id); return !o?.on || Math.hypot(o.x - b.x, o.y - b.y) > 1e-3; }).map(b => b.id);

/** Pots on for the shooter, the likeliest first; banks and combinations only when no ball goes straight in. @param {AiState} s @param {Spot | null} place @param {RunWish} wish */
function linesFor(s, place, wish) {
  const balls = place ? s.balls.map(b => b.id === 0 ? { ...b, x: place[0], y: place[1], on: true, pocket: null } : b) : s.balls, cue = balls.find(b => b.id === 0); if (!cue?.on) return [];
  const opt = leaveOpts(s.match, 1), legal = opt.next(balls), on = balls.filter(b => b.on && b.id !== 0 && legal.includes(b.id));
  const wanted = (/** @type {PotLine} */ l) => (wish.pockets?.[l.pot] == null || wish.pockets[l.pot] === l.pocket) && (wish.first == null || l.pot === wish.first);
  const pots = on.flatMap(o => potLines(s.params, s.table, balls, cue.x, cue.y, o, opt)).filter(wanted); if (pots.length) return pots;
  return [...on.flatMap(o => potLines(s.params, s.table, balls, cue.x, cue.y, o, { ...opt, banks: true, directs: false })),
    ...on.flatMap(a => balls.filter(b => b.on && b.id !== 0 && b !== a).flatMap(b => comboLines(s.params, s.table, balls, cue.x, cue.y, a, b, opt)))].filter(wanted);
}
const mean = (/** @type {readonly number[]} */ v) => v.reduce((a, b) => a + b, 0)/v.length;

/** The stroke that most often leads to a finished rack, or null with no pot. @param {AiState} s @param {SkillKey} skill @param {EvalBatch} evalBatch @param {number} seed @param {RunWish} [wish] */
export async function bestStroke(s, skill, evalBatch, seed, wish = {}) {
  const sg = ERRORS[skill], run = sg[0]/REAL.aim, rng = seeded(seed);
  const places = s.match.inHand === 'none' ? [null] : placements(s, { places: PLACES });
  const all = places.flatMap(place => linesFor(s, place, wish).map(line => ({ place, line }))).sort((a, b) => b.line.p - a.line.p), lines = all.filter(l => l.line.p > all[0].line.p*WORTH).slice(0, LINES);
  /** @type {{ t: Task, line: PotLine, q: number, r: TaskResult, clean: number }[]} */ let on = [];
  const strokes = lines.flatMap(({ place, line: l }) => SPEEDS.flatMap(k => SPINS.map(([a, b]) => ({ line: l, t: /** @type {Task} */ ({
    place, phi: l.phi, theta: 0, a, b, V: Math.min(MAX_V, baseSpeed(l.d, l.e, l.cut, l.kind === 'bank')*k), picks: { ball: l.pot, pocket: l.pocket }, refine: { id: l.obj, dir: l.dir }, noise: [], run }) }))));
  const exact = await evalBatch(s, strokes.map(x => x.t));
  strokes.forEach(({ t, line }, i) => { const r = exact[i]; if (r.kept) on.push({ line, r, clean: (1 - BUMP)**(r.after ? bumped(s, r.after.balls, line.pot).length : 0), q: r.mean, t: { ...t, phi: r.phi, refine: null } }); });
  const best = () => { on.sort((a, b) => b.q*b.clean*plain(b.t) - a.q*a.clean*plain(a.t)); };
  // struck exactly they nearly all go in: a little off to either side tells the wide shots from the narrow ones
  const edge = await evalBatch(s, on.map(x => ({ ...x.t, noise: [[1.5*sg[0], sg[1], 0, 0], [-1.5*sg[0], -sg[1], 0, 0]] })));
  on.forEach((x, i) => { x.q = 0.4*x.q + 0.6*edge[i].mean; }); best(); on = on.slice(0, WINDOWS);
  // the window of angles: aim where the average over the player's error is highest
  const steps = Array.from({ length: 2*SIDE + 1 }, (_, i) => i - SIDE), wide = await evalBatch(s, on.map(x => ({ ...x.t, noise: steps.map(k => /** @type {Task['noise'][number]} */ ([k*STEP*sg[0], 0, 0, 0])) })));
  const full = steps.reduce((w, k) => w + Math.exp(-((k*STEP)**2)/2), 0);
  on.forEach((x, i) => {
    let to = 0, top = -1;
    for (let c = -MOVE; c <= MOVE; c++) { const q = steps.reduce((v, k, j) => v + Math.exp(-(((k - c)*STEP)**2)/2)*wide[i].values[j], 0)/full; if (q > top + 1e-9 || (q > top - 1e-9 && Math.abs(c) < Math.abs(to))) { top = q; to = c; } }
    x.q = top; x.t = { ...x.t, phi: x.t.phi + to*STEP*sg[0] };
  });
  best(); on = on.slice(0, FINAL);
  /** @type {Map<Task, number[]>} */ const seen = new Map();
  for (const [keep, n] of [[LAST, TRIES], [1, MORE]]) {
    const noise = noiseRows(sg, n + 1, rng), rs = await evalBatch(s, on.map(x => ({ ...x.t, noise })));   // the first is exact: it gives the table after, and is not counted
    on.forEach((x, i) => { const v = [...(seen.get(x.t) ?? []), ...rs[i].values.slice(1)]; seen.set(x.t, v); x.q = rs[i].values[0] ? mean(v) : 0; x.r = rs[i]; });
    best(); on = on.slice(0, keep);
  }
  return on[0]?.q ? on[0] : null;
}

/** A stroke struck exactly: what the cue ball and the first ball do. @param {AiState} s @param {BallState[]} balls @param {import('../../contracts').ShotInput} input */
function paths(s, balls, input) {
  const w = createWorld({ params: s.params, table: s.table, balls: balls.map(cloneBall) }), ball = (/** @type {number} */ id) => /** @type {BallState} */ (w.balls.find(b => b.id === id)), cue = ball(0);
  strike(w.params, cue, input);
  /** @type {Spot[]} */ const path = [[cue.x, cue.y]], /** @type {Spot[]} */ way = [];
  let rolls = 0; const hit = () => w.events.find(e => e.type === 'ball' && e.ids.includes(0));
  for (let t = 0; t < 60 && anyMoving(w); t += 0.02) {
    const before = hit(), [x, y] = path[path.length - 1]; advance(w, 0.02, before ? {} : { stop: () => !!hit() });
    const e = hit(), o = e && ball(e.ids.find(id => id !== 0) ?? 0);
    if (cue.on) { path.push([cue.x, cue.y]); if (before) rolls += Math.hypot(cue.x - x, cue.y - y); }
    if (o?.on) way.push([o.x, o.y]);
  }
  const at = hit()?.t ?? Infinity;
  return { cue: path, way, rolls, rails: w.events.filter(e => e.type === 'cushion' && e.ids[0] === 0 && e.t > at).length };
}

/**
 * Plan the rack from the table `s`, a shot at a time, each from where the one before leaves the balls.
 * @param {AiState} s @param {SkillKey} skill the player's @param {EvalBatch} evalBatch @param {{ seed?: number, wish?: RunWish, step?: (shots: readonly RunShot[]) => void }} [opt] step: told of each shot as it is found @returns {Promise<RunPlan>}
 */
export async function planRunOut(s, skill, evalBatch, { seed = 1, wish = {}, step } = {}) {
  /** @type {RunShot[]} */ const shots = [], me = s.match.turn;
  let now = s;
  while (shots.length < LONGEST) {
    const pick = await bestStroke(now, PLANS[skill], evalBatch, seed*100 + shots.length, shots.length ? { pockets: wish.pockets } : wish);
    if (!pick) return { shots, done: false, stops: GAMES[now.match.game].legalFirst(now.match, now.balls).find(id => now.balls.some(b => b.id === id && b.on)) ?? null };
    const { t, line } = pick, balls = t.place ? now.balls.map(b => b.id === 0 ? { ...b, x: /** @type {Spot} */ (t.place)[0], y: /** @type {Spot} */ (t.place)[1], on: true, pocket: null } : b) : now.balls, input = { phi: t.phi, theta: 0, a: t.a, b: t.b, V: t.V };
    const [fresh] = await evalBatch(now, [{ ...t, noise: noiseRows(ERRORS[skill], FRESH + 1, seeded(seed*100 + 50 + shots.length)).slice(1) }]);
    const out = playOut(now, balls, input, t.picks), cue = /** @type {BallState} */ (balls.find(b => b.id === 0)), end = out.balls.find(b => b.id === 0), seen = paths(now, balls, input);
    const turn = Math.cos(line.phi)*line.dir[1] - Math.sin(line.phi)*line.dir[0];
    shots.push({ stroke: { place: t.place, ...input, ball: line.pot, pocket: line.pocket }, kind: line.kind, from: [cue.x, cue.y], to: [end?.x ?? cue.x, end?.y ?? cue.y], cut: line.cut, side: turn > 0 ? 'left' : 'right',
      ...seen, bumps: bumped(now, out.balls, line.pot), balls: balls.filter(b => b.on).map(({ id, x, y }) => ({ id, x, y })), made: { hits: Math.round(fresh.kept*FRESH), of: FRESH } });
    step?.(shots);
    if (out.st.winner === me) return { shots, done: true, stops: null };
    if (out.st.winner != null || out.st.turn !== me) break;
    now = { ...now, balls: out.balls, match: out.st };
  }
  return { shots, done: false, stops: null };
}
