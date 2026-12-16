// 9-ball and 10-ball: lowest ball first; 10-ball is call-shot. Push out after the break.

import { racks, spot } from '../layout.js';
import { TAKE_OR_GIVE, basicFoul, calledMade, choose, foul, keep, other, pass, shooter, win } from '../outcome.js';
import { lowest } from '../layout.js';

/** @typedef {import('../../contracts').GameDef} GameDef */

/** @param {9 | 10} n @param {boolean} callShot @returns {GameDef} */
export function rotation(n, callShot) {
  return {
    name: `${n}-ball`, short: String(n), showRacks: false, rackOutline: null,
    target: () => `Pocket the ${n} legally`,
    rack: (board, ctx) => (n === 9 ? racks.nine(board, ctx) : racks.ten(board, ctx)),
    call: (st, push) => (callShot && !st.brk && !push ? 'ball' : 'none'),
    legalFirst: (st, balls) => [lowest(balls)],
    points: p => p.racks,
    scoreLine: () => '',   // the racks won are the big numbers between the names; no label repeats them (Kim, 16 Dec 2026)
    hint: (st, legal) => `On the ${legal[0]}.`,
    resolve(st, board, shot, ctx) {
      const me = shooter(st), low = shot.lowestBefore;
      const pottedN = shot.pots.some(p => p.id === n);
      let f = basicFoul(shot), detail = '';
      if (shot.push) f = shot.scratch ? 'scratch' : shot.jumped.length ? 'jumped' : null;   // push out: no hit or rail needed, but a scratch or a ball off the table is a foul
      else if (!f && shot.first !== low) { f = 'wrong-first'; detail = `lowest is the ${low}`; }
      if (shot.brk && !f && !shot.pots.length && shot.railBalls.length < 4) { f = 'illegal-break'; detail = 'fewer than four balls reached a rail'; }
      const wasBreak = shot.brk; st.brk = false;
      if (f) {
        if (pottedN) spot(board, n, ctx.params);
        me.fouls++;
        if (me.fouls >= 3) { st.foul = f; return win(st, other(st.turn), `${me.name} loses: three consecutive fouls`); }
        st.pushAvail = false;
        return foul(st, f, 'anywhere', { detail });
      }
      me.fouls = 0;
      if (shot.push) { if (pottedN) spot(board, n, ctx.params); st.pushAvail = false; return choose(st, other(st.turn), `${me.name} pushed out. ${st.players[other(st.turn)].name}: shoot from here, or hand it back?`, TAKE_OR_GIVE); }
      st.pushAvail = wasBreak;   // push out is available on the shot after the break
      if (pottedN && (wasBreak || !callShot || (shot.calledBall === n && calledMade(shot)))) return win(st, st.turn, `${me.name} pockets the ${n}`);
      if (pottedN) spot(board, n, ctx.params);
      if (!shot.pots.length) return pass(st, 'Miss.');
      if (!callShot || wasBreak || calledMade(shot)) return keep(st, '');
      // 10-ball: a ball went in but not as called. Incoming player chooses.
      return choose(st, other(st.turn), `Ball not pocketed as called. ${st.players[other(st.turn)].name}: shoot from here, or hand it back?`, TAKE_OR_GIVE);
    },
  };
}
