// Ask a pro: works out the shot the pro computer would play from the table as it stands, for the person at the table.
// It only reads the controller: the player's aim, spin, power and call stay as they are, and the player strikes.
// The search is the computer player's own (plan.js, level 'pro'), with the shooter's cue. A change to the table drops
// the answer; the same table always gets the same answer (one seed), so hiding it and asking again costs nothing.

import { aimQuery, centreBallSpeed, cloneBall, withCueBuild } from '../../physics/index.js';
import { GAMES } from '../../rules/index.js';
import { seeded } from '../../rng.js';
import { PULL_MAX } from '../controller.js';
import { buildIn, slotFor } from '../cues.js';
import { previewPaths } from '../preview.js';
import { pullFor } from './driver.js';
import { leaveOpts, playOut } from './evaluate.js';
import { aimPoint, planRun } from './geometry.js';
import { LEVELS, search } from './plan.js';
import { choices } from './choices.js';

/** @typedef {import('../../contracts').Seat} Seat */
/** @typedef {import('./driver.js').Controller} Controller */
/** @typedef {import('./plan.js').Tag} Tag */
/**
 * The pro's shot. kind: played to pot, to leave the other player nothing, or to open the rack. shot: which way (a one-pocket
 * `move` is a safety). ball and pocket: the call, null where the shot has none. at: where the cue ball is struck from;
 * place: the same spot when it must first be put there (ball in hand), else null. power: fraction of the strongest
 * stroke. launch: cue-ball speed with a centre hit, m/s. ghost: where the aim line first meets a ball or a cushion, as the
 * player's own guide draws it. paths: the cue ball and the first ball it hits, struck exactly. next: the pots planned after
 * this one, up to three; empty when it leaves none, null when the shot is not a pot or ends the rack. role and why: which of
 * the plays offered it is, and what speaks for it (choices.js).
 * @typedef {{ kind: 'pot' | 'safety' | 'break', shot: Tag['shot'], ball: number | null, pocket: number | null,
 *   at: [number, number], place: [number, number] | null, phi: number, a: number, b: number, V: number, power: number, launch: number,
 *   ghost: { x: number, y: number }, paths: import('../../contracts').PreviewPaths, next: NextShot[] | null,
 *   role: import('./choices.js').Role, why: import('./choices.js').Why }} Advice
 */
/**
 * A pot planned after the pro's shot: the ball and pocket, where the cue ball is to lie for it, the aim point, and the
 * ball's way to the pocket. @typedef {{ ball: number, pocket: number, from: [number, number], ghost: [number, number], way: [number, number][] }} NextShot
 */
/** idle: nothing asked, or hidden; failed: the search threw. `plays` are what the pro offers, its own first; `advice` is the one shown.
 * @typedef {{ phase: 'idle' | 'thinking' | 'failed', advice: null, plays?: undefined } | { phase: 'ready', advice: Advice, plays: Advice[] }} AdvisorState */

/**
 * The pots the pro plans after stroke `p`, from where that stroke, played exactly, leaves the balls: the same run
 * `leave` valued when the shot was chosen (`planRun`). Geometry, not simulated: the later spots are where the cue ball
 * can be sent, and the plan is made again after every shot.
 * @param {import('./evaluate.js').AiState} s the table with the cue ball placed @param {import('./plan.js').Plan} p @returns {NextShot[] | null}
 */
function nextShots(s, p) {
  if (p.kind !== 'pot') return null;
  const { st, balls } = playOut(s, s.balls, p, p.picks), me = s.match.turn;
  if (st.winner != null || st.turn !== me || st.choice || st.inHand !== 'none') return null;
  const { R, L, W } = s.params, /** @type {NextShot[]} */ out = [];
  for (let r = planRun(s.params, s.table, balls, GAMES[st.game].legalFirst(st, balls), leaveOpts(st, LEVELS.pro.ahead)); r; r = r.then) {
    const { line: l, from } = r, o = balls.find(b => b.id === l.obj); if (!o) break;
    /** @type {[number, number][]} */ const way = [[o.x, o.y]];
    if (l.kind === 'bank') {   // out along its line to the first cushion, then to the pocket
      const [ux, uy] = l.dir, t = Math.min(ux ? ((ux > 0 ? L - R : R) - o.x)/ux : Infinity, uy ? ((uy > 0 ? W - R : R) - o.y)/uy : Infinity);
      way.push([o.x + ux*t, o.y + uy*t]);
    }
    way.push(aimPoint(s.table.pockets[l.pocket], R, o));
    out.push({ ball: l.pot, pocket: l.pocket, from, ghost: l.ghost, way });
  }
  return out;
}

/** A play as the page shows it. @param {import('./evaluate.js').AiState} s0 @param {import('./plan.js').Plan} p @param {boolean} brk @returns {Omit<Advice, 'role' | 'why'>} */
function advise(s0, p, brk) {
  const s = { ...s0, balls: s0.balls.map(cloneBall) }, cue = s.balls.find(b => b.id === 0); if (!cue) throw new Error('no cue ball');
  if (p.place) Object.assign(cue, { x: p.place[0], y: p.place[1], on: true, pocket: null });
  const at = /** @type {[number, number]} */ ([cue.x, cue.y]);
  return {
    kind: p.kind === 'pot' || p.kind === 'break' ? p.kind : 'safety', shot: p.tag.shot, ball: p.picks.ball, pocket: p.picks.pocket,
    at, place: s.match.inHand !== 'none' ? at : null, phi: p.phi, a: p.a, b: p.b, V: p.V,
    power: pullFor(p.V, brk)/PULL_MAX, launch: centreBallSpeed(s.params, p.V),
    ghost: aimQuery(s.params, s.balls, p.phi).ghost,
    // a break run to rest is the slowest shot there is, and its long paths say little
    paths: previewPaths(s.params, s.table, s.balls, { phi: p.phi, theta: p.theta, a: p.a, b: p.b, V: p.V }, brk ? 'short' : 'full'),
    next: nextShots(s, p),
  };
}

/** @type {AdvisorState} */ const IDLE = Object.freeze({ phase: 'idle', advice: null });

/**
 * @param {Controller} c
 * @param {{ evalBatch: import('./plan.js').EvalBatch, person?: (seat: Seat) => boolean, seed?: number }} opts
 *   person: whether a person shoots from that seat (the computer's own turns take no questions)
 */
export function createAdvisor(c, opts) {
  const person = opts.person ?? (() => true), seed = opts.seed ?? 2026;
  /** @type {AdvisorState} */ let state = IDLE;
  /** The table `state` or `kept` is about. */ let about = '';
  /** The answer for that table, kept while hidden. @type {Extract<AdvisorState, { phase: 'ready' }> | null} */ let kept = null;
  let gen = 0;

  /** The cue a level stroke is played with now, whatever cue angle is set. @param {ReturnType<Controller['model']>} m */
  const cueFor = m => buildIn(m.loadouts[m.match.turn], slotFor({ brk: m.match.brk, game: m.match.game, elevationDeg: 0 }));
  /** Everything the answer rests on. With ball in hand the pro picks the spot, so moving the cue ball changes nothing. */
  const key = (m = c.model()) => {
    const free = m.match.inHand !== 'none';
    return JSON.stringify([{ ...m.match, msg: '' }, m.balls.map(b => free && b.id === 0 ? 0 : [b.id, b.x, b.y, b.on]), m.pockets, m.params.size, m.cloth.name, cueFor(m).id]);
  };
  /** Drills judge things the search does not know (a ring to stop in), so the pro is for games. */
  const canAsk = (m = c.model()) => m.mode === 'aim' && m.match.game !== 'drill' && m.match.winner == null && !m.match.choice && person(m.match.turn);
  const drop = () => { gen++; state = IDLE; kept = null; about = ''; };

  async function think() {
    const g = ++gen, m = c.model(), brk = m.match.brk;
    const s = structuredClone({ params: withCueBuild(m.params, cueFor(m)), table: m.table, balls: m.balls.map(cloneBall), match: m.match });
    state = { phase: 'thinking', advice: null };
    try {
      const rng = seeded(seed), found = await search(s, 'pro', opts.evalBatch, rng); if (g !== gen) return;
      const offered = await choices(s, found, opts.evalBatch, rng); if (g !== gen) return;
      const plays = offered.map(({ role, plan, why }) => ({ ...advise(s, plan, brk), role, why }));
      kept = { phase: 'ready', advice: plays[0], plays };
      state = kept;
    } catch (e) {
      if (g !== gen) return;
      console.warn('ask a pro failed:', e); state = { phase: 'failed', advice: null };
    }
  }

  return {
    canAsk,
    /** The button: ask, show an answer already found for this table, or hide the one showing. False when there is nothing to ask. */
    ask() {
      if (!canAsk()) return false;
      if (state.phase === 'thinking') return true;
      const k = key(); if (k !== about) drop();
      if (state.phase === 'ready') { state = IDLE; return true; }
      if (kept) { state = kept; return true; }
      about = k; void think(); return true;
    },
    /** The answer for the table as it stands, worked out if need be, for the coach's chat. @param {AbortSignal} signal @returns {Promise<Extract<AdvisorState, { phase: 'ready' }>>} */
    async plays(signal) {
      if (!canAsk()) throw new Error('The pro can only be asked in a game, on a person’s turn, with the balls still.');
      if (state.phase !== 'ready' && state.phase !== 'thinking') this.ask();
      while (state.phase === 'thinking') { await new Promise(r => { setTimeout(r, 60); }); signal.throwIfAborted(); }
      if (state.phase !== 'ready') throw new Error(state.phase === 'failed' ? 'The pro could not work out a shot.' : 'The table changed while the pro was thinking.');
      return state;
    },
    /** Show another of the plays offered, also when the answer was hidden. False when it is not about this table any more. @param {Advice['role']} role */
    show(role) {
      const a = kept?.plays.find(p => p.role === role); if (!kept || !a || !canAsk() || key() !== about) return false;
      if (a !== kept.advice) kept = { ...kept, advice: a };
      state = kept; return true;
    },
    /** Call once per frame: drops the answer once a shot runs or the table changes. */
    tick() {
      if (state.phase === 'idle') return;
      const m = c.model();
      if (m.mode === 'run' || !person(m.match.turn) || key(m) !== about) drop();
    },
    state: () => state,
  };
}
/** @typedef {ReturnType<typeof createAdvisor>} Advisor */
