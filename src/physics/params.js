// Physical constants. Sources in the write-up (Alciatore FAQ, pooltool defaults, WPA specs).
// Params are frozen and owned by a world; changing the cloth, table size or cue builds a new value.

/** @typedef {import('../contracts').Params} Params */
/** @typedef {import('../contracts').Cloth} Cloth */
/** @typedef {import('../contracts').ClothKey} ClothKey */
/** @typedef {import('../contracts').Cue} Cue */
/** @typedef {import('../contracts').CueKey} CueKey */
/** @typedef {import('../contracts').Tip} Tip */
/** @typedef {import('../contracts').TipKey} TipKey */
/** @typedef {import('../contracts').CueBuild} CueBuild */
/** @typedef {import('../contracts').PocketCut} PocketCut */
/** @typedef {import('../contracts').PocketKey} PocketKey */
/** @typedef {import('../contracts').TableSize} TableSize */
/** @typedef {import('../contracts').Bed} Bed */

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
 *
 * The keys after `none` are the wood and carbon shafts of the cue rack. Append only: a shot link stores a
 * shaft by its index in this table. No published squirt test covers these woods, so their endmass is the
 * standard maple shaft's 8 g scaled by the wood's density against hard maple's 705 kg/m3 (same taper, same
 * ferrule: endmass is mostly the last few inches of wood). That is `inferred`, and `basis` says so.
 * Stiffness is left out: squirt follows endmass, and stiffness changes it far less (Alciatore, TP A-31).
 */
// Densities are average dried weights (about 12% moisture) as The Wood Database lists them; ash and hickory were
// checked against second sources (European ash: 677 kg/m3 oven-dry, BioResources 2018; shagbark hickory: 50 lb/ft3),
// the others were not re-checked from here.
const MAPLE = 705;   // hard maple, kg/m3 (average dried weight)
/** @param {string} name @param {number} density kg/m3 @param {string} basis */
const wood = (name, density, basis) => Object.freeze({ name, endMass: +(0.008*density/MAPLE).toFixed(5), basis });
/** @type {Readonly<Record<CueKey, Cue>>} */
export const CUES = Object.freeze({
  xld: Object.freeze({ name: 'Lowest-squirt shaft', endMass: 0.0023, basis: 'inferred: a point chosen near the low end of Shepard\'s survey (0.5-2.3 deg)' }),
  ld: Object.freeze({ name: 'Low-deflection maple', endMass: 0.0054, basis: 'known: Alciatore, 1.8 deg at R/2 (Predator Z)' }),
  standard: Object.freeze({ name: 'Hard rock maple', endMass: 0.008, basis: 'known: Alciatore, 2.5 deg at R/2 (standard maple shaft)' }),
  none: Object.freeze({ name: 'No squirt', endMass: 0, basis: 'a practice aid: no real shaft' }),
  kielwood: Object.freeze({ name: 'Kielwood (torrefied maple)', endMass: 0.0068, basis: 'inferred: players report torrefied maple shafts at about 3.3-3.5 oz against about 4 oz for plain maple (forum reports, not a test), so 0.85 of maple\'s endmass' }),
  ash: wood('European ash', 680, 'inferred: density 680 kg/m3 against maple 705'),
  birch: wood('Yellow birch', 690, 'inferred: density 690 kg/m3 against maple 705'),
  hickory: wood('Hickory', 800, 'inferred: density 800 kg/m3 (shagbark) against maple 705'),
  locust: wood('Black locust', 770, 'inferred: density 770 kg/m3 against maple 705'),
  purpleheart: wood('Purpleheart', 905, 'inferred: density 905 kg/m3 against maple 705'),
  carbon: Object.freeze({ name: 'Carbon fibre', endMass: 0.0054, basis: 'inferred: a second-hand report of Alciatore\'s 2019 test puts a carbon shaft (Revo) level with a low-deflection maple one (Z-2); the original was not checked' }),
});

/**
 * Cue tips: restitution (how much of the stroke reaches the ball) and the miscue limit (the largest tip
 * offset, as a fraction of R, that a chalked tip grips). Alciatore and Jewett measured restitution 0.71-0.75
 * for leather playing tips and 0.81-0.87 for phenolic break and jump tips with their Cue Stick Efficiency Tester
 * (drdavepoolinfo.com/faq/cue-tip/efficiency/, "What affects how well a cue delivers speed to the cue ball?", and the
 * same ranges in his "approximate values for pool equipment physical properties"; TP B.22 uses 0.85 phenolic and 0.73
 * leather. Read from search excerpts of those pages, which do not load from here). Where each leather hardness falls inside 0.71-0.75 is `inferred` (softer tips lose more).
 * The miscue limit of about R/2 holds for any chalked leather tip; that a phenolic tip holds chalk less and
 * miscues sooner is `inferred` from players' reports, not measured.
 */
/** @type {Readonly<Record<TipKey, Tip>>} */
export const TIPS = Object.freeze({
  supersoft: Object.freeze({ name: 'Super soft leather', eTip: 0.71, miscue: 0.5 }),
  soft: Object.freeze({ name: 'Soft leather', eTip: 0.72, miscue: 0.5 }),
  medium: Object.freeze({ name: 'Medium leather', eTip: 0.73, miscue: 0.5 }),
  hard: Object.freeze({ name: 'Hard leather', eTip: 0.75, miscue: 0.5 }),
  phenolic: Object.freeze({ name: 'Phenolic', eTip: 0.85, miscue: 0.45 }),
});

/** Pocket mouths in inches, measured jaw point to jaw point (WPA spec section 9). */
/** @type {Readonly<Record<PocketKey, PocketCut>>} */
export const POCKETS = Object.freeze({
  regulation: Object.freeze({ name: 'WPA regulation', corner: 4.5, side: 5.0 }),
  matchroom: Object.freeze({ name: 'Matchroom / WNT majors', corner: 4.0, side: 4.5 }),
  tv: Object.freeze({ name: 'TV arena', corner: 3.875, side: 4.375 }),
  protight: Object.freeze({ name: 'Pro tight', corner: 3.75, side: 4.25 }),
});

/**
 * Table sizes: the bed between the cushion noses, twice as long as wide. Append only: a shot link stores a size by its
 * index here, and 9 ft must stay first, because links made before there were sizes read as 0.
 * Dr Dave Alciatore lists all three (drdavepoolinfo.com/faq/table/sizes/). Bar tables differ by maker: he gives 74 to 78 in
 * for a 7 ft one, so 76 is the middle of a range. His 8 ft is the home table; the 92 x 46 in "pro 8" that the WPA calls
 * 8 ft is not offered. Rails, balls and pockets are the same on every size: no measurement of a bar table's is used.
 */
/** @type {Readonly<Record<TableSize, Bed>>} */
export const TABLE_SIZES = Object.freeze({
  '9ft': Object.freeze({ name: '9 ft', L: 2.54, W: 1.27, basis: 'known: WPA, 100 x 50 in' }),
  '8ft': Object.freeze({ name: '8 ft', L: 88*0.0254, W: 44*0.0254, basis: 'known: Alciatore, 88 x 44 in, the usual home table' }),
  '7ft': Object.freeze({ name: '7 ft', L: 76*0.0254, W: 38*0.0254, basis: 'inferred: 76 x 38 in, the middle of Alciatore\'s range for bar tables (74-78 in long)' }),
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
  jumpKeep: 0.487,      // the share of the slate's rebound a struck ball keeps while the playing cue is still on it (Alciatore: "If the tip is still in contact while the CB is interacting with the slate, the CB won't jump as well"). Tuned: 2/3 of the jump cue's 0.73, which is fitted to measured jumps (JUMP_KEEP in src/app/cues.js); no playing cue has been measured. A 45° 4 m/s stroke jumps about 43 mm
  vzSettle: 0.05,       // m/s: a bounce that would leave slower than this stays on the cloth
  eCushSlow: 0.66,      // restitution at and below eCushV0: the same rail with pure-roll arrivals at 0.48-0.85 m/s measured 0.645 (sd 0.03)
  eCushV0: 0.85,        // m/s
  eCushV1: 1.45,        // m/s
  eCushOblique: 0.84,   // compliant rail: an oblique hit keeps this fraction of the normal rebound a head-on hit would (OpenBilliards' 9 ft anchor, 30 and 50 deg, slow and fast, no english: fitted over the four cells, measured/rigid-engine 0.80-0.89 over rolling and sliding arrivals); the tangential motion shares it up to 50 deg and less past it, none at a graze
  cushRunLoss: 0.5,     // share of the oblique loss (eCushOblique) a ball with running english takes once its sidespin alone would carry its contact with the rail's nose along with the rail (its english, struck or picked up from an earlier rail); a straight ramp back to the full loss at no sidespin, a choice. Tuned to OpenBilliards' angled-rail matrix (tools/rail-matrix.js): 0.5 puts its four running-english speed ratios within 1.5 sd (issue #48); 1 left 30° fast at 0.71 against 0.87 +- 0.05, 0 sends 30° slow to 0.79 against 0.69 +- 0.03
  cushObliqueDeg: 30,   // incidence (from the normal) at which the full oblique loss applies; it rises smoothly from 0 at head-on. Measurements exist only at 0, 30 and 50, so the ramp below 30 is a choice
  cushRoll: 0.6,        // share of a slow ball's slip on the cloth along the rail normal that the rail takes out as it leaves (toward rolling straight out), full at and below eCushV0, none at and above eCushV1. Fitted to OpenBilliards' 9 ft anchor read as the footage was (tools/rail-matrix.js: slow rolling balls keep 0.56-0.69 of their speed off the rail) within the 2-to-1 bank system (1.26 +- 0.1); 1 would fit the anchor's slow cells better but sends the 2-to-1 bank short (1.03), and 0 with the normal-only slow loss sends it long (1.51)
  muCushM: 0.14,        // Mathavan 2010: ball-cushion sliding friction (at zero slip)
  muCushSlip: 0.25,     // rise of rail friction per unit of (slip along the nose / approach speed) above muCushSlip0
  muCushSlip0: 1.4,     // ratio of slip along the nose to approach speed below which rail friction stays muCushM. 1.4 lets reverse english at 30 deg grip (OpenBilliards' anchor: 8-10 deg narrower than no english; 7-9 at 1.4, 3-5 at 2); a rolling ball with no english reaches it from about 48 deg
  muCushMax: 0.6,       // cap on rail friction
  muSlateM: 0.2,        // ball-slate sliding friction during the impact (= muS)
  cushH: 0.635 * 2 * R, // cushion nose height (WPA: 63.5% of ball diameter)
  cueM: 19*0.0283495,   // cue mass, kg (19 oz; withCueBuild sets 7-22: jump cues 9-10, the rest 18-21)
  cueOz: 19,
  eTip: 0.75,           // leather tip restitution (Alciatore: 0.71-0.75; the hard tip, see TIPS)
  endMass: 0.008,       // effective cue end mass for squirt, kg (standard shaft, see CUES)
  miscue: 0.5,          // max tip offset / R before miscue (tip friction ~0.6, Cross 2021 bound)
  L: TABLE_SIZES['9ft'].L, W: TABLE_SIZES['9ft'].W,
  size: '9ft',
  cloth: 't860',
  cue: 'standard',
  tip: 'hard',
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
 * A new Params with another table's bed. Build its table again with `buildTable`: a `Table` does not follow its params.
 * @param {Params} params @param {TableSize} size @returns {Params}
 */
export function withTableSize(params, size) {
  const b = TABLE_SIZES[size];
  if (!b) throw new Error(`unknown table size ${size}`);
  return Object.freeze({ ...params, L: b.L, W: b.W, size });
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
  if (!(/** @type {readonly number[]} */ (CUE_WEIGHTS)).includes(oz)) throw new Error(`cue weight ${oz} oz is not one of ${CUE_WEIGHTS.join(', ')}`);
  return Object.freeze({ ...params, cueM: oz*OZ, cueOz: oz });
}

/** Cue weights a cue build may have, ounces: a 40 in jump cue at 8 up to a 21 oz break cue. */
export const CUE_OZ_RANGE = /** @type {const} */ ([7, 22]);
/**
 * A new Params for a whole cue: its shaft's endmass, its tip's restitution and miscue limit, its weight,
 * and how much of the slate's rebound a ball struck down into the bed keeps (`jumpKeep`, see DEFAULT_PARAMS).
 * @param {Params} params @param {Pick<CueBuild, 'shaft' | 'tip' | 'oz' | 'jumpKeep'>} c @returns {Params}
 */
export function withCueBuild(params, c) {
  const s = CUES[c.shaft], t = TIPS[c.tip];
  if (!s) throw new Error(`unknown cue shaft ${c.shaft}`);
  if (!t) throw new Error(`unknown cue tip ${c.tip}`);
  if (!(c.oz >= CUE_OZ_RANGE[0] && c.oz <= CUE_OZ_RANGE[1])) throw new Error(`cue weight ${c.oz} oz is outside ${CUE_OZ_RANGE.join('-')}`);
  if (!(c.jumpKeep > 0 && c.jumpKeep <= 1)) throw new Error(`jumpKeep ${c.jumpKeep} is outside (0, 1]`);
  return Object.freeze({ ...params, endMass: s.endMass, cue: c.shaft, eTip: t.eTip, miscue: t.miscue, tip: c.tip, cueM: c.oz*OZ, cueOz: c.oz, jumpKeep: c.jumpKeep });
}

/**
 * Centre-ball launch speed for a cue speed: impulse-momentum with tip restitution, the
 * offset-free case of `strike`. The power readout uses this instead of its own formula.
 * @param {Params} p @param {number} V
 */
export const centreBallSpeed = (p, V) => V * (1 + p.eTip) / (1 + p.m / p.cueM);
