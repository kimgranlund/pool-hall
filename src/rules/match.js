// The match reducer. Every public function takes plain data and returns new plain data:
// the inputs are never mutated, so undo is a stored value and the state can cross a worker.

import { GAMES } from './games/index.js';
import { FOOT_POCKETS, footSpot, kitchenX, resetCue, spot } from './layout.js';
import { note, other, shooter } from './outcome.js';
import { cloneBall } from '../physics/ball.js';
import { drillNext, newDrill } from './drills.js';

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
/** @typedef {import('../contracts').PlayerStats} PlayerStats */
/** @typedef {import('../contracts').DrillKey} DrillKey */

/** @param {MatchState} st @returns {MatchState} */
const cloneState = st => structuredClone(st);
/** @param {readonly BallState[]} balls @returns {Board} */
const boardOf = balls => ({ balls: balls.map(cloneBall) });

/** @returns {PlayerStats} */
export const noStats = () => ({ shots: 0, pots: 0, made: 0, fouls: 0, bestRun: 0, breakAndRuns: 0 });
/** @param {string} name @returns {import('../contracts').Player} */
const player = name => ({ name, score: 0, fouls: 0, group: null, pocket: null, racks: 0, stats: noStats() });

/** @param {GameKey} game @param {number} [goal] */
function goalFor(game, goal) { return game === 'straight' ? (goal || 50) : game === 'bank' ? 5 : game === 'onepocket' ? 8 : 1; }
/** Races a match can be played to (0: open play, racks without end). */
export const RACES = /** @type {const} */ ([0, 1, 3, 5, 7, 9, 11]);
/**
 * Racks (games, in a points game) to win the match unless the player picks another race: a race to 5 in the
 * rack games, one game in the points games (a game to 50 is already a match), none in a drill.
 * @param {GameKey} game
 */
export const raceFor = game => game === 'drill' ? 0 : game === 'eight' || game === 'nine' || game === 'ten' ? 5 : 1;
/** Whether the rack just won also won the match (and a finished drill is over too). @param {MatchState} st */
export const matchOver = st => st.winner != null && (st.game === 'drill' || (st.race > 0 && st.players[st.winner].racks >= st.race));

/** One-pocket: the breaker picks one of the two foot corners. @param {MatchState} st @param {TableInfo} table */
function pocketChoice(st, table) {
  st.choice = { prompt: `${st.players[st.breaker].name}, choose your scoring pocket. ${st.players[other(st.breaker)].name} gets the other corner.`, options: FOOT_POCKETS.map(i => ({ id: /** @type {ChoiceId} */ (`pocket:${i}`), label: table.pockets[i].name })) };
}

/**
 * A fresh match of `game`, with its rack.
 * @param {GameKey} game @param {RuleCtx} ctx @param {TableInfo} table
 * @param {{ goal?: number, names?: string[], breaker?: Seat, race?: number, drill?: DrillKey, day?: string }} [opts]
 *   race: racks to win the match (0 open play; default `raceFor(game)`); drill: which drill, when game is 'drill' (default stop shot);
 *   day: which table of the day (YYYY-MM-DD), when the drill is 'daily'. The rules never read the clock
 * @returns {RuleOutcome}
 */
export function newGame(game, ctx, table, opts = {}) {
  const breaker = game === 'drill' ? 0 : opts.breaker ?? 0;
  /** @type {MatchState} */
  const st = {
    game, turn: breaker, breaker, brk: true, inHand: 'kitchen', winner: null, foul: null, msg: '', choice: null, pushAvail: false,
    goal: goalFor(game, opts.goal), race: game === 'drill' ? 0 : opts.race ?? raceFor(game), run: 0, clean: true,
    drill: game === 'drill' ? newDrill(opts.drill ?? 'stop', opts.day) : null,
    players: [player(opts.names?.[0] || 'Player 1'), player(opts.names?.[1] || 'Player 2')],
  };
  if (!Number.isInteger(st.race) || st.race < 0) throw new Error(`race must be a whole number of racks, 0 for open play: ${opts.race}`);
  const board = boardOf([]), g = GAMES[game];
  g.rack(board, ctx, st); if (!g.placesCue) resetCue(board, ctx.params);
  if (game === 'onepocket') pocketChoice(st, table);
  if (game !== 'drill') st.msg = st.choice ? st.choice.prompt : `${st.players[breaker].name} breaks.`;
  return { state: st, balls: board.balls };
}

/**
 * The next rack: the breaker alternates, and rack counts and stats carry over. After the rack that won the
 * match it is a rematch: the same game and race from 0–0. After a finished drill, the same drill again.
 * @param {MatchState} prev @param {RuleCtx} ctx @param {TableInfo} table @returns {RuleOutcome}
 */
export function nextRack(prev, ctx, table) {
  const breaker = prev.winner != null ? other(prev.breaker) : 0;
  const names = prev.players.map(p => p.name);
  const out = newGame(prev.game, ctx, table, { goal: prev.goal, names, breaker, race: prev.race, drill: prev.drill?.key, day: prev.drill?.day });
  if (!matchOver(prev)) out.state.players = /** @type {MatchState['players']} */ (prev.players.map(p => ({ ...p, score: 0, fouls: 0, group: null, pocket: null, stats: { ...p.stats } })));
  return out;
}

/**
 * Balls this shot pocketed that count for the shooter. A points game (14.1, bank, one-pocket) credits what its
 * score went up by, so a spotted ball, a ball in the opponent's pocket or a ball reracked does not count; a rack
 * game credits the balls that stayed down (the 9 or 8 spotted after the break does not).
 * @param {MatchState} prev @param {MatchState} st @param {ShotRecord} shot @param {Board} board
 */
function credited(prev, st, shot, board) {
  if (GAMES[st.game].showRacks) return Math.max(0, st.players[prev.turn].score - prev.players[prev.turn].score);
  return shot.pots.filter(p => board.balls.some(b => b.id === p.id && !b.on)).length;
}

/**
 * Count one shot into the shooter's match stats, and carry the visit's run and the break-and-run flag.
 * A break and run won after the break shot also gets "Break and run." in front of the game's win line; a win on the
 * break itself (a 9 on the break) counts the stat but keeps the game's own line.
 * Reads the state before (`prev`) and after the game referee'd the shot (`st`, mutated).
 * @param {MatchState} prev @param {MatchState} st @param {ShotRecord} shot @param {Board} board  the board after the game referee'd it
 */
function tally(prev, st, shot, board) {
  const fouled = st.foul != null, n = fouled ? 0 : credited(prev, st, shot, board), me = st.players[prev.turn].stats, run = prev.run + n;
  me.shots++;
  if (fouled) me.fouls++;
  if (n) { me.made++; me.pots += n; }
  me.bestRun = Math.max(me.bestRun, run);
  // a new visit can start with the same player shooting: the table of the day has only one
  const stays = !fouled && st.turn === prev.turn && !st.choice && st.drill?.tries === prev.drill?.tries;
  if (st.winner === prev.turn && !fouled && prev.clean && prev.turn === prev.breaker && st.game !== 'drill') { me.breakAndRuns++; if (!prev.brk) st.msg = `Break and run. ${st.msg}`; }
  st.run = stays && st.winner == null ? run : 0;
  st.clean = prev.clean && stays;
}

/** Resolve a pending choice by option id. @param {MatchState} prev @param {readonly BallState[]} balls @param {ChoiceId} id @param {RuleCtx} ctx @returns {RuleOutcome} */
export function applyChoice(prev, balls, id, ctx) {
  if (!prev.choice || !prev.choice.options.some(o => o.id === id)) throw new Error(`no pending choice ${id}`);
  const st = cloneState(prev), board = boardOf(balls);
  st.choice = null;
  if (id === 'take') note(st, `${shooter(st).name} shoots.`);
  else if (id === 'give') { st.turn = other(st.turn); note(st, `${shooter(st).name} shoots again.`); }
  else if (id === 'accept') { st.brk = false; note(st, `${shooter(st).name} to shoot.`); }
  else if (id === 'next' || id === 'again') drillNext(st, board, ctx, id === 'next');
  else if (id === 'rerack') {
    st.turn = other(st.turn); st.brk = true; st.inHand = 'kitchen'; st.clean = true;   // the breaker breaks a fresh rack
    GAMES[st.game].rack(board, ctx, st); resetCue(board, ctx.params);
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
  delete st.returned;
  for (const id of shot.jumped) {
    if (!board.balls.some(b => b.id === id && !b.on)) continue;
    spot(board, id, ctx.params);
    (st.returned ??= []).push(id);
  }
  GAMES[st.game].resolve(st, board, shot, ctx);
  for (const id of st.returned ?? []) {
    const ball = board.balls.find(b => b.id === id && b.on);
    if (!ball) continue;
    const foot = footSpot(ctx.params);
    const place = ball.x === foot.x && ball.y === foot.y ? 'on the foot spot'
      : ball.y === foot.y ? 'on the long string near the foot spot' : 'on the table';
    st.msg += ` The ${id} is back ${place}.`;
  }
  tally(prev, st, shot, board);
  return { state: st, balls: board.balls };
}

/** Where the cue ball may go with ball in hand. @param {MatchState} st @param {Params} P @returns {PlacementZone} */
export const placementZone = (st, P) => ({ maxX: st.inHand === 'kitchen' || st.inHand === 'kitchen-rerack' ? kitchenX(P) : P.L });
