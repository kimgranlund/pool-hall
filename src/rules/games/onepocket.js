// One-pocket: each player owns one foot corner; first to 8 balls in it.

import { objOn, racks, spot } from '../layout.js';
import { foul, basicFoul, keep, other, owe, pass, rerackSpotted, shooter, win } from '../outcome.js';

/** @typedef {import('../../contracts').GameDef} GameDef */

/** @type {GameDef} */
export const onepocket = {
  name: 'One-pocket', short: '1P', showRacks: true, rackOutline: null,
  target: () => 'First to 8 balls in your pocket',
  rack: (board, ctx) => racks.random15(board, ctx),
  call: () => 'none',
  legalFirst: (st, balls) => objOn(balls).map(b => b.id),
  points: p => p.score,
  scoreLine: (p, st, table) => `${p.score} of ${st.goal}${p.pocket != null ? ' · ' + table.pockets[p.pocket].name : ''}`,
  hint: () => '',
  resolve(st, board, shot, ctx) {
    const me = shooter(st), op = st.players[other(st.turn)];
    /** @type {import('../../contracts').FoulKind | null} */
    const f = shot.brk ? (shot.scratch ? 'scratch' : shot.jumped.length ? 'jumped' : shot.first == null ? 'no-hit' : null) : basicFoul(shot);
    st.brk = false;
    let mine = 0;
    for (const p of shot.pots) {
      if (p.pocket === op.pocket) op.score++;
      else if (p.pocket === me.pocket && !f) { me.score++; mine++; }
      else spot(board, p.id, ctx.params);
    }
    if (f) { owe(me, board, ctx); st.foul = f; }
    if (op.score >= 8 && me.score >= 8 && !f) return win(st, st.turn, `${me.name} wins`);
    if (op.score >= 8) return win(st, other(st.turn), `${op.name} wins`);
    if (me.score >= 8) return win(st, st.turn, `${me.name} wins`);
    if (f) { me.fouls++; if (me.fouls >= 3) { st.foul = f; return win(st, other(st.turn), `${me.name} committed three consecutive fouls`); } return foul(st, f, shot.scratch ? 'kitchen' : 'none', { cost: '−1 ball' }); }
    me.fouls = 0;
    if (!objOn(board.balls).length) rerackSpotted(board, ctx);
    return mine ? keep(st, `+${mine}`) : pass(st, 'No ball in your pocket.');
  },
};
