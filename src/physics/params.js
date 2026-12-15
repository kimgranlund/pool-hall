// Physical constants. Sources in the write-up (Alciatore FAQ, pooltool defaults, WPA specs).
// Params are frozen and owned by a world; changing cloth builds a new value.

/** @typedef {import('../contracts').Params} Params */
/** @typedef {import('../contracts').Cloth} Cloth */
/** @typedef {import('../contracts').ClothKey} ClothKey */
/** @typedef {import('../contracts').Cue} Cue */
/** @typedef {import('../contracts').CueKey} CueKey */
/** @typedef {import('../contracts').PocketCut} PocketCut */
/** @typedef {import('../contracts').PocketKey} PocketKey */

/** Cloth presets (OpenBilliards params.rs ClothPreset, docs/research/cloth-calibration.md). */
/** @type {Readonly<Record<ClothKey, Cloth>>} */
export const CLOTHS = Object.freeze({
  t860: Object.freeze({ name: 'Simonis 860 tournament', muS: 0.2, muR: 0.010, spinDecel: 10.9 }),
  t760: Object.freeze({ name: 'Simonis 760 fast', muS: 0.2, muR: 0.008, spinDecel: 10.9 }),
  worn: Object.freeze({ name: 'Worn or humid cloth', muS: 0.25, muR: 0.016, spinDecel: 10.9 }),
});

/**
 * Cue shafts by endmass. Alciatore measured about 2.5 deg of squirt at R/2 for a standard (Players)
 * shaft and 1.8 deg for a low-deflection (Predator Z) shaft (Billiards Digest Sept 2007, TP B.7).
 * 8 g gives 2.57 deg and 5.4 g gives 1.80 deg at R/2 with the formula in `strike`. Shepard's survey puts
 * cues between about 0.5 and 2.3 deg; 2.3 g gives 0.80 deg, near the low end.
 */
/** @type {Readonly<Record<CueKey, Cue>>} */
export const CUES = Object.freeze({
  xld: Object.freeze({ name: 'Lowest-squirt shaft', endMass: 0.0023 }),
  ld: Object.freeze({ name: 'Low-deflection shaft', endMass: 0.0054 }),
  standard: Object.freeze({ name: 'Standard shaft', endMass: 0.008 }),
  none: Object.freeze({ name: 'No squirt', endMass: 0 }),
});

/** Pocket mouths in inches, measured jaw point to jaw point (WPA spec section 9). */
/** @type {Readonly<Record<PocketKey, PocketCut>>} */
export const POCKETS = Object.freeze({
  regulation: Object.freeze({ name: 'WPA regulation', corner: 4.5, side: 5.0 }),
  matchroom: Object.freeze({ name: 'Matchroom / WNT majors', corner: 4.0, side: 4.5 }),
  tv: Object.freeze({ name: 'TV arena', corner: 3.875, side: 4.375 }),
  protight: Object.freeze({ name: 'Pro tight', corner: 3.75, side: 4.25 }),
});

const R = 0.028575, m = 0.170097;

/** @type {Params} */
export const DEFAULT_PARAMS = Object.freeze({
  R,                    // ball radius, m (2.25 in diameter, WPA)
  m,                    // ball mass, kg (6 oz exactly; WPA 5.5-6 oz; pooltool/OpenBilliards default)
  g: 9.81,
  I: 0.4 * m * R * R,
  muS: 0.2,             // ball-cloth sliding friction (Alciatore: 0.15-0.4, typical 0.2)
  muR: 0.01,            // ball-cloth rolling resistance (Alciatore: 0.005-0.015)
  spinDecel: 10.9,      // rad/s^2 z-spin decay (Alciatore: 5-15; pooltool u_sp gives ~10.9)
  eBall: 0.95,          // ball-ball restitution (Alciatore: 0.92-0.98)
  muBall: /** @type {const} */ ([9.951e-3, 0.108, 1.088]), // ball-ball friction a + b exp(-c v_slip) (Alciatore TP A-14 fit, via pooltool)
  eCushM: 0.88,         // work-based restitution at and above eCushV1. Fitted to OpenBilliards' measured 9 ft rail (sliding arrivals 1.4-3.2 m/s: 0.78-0.87); Mathavan's own fit is 0.98
  eSlate: 0.5,          // ball-table restitution for a ball driven into the bed or landing on it (Alciatore, equipment properties: 0.5-0.7)
  jumpKeep: 0.6,        // UNMEASURED, tuned: the share of the slate's rebound a struck ball keeps while the playing cue is still on it (Alciatore: "If the tip is still in contact while the CB is interacting with the slate, the CB won't jump as well"). 0.6 puts a 45° 4 m/s jump at about 65 mm: baby jumps easy, a full-ball jump at the edge
  vzSettle: 0.05,       // m/s: a bounce that would leave slower than this stays on the cloth
  eCushSlow: 0.66,      // restitution at and below eCushV0: the same rail with pure-roll arrivals at 0.48-0.85 m/s measured 0.645 (sd 0.03)
  eCushV0: 0.85,        // m/s
  eCushV1: 1.45,        // m/s
  eCushOblique: 0.84,   // compliant rail: an oblique hit keeps this fraction of the normal rebound a head-on hit would (OpenBilliards' 9 ft anchor, 30 and 50 deg, slow and fast, no english: fitted over the four cells, measured/rigid-engine 0.80-0.89 over rolling and sliding arrivals); the tangential motion shares it up to 50 deg and less past it, none at a graze
  cushObliqueDeg: 30,   // incidence (from the normal) at which the full oblique loss applies; it rises smoothly from 0 at head-on. Measurements exist only at 0, 30 and 50, so the ramp below 30 is a choice
  cushRoll: 0.6,        // share of a slow ball's slip on the cloth along the rail normal that the rail takes out as it leaves (toward rolling straight out), full at and below eCushV0, none at and above eCushV1. Fitted to OpenBilliards' 9 ft anchor read as the footage was (tools/rail-matrix.js: slow rolling balls keep 0.56-0.69 of their speed off the rail) within the 2-to-1 bank system (1.26 +- 0.1); 1 would fit the anchor's slow cells better but sends the 2-to-1 bank short (1.03), and 0 with the normal-only slow loss sends it long (1.51)
  muCushM: 0.14,        // Mathavan 2010: ball-cushion sliding friction (at zero slip)
  muCushSlip: 0.25,     // rise of rail friction per unit of (slip along the nose / approach speed) above muCushSlip0
  muCushSlip0: 1.4,     // ratio of slip along the nose to approach speed below which rail friction stays muCushM. 1.4 lets reverse english at 30 deg grip (OpenBilliards' anchor: 8-10 deg narrower than no english; 7-9 at 1.4, 3-5 at 2); a rolling ball with no english reaches it from about 48 deg
  muCushMax: 0.6,       // cap on rail friction
  muSlateM: 0.2,        // ball-slate sliding friction during the impact (= muS)
  cushH: 0.635 * 2 * R, // cushion nose height (WPA: 63.5% of ball diameter)
  cueM: 19*0.0283495,   // cue mass, kg (19 oz; withCueWeight sets 18-21)
  cueOz: 19,
  eTip: 0.75,           // leather tip restitution (Alciatore: 0.71-0.75)
  endMass: 0.008,       // effective cue end mass for squirt, kg (standard shaft, see CUES)
  miscue: 0.5,          // max tip offset / R before miscue (tip friction ~0.6, Cross 2021 bound)
  L: 2.54, W: 1.27,     // 9 ft playing surface (WPA)
  cloth: 't860',
  cue: 'standard',
});

/**
 * A new Params with another cloth's friction trio.
 * @param {Params} params @param {ClothKey} key @returns {Params}
 */
export function withCloth(params, key) {
  const c = CLOTHS[key];
  if (!c) throw new Error(`unknown cloth ${key}`);
  return Object.freeze({ ...params, muS: c.muS, muR: c.muR, spinDecel: c.spinDecel, cloth: key });
}

/**
 * A new Params with another cue shaft's endmass.
 * @param {Params} params @param {CueKey} key @returns {Params}
 */
export function withCue(params, key) {
  const c = CUES[key];
  if (!c) throw new Error(`unknown cue ${key}`);
  return Object.freeze({ ...params, endMass: c.endMass, cue: key });
}

/** Cue weights offered, ounces (a 58 in cue: 18-21 oz covers nearly all playing cues). */
export const CUE_WEIGHTS = /** @type {const} */ ([18, 19, 20, 21]);
/** One ounce in kilograms. */
export const OZ = 0.0283495;
/**
 * A new Params with another cue weight. The tip impulse sees the cue's mass, so a heavier cue sends the
 * ball off faster at the same stroke speed (about 1% per ounce); spin per ball speed doesn't change.
 * @param {Params} params @param {number} oz @returns {Params}
 */
export function withCueWeight(params, oz) {
  if (!CUE_WEIGHTS.includes(/** @type {any} */ (oz))) throw new Error(`cue weight ${oz} oz is not one of ${CUE_WEIGHTS.join(', ')}`);
  return Object.freeze({ ...params, cueM: oz*OZ, cueOz: oz });
}

/**
 * Centre-ball launch speed for a cue speed: impulse-momentum with tip restitution, the
 * offset-free case of `strike`. The power readout uses this instead of its own formula.
 * @param {Params} p @param {number} V
 */
export const centreBallSpeed = (p, V) => V * (1 + p.eTip) / (1 + p.m / p.cueM);
