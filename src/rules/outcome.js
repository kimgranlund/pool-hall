// Outcome helpers shared by the games. Each mutates the reducer's private copy of the state.

import { objOn, slots, placeRack, shuffle, spot, cueOf, headSpot, TRI15 } from './layout.js';

/** @typedef {import('../contracts').MatchState} MatchState */
/** @typedef {import('../contracts').Board} Board */
/** @typedef {import('../contracts').RuleCtx} RuleCtx */
/** @typedef {import('../contracts').Seat} Seat */
/** @typedef {import('../contracts').InHand} InHand */
/** @typedef {import('../contracts').ChoiceOption} ChoiceOption */
/** @typedef {import('../contracts').Player} Player */
/** @typedef {import('../contracts').ShotRecord} ShotRecord */
/** @typedef {import('../contracts').FoulKind} FoulKind */

/** Player-facing name of each foul. A Record over the union: a kind without text, or text without a kind, fails `npm run check`. @type {Record<FoulKind, string>} */
export const FOUL_TEXT = {
  'scratch': 'Scratch',
  'break-scratch': 'Scratch on the break',
  'no-hit': 'No ball hit',
  'wrong-first': 'Wrong ball first',
  'no-rail': 'No rail after contact',
  'illegal-break': 'Illegal break',
  'jumped': 'Ball off the table',
};
/** What the incoming player gets after a foul. @type {Record<InHand, string>} */
export const IN_HAND_TEXT = {
  'none': 'shoots from where the cue ball lies',
  'kitchen': 'has ball in hand behind the head string',
  'kitchen-rerack': 'has ball in hand behind the head string',
  'anywhere': 'has ball in hand',
};
/** @param {FoulKind} kind @param {string} [detail] */
export const foulText = (kind, detail) => FOUL_TEXT[kind] + (detail ? ` (${detail})` : '');

/** @param {Seat} t @returns {Seat} */
export const other = t => t === 0 ? 1 : 0;
/** @param {MatchState} st */
export const shooter = st => st.players[st.turn];

/** @param {MatchState} st @param {string} msg */
export function note(st, msg) { st.msg = msg; }
/** @param {MatchState} st @param {string} [msg] */
export function keep(st, msg) { st.inHand = 'none'; note(st, msg || 'Keep shooting.'); }
/** @param {MatchState} st @param {string} msg */
export function pass(st, msg) { st.turn = other(st.turn); st.inHand = 'none'; note(st, `${msg ? msg + ' ' : ''}${shooter(st).name} to shoot.`.trim()); }
/**
 * Record a foul and pass the table. `detail` says which ball (wrong-first, illegal-break); `cost` is a
 * penalty the game already applied, shown after it (one-pocket and bank: −1 ball).
 * @param {MatchState} st @param {FoulKind} kind @param {InHand} inHand
 * @param {{ points?: number, detail?: string, cost?: string }} [o]
 */
export function foul(st, kind, inHand, { points = 0, detail = '', cost = '' } = {}) {
  st.foul = kind;
  shooter(st).score -= points;
  st.turn = other(st.turn); st.inHand = inHand;
  const extra = [cost, points ? `−${points}` : ''].filter(Boolean).map(x => ` (${x})`).join('');
  note(st, `Foul: ${foulText(kind, detail)}${extra}. ${shooter(st).name} ${IN_HAND_TEXT[inHand]}.`);
}
/** @param {MatchState} st @param {Seat} who @param {string} msg */
export function win(st, who, msg) { st.winner = who; st.players[who].racks++; note(st, msg + '.'); }
/** @param {MatchState} st @param {Seat} who @param {string} prompt @param {ChoiceOption[]} options */
export function choose(st, who, prompt, options) { st.turn = who; st.inHand = 'none'; st.choice = { prompt, options }; note(st, prompt); }

/** @param {MatchState} st @param {string} reason */
export function offerNextShot(st, reason) {
  const previous = shooter(st).name, incoming = other(st.turn);
  choose(st, incoming, `${previous} ${reason}. ${st.players[incoming].name}, who shoots next?`,
    [{ id: 'take', label: 'Shoot from here' }, { id: 'give', label: `Let ${previous} shoot` }]);
}

/** @param {MatchState} st @param {string} why */
export function offerRebreak(st, why) {
  const breaker = st.turn;
  choose(st, other(breaker), `${why}. ${st.players[other(breaker)].name}, choose how to continue.`,
    [{ id: 'accept', label: 'Shoot from here' }, { id: 'rerack', label: `Rerack for ${st.players[breaker].name} to break` }]);
}

/** Standard legal-shot checks shared by all games. @param {ShotRecord} shot @returns {FoulKind | null} */
export function basicFoul(shot) {
  if (shot.scratch) return 'scratch';
  if (shot.jumped.length) return 'jumped';
  if (shot.first == null) return 'no-hit';
  if (!shot.pots.length && !shot.railAfter) return 'no-rail';
  return null;
}
/** @param {ShotRecord} shot */
export const calledMade = shot => shot.calledBall != null && shot.pots.some(p => p.id === shot.calledBall && p.pocket === shot.calledPocket);

/** one-pocket / bank: a foul costs one scored ball, returned to the table; owed if none */
/** @param {Player} me @param {Board} board @param {RuleCtx} ctx */
export function owe(me, board, ctx) {
  if (me.score > 0) { const down = board.balls.filter(b => !b.on && b.id !== 0); if (down.length) spot(board, down[0].id, ctx.params); }
  me.score--;
}
/** @param {Board} board @param {RuleCtx} ctx */
export function rerackSpotted(board, ctx) { for (const b of board.balls) if (!b.on && b.id !== 0) spot(board, b.id, ctx.params); }

/** 14.1: when one object ball is left, rack the other 14 with the apex empty. Says whether it racked; the caller words the status. */
/** @param {MatchState} st @param {Board} board @param {RuleCtx} ctx @returns {boolean} */
export function rerack14(st, board, ctx) {
  const P = ctx.params, left = objOn(board.balls); if (left.length > 1) return false;
  const keepBall = left[0];
  const cue = cueOf(board.balls);
  const ids = board.balls.filter(b => b.id !== 0 && b !== keepBall).map(b => b.id);
  const sl = slots(P, TRI15);
  /** @param {{x: number, y: number} | undefined} b */
  const inRack = b => !!b && sl.some(s => Math.hypot(s.x - b.x, s.y - b.y) < 2*P.R);
  if (keepBall && inRack(keepBall)) Object.assign(keepBall, headSpot(P));
  const order = keepBall ? [null, ...shuffle(ids, ctx.rng)] : shuffle(ids, ctx.rng);
  const cuePos = { x: cue.x, y: cue.y, on: cue.on };
  placeRack(board, TRI15, order, ctx, keepBall ? [keepBall] : []);
  Object.assign(cue, cuePos);
  if (inRack(cue)) st.inHand = 'kitchen-rerack';
  return true;
}
