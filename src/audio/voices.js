// The synthesized voices: one recipe per sound kind, built as modal synthesis (van den Doel and Pai): a contact is a
// short force pulse into a few damped resonances. The pulse's length sets which resonances it can reach: a half-sine
// pulse of length T has almost no energy above about 1.5/T, so a ball click (about 0.25 ms) rings the ball's high modes
// and a cue tip (about 1 ms) mostly does not. Hertz contact makes T fall as speed to the -1/5, so a harder hit is
// brighter as well as louder. Every number here that is not cited is a starting value tuned by ear; PR 5 of the sound
// plan measures a recording to set them (`docs/` and the write-up say which are which).
//
// Imports nothing: the numbers are computed here, the nodes are made by the caller's context.

/** @typedef {import('../contracts').SoundKind} SoundKind */

/**
 * One recipe. `modes`: frequency Hz, decay time constant s, weight. `T`: pulse length at 1 m/s, s (scaled by speed^-1/5).
 * `noise`: a filtered noise burst for the contact's crack or the miscue's scrape: band centre Hz, length s, weight.
 * `ref`: the speed, m/s, that plays at full level; `floor`: the quietest level, dB, any audible contact gets.
 * @typedef {{ modes: [number, number, number][], T: number, noise?: [number, number, number], ref: number, floor: number }} Recipe
 */

/** @type {Record<SoundKind, Recipe>} */
export const RECIPES = {
  // phenolic ball on ball: contact 0.25 to 0.3 ms (Marlow; Sorokin; as Dr. Dave reports them). Modes tuned, not measured.
  ball:    { T: 0.00028, ref: 5, floor: -42, modes: [[2900, 0.010, 1], [4700, 0.007, 0.7], [6900, 0.004, 0.45]], noise: [5000, 0.002, 0.25] },
  // rubber cushion with the rail's wood behind it; contact several ms, so it thumps
  cushion: { T: 0.003, ref: 4, floor: -44, modes: [[160, 0.030, 1], [420, 0.022, 0.6], [1250, 0.012, 0.35]] },
  // the jaw is cushion rubber cut short against wood: shorter and harder than a cushion
  jaw:     { T: 0.0015, ref: 3, floor: -40, modes: [[260, 0.018, 1], [720, 0.012, 0.7], [1600, 0.007, 0.4]] },
  // a ball dropping onto the pocket's liner or into the drop: a soft low thud
  pocket:  { T: 0.004, ref: 3, floor: -30, modes: [[95, 0.060, 1], [170, 0.040, 0.6], [330, 0.025, 0.3]] },
  // a ball on the floor after a 0.75 m fall (3.8 m/s)
  off:     { T: 0.003, ref: 4, floor: -24, modes: [[70, 0.090, 1], [140, 0.060, 0.6], [520, 0.020, 0.3]] },
  // cue tip on the ball: contact about 1 ms (Billiards Digest, Jan 2017); the same ball modes, reached less
  strike:  { T: 0.001, ref: 6, floor: -36, modes: [[2900, 0.010, 1], [4700, 0.007, 0.7], [850, 0.020, 0.8]] },
  // a miscue: the tip skids off with a scrape before a thin click
  miscue:  { T: 0.0006, ref: 6, floor: -30, modes: [[2900, 0.008, 0.6], [850, 0.015, 0.5]], noise: [2200, 0.030, 1] },
  // a ball landing on the slate from the air
  land:    { T: 0.0006, ref: 3, floor: -40, modes: [[120, 0.040, 1], [400, 0.020, 0.6], [1100, 0.010, 0.4]] },
};

/** Pulse length at `speed`, s: Hertz contact, T proportional to v^-1/5. @param {Recipe} r @param {number} speed */
export const pulseLength = (r, speed) => r.T*Math.pow(Math.max(speed, 0.05), -0.2);

/**
 * How much of a half-sine pulse of length T reaches frequency f, relative to f = 0: |cos(pi f T) / (1 - (2 f T)^2)|.
 * @param {number} f @param {number} T
 */
export function pulseGain(f, T) {
  const u = 2*f*T, d = 1 - u*u;
  if (Math.abs(d) < 1e-6) return Math.PI/4;           // the limit at f T = 1/2
  return Math.abs(Math.cos(Math.PI*f*T)/d);
}

/** Level for a contact at `speed`, as a gain 0 to 1: decibels follow the speed, clamped to the recipe's floor. @param {Recipe} r @param {number} speed */
export function levelOf(r, speed) {
  const db = Math.max(r.floor, Math.min(0, 20*Math.log10(Math.max(speed, 1e-6)/r.ref)));
  return Math.pow(10, db/20);
}

/**
 * The partials one contact plays: each mode's frequency, decay and amplitude after the pulse's spectrum and the level.
 * @param {SoundKind} kind @param {number} speed m/s
 * @returns {{ partials: { f: number, decay: number, amp: number }[], noise: { f: number, len: number, amp: number } | null, length: number }}
 */
export function voiceOf(kind, speed) {
  const r = RECIPES[kind], T = pulseLength(r, speed), level = levelOf(r, speed);
  const partials = r.modes.map(([f, decay, w]) => ({ f, decay, amp: level*w*pulseGain(f, T) }));
  const noise = r.noise ? { f: r.noise[0], len: r.noise[1], amp: level*r.noise[2] } : null;
  // a partial is inaudible after about 7 time constants (60 dB down)
  const length = Math.max(...r.modes.map(m => 7*m[1]), noise ? noise.len : 0);
  return { partials, noise, length };
}
