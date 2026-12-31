// Playing a suggested shot on the photographed table. The match keeps its own controller, which nothing here calls while
// the photo's table is out: its balls, history, points and saved copy stay as they are, even with balls still rolling. The
// page talks to one controller, `controller`, whose commands go to whichever table is out. In guided practice (practice.js)
// it refuses those for a part of the shot that is still set for the player, so no key, drag or button gets round the guide.

import { cloneBall } from '../physics/index.js';
import { createController } from './controller.js';
import { DEFAULT_LOADOUTS } from './cues.js';
import { pullFor } from './ai/driver.js';
import { createPractice } from './practice.js';

/** @typedef {import('./controller.js').Controller} Controller */
/** @typedef {import('./ai/evaluate.js').AiState} AiState */
/** @typedef {import('../contracts').PlayPlan} PlayPlan */
/** set: the shot is on the table as suggested, ready to strike; false once it is struck or changed. @typedef {{ strategy: PlayPlan['strategy'], set: boolean }} PhotoShot */

/** Both seats hold the cue the plans were worked out with: seat 2's own, whose build is `DEFAULT_PARAMS`' cue. */
const CUES = /** @type {const} */ ([DEFAULT_LOADOUTS[1], DEFAULT_LOADOUTS[1]]);
/** Settings a player keeps, so they always go to the match. */
const KEPT = ['setCloth', 'setPockets', 'setCueSlot', 'setLoadouts'];
/** In practice, which part of the shot a command changes: refused while that part is set, and all of them once the shot is judged. @type {Partial<Record<keyof Controller, 'tip' | 'aim' | 'stroke'>>} */
const PART = {
  setTip: 'tip', setTipAxis: 'tip', nudgeTip: 'tip', beginAdjust: 'tip', setAim: 'aim', aimAt: 'aim', nudgeAim: 'aim',
  beginPull: 'stroke', setPull: 'stroke', setPower: 'stroke', fire: 'stroke', shoot: 'stroke',
};
/** Commands practice always refuses, with their answer: the plan sets the cue's angle, the cue ball's place and the call, and a try is set up again, not undone.
 * @type {Partial<Record<keyof Controller, false | 'busy'>>} */
const SET = { setElevation: false, grabs: false, beginPlace: false, dragCue: false, nudgeCue: 'busy', callBallAt: false, cycleCall: 'busy', callPocket: false, togglePush: false, undo: false, redo: false, choose: false };

/** @param {Controller} match @param {{ makeSim?: () => import('../contracts').SimPort }} [opts] makeSim: the photo table's own port, made on the first shot, so a match shot half played keeps its place */
export function createPhotoTable(match, { makeSim } = {}) {
  /** @type {{ s: AiState, plan: PlayPlan } | null} */ let shot = null;
  /** The shot's practice, kept when the player looks at the plan and comes back, and whether it guides now. @type {{ plan: PlayPlan, practice: import('./practice.js').Practice } | null} */ let course = null;
  let guiding = false;
  const practice = () => guiding && photo && course ? course.practice : null;
  /** @type {Controller | null} */ let photo = null;
  /** The suggested stroke as set, and the match state it was set on. */ let laid = '', on = /** @type {object | null} */ (null);
  let scale = 1, sim = /** @type {import('../contracts').SimPort | undefined} */ (undefined);
  /** @param {Controller} c */
  const stroke = c => { const { phi, theta, a, b, pull } = c.model().stroke; return JSON.stringify([phi, theta, a, b, pull, c.cuePos()]); };

  function reset() {
    if (!shot) return;
    sim ??= makeSim?.();
    const { s, plan } = shot, t = plan.stroke;
    if (guiding && course?.plan !== plan) course = { plan, practice: createPractice(s, plan) };
    const guide = guiding && course ? course.practice : null;
    const c = createController({ game: s.match.game, sim, loadouts: CUES, onSettled: at => guide?.judge(at, c.model().balls) });
    const balls = s.balls.map(b => b.id === 0 && t.place ? { ...cloneBall(b), x: t.place[0], y: t.place[1], on: true, pocket: null } : cloneBall(b));
    c.restore({ balls, match: { ...s.match, ...(guide ? { inHand: 'none', msg: '' } : { msg: 'The suggested shot is set up. Shoot, or change it first.' }) }, pockets: 'regulation', cloth: s.params.cloth, size: s.params.size });
    c.setTimeScale(scale);
    const lay = guide?.lay() ?? t;
    c.setAim(lay.phi); c.setElevation(lay.theta*180/Math.PI); c.setTip(lay.a, lay.b); if (!guide) c.setPull(pullFor(t.V, false));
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
    model() { const p = practice(), m = (photo ?? match).model(); return p ? { ...m, practice: p.model() } : m; },
  };
  /** @param {keyof Controller} k */
  const refused = k => {
    const p = practice(), part = PART[k]; if (!p) return undefined;
    if (part) return p.model().result || part !== 'stroke' && !p.free()[part] ? false : undefined;
    return SET[k];
  };
  const controller = /** @type {Controller} */ (Object.fromEntries(/** @type {(keyof Controller)[]} */ (Object.keys(match)).map(k =>
    [k, own[k] ?? ((/** @type {unknown[]} */ ...a) => refused(k) ?? /** @type {(...a: unknown[]) => unknown} */ ((KEPT.includes(k) ? match : photo ?? match)[k])(...a))])));

  return {
    controller,
    /** Put a plan's first shot on the photo's table, ready to strike, or to practise from the step it was left at. @param {AiState} s @param {PlayPlan} plan @param {boolean} [guided] */
    play(s, plan, guided = false) { shot = { s, plan }; guiding = guided; reset(); },
    /** Guide the player, or hand the shot over as set: the guide lives on the full-bleed phone's ring, and a phone can be turned. Moving balls come to rest first. @param {boolean} on */
    guide(on) { if (photo && on !== guiding && photo.model().mode !== 'run') { guiding = on; reset(); } },
    /** On to the next step, once a shot was good. */
    next() { if (practice()?.next()) reset(); },
    /** The layout and the suggested shot again, also with the balls still moving. */
    reset,
    /** Back to the match. */
    leave,
    /** @returns {PhotoShot | null} null while the match is out */
    state: () => photo && shot && { strategy: shot.plan.strategy, set: photo.model().mode === 'aim' && photo.model().match === on && stroke(photo) === laid },
  };
}
/** @typedef {ReturnType<typeof createPhotoTable>} PhotoTable */
