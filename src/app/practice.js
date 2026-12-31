// Guided practice of one suggested shot (docs/mobile-full-bleed.md section 11, Trying): one thing at a time, speed, then english,
// then aim. What is not yet the player's is set as the plan has it. It says what the marks on the ring and the table are, whether a
// shot was good and how far each part of it was from the plan. It strikes nothing: phototable.js does.

import { centreBallSpeed } from '../physics/index.js';
import { pullFor } from './ai/driver.js';
import { playOut } from './ai/evaluate.js';
import { PULL_MAX } from './controller.js';
import { placed, strokeSeen } from './playwatch.js';

/** @typedef {import('./ai/evaluate.js').AiState} AiState */
/** @typedef {import('../contracts').PlayPlan} PlayPlan */
/** @typedef {import('../contracts').BallState} BallState */
/** What the player finds in a step, on top of the steps before it. @typedef {'speed' | 'english' | 'aim'} Step */
/** A ring on the cloth, m. @typedef {{ x: number, y: number, r: number }} Ring */
/**
 * How a shot went. potted: the plan's ball is down; pocket: in the plan's pocket; scratch: so is the cue ball; foul: any other foul.
 * far: how far the cue ball, or a safety's object ball when that one is worse, stopped from its ring, m; farBall: which of them.
 * launch: cue ball speed over the plan's, m/s; tip: how far the tip was from the plan's, in ball radii; aim: over the plan's, radians, left positive.
 * off: the parts further out than is worth saying, or the furthest one when the shot failed all the same.
 * @typedef {{ passed: boolean, potted: boolean, pocket: boolean, scratch: boolean, foul: boolean, far: number | null, farBall: number,
 *   launch: number, tip: number, aim: number, off: Step[] }} Result
 */
/**
 * What the page draws. next: the step a good shot leads to, null after the last. free: what the player may change. want: the plan's
 * stroke, `fraction` of full power. shot: the plan's paths. end, left: where the cue ball and a safety's object ball are to stop; null when it does not matter.
 * @typedef {{ step: Step, index: number, of: number, next: Step | null, free: { tip: boolean, aim: boolean }, ball: number | null, pot: boolean,
 *   want: { fraction: number, launch: number, a: number, b: number }, shot: import('./playwatch.js').StrokeSeen & { next: null }, end: Ring | null, left: Ring | null, result: Result | null }} PracticeModel
 */

/** How near its place a ball must stop, m: about four ball widths, as in the mock Kim chose. */
export const NEAR = 0.23;
/** Differences worth saying: cue ball speed, m/s (0.35 mph); tip, ball radii; aim, radians (0.15°). */
export const WORTH = Object.freeze({ speed: 0.35/2.237, english: 0.12, aim: 0.15*Math.PI/180 });
/** The aim is given turned this far off when a straight aim at the ball would be the plan's own, or there is no ball to aim at. */
const TURNED = 3*Math.PI/180;
const turn = (/** @type {number} */ d) => Math.atan2(Math.sin(d), Math.cos(d));

/** @param {AiState} s the table the plan was worked out on @param {PlayPlan} plan */
export function createPractice(s, { stroke: t }) {
  const { params } = s, start = placed(s.balls, t.place), shot = { ...strokeSeen(s, start, t), place: null, next: null };
  const ball = t.ball ?? shot.first, pot = t.pocket != null, out = playOut(s, start, t, { ball: t.ball, pocket: t.pocket });
  const ring = (/** @type {number | null} */ id) => { const b = out.balls.find(b => b.id === id && b.on); return b ? { x: b.x, y: b.y, r: NEAR } : null; };
  // once the rack is won it does not matter where the cue ball goes
  const end = out.st.winner == null ? ring(0) : null, left = pot ? null : ring(ball);
  /** A centre hit leaves no english to find. @type {readonly Step[]} */
  const steps = Math.hypot(t.a, t.b) < WORTH.english ? ['speed', 'aim'] : ['speed', 'english', 'aim'];
  const want = { fraction: pullFor(t.V, false)/PULL_MAX, launch: shot.launch, a: t.a, b: t.b };
  const cue = start.find(b => b.id === 0), first = start.find(b => b.id === shot.first);
  const straight = cue && first ? Math.atan2(first.y - cue.y, first.x - cue.x) : t.phi;

  let index = 0;
  /** The player's own aim and tip, kept from one try to the next. */ let mine = { phi: 0, a: 0, b: 0 };
  /** @type {Result | null} */ let result = null;
  const free = () => ({ tip: steps[index] !== 'speed', aim: steps[index] === 'aim' });
  const begin = () => { mine = { phi: Math.abs(turn(straight - t.phi)) < TURNED/3 ? t.phi + TURNED : straight, a: 0, b: 0 }; result = null; };
  begin();

  return {
    /** The stroke to set up for a try: the plan's, with the player's own where it is theirs, and no power. */
    lay() { result = null; const f = free(); return { phi: f.aim ? mine.phi : t.phi, theta: t.theta, a: f.tip ? mine.a : t.a, b: f.tip ? mine.b : t.b }; },
    free,
    /** On to the next step, once a shot was good. */
    next() { if (!result?.passed || index === steps.length - 1) return false; index++; begin(); return true; },
    /** A shot has come to rest. @param {import('./gamelog.js').Settled} at @param {readonly BallState[]} balls as the shot left them */
    judge({ record, stroke, after }, balls) {
      mine = { phi: stroke.phi, a: stroke.a, b: stroke.b };
      const down = record.pots.find(p => p.id === ball), potted = !!down, pocket = down?.pocket === t.pocket, { scratch } = record, foul = !!after.foul && !scratch;
      const gap = (/** @type {number | null} */ id, /** @type {Ring | null} */ to) => { const b = balls.find(o => o.id === id && o.on); return !to ? 0 : b ? Math.hypot(b.x - to.x, b.y - to.y) : Infinity; };
      const cueGap = gap(0, end), leftGap = gap(ball, left), far = Math.max(cueGap, leftGap);
      const launch = centreBallSpeed(params, stroke.V) - want.launch, tip = Math.hypot(stroke.a - t.a, stroke.b - t.b), aim = turn(stroke.phi - t.phi);
      const passed = (pot ? potted && pocket : !potted) && !scratch && !foul && far <= NEAR;
      const by = /** @type {[Step, number][]} */ ([['speed', Math.abs(launch)/WORTH.speed], ['english', tip/WORTH.english], ['aim', Math.abs(aim)/WORTH.aim]]);
      const off = by.filter(([, n]) => n >= 1), most = by.reduce((a, b) => b[1] > a[1] ? b : a);
      result = { passed, potted, pocket, scratch, foul, far: scratch || !end && !left || far === Infinity ? null : far, farBall: leftGap > cueGap ? ball ?? 0 : 0, launch, tip, aim, off: (off.length || passed ? off : [most]).map(([k]) => k) };
    },
    /** @returns {PracticeModel} */
    model: () => ({ step: steps[index], index, of: steps.length, next: steps[index + 1] ?? null, free: free(), ball, pot, want, shot, end, left, result }),
  };
}
/** @typedef {ReturnType<typeof createPractice>} Practice */
