// A confirmed photo layout, with the answers a photo cannot give, as a table the search and the play-outs can use.

import { DEFAULT_PARAMS, buildTable, makeBall, withTableSize } from '../../physics/index.js';
import { newGame } from '../../rules/index.js';
import { seeded } from '../../rng.js';

/** @typedef {import('./evaluate.js').AiState} AiState */
/** @typedef {import('../../contracts').PlaySituation} PlaySituation */

/**
 * The confirmed layout as a table to play from: the shooter is seat 0. Throws when the layout and the answers do not fit.
 * @param {import('../../contracts').CheckedLayout} layout @param {PlaySituation} q @returns {AiState}
 */
export function stateFor(layout, q) {
  const params = withTableSize(DEFAULT_PARAMS, layout.size), table = buildTable(params), ids = layout.balls.map(b => b.id), bad = (/** @type {string} */ why) => { throw new Error(why); };
  if (!q.inHand && !ids.includes(0)) bad('The cue ball is not on the table, so it must be ball in hand.');
  if (q.game === 'nine' && ids.some(id => id > 9)) bad('9-ball is played with balls 1 to 9.');
  if (!ids.includes(q.game === 'nine' ? 9 : 8)) bad(`The ${q.game === 'nine' ? 9 : 8} is not on the table, so the rack is over.`);
  if (q.game === 'nine' && q.group) bad('9-ball has no groups.');
  if (q.fouls.some(n => n < 0 || n > 2 || !Number.isInteger(n))) bad('Fouls in a row are 0, 1 or 2.');
  const { state } = newGame(q.game, { params, rng: seeded(1) }, table), theirs = q.group && (q.group === 'solids' ? 'stripes' : 'solids');
  const match = /** @type {AiState['match']} */ ({ ...state, brk: false, inHand: q.inHand ? 'anywhere' : 'none', turn: 0, msg: '', race: 1,
    players: [{ ...state.players[0], group: q.group, fouls: q.fouls[0] }, { ...state.players[1], group: theirs, fouls: q.fouls[1] }] });
  const balls = layout.balls.map(b => makeBall(b.id, b.x, b.y));
  if (!ids.includes(0)) balls.unshift({ ...makeBall(0, params.L/4, params.W/2), on: false });
  return { params, table, balls, match };
}
