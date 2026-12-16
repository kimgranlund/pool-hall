// 14.1 continuous (straight pool): call ball and pocket, every ball made scores, rerack at one ball.

import { TRI15, objOn, rackOutline, racks, resetCue, spotAll } from '../layout.js';
import { basicFoul, calledMade, foul, keep, note, offerRebreak, pass, rerack14, shooter, win } from '../outcome.js';

/** @typedef {import('../../contracts').GameDef} GameDef */

/** @type {GameDef} */
export const straight = {
  name: '14.1 straight pool', short: '14.1', showRacks: true, rackOutline: P => rackOutline(P, TRI15),
  target: st => `First to ${st.goal} points`,
  rack: (board, ctx) => racks.straight(board, ctx),
  call: () => 'ball',
  legalFirst: (st, balls) => objOn(balls).map(b => b.id),
  points: p => p.score,
  scoreLine: (p, st) => `${p.score} of ${st.goal}`,
  hint: () => '',
  resolve(st, board, shot, ctx) {
    const me = shooter(st), P = ctx.params;
    if (shot.brk) {
      const ok = calledMade(shot) || (shot.first != null && shot.railBalls.length >= 2 && shot.railAfter);
      if (shot.scratch) { st.brk = false; spotAll(board, shot.pots, P); return foul(st, 'break-scratch', 'kitchen', { points: 1 }); }
      if (!ok) { me.score -= 2; return offerRebreak(st, 'Breaking violation (−2): two object balls must reach a rail'); }
      st.brk = false;
    }
    const f = basicFoul(shot);
    if (f) {
      spotAll(board, shot.pots, P);
      me.fouls++; st.foul = f;
      if (me.fouls >= 3) { me.score -= 16; me.fouls = 0; racks.straight(board, ctx); resetCue(board, P); st.brk = true; st.inHand = 'kitchen'; return note(st, `${me.name}: third consecutive foul (−16). Rerack; ${me.name} breaks.`); }
      return foul(st, f, shot.scratch ? 'kitchen' : 'none', { points: 1 });
    }
    me.fouls = 0;
    if (calledMade(shot)) {
      me.score += shot.pots.length;
      if (me.score >= st.goal) return win(st, st.turn, `${me.name} reaches ${st.goal}`);
      const racked = rerack14(st, board, ctx), inHand = st.inHand;   // keep() clears inHand, so read it first
      keep(st, `+${shot.pots.length}${racked ? '. Rerack.' : ''}`);
      if (inHand === 'kitchen-rerack') { st.inHand = inHand; note(st, `${st.msg} Ball in hand behind the head string.`); }
      return;
    }
    spotAll(board, shot.pots, P);
    return pass(st, shot.pots.length ? 'Called ball missed; pocketed balls are spotted.' : 'Miss.');
  },
};
