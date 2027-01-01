// The twelve steps from a photo to the best play, as the page shows them: which one is under way, and how good each came
// out. Every score is worked out from what that step measured, never made up; what each means is in `MEANS`.

import { certainty } from './ai/compare.js';
import { PLAINLY_NINE } from './photosolve.js';

/** @typedef {import('../contracts').PhotoMarks} PhotoMarks */
/** @typedef {import('../contracts').PlayComparison} PlayComparison */
/** @typedef {'open' | 'table' | 'balls' | 'numbers' | 'sights' | 'camera' | 'size' | 'places' | 'check' | 'shots' | 'playouts' | 'best'} StepKey */
/** score: 0 to 1; or a word where nothing was measured. @typedef {number | string} Score */
/** @typedef {{ key: StepKey, name: string, means: string, state: 'waiting' | 'now' | 'done', score: Score | null }} Step */

/** Each step's name, and what its score counts. @type {Readonly<Record<StepKey, readonly [name: string, means: string]>>} */
const MEANS = {
  open: ['Open the photo', 'How large the photo is, against the size it is read at'],
  table: ['Find the table', 'How many of the six pockets were found'],
  balls: ['Find the balls', 'How sure Claude was of them at first sight'],
  numbers: ['Read the numbers', 'How sure Claude was with each ball enlarged'],
  sights: ['Line up the diamonds', 'How many of the diamonds in the photo lie where they should'],
  camera: ['Work out the angle', 'How closely those diamonds fit, against a ball’s width'],
  size: ['Measure the table', 'How clearly the balls’ width shows a 9 ft table; you are asked when it does not'],
  places: ['Place the balls', 'How many balls could stay where the photo put them'],
  check: ['Check the balls', 'Done by you'],
  shots: ['Look for shots', 'Strokes tried'],
  playouts: ['Play them out', 'How narrow the margin is on the best play’s chance of winning'],
  best: ['Pick the best play', 'The chance that it wins more racks than the next best'],
};
export const STEPS = /** @type {StepKey[]} */ (Object.keys(MEANS));

const mean = (/** @type {number[]} */ a) => a.reduce((s, v) => s + v, 0)/Math.max(1, a.length);
/** The longest side a photo is read at, px (src/input/photopicture.js). */
const FULL = 1920;
/** How far under the width that makes the page ask (`PLAINLY_NINE`, against a 9 ft table's) a size is beyond doubt. */
const PLAIN = 0.1;

/** The scores of the steps up to `places`, from what each gave. */
export const scores = {
  open: (/** @type {{ w: number, h: number }} */ p) => Math.min(1, Math.max(p.w, p.h)/FULL),
  table: (/** @type {PhotoMarks} */ m) => Math.min(1, m.pockets.length/6),
  sure: (/** @type {PhotoMarks} */ m) => mean(m.balls.map(b => b.sure)),
  /** @param {import('./photo-worker.js').Fit} f @returns {Partial<Record<StepKey, Score>>} */
  solved: f => ({
    sights: Math.min(1, f.sights/Math.max(1, f.inside)), camera: f.rough ? 'Rough' : Math.max(0, 1 - f.error/f.ball),
    size: f.sized === 'said' ? 'You said' : f.sized === 'guessed' || f.ratio == null ? 'Unsure' : Math.min(1, (PLAINLY_NINE - f.ratio)/PLAIN),
  }),
  /** @param {import('./photolayout.js').LayoutModel} m as the check opens it */
  places: m => mean(m.balls.map(b => b.doubt === 'place' || b.doubt === 'overlap' ? 0 : 1)),
  /** The 95% margin of the best play's win rate, taken from 1. @param {PlayComparison} c */
  playouts: c => {
    const best = c.strategies.find(s => s.strategy === c.recommended); if (!best?.on) return null;
    const { hits, of } = best.plan.win, p = hits/of, z = 1.96;
    return 1 - z*Math.sqrt(p*(1 - p)/of + (z/(2*of))**2)/(1 + z*z/of);
  },
  best: (/** @type {PlayComparison} */ c) => certainty(c) ?? 'Only one',
};

/** @param {{ changed?: () => void }} [opts] */
export function createSteps({ changed = () => {} } = {}) {
  /** @type {Map<StepKey, Score | null>} */ const done = new Map();
  /** @type {Set<StepKey>} */ const now = new Set();
  /** Forget a step and all after it. @param {StepKey} key */
  const back = key => { for (const k of STEPS.slice(STEPS.indexOf(key))) { done.delete(k); now.delete(k); } };
  return {
    /** These steps are under way together; what was known of them and of later ones is forgotten. @param {StepKey[]} keys in order */
    start(...keys) { back(keys[0]); for (const k of keys) now.add(k); changed(); },
    /** Steps that are done, with their scores. @param {Partial<Record<StepKey, Score | null>>} said */
    done(said) { for (const k of STEPS) if (k in said) { now.delete(k); done.set(k, said[k] ?? null); } changed(); },
    /** @param {StepKey} key */
    back(key) { back(key); changed(); },
    /** Gives a call that puts the steps back as they are now. */
    hold() { const d = [...done], n = [...now]; return () => { done.clear(); now.clear(); for (const [k, v] of d) done.set(k, v); for (const k of n) now.add(k); changed(); }; },
    /** All twelve; or the last four where no photo was read. @returns {Step[]} */
    model: () => (done.has('open') || now.has('open') ? STEPS : STEPS.slice(STEPS.indexOf('check')))
      .map(key => ({ key, name: MEANS[key][0], means: MEANS[key][1], state: done.has(key) ? 'done' : now.has(key) ? 'now' : 'waiting', score: done.get(key) ?? null })),
  };
}
/** @typedef {ReturnType<typeof createSteps>} Steps */
