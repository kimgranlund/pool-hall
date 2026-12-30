// Playing a suggested shot on the photographed table. The match keeps its own controller, which nothing here calls while
// the photo's table is out: its balls, history, points and saved copy stay as they are, even with balls still rolling. The
// page talks to one controller, `controller`, whose commands go to whichever table is out.

import { cloneBall } from '../physics/index.js';
import { createController } from './controller.js';
import { DEFAULT_LOADOUTS } from './cues.js';
import { pullFor } from './ai/driver.js';

/** @typedef {import('./controller.js').Controller} Controller */
/** @typedef {import('./ai/evaluate.js').AiState} AiState */
/** @typedef {import('../contracts').PlayPlan} PlayPlan */
/** set: the shot is on the table as suggested, ready to strike; false once it is struck or changed. @typedef {{ strategy: PlayPlan['strategy'], set: boolean }} PhotoShot */

/** Both seats hold the cue the plans were worked out with: seat 2's own, whose build is `DEFAULT_PARAMS`' cue. */
const CUES = /** @type {const} */ ([DEFAULT_LOADOUTS[1], DEFAULT_LOADOUTS[1]]);
/** Settings a player keeps, so they always go to the match. */
const KEPT = ['setCloth', 'setPockets', 'setCueSlot', 'setLoadouts'];

/** @param {Controller} match @param {{ makeSim?: () => import('../contracts').SimPort }} [opts] makeSim: the photo table's own port, made on the first shot, so a match shot half played keeps its place */
export function createPhotoTable(match, { makeSim } = {}) {
  /** @type {{ s: AiState, plan: PlayPlan } | null} */ let shot = null;
  /** @type {Controller | null} */ let photo = null;
  /** The suggested stroke as set, and the match state it was set on. */ let laid = '', on = /** @type {object | null} */ (null);
  let scale = 1, sim = /** @type {import('../contracts').SimPort | undefined} */ (undefined);
  /** @param {Controller} c */
  const stroke = c => { const { phi, theta, a, b, pull } = c.model().stroke; return JSON.stringify([phi, theta, a, b, pull, c.cuePos()]); };

  function reset() {
    if (!shot) return;
    sim ??= makeSim?.();
    const { s, plan: { stroke: t } } = shot, c = createController({ game: s.match.game, sim, loadouts: CUES });
    const balls = s.balls.map(b => b.id === 0 && t.place ? { ...cloneBall(b), x: t.place[0], y: t.place[1], on: true, pocket: null } : cloneBall(b));
    c.restore({ balls, match: { ...s.match, msg: 'The suggested shot is set up. Shoot, or change it first.' }, pockets: 'regulation', cloth: s.params.cloth });
    c.setTimeScale(scale);
    c.setAim(t.phi); c.setElevation(t.theta*180/Math.PI); c.setTip(t.a, t.b); c.setPull(pullFor(t.V, false));
    const { callType } = c.model(), ball = t.ball == null ? undefined : balls.find(b => b.id === t.ball);
    if (callType !== 'none' && t.pocket != null) c.callPocket(t.pocket);
    if (callType === 'ball' && ball) c.callBallAt(ball.x, ball.y);
    photo = c; laid = stroke(c); on = c.model().match;
  }
  const leave = () => { shot = null; photo = null; };

  /** What a command does when it is not simply the table's own. @type {Partial<Controller>} */
  const own = {
    setTimeScale(s) { scale = s; match.setTimeScale(s); photo?.setTimeScale(s); },
    // a game started from anywhere on the page is the match's
    newGame(...a) { leave(); match.newGame(...a); },
    restart() { if (photo) reset(); else match.restart(); },
    nextRack() { if (photo) reset(); else match.nextRack(); },
  };
  const controller = /** @type {Controller} */ (Object.fromEntries(/** @type {(keyof Controller)[]} */ (Object.keys(match)).map(k =>
    [k, own[k] ?? ((/** @type {unknown[]} */ ...a) => /** @type {(...a: unknown[]) => unknown} */ ((KEPT.includes(k) ? match : photo ?? match)[k])(...a))])));

  return {
    controller,
    /** Put a plan's first shot on the photo's table, ready to strike. @param {AiState} s @param {PlayPlan} plan */
    play(s, plan) { shot = { s, plan }; reset(); },
    /** The layout and the suggested shot again, also with the balls still moving. */
    reset,
    /** Back to the match. */
    leave,
    /** @returns {PhotoShot | null} null while the match is out */
    state: () => photo && shot && { strategy: shot.plan.strategy, set: photo.model().mode === 'aim' && photo.model().match === on && stroke(photo) === laid },
  };
}
/** @typedef {ReturnType<typeof createPhotoTable>} PhotoTable */
