// Pure input rules, shared by the table, the keyboard and the shot controls, and tested without a DOM:
// which tool the held modifiers select, the one-tenth fine factor, step sizes and angle wrapping.

/** @typedef {import('../contracts').ToolState} ToolState */
/** Held keys: Shift, the stroke key (Cmd on a Mac, Ctrl elsewhere), and the two held letters, C (call) and V (cue angle).
 *  Option/Alt is not used: in Claude's artifact viewer it opens commenting. @typedef {{ shift: boolean, stroke: boolean, call: boolean, angle: boolean }} Mods */

/** Shift scales every pointer drag and key step to this fraction. */
export const FINE = 0.1;
/** Key steps at normal rate; Shift multiplies each by FINE. */
export const STEP = Object.freeze({
  powerButton: 0.1,        // coarse steps on the power buttons
  aim: 0.2*Math.PI/180,   // radians per arrow press (0.02° with Shift)
  tip: 0.05,              // fraction of R per W/A/S/D press
  elevation: 1,           // degrees per Q/E press
  power: 0.02,            // fraction of full power per R/F or Up/Down press
});
/** Pointer pixels per unit: a drag of SPIN_PX moves the tip one R; ELEV_PX px is one degree. */
export const SPIN_PX = 80, ELEV_PX = 4;
/** Scroll pixels per degree when a trackpad two-finger scroll (or a mouse wheel) sets the cue angle; a wheel notch is about 100 px. */
export const WHEEL_PX = 10;
/** Pointer travel, px, before a press on the table becomes an aim drag: a click alone never moves the aim. */
export const DRAG_PX = 4;
/** A tap on the table (it shows or hides the controls in the full-bleed layout, docs/mobile-full-bleed.md): it moves less
 *  than TAP_PX px and lasts less than TAP_MS ms. A finger aims only past TAP_PX too, so a wobbling tap never moves the cue;
 *  a mouse keeps DRAG_PX. Android's touch slop is 8 dp; 10 px leaves a little more (to tune on a device, issue #52). */
export const TAP_PX = 10, TAP_MS = 300;
/** Travel before aiming, placing or loading a stroke, by pointer type. @param {string} pointerType */
export const armPx = pointerType => pointerType === 'mouse' ? DRAG_PX : TAP_PX;
/**
 * Whether a press was a tap: short, nearly still, the only pointer on the page for its whole life, and it did nothing
 * else (no aim drag armed, no stroke, spin, angle or placement, no call).
 * @param {{ travel: number, ms: number, alone: boolean, acted: boolean }} p
 */
export const isTap = p => p.travel < TAP_PX && p.ms < TAP_MS && p.alone && !p.acted;
/** How long the cloth stays shown after a swipe on the spin control ends, ms. */
export const SWIPE_LINGER = 900;

/** No modifiers: aim (Shift: fine). Cmd/Ctrl+Shift: spin. Cmd/Ctrl: power (Shift pressed during the drag makes it fine).
 *  V held: cue angle (Shift: fine). C held: call a ball. @param {Mods} m @returns {ToolState} */
export function toolOf(m) {
  if (m.call) return { tool: 'call', fine: false };
  if (m.angle) return { tool: 'angle', fine: m.shift };
  if (m.stroke) return m.shift ? { tool: 'spin', fine: false } : { tool: 'power', fine: false };
  return { tool: 'aim', fine: m.shift };
}

/** A Mac takes Cmd for the stroke; elsewhere Ctrl (the Windows key belongs to the system, and Ctrl-click on a Mac opens a context menu). @param {{ platform?: string, userAgent?: string }} nav */
export const isMac = nav => /Mac|iPhone|iPad/.test(nav.platform || nav.userAgent || '');

/** Modifier state from any keyboard or pointer event, with the held letters.
 *  @param {{ shiftKey: boolean, metaKey: boolean, ctrlKey: boolean }} e @param {boolean} mac @param {{ call: boolean, angle: boolean }} held */
export const modsOf = (e, mac, held) => ({ shift: e.shiftKey, stroke: mac ? e.metaKey : e.ctrlKey, call: held.call, angle: held.angle });

/** Signed smallest difference between two angles. @param {number} d */
export const wrap = d => Math.atan2(Math.sin(d), Math.cos(d));

/**
 * One pointer move of an aim drag: the aim turns by the pointer's turn around the cue ball, or a
 * tenth of it with Shift.
 * @param {[number, number]} cue @param {[number, number]} from @param {[number, number]} to @param {boolean} fine
 */
export function aimTurn(cue, from, to, fine) {
  const a0 = Math.atan2(from[1] - cue[1], from[0] - cue[0]), a1 = Math.atan2(to[1] - cue[1], to[0] - cue[0]);
  return wrap(a1 - a0)*(fine ? FINE : 1);
}

/** Most an aim drag turns the cue per screen pixel of pointer travel, radians (1°). Far from the cue ball a pixel is
 *  less than this, so the cap never bites; within about 57 px of it a pixel would be more, and the cap holds. */
export const AIM_CAP = Math.PI/180;
/**
 * One pointer move of an aim drag. The aim turns by as much as the pointer turned around the cue ball (a tenth with
 * Shift), capped at AIM_CAP per screen pixel (a tenth of that with Shift), so a drag close to the ball never spins it.
 * The cue never points at the pointer: a drag turns the aim from wherever it is (Kim, 16 Dec 2026).
 * @param {[number, number]} cue @param {[number, number]} from @param {[number, number]} to
 * @param {number} travelPx screen pixels moved since the last move @param {boolean} fine
 * @returns {number} radians to turn
 */
export function aimRotate(cue, from, to, travelPx, fine) {
  const d = aimTurn(cue, from, to, fine), cap = travelPx*AIM_CAP*(fine ? FINE : 1);
  return Math.max(-cap, Math.min(cap, d));
}

/**
 * Screen arrow steps to a world move of the cue ball. Flat table: screen right is world +x and screen up world +y.
 * Turned (portrait) table: screen up is world +x and screen right world -y.
 * @param {number} sx screen right +1 @param {number} sy screen up +1 @param {boolean} turned
 * @returns {[number, number]} world direction
 */
export const screenToWorldStep = (sx, sy, turned) => turned ? [sy, -sx] : [sx, sy];

/**
 * One pointer move of a power drag: pulling back along the cue (away from the aim) loads power.
 * Returns the change in pull length, metres. @param {[number, number]} aimDir unit vector
 * @param {[number, number]} from @param {[number, number]} to @param {boolean} fine
 */
export function pullDelta(aimDir, from, to, fine) {
  return -((to[0] - from[0])*aimDir[0] + (to[1] - from[1])*aimDir[1])*PULL_GAIN*(fine ? FINE : 1);
}

/**
 * Pull length for a stroke drag (Cmd or Ctrl): the pointer's distance from where it was pressed, in any direction, times
 * PULL_GAIN, so a player drags whichever way suits the hand (Kim, 16 Dec 2026). Back to the press point is no power.
 * @param {[number, number]} origin @param {[number, number]} to @returns {number} metres
 */
export const radialPull = (origin, to) => Math.hypot(to[0] - origin[0], to[1] - origin[1])*PULL_GAIN;

/** Screen points either side of the drawn cue that still count as pressing on it (touch only; docs/mobile-full-bleed.md
 *  section 10, a starting value). */
export const CUE_GRAB_PX = 14;
/**
 * Whether a touch at `p` presses on the cue stick: behind the cue ball along the aim, past the ball itself (6 cm, about
 * two radii of a 57.15 mm ball, so a press on the ball still places it) and short of the cue's butt (1.5 m), within `tol`
 * metres of the line. @param {[number, number]} cue @param {[number, number]} dir unit aim @param {[number, number]} p
 * @param {number} tol metres
 */
export function onCueStick(cue, dir, p, tol) {
  const vx = p[0] - cue[0], vy = p[1] - cue[1], behind = -(vx*dir[0] + vy*dir[1]), off = Math.abs(vx*dir[1] - vy*dir[0]);
  return behind > 0.06 && behind < 1.5 && off <= tol;
}

/** Pull length per metre of pointer travel along the cue: 2, so full power takes half the drag it took at 1 (Kim, 2026-12-15). */
export const PULL_GAIN = 2;

/** Finger travel for full power on the Pull to shoot button, points: Kim's 120 for the phone stroke (docs/mobile-full-bleed.md,
 *  section 10). */
export const PAD_FULL_PX = 120;
/**
 * The load a drag from the Pull to shoot button gives, 0..1, from its distance to the press in any direction. The first
 * TAP_PX load nothing, so a wobble never strokes and coming back to the button calls the stroke off.
 * @param {number} distPx @returns {number}
 */
export const padPull = distPx => Math.max(0, Math.min(1, (distPx - TAP_PX)/(PAD_FULL_PX - TAP_PX)));

/** Replay rates, slowest first; [ and ] step through them. */
export const REPLAY_RATES = Object.freeze([0.25, 0.5, 1]);
/** Seconds a Left/Right press scrubs a replay. */
export const REPLAY_SCRUB = 0.25;
/** Metres a ball-in-hand key moves the cue ball (a tenth with Shift). */
export const CUE_STEP = 0.01;

/** The named spins on the spin face (docs/mobile-full-bleed.md section 10): the tip offset each sets, in steps of R from the
 *  centre. A second tap on the same name goes one step stronger, and a tap past the last step comes back to the first.
 *  Starting values, unconfirmed: a quarter of R, then 0.45 R, just inside the 0.5 R miscue limit of a leather tip. */
export const QUICK_STEPS = Object.freeze([0.25, 0.45]);
/** @typedef {'stop' | 'follow' | 'draw' | 'left' | 'right'} QuickSpin */
/** @type {Readonly<Record<QuickSpin, [number, number]>>} the direction of each name, as (a, b): a to the right, b up (follow) */
const QUICK_DIR = Object.freeze({ stop: [0, 0], follow: [0, 1], draw: [0, -1], left: [-1, 0], right: [1, 0] });
/**
 * The tip a named spin sets, given the tip now: the first step, or the next one when the tip already sits on a step of
 * this name. Stop is the centre, always. @param {QuickSpin} name @param {number} a @param {number} b @returns {[number, number]}
 */
export function quickTip(name, a, b) {
  const [da, db] = QUICK_DIR[name];
  if (!da && !db) return [0, 0];
  const at = QUICK_STEPS.findIndex(s => Math.abs(a - da*s) < 1e-6 && Math.abs(b - db*s) < 1e-6);
  const s = QUICK_STEPS[(at + 1) % QUICK_STEPS.length];
  return [da*s, db*s];
}
/** Extra reach, in points, around the cue ball that a tap counts as on it (a finger is wider than the ball on a phone). */
export const BALL_TAP_PX = 12;

/** The lever (docs/mobile-full-bleed.md section 10, fine aim): on a phone a drag turns the aim at a rate set by how far the
 *  finger is from the cue ball, like a longer lever: LEVER_MAX a point near the ball, down to LEVER_MIN far away (radians a
 *  point along the drag's turn around the ball). LEVER_K is the distance, in points, times the rate in degrees. Starting
 *  values from the round 1 mock, unconfirmed: 0.2° a point within 30 points of the ball, 0.02° from 300 points out. */
export const LEVER_MAX = 0.2*Math.PI/180, LEVER_MIN = 0.02*Math.PI/180, LEVER_K = 6*Math.PI/180;
/** @param {number} distPx the finger's distance from the cue ball, points @returns {number} radians a point */
export const leverRate = distPx => Math.max(LEVER_MIN, Math.min(LEVER_MAX, LEVER_K/Math.max(distPx, 1)));
/** A quick swipe turns the aim a long way (Kim, 27 Dec 2026: slow when the angle changes a lot). Up to SWIPE_SLOW points a
 *  second the lever is untouched; from there the rate climbs to SWIPE_RATE a point at SWIPE_FAST, the same at every distance,
 *  so a 180 point swipe is a quarter turn. Slowing down brings the lever back. Starting values, to judge on a phone. */
export const SWIPE_SLOW = 150, SWIPE_FAST = 900, SWIPE_RATE = 0.5*Math.PI/180;
/** The finger's speed settles over this long, ms, so one uneven move does not jerk the aim. */
export const SWIPE_SETTLE_MS = 30;
/** The finger's smoothed speed after a move. @param {number} speed before, points a second @param {number} travelPx @param {number} ms since the last move @returns {number} */
export const swipeSpeed = (speed, travelPx, ms) => ms > 0 ? speed + (travelPx*1000/ms - speed)*(1 - Math.exp(-ms/SWIPE_SETTLE_MS)) : speed;
/**
 * The lever's turn for one move: the pointer's turn around the cue ball (aimTurn), as points along its arc, at the lever's
 * rate for that distance, or faster for a swipe.
 * @param {number} turn radians, from aimTurn @param {number} distPx @param {number} [speed] points a second @returns {number} radians
 */
export const leverTurn = (turn, distPx, speed = 0) => {
  const s = Math.max(0, Math.min(1, (speed - SWIPE_SLOW)/(SWIPE_FAST - SWIPE_SLOW))), rate = leverRate(distPx);
  return turn*distPx*(rate + (SWIPE_RATE - rate)*s*s*(3 - 2*s));
};
/** Two fingers dragged together: the finest aim, one rate at every distance (radians a point along the turn around the cue
 *  ball), half the lever's finest. A 100 point drag turns the aim 1°. A starting value, to judge on a phone. */
export const PAIR_RATE = 0.01*Math.PI/180;
/** The turn for one move of the point midway between two fingers. @param {number} turn radians, from aimTurn @param {number} distPx its distance from the cue ball @returns {number} radians */
export const pairTurn = (turn, distPx) => turn*distPx*PAIR_RATE;

/** The ring round a tap: its radius, and the row of power steps its speed sign brings (styles/game.css draws both), points. */
export const RING_R = 118, RING_STEPS = 64;
/**
 * Where the controls open for a tap: a ring centred on the tap, moved only as far as it must to stay on screen, with the
 * power steps under it, or over it where that keeps the ring nearer the tap. Pure, so it is tested without a page.
 * @param {{ x: number, y: number }} tap @param {{ w: number, top: number, bottom: number }} room  the screen's width, and the free height
 * @returns {{ x: number, y: number, steps: 'below' | 'above' }} the ring's centre
 */
export function ringPlace(tap, room) {
  const clamp = (/** @type {number} */ v, /** @type {number} */ lo, /** @type {number} */ hi) => Math.max(lo, Math.min(Math.max(lo, hi), v));
  const x = clamp(tap.x, RING_R + 4, room.w - RING_R - 4);
  const below = clamp(tap.y, room.top + RING_R, room.bottom - RING_R - RING_STEPS), above = clamp(tap.y, room.top + RING_R + RING_STEPS, room.bottom - RING_R);
  return Math.abs(above - tap.y) < Math.abs(below - tap.y) ? { x, y: above, steps: 'above' } : { x, y: below, steps: 'below' };
}

/** The nudge buttons' step, and how a held button repeats: after NUDGE_HOLD ms, every NUDGE_EVERY ms, four steps a time
 *  after NUDGE_FAST repeats (the round 1 mock's values, unconfirmed). */
export const NUDGE = 0.05*Math.PI/180, NUDGE_HOLD = 400, NUDGE_EVERY = 90, NUDGE_FAST = 8;

/** Extra reach, in points, around a pocket's mouth that a tap counts as on the pocket (the mocks' 16 points). */
export const POCKET_TAP_PX = 16;
/** The aim, as an angle, that hits a ball full: cue ball centre to ball centre. @param {[number, number]} cue @param {[number, number]} ball */
export const fullAim = (cue, ball) => Math.atan2(ball[1] - cue[1], ball[0] - cue[0]);
/**
 * The aim that cuts a ball into a pocket: at the ghost ball, two radii back from the ball along the line from the pocket's
 * mouth through the ball. Geometry only: no throw or squirt. @param {[number, number]} cue @param {[number, number]} ball
 * @param {[number, number]} mouth @param {number} R @returns {number}
 */
export function cutAim(cue, ball, mouth, R) {
  const dx = mouth[0] - ball[0], dy = mouth[1] - ball[1], n = Math.hypot(dx, dy) || 1;
  return fullAim(cue, [ball[0] - 2*R*dx/n, ball[1] - 2*R*dy/n]);
}
