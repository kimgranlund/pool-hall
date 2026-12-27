// The shot record and the match in progress that the scripted tests build on, held to the types in src/contracts.d.ts,
// so a field added there fails here once instead of going missing in each test's own copy; and a controller's shot played to rest.
import * as PP from '../src/physics/index.js';
import * as RU from '../src/rules/index.js';
import { seeded } from '../src/rng.js';

/** @import { BallState, DrillKey, ChoiceId, DrillState, GameKey, MatchState, Pot, RuleOutcome, ShotRecord } from '../src/contracts' */
/** A match in progress. `st` and `balls` are the test's own copies, so it may poke them between shots.
 * @typedef {{ st: MatchState, balls: BallState[] }} Game */
/** A match whose game is a drill. @typedef {{ st: MatchState & { drill: DrillState }, balls: BallState[] }} DrillGame */

/** A shot that hit nothing, called nothing and broke no rule but "no ball hit", with the given fields changed.
 * @param {Partial<ShotRecord>} o @returns {ShotRecord} */
export const shot = (o = {}) => ({ brk: false, first: null, pots: [], scratch: false, jumped: [], railAfter: true, railBalls: [], hist: {}, calledBall: null, calledAtContact: false,
  kick: false,calledPocket: null, push: false, lowestBefore: 1, legalBefore: [], ...o });

/** The ball with this id. @param {Game} g @param {number} id @returns {BallState} */
export const ball = (g, id) => { const b = g.balls.find(b => b.id === id); if (!b) throw new Error(`no ball ${id}`); return b; };
/** Take balls off the table. @param {Game} g @param {number[]} ids */
export const off = (g, ids) => { for (const id of ids) ball(g, id).on = false; };
/** Put a ball in a pocket, and return its entry for a shot record. @param {Game} g @param {number} id @param {number} pocket @returns {Pot} */
export const pot = (g, id, pocket) => { Object.assign(ball(g, id), { on: false, pocket }); return { id, pocket }; };
/** A value the test knows is there; fails where it is missing, not three lines later. @template T @param {T} v */
export const must = v => { if (v == null) throw new Error(`expected a value, got ${v}`); return /** @type {NonNullable<T>} */ (v); };
/** Tick a controller until its shot is at rest. @param {import('../src/app/controller.js').Controller} c */
export const playOut = c => { let n = 0; while (c.model().mode === 'run') { if (n++ > 20000) throw new Error('the shot never came to rest'); c.tick(1/60); } };
/** An object's keys, typed. @template {object} T @param {T} o */
export const keysOf = o => /** @type {(keyof T)[]} */ (Object.keys(o));
/** @param {RuleOutcome} o @returns {Game} */
export const toGame = o => ({ st: o.state, balls: o.balls });

/** The rules on one table with one random source. `res`, `choose` and `next` give back the kind of match they were given.
 * @param {number} seed */
export function referee(seed, P = PP.DEFAULT_PARAMS) {
  const ctx = { params: P, rng: seeded(seed) }, table = PP.buildTable(P);
  /** @template {Game} G @param {G} _g @param {RuleOutcome} o */
  const like = (_g, o) => /** @type {G} */ (toGame(o));
  return {
    ctx, table,
    /** @param {GameKey} game @param {Parameters<typeof RU.newGame>[3]} [opts] */
    fresh: (game, opts) => toGame(RU.newGame(game, ctx, table, opts)),
    /** @param {DrillKey} drill */
    drill: (drill, rng = ctx.rng) => /** @type {DrillGame} */ (toGame(RU.newGame('drill', { params: P, rng }, table, { drill }))),
    /** The match after a shot. @template {Game} G @param {G} g @param {ShotRecord} s */
    res: (g, s) => like(g, RU.resolve(g.st, g.balls, s, ctx)),
    /** The match after a choice. @template {Game} G @param {G} g @param {ChoiceId} id */
    choose: (g, id) => like(g, RU.applyChoice(g.st, g.balls, id, ctx)),
    /** The next rack. @template {Game} G @param {G} g */
    next: g => like(g, RU.nextRack(g.st, ctx, table)),
  };
}
