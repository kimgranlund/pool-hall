// Pure input rules, shared by the table, the keyboard and the shot controls, and tested without a DOM:
// which tool the held modifiers select, the one-tenth fine factor, step sizes and angle wrapping.

/** @typedef {import('../contracts').ToolState} ToolState */
/** Held keys: Shift, the stroke key (Cmd on a Mac, Ctrl elsewhere), and the two held letters, C (call) and V (cue angle).
 *  Option/Alt is not used: in Claude's artifact viewer it opens commenting. @typedef {{ shift: boolean, stroke: boolean, call: boolean, angle: boolean }} Mods */

/** Shift scales every pointer drag and key step to this fraction. */
export const FINE = 0.1;
/** Key steps at normal rate; Shift multiplies each by FINE. */
export const STEP = Object.freeze({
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
/** Travel before an aim drag arms, by pointer type. @param {string} pointerType */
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
/** Metres from the cue ball centre beyond which arming an aim drag points the cue straight at the pointer (2R, just
 *  clear of the ball itself). Closer than that the pointer is on the ball and its angle means nothing yet. */
export const AIM_SNAP = 0.06;
/** Whether arming an aim drag points the cue straight at the pointer: a plain drag whose pointer is off the cue ball.
 *  @param {[number, number]} cue @param {[number, number]} p @param {boolean} fine */
export const snapsOnArm = (cue, p, fine) => !fine && Math.hypot(p[0] - cue[0], p[1] - cue[1]) >= AIM_SNAP;
/**
 * One pointer move of a plain aim drag. The cue chases the pointer's angle plus `off` (the fine offset Shift moves
 * leave behind, so letting go of Shift keeps the refinement), turning by at most `travelPx` screen pixels times
 * AIM_CAP. Far from the cue ball the cap never bites and the cue points at the pointer (plus `off`); close to it,
 * where a pixel is many degrees, the aim turns smoothly and catches up as the pointer moves away.
 * @param {[number, number]} cue @param {number} phi aim now @param {number} off radians @param {[number, number]} to
 * @param {number} travelPx screen pixels moved since the last move
 * @returns {number} the new aim
 */
export function aimFollow(cue, phi, off, to, travelPx) {
  if (Math.hypot(to[0] - cue[0], to[1] - cue[1]) < 1e-9) return phi;
  const target = Math.atan2(to[1] - cue[1], to[0] - cue[0]) + off, cap = travelPx*AIM_CAP;
  return wrap(phi + Math.max(-cap, Math.min(cap, wrap(target - phi))));
}
/**
 * One pointer move of a Shift (fine) aim drag: a tenth of the pointer's turn around the cue ball, capped at a tenth
 * of the plain cap so it is never coarser than a plain drag. @param {[number, number]} cue @param {[number, number]} from
 * @param {[number, number]} to @param {number} travelPx @returns {number} radians to turn
 */
export function aimFine(cue, from, to, travelPx) {
  const d = aimTurn(cue, from, to, true), cap = travelPx*AIM_CAP*FINE;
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

/** Pull length per metre of pointer travel along the cue: 2, so full power takes half the drag it took at 1 (Kim, 2026-12-15). */
export const PULL_GAIN = 2;

/** Replay rates, slowest first; [ and ] step through them. */
export const REPLAY_RATES = Object.freeze([0.25, 0.5, 1]);
/** Seconds a Left/Right press scrubs a replay. */
export const REPLAY_SCRUB = 0.25;
/** Metres a ball-in-hand key moves the cue ball (a tenth with Shift). */
export const CUE_STEP = 0.01;
