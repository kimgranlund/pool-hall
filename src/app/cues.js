// The cue rack: whole cues (shaft, tip, weight) a player can carry, the four slots they fill (break, jump,
// 8/9/10-ball, 14.1), which slot a stroke uses, and each cue's metrics and scores. The physics of a cue is
// three numbers the strike already uses (src/physics/params.js: CUES endmass, TIPS restitution and miscue
// limit, the weight); everything shown here is computed from the strike itself, never typed in.

import { CUES, DEFAULT_PARAMS, TIPS, centreBallSpeed, makeBall, strike, withCueBuild } from '../physics/index.js';

/** @typedef {import('../contracts').CueBuild} CueBuild */
/** @typedef {import('../contracts').CueSlot} CueSlot */
/** @typedef {import('../contracts').CueLoadout} CueLoadout */
/** @typedef {import('../contracts').GameKey} GameKey */
/** @typedef {import('../contracts').Params} Params */

/** Slot labels, in rack order. @type {Readonly<Record<CueSlot, string>>} */
export const SLOT_NAMES = Object.freeze({ break: 'Break cue', jump: 'Jump cue', game: 'Playing cue', straight: '14.1 cue' });
/** @type {readonly CueSlot[]} */
export const SLOTS = Object.freeze(['break', 'jump', 'game', 'straight']);

/**
 * Cue elevations, degrees, that pick up the jump cue: from a jump's usual 25° up to where a massé starts. Below
 * it the playing cue stays in hand (a little elevation for draw over a ball), above it a massé is played with
 * the playing cue, as players do.
 */
export const JUMP_ELEVATION = /** @type {const} */ ([25, 60]);

/**
 * A stroke's cue angle in degrees, rounded to 1e-6 so radians to degrees lands 60 at 60, not 59.999...: the cue the
 * controller picks and the feats the profile counts both read it. @param {number} theta radians
 */
export const elevationDegOf = theta => Math.round(theta*180/Math.PI*1e6)/1e6;

/**
 * A light jump cue leaves the ball sooner, so the struck ball keeps more of the slate's rebound. Inferred from a jump-cue
 * testing machine (Lewandowski and Faustino, University of North Florida, 2006, digitalcommons.unf.edu/ojii_volumes/63):
 * where two cues' jumps landed and how close a ball they cleared put the launch at 25.7° and 28.0° whatever the stroke
 * speed; 0.73 gives 26.7° (tests/physics.test.js). That the cue was at 45° is assumed: the machine also ran at 30° and
 * 60°, and the figures were read from search excerpts, not the paper, which would not load from here (issue #11).
 */
const JUMP_KEEP = 0.73;
const PLAY_KEEP = DEFAULT_PARAMS.jumpKeep;
const PLAYING = /** @type {const} */ (['game', 'straight']);

/** @param {Omit<CueBuild, 'jumpKeep'> & { jumpKeep?: number }} c @returns {CueBuild} */
const cue = c => Object.freeze({ jumpKeep: PLAY_KEEP, ...c, slots: Object.freeze([...c.slots]) });

/**
 * Every cue in the rack, by id. The order is the order the pickers list them. `unlockXp` is the experience points
 * that unlock a cue (src/app/progress.js; issue #37): both seats' starting racks, the house cue and the practice
 * cue are there from the start, the rest unlock one or two at a time, the rarest woods and the lowest-squirt shaft
 * last. The thresholds are a design choice: at about 50 points a rack won against the computer, the last cue comes
 * after some 50 racks.
 */
export const CUE_BUILDS = Object.freeze(/** @type {Record<string, CueBuild>} */ (Object.fromEntries([
  cue({ id: 'brk-predator', unlockXp: 0, name: 'Predator BK Rush', slots: ['break'], shaft: 'carbon', tip: 'phenolic', oz: 19, blurb: 'Low-squirt shaft and a phenolic tip: a hard break that still goes where it is aimed. Modelled as a low-deflection phenolic break cue; not Predator\'s published specs.' }),
  cue({ id: 'brk-maple', unlockXp: 0, name: 'Maple break', slots: ['break'], shaft: 'standard', tip: 'phenolic', oz: 20, blurb: 'Plain maple with a phenolic tip, an ounce heavier.' }),
  cue({ id: 'brk-hickory', unlockXp: 800, name: 'Hickory break', slots: ['break'], shaft: 'hickory', tip: 'phenolic', oz: 21, blurb: 'Heaviest break: the most speed, and the most squirt off a side hit.' }),
  cue({ id: 'brk-leather', unlockXp: 150, name: 'Leather-tip break', slots: ['break'], shaft: 'standard', tip: 'hard', oz: 20, blurb: 'A break cue with a hard leather tip: about 6% less ball speed than phenolic.' }),
  cue({ id: 'jmp-predator', unlockXp: 0, name: 'Predator Air Rush', slots: ['jump'], shaft: 'carbon', tip: 'phenolic', oz: 9, jumpKeep: JUMP_KEEP, blurb: 'Short, light, low-squirt shaft, phenolic tip. Modelled as a 9 oz jump cue; not Predator\'s published specs.' }),
  cue({ id: 'jmp-maple', unlockXp: 0, name: 'Maple jump', slots: ['jump'], shaft: 'standard', tip: 'phenolic', oz: 10, jumpKeep: JUMP_KEEP, blurb: 'Short and light with a maple shaft.' }),
  cue({ id: 'jmp-ld', unlockXp: 500, name: 'Low-deflection jump', slots: ['jump'], shaft: 'ld', tip: 'phenolic', oz: 9, jumpKeep: JUMP_KEEP, blurb: 'Short and light with a low-deflection maple shaft.' }),
  cue({ id: 'pl-meucci-carbon', unlockXp: 0, name: 'Meucci Carbon Pro', slots: PLAYING, shaft: 'carbon', tip: 'medium', oz: 19, blurb: 'Carbon shaft, medium tip: low squirt for fast, spin-heavy rotation play. Modelled as a carbon playing cue; not Meucci\'s published specs.' }),
  cue({ id: 'pl-meucci-maple', unlockXp: 0, name: 'Meucci Pro (maple)', slots: PLAYING, shaft: 'standard', tip: 'soft', oz: 19, blurb: 'Solid maple, soft tip: a soft hit for delicate position play. Modelled as a maple playing cue; not Meucci\'s published specs.' }),
  cue({ id: 'pl-carbon', unlockXp: 1200, name: 'Carbon playing cue', slots: PLAYING, shaft: 'carbon', tip: 'hard', oz: 19, blurb: 'Carbon shaft, hard leather tip.' }),
  cue({ id: 'pl-house', unlockXp: 0, name: 'House cue', slots: PLAYING, shaft: 'standard', tip: 'hard', oz: 19, blurb: 'Plain maple, hard tip: the engine\'s reference cue.' }),
  cue({ id: 'pl-ld', unlockXp: 150, name: 'Low-deflection maple', slots: PLAYING, shaft: 'ld', tip: 'medium', oz: 19, blurb: 'Laminated maple with a light front end.' }),
  cue({ id: 'pl-kielwood', unlockXp: 500, name: 'Kielwood', slots: PLAYING, shaft: 'kielwood', tip: 'medium', oz: 19, blurb: 'Torrefied maple: lighter than plain maple, so a little less squirt.' }),
  cue({ id: 'pl-ash', unlockXp: 300, name: 'Ash', slots: PLAYING, shaft: 'ash', tip: 'soft', oz: 18, blurb: 'European ash, the snooker wood, with a soft tip.' }),
  cue({ id: 'pl-birch', unlockXp: 300, name: 'Yellow birch', slots: PLAYING, shaft: 'birch', tip: 'medium', oz: 19, blurb: 'A touch lighter than maple.' }),
  cue({ id: 'pl-hickory', unlockXp: 800, name: 'Hickory', slots: PLAYING, shaft: 'hickory', tip: 'hard', oz: 20, blurb: 'Dense and heavy: firm hit, more squirt.' }),
  cue({ id: 'pl-locust', unlockXp: 1200, name: 'Black locust', slots: PLAYING, shaft: 'locust', tip: 'medium', oz: 20, blurb: 'Dense hardwood, between maple and hickory.' }),
  cue({ id: 'pl-purpleheart', unlockXp: 1800, name: 'Purpleheart', slots: PLAYING, shaft: 'purpleheart', tip: 'supersoft', oz: 20, blurb: 'The densest shaft here: the most squirt, with a super soft tip.' }),
  cue({ id: 'pl-xld', unlockXp: 2500, name: 'Lowest squirt', slots: PLAYING, shaft: 'xld', tip: 'medium', oz: 19, blurb: 'A shaft at the low end of measured squirt.' }),
  cue({ id: 'pl-nosquirt', unlockXp: 0, name: 'No-squirt practice cue', slots: PLAYING, shaft: 'none', tip: 'hard', oz: 19, blurb: 'Not a real cue: the ball always leaves on the aim line.' }),
].map(c => [c.id, c]))));

/** Each seat's cues at the start: player 1 Predator break and jump cues and Meucci playing cues, one carbon, one wood (Kim, 2026-12-16). */
/** @type {readonly [CueLoadout, CueLoadout]} */
export const DEFAULT_LOADOUTS = Object.freeze([
  Object.freeze({ break: 'brk-predator', jump: 'jmp-predator', game: 'pl-meucci-carbon', straight: 'pl-meucci-maple' }),
  Object.freeze({ break: 'brk-maple', jump: 'jmp-maple', game: 'pl-house', straight: 'pl-house' }),
]);

/** The cues in unlock order (ties in rack order). @type {readonly CueBuild[]} */
export const UNLOCK_ORDER = Object.freeze(Object.values(CUE_BUILDS).filter(c => c.unlockXp > 0).sort((a, b) => a.unlockXp - b.unlockXp));
/** Whether `xp` points unlock a cue. @param {CueBuild} c @param {number} xp */
export const isUnlocked = (c, xp) => xp >= c.unlockXp;
/** Whether every cue a loadout carries is unlocked at `xp`. @param {CueLoadout} l @param {number} xp */
export const loadoutUnlocked = (l, xp) => SLOTS.every(k => isUnlocked(buildIn(l, k), xp));

/** The cues that may fill a slot, in rack order. @param {CueSlot} slot @returns {CueBuild[]} */
export const cuesFor = slot => Object.values(CUE_BUILDS).filter(c => c.slots.includes(slot));

/**
 * The slot a stroke plays with: the break cue on a break, the jump cue for a jump-steep elevation, else the
 * game's playing cue (14.1 has its own; 8, 9, 10-ball, one-pocket and bank pool share the other).
 * @param {{ brk: boolean, game: GameKey, elevationDeg: number }} s @returns {CueSlot}
 */
export function slotFor(s) {
  if (s.brk) return 'break';
  if (s.elevationDeg >= JUMP_ELEVATION[0] && s.elevationDeg < JUMP_ELEVATION[1]) return 'jump';
  return s.game === 'straight' ? 'straight' : 'game';
}

/** A loadout with one slot changed; throws if the cue cannot fill it. @param {CueLoadout} l @param {CueSlot} slot @param {string} id @returns {CueLoadout} */
export function withSlot(l, slot, id) {
  const c = CUE_BUILDS[id];
  if (!c) throw new Error(`unknown cue ${id}`);
  if (!c.slots.includes(slot)) throw new Error(`${c.name} cannot be the ${SLOT_NAMES[slot].toLowerCase()}`);
  return Object.freeze({ ...l, [slot]: id });
}

/** The build a loadout carries in a slot. @param {CueLoadout} l @param {CueSlot} slot */
export const buildIn = (l, slot) => /** @type {CueBuild} */ (CUE_BUILDS[l[slot]]);

/** Side offset, / R, at which the squirt metric is taken. */
export const SIDE = 0.4;

/**
 * What a cue does, from the strike itself:
 * squirt: degrees the ball leaves off the aim line with the tip 0.4 R to the side (inside every tip's miscue limit);
 * reach: the miscue limit, tip offset / R;
 * launch: centre-ball speed per unit of cue speed;
 * jumpMm: peak height, mm, of a 45° stroke at 4 m/s.
 * @typedef {{ squirt: number, reach: number, launch: number, jumpMm: number }} CueMetrics
 * @param {CueBuild} c @returns {CueMetrics}
 */
export function cueMetrics(c) {
  if (SIDE >= TIPS.phenolic.miscue) throw new Error('the squirt metric must sit inside every miscue limit');
  const P = withCueBuild(DEFAULT_PARAMS, c);
  const side = strike(P, makeBall(0, 1, 0.6), { phi: 0, theta: 0, a: SIDE, b: 0, V: 2 });
  const up = makeBall(0, 1, 0.6); strike(P, up, { phi: 0, theta: Math.PI/4, a: 0, b: 0, V: 4 });
  return { squirt: Math.abs(side.squirtDeg), reach: P.miscue, launch: centreBallSpeed(P, 1), jumpMm: 1000*up.vz*up.vz/(2*P.g) };
}

/**
 * Scores 0-100 from the metrics. The scales are design choices, not physics: accuracy falls from 100 with no
 * squirt to 0 at 3° at 0.4 R (past the densest shaft here); spin is the miscue limit against a leather tip's R/2;
 * power maps a launch of 1 to 1.5 times the cue speed; jump maps 0 to 150 mm.
 * @typedef {{ accuracy: number, spin: number, power: number, jump: number }} CueScores
 * @param {CueMetrics} m @returns {CueScores}
 */
export function cueScores(m) {
  const pct = (/** @type {number} */ v) => Math.round(Math.max(0, Math.min(100, 100*v)));
  return { accuracy: pct(1 - m.squirt/3), spin: pct(m.reach/0.5), power: pct((m.launch - 1)/0.5), jump: pct(m.jumpMm/150) };
}

/**
 * One rating per slot, weighting the scores by what the slot is for (a design choice): a break wants power, a
 * jump cue height, rotation games accuracy and spin, 14.1 accuracy, spin and touch (less ball speed per stroke,
 * so finer speed control).
 * @type {Readonly<Record<CueSlot, (s: CueScores) => number>>}
 */
export const SLOT_RATING = Object.freeze({
  break: s => Math.round(0.6*s.power + 0.4*s.accuracy),
  jump: s => Math.round(0.6*s.jump + 0.4*s.accuracy),
  game: s => Math.round(0.45*s.accuracy + 0.35*s.spin + 0.2*s.power),
  straight: s => Math.round(0.4*s.accuracy + 0.3*s.spin + 0.3*(100 - s.power)),
});

/** Shaft and tip names of a cue, for the rack. @param {CueBuild} c */
export const cueParts = c => `${CUES[c.shaft].name} shaft, ${TIPS[c.tip].name.toLowerCase()} tip, ${c.oz} oz`;
