// The shot boundary: the call fixed at the stroke, and the record folded from physics events.

import { lowest } from './layout.js';

/** @typedef {import('../contracts').MatchState} MatchState */
/** @typedef {import('../contracts').BallState} BallState */
/** @typedef {import('../contracts').PhysicsEvent} PhysicsEvent */
/** @typedef {import('../contracts').ShotRecord} ShotRecord */
/** @typedef {import('../contracts').Call} Call */
/** @typedef {import('../contracts').CallType} CallType */
/** @typedef {import('../contracts').AimResult} AimResult */
/** @typedef {import('../contracts').GameDef} GameDef */
/** @typedef {import('../contracts').BallHistory} BallHistory */
/** @typedef {Pick<import('../contracts').Pocket, 'i' | 'mx' | 'my' | 'ax' | 'ay' | 'half'>} PocketPos */

/** How far ahead of a ball near a mouth, along the pocket axis, the auto call aims (m): about two ball radii. */
const AHEAD = 0.06;

/**
 * The call the shooter makes at the stroke. Built from the aim at that moment (`aimQuery` on the
 * resting balls), never from what the renderer last drew.
 * @param {GameDef} game @param {MatchState} st @param {readonly BallState[]} balls
 * @param {AimResult} aim  first contact along the aim line now
 * @param {{ ball: number | null, pocket: number | null }} picks  explicit picks (Shift-click, pocket click)
 * @param {boolean} pushArmed @param {readonly PocketPos[]} pockets
 * @returns {Call}
 */
export function buildCall(game, st, balls, aim, picks, pushArmed, pockets) {
  const push = pushArmed && st.pushAvail;
  const ct = callType(game, st, push);
  let pocket = picks.pocket;
  // no pocket picked: call the pocket the object ball is sent toward (smallest angle off the line of centres);
  // with no ball on the aim line (a kick) and no pocket picked the shot goes uncalled, so nothing that drops counts
  // as called; a kick with a picked pocket calls its ball at contact (shotRecord)
  if (ct !== 'none' && pocket == null && aim.objDir) {
    const hb = balls.find(b => b.id === aim.hit);
    if (hb) {
      const od = aim.objDir, a0 = Math.atan2(od[1], od[0]);
      // a ball already hanging in a mouth (at or past the chord, inside the jaws) and sent at all into the pocket is
      // called for that pocket: a cut at a side hanger points nearer a corner than any point in the side hole
      const hang = pockets.find(p => {
        const s = (hb.x - p.mx)*p.ax + (hb.y - p.my)*p.ay, lat = Math.abs((hb.x - p.mx)*p.ay - (hb.y - p.my)*p.ax);
        return s >= -1e-9 && lat < p.half && od[0]*p.ax + od[1]*p.ay > 0;
      });
      if (hang) pocket = hang.i;
      else {
        let bestD = Infinity;
        for (const p of pockets) {
          // aim at the mouth centre, not the drawn hole whose centre sits well behind it; within AHEAD of the chord
          // the target slides along the pocket axis so it stays ahead of the ball
          const s = (hb.x - p.mx)*p.ax + (hb.y - p.my)*p.ay, dep = Math.max(0, s + AHEAD);
          const a = Math.atan2(p.my + p.ay*dep - hb.y, p.mx + p.ax*dep - hb.x), d = Math.abs(Math.atan2(Math.sin(a - a0), Math.cos(a - a0)));
          if (d < bestD) { bestD = d; pocket = p.i; }
        }
      }
    }
  }
  return {
    ball: ct === 'none' ? null : (picks.ball ?? aim.hit),
    pocket: ct === 'none' ? null : pocket,
    push,
    lowestBefore: lowest(balls),
    legalBefore: st.winner == null ? game.legalFirst(st, balls) : [],
  };
}

/** What the shooter must call now. @param {GameDef} game @param {MatchState} st @param {boolean} push @returns {CallType} */
export const callType = (game, st, push) => (st.winner != null || st.choice) ? 'none' : game.call(st, push);

/** Build a ShotRecord from the physics event log. @param {readonly PhysicsEvent[]} ev @param {MatchState} st @param {Call} call @returns {ShotRecord} */
export function shotRecord(ev, st, call) {
  /** @type {number | null} */ let first = null; let tFirst = Infinity;
  for (const e of ev) if (e.type === 'ball' && e.ids.includes(0)) { first = e.ids[0] === 0 ? e.ids[1] : e.ids[0]; tFirst = e.t; break; }
  const pots = ev.flatMap(e => e.type === 'pocket' && e.ids[0] !== 0 ? [{ id: e.ids[0], pocket: e.pocket }] : []);
  const scratch = ev.some(e => (e.type === 'pocket' || e.type === 'off') && e.ids[0] === 0);
  const jumped = ev.flatMap(e => e.type === 'off' && e.ids[0] !== 0 ? [e.ids[0]] : []);
  const railAfter = ev.some(e => (e.type === 'cushion' || e.type === 'jaw') && e.t >= tFirst);
  const railBalls = [...new Set(ev.filter(e => (e.type === 'cushion' || e.type === 'jaw') && e.ids[0] !== 0).map(e => e.ids[0]))];
  /** @type {Record<number, BallHistory>} */ const hist = {};
  /** @param {number} id */ const h = id => (hist[id] ??= { cushions: 0, kissed: false });
  let firstHitSeen = false;
  for (const e of ev) {
    if (e.t < tFirst) continue;
    if (e.type === 'ball') {
      // the first contact, and any more cue-ball contacts with that ball at the same instant (a cue ball landing on top of
      // it bounces it off the slate back into the cue ball within one impact), are one hit, not a kiss
      const isFirst = e.ids.includes(0) && first != null && e.ids.includes(first) && (!firstHitSeen || e.t - tFirst < 1e-9); if (isFirst) { firstHitSeen = true; continue; }
      for (const id of e.ids) if (id !== 0) h(id).kissed = true;
    } else if (e.type === 'cushion') { const id = e.ids[0]; if (id !== 0) h(id).cushions++; }
  }
  // a kick (cue ball to a rail before any ball) with a picked pocket and no picked ball calls the first ball hit
  const cueRailFirst = ev.some(e => (e.type === 'cushion' || e.type === 'jaw') && e.ids[0] === 0 && e.t < tFirst);
  const calledAtContact = call.ball == null && call.pocket != null && first != null && cueRailFirst;
  const calledBall = calledAtContact ? first : call.ball;
  return { brk: st.brk, first, pots, scratch, jumped, railAfter, railBalls, hist, calledBall, calledAtContact, kick: cueRailFirst && first != null, calledPocket: call.pocket, push: call.push, lowestBefore: call.lowestBefore, legalBefore: call.legalBefore };
}
