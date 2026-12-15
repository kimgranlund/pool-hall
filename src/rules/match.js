// The match reducer. Every public function takes plain data and returns new plain data:
// the inputs are never mutated, so undo is a stored value and the state can cross a worker.

import { GAMES } from './games/index.js';
import { FOOT_POCKETS, kitchenX, resetCue, spot } from './layout.js';
import { TAKE_OR_GIVE, note, other, shooter } from './outcome.js';
import { cloneBall } from '../physics/ball.js';

/** @typedef {import('../contracts').MatchState} MatchState */
/** @typedef {import('../contracts').BallState} BallState */
/** @typedef {import('../contracts').GameKey} GameKey */
/** @typedef {import('../contracts').RuleCtx} RuleCtx */
/** @typedef {import('../contracts').RuleOutcome} RuleOutcome */
/** @typedef {import('../contracts').ShotRecord} ShotRecord */
/** @typedef {import('../contracts').ChoiceId} ChoiceId */
/** @typedef {import('../contracts').Seat} Seat */
/** @typedef {import('../contracts').Board} Board */
/** @typedef {import('../contracts').TableInfo} TableInfo */
/** @typedef {import('../contracts').PlacementZone} PlacementZone */
/** @typedef {import('../contracts').Params} Params */

/** @param {MatchState} st @returns {MatchState} */
const cloneState = st => structuredClone(st);
/** @param {readonly BallState[]} balls @returns {Board} */
const boardOf = balls => ({ balls: balls.map(cloneBall) });

/** @param {string} name @returns {import('../contracts').Player} */
const player = name => ({ name, score: 0, fouls: 0, group: null, pocket: null, racks: 0 });

/** @param {GameKey} game @param {number} [goal] */
function goalFor(game, goal) { return game === 'straight' ? (goal || 50) : game === 'bank' ? 5 : game === 'onepocket' ? 8 : 1; }

/** One-pocket: the breaker picks one of the two foot corners. @param {MatchState} st @param {TableInfo} table */
function pocketChoice(st, table) {
  st.choice = { prompt: `${st.players[st.breaker].name}, choose your pocket.`, options: FOOT_POCKETS.map(i => ({ id: /** @type {ChoiceId} */ (`pocket:${i}`), label: table.pockets[i].name })) };
}

/**
 * A fresh match of `game`, with its rack.
 * @param {GameKey} game @param {RuleCtx} ctx @param {TableInfo} table
 * @param {{ goal?: number, names?: string[], breaker?: Seat }} [opts]
 * @returns {RuleOutcome}
 */
export function newGame(game, ctx, table, opts = {}) {
  const breaker = opts.breaker ?? 0;
  /** @type {MatchState} */
  const st = {
    game, turn: breaker, breaker, brk: true, inHand: 'kitchen', winner: null, foul: null, msg: '', choice: null, pushAvail: false,
    goal: goalFor(game, opts.goal),
    players: [player(opts.names?.[0] || 'Player 1'), player(opts.names?.[1] || 'Player 2')],
  };
  const board = boardOf([]);
  GAMES[game].rack(board, ctx); resetCue(board, ctx.params);
  if (game === 'onepocket') pocketChoice(st, table);
  st.msg = st.choice ? st.choice.prompt : `${st.players[breaker].name} breaks.`;
  return { state: st, balls: board.balls };
}

/** The next rack: the loser of the last rack's breaker alternates; rack counts carry over. */
/** @param {MatchState} prev @param {RuleCtx} ctx @param {TableInfo} table @returns {RuleOutcome} */
export function nextRack(prev, ctx, table) {
  const breaker = prev.winner != null ? other(prev.breaker) : 0;
  const out = newGame(prev.game, ctx, table, { goal: prev.goal, names: prev.players.map(p => p.name), breaker });
  out.state.players = /** @type {MatchState['players']} */ (prev.players.map(p => ({ ...p, score: 0, fouls: 0, group: null, pocket: null })));
  return out;
}

/** Resolve a pending choice by option id. @param {MatchState} prev @param {readonly BallState[]} balls @param {ChoiceId} id @param {RuleCtx} ctx @returns {RuleOutcome} */
export function applyChoice(prev, balls, id, ctx) {
  if (!prev.choice || !prev.choice.options.some(o => o.id === id)) throw new Error(`no pending choice ${id}`);
  const st = cloneState(prev), board = boardOf(balls);
  st.choice = null;
  if (id === 'take') note(st, `${shooter(st).name} shoots.`);
  else if (id === 'give') { st.turn = other(st.turn); note(st, `${shooter(st).name} shoots again.`); }
  else if (id === 'accept') { st.brk = false; note(st, `${shooter(st).name} to shoot.`); }
  else if (id === 'rerack') {
    st.turn = other(st.turn); st.brk = true; st.inHand = 'kitchen';
    GAMES[st.game].rack(board, ctx); resetCue(board, ctx.params);
    note(st, `${shooter(st).name} breaks again.`);
  } else {
    const i = Number(id.slice('pocket:'.length)), me = st.players[st.breaker], op = st.players[other(st.breaker)];
    me.pocket = i; op.pocket = FOOT_POCKETS.find(j => j !== i) ?? null;
    note(st, `${me.name} breaks.`);
  }
  return { state: st, balls: board.balls };
}

/** Referee one shot. @param {MatchState} prev @param {readonly BallState[]} balls  balls at rest after the shot @param {ShotRecord} shot @param {RuleCtx} ctx @returns {RuleOutcome} */
export function resolve(prev, balls, shot, ctx) {
  if (prev.winner != null) throw new Error('resolve after the rack is over');
  const st = cloneState(prev), board = boardOf(balls);
  st.msg = ''; st.inHand = 'none'; st.foul = null;
  // an object ball that left the table goes back on the foot spot before the game looks at the board (a simplification:
  // WPA leaves a jumped ball off in 9-ball and 10-ball and loses 8-ball on a jumped 8; here it is spotted and the shot is a foul)
  for (const id of shot.jumped) if (board.balls.some(b => b.id === id && !b.on)) spot(board, id, ctx.params);
  GAMES[st.game].resolve(st, board, shot, ctx);
  return { state: st, balls: board.balls };
}

/** Where the cue ball may go with ball in hand. @param {MatchState} st @param {Params} P @returns {PlacementZone} */
export const placementZone = (st, P) => ({ maxX: st.inHand === 'kitchen' || st.inHand === 'kitchen-rerack' ? kitchenX(P) : P.L });

export { TAKE_OR_GIVE };
