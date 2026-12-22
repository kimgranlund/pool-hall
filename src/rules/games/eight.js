// 8-ball (WPA): groups, call the pocket, 8 last.

import { objOn, racks, spot } from '../layout.js';
import { basicFoul, calledMade, foul, keep, offerRebreak, other, pass, shooter, win } from '../outcome.js';

/** @typedef {import('../../contracts').GameDef} GameDef */
/** @typedef {import('../../contracts').BallState} BallState */
/** @typedef {import('../../contracts').Group} Group */

/** @param {number} id @returns {Group | 'eight'} */
const groupOf = id => id === 8 ? 'eight' : id < 8 ? 'solids' : 'stripes';
/** @param {readonly BallState[]} balls @param {Group} g */
const groupLeft = (balls, g) => objOn(balls).filter(b => groupOf(b.id) === g).length;

/** @type {GameDef} */
export const eight = {
  name: '8-ball', short: '8', showRacks: false, rackOutline: null,
  target: () => 'Pocket your group, then call the 8',
  rack: (board, ctx) => racks.eight(board, ctx),
  call: st => st.brk ? 'none' : 'pocket',
  legalFirst(st, balls) {
    const g = shooter(st).group;
    if (!g) return objOn(balls).filter(b => b.id !== 8).map(b => b.id);
    return groupLeft(balls, g) ? objOn(balls).filter(b => groupOf(b.id) === g).map(b => b.id) : [8];
  },
  points: p => p.racks,
  scoreLine: p => p.group ? p.group[0].toUpperCase() + p.group.slice(1) : 'Open table',
  hint: (st, legal) => shooter(st).group && legal[0] === 8 ? 'On the 8.' : '',
  resolve(st, board, shot, ctx) {
    const me = shooter(st), potted8 = shot.pots.some(p => p.id === 8);
    if (shot.brk) {
      const legalBreak = shot.pots.length > 0 || shot.railBalls.length >= 4;
      if (potted8) spot(board, 8, ctx.params);
      if (shot.scratch) return foul(st, 'break-scratch', 'kitchen');
      // WPA 8-ball: an object ball jumped off the table on the break is a foul; it is spotted, ball in hand behind the head string
      if (shot.jumped.length) { st.brk = false; return foul(st, 'jumped', 'kitchen'); }
      if (!legalBreak) return offerRebreak(st, 'Illegal break. Fewer than four balls reached a rail');
      st.brk = false;
      if (shot.pots.some(p => p.id !== 8)) return keep(st, potted8 ? '8 on the break is spotted. Table is open; keep shooting.' : 'Table is open; keep shooting.');
      return pass(st, potted8 ? '8 on the break is spotted.' : 'No ball on the break.');
    }
    const legal = shot.legalBefore;   // legal targets as they were before the shot
    let f = basicFoul(shot), detail = '';
    if (!f && (shot.first == null || !legal.includes(shot.first))) { f = 'wrong-first'; detail = `hit the ${shot.first}`; }
    if (potted8) {
      const onGroupBefore = !!me.group && legal.includes(8);
      st.foul = f;
      const ok = !f && onGroupBefore && shot.calledBall === 8 && calledMade(shot);
      return win(st, ok ? st.turn : other(st.turn), ok ? `${me.name} pockets the 8 and wins` : `${me.name} loses: the 8 went down ${f ? 'on a foul' : !onGroupBefore ? 'early' : 'in an uncalled pocket'}`);
    }
    if (f) return foul(st, f, 'anywhere', { detail });
    if (calledMade(shot) && shot.calledBall !== 8 && shot.calledBall != null) {
      const g = groupOf(shot.calledBall);
      if (!me.group && g !== 'eight') {
        me.group = g; st.players[other(st.turn)].group = g === 'solids' ? 'stripes' : 'solids';
        return keep(st, `${me.name} takes ${me.group}.`);
      }
      if (g === me.group) return keep(st, 'Good shot.');
    }
    return pass(st, shot.pots.length ? 'Called ball missed; others stay down.' : 'Miss.');
  },
};
