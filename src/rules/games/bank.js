// Bank pool: call ball and pocket; only a clean bank (cushion first, no kiss) scores.

import { objOn, racks, spot, spotAll } from '../layout.js';
import { basicFoul, calledMade, foul, keep, offerRebreak, other, owe, pass, rerackSpotted, shooter, win } from '../outcome.js';

/** @typedef {import('../../contracts').GameDef} GameDef */

/** @type {GameDef} */
export const bank = {
  name: 'Bank pool', short: 'Bank', kickNeedsBall: true, showRacks: true, rackOutline: null,
  target: () => 'First to 5 banks (9-ball rack)',
  rack: (board, ctx) => racks.bank9(board, ctx),
  call: st => st.brk ? 'none' : 'ball',
  legalFirst: (st, balls) => objOn(balls).map(b => b.id),
  points: p => p.score,
  scoreLine: (p, st) => `${p.score} of ${st.goal}`,
  hint: () => '',
  resolve(st, board, shot, ctx) {
    const me = shooter(st), P = ctx.params;
    if (shot.brk) {
      if (shot.scratch) { st.brk = false; spotAll(board, shot.pots, P); owe(me, board, ctx); me.fouls++; return foul(st, 'break-scratch', 'kitchen', { cost: '−1 ball' }); }
      if (shot.jumped.length) { st.brk = false; spotAll(board, shot.pots, P); owe(me, board, ctx); me.fouls++; return foul(st, 'jumped', 'none', { cost: '−1 ball' }); }
      if (!shot.pots.length && shot.railBalls.length < 4) return offerRebreak(st, 'Illegal break. Fewer than four balls reached a rail');
      st.brk = false; spotAll(board, shot.pots, P);
      return shot.pots.length ? keep(st, 'Ball made on the break is spotted; keep shooting.') : pass(st, 'Nothing made on the break.');
    }
    const f = basicFoul(shot);
    const h = shot.calledBall != null ? shot.hist[shot.calledBall] : undefined;
    // a kick's ball taken at contact is not a called bank: bank pool keeps its ball-and-pocket call made at the stroke
    const isBank = !f && !shot.calledAtContact && shot.first === shot.calledBall && calledMade(shot) && !!h && h.cushions > 0 && !h.kissed;
    for (const p of shot.pots) if (!(isBank && p.id === shot.calledBall)) spot(board, p.id, P);
    if (f) { owe(me, board, ctx); me.fouls++; if (me.fouls >= 3) { st.foul = f; return win(st, other(st.turn), `${me.name} committed three consecutive fouls`); } return foul(st, f, shot.scratch ? 'kitchen' : 'none', { cost: '−1 ball' }); }
    me.fouls = 0;
    if (isBank) { me.score++; if (me.score >= st.goal) return win(st, st.turn, `${me.name} banks ${st.goal}`); if (!objOn(board.balls).length) rerackSpotted(board, ctx); return keep(st, 'Bank!'); }
    const why = shot.calledAtContact ? 'Kick: in bank pool call the ball as well as the pocket.' : !calledMade(shot) ? 'No bank.' : shot.first !== shot.calledBall ? 'Cue ball must hit the called ball first.' : h && h.kissed ? 'Kiss: the called ball touched another ball.' : 'Not a bank: the ball must touch a cushion first.';
    return pass(st, why);
  },
};
