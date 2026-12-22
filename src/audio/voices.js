// The synthesized voices: one recipe per sound kind, built as modal synthesis (van den Doel and Pai): a contact is a
// short force pulse into a few damped resonances. The pulse's length sets which resonances it can reach: a half-sine
// pulse of length T has almost no energy above about 1.5/T, so a ball click (about 0.25 ms) rings the ball's high modes
// and a cue tip (about 1 ms) mostly does not. Hertz contact makes T fall as speed to the -1/5, so a harder hit is
// brighter as well as louder. The band centres and envelopes are listening targets
// informed by the reference clips (`src/audio/CONTEXT.md`).
//
// Imports nothing: the numbers are computed here, the nodes are made by the caller's context.

/** @typedef {import('../contracts').SoundKind} SoundKind */

/**
 * One recipe. `modes`: frequency Hz, decay time constant s, weight. `T`: pulse length at 1 m/s, s (scaled by speed^-1/5).
 * `bursts`: noise-driven resonances [centre Hz, bandwidth Hz, onset ms, decay ms, weight].
 * Delayed bursts are internal contacts with a liner or floor, never extra game events.
 * `attack`: target RMS of the first three milliseconds at full speed before peak control.
 * `ref`: the speed, m/s, that plays at full level; `floor`: the quietest level, dB, any audible contact gets.
 * @typedef {{ modes: [number, number, number][], T: number, bursts: [number, number, number, number, number][], attack: number, ref: number, floor: number }} Recipe
 */

/** @type {Record<SoundKind, Recipe>} */
export const RECIPES = {
  // The pressure pulse is very short. The first few milliseconds carry a broader band around 2–3 kHz.
  ball: { attack: 0.94, T: .00028, ref: 5, floor: -42,
    modes: [[2450, .00125, 1.25], [1520, .0008, .32], [4100, .00055, 1.2]],
    bursts: [[2180, 900, 0, 2.75, .68], [1750, 850, .36, 2.8, .24], [4900, 3000, 0, .54, .065]] },
  // Rubber spreads the load into the wood. The jaw has less rubber behind the contact.
  cushion: { attack: 0.21, T: .003, ref: 4, floor: -44,
    modes: [[160, .020, .26], [420, .014, .38], [1250, .005, .19]],
    bursts: [[420, 440, 0, 3.2, .31], [220, 215, 0, 8, .19], [960, 720, 0, 1.7, .12]] },
  jaw: { attack: 0.39, T: .0015, ref: 3, floor: -40,
    modes: [[290, .009, .28], [735, .005, .41], [1600, .002, .39]],
    bursts: [[890, 650, 0, 3.4, .44], [420, 330, 1, 6, .24], [2130, 1300, 0, 1, .16]] },
  // Lip, hollow liner and a much quieter settling tap.
  pocket: { attack: 0.4, T: .004, ref: 3, floor: -30,
    modes: [[110, .021, .19], [215, .013, .34], [365, .006, .28]],
    bursts: [[940, 560, 0, 3.6, .33], [475, 360, 1, 6, .21], [2050, 1000, 0, 1.6, .28],
      [520, 290, 72, 4.7, .24], [220, 200, 74, 9, .18], [880, 640, 153, 4, .08]] },
  // A ball falling from the bed onto the floor.
  off: { attack: 0.38, T: .003, ref: 4, floor: -24,
    modes: [[82, .043, .28], [157, .022, .3], [520, .008, .24]],
    bursts: [[490, 420, 0, 6, .42], [160, 170, 2, 22, .21], [1240, 970, 0, 2, .22], [440, 320, 184, 6, .17]] },
  // Cue tip contact lasts about 1 ms. The shaft and table continue to vibrate after the leather releases.
  strike: { attack: 0.76, T: .001, ref: 6, floor: -36,
    modes: [[265, .007, .26], [545, .003, .85], [890, .002, .65]],
    bursts: [[610, 680, 0, 3.1, .64], [290, 320, .7, 12, .16], [1090, 820, .42, 3, .18],
      [4650, 3200, 0, .78, .15]] },
  miscue: { attack: 0.41, T: .0006, ref: 6, floor: -30,
    modes: [[2450, .0018, .4], [760, .003, .31]],
    bursts: [[3100, 2600, 0, 13, .22], [1330, 1000, 0, 3, .26], [2400, 1100, 16, 1.6, .35]] },
  land: { attack: 0.32, T: .0006, ref: 3, floor: -40,
    modes: [[154, .015, .25], [395, .006, .29], [1020, .002, .31]],
    bursts: [[770, 680, 0, 3.6, .5], [300, 260, .6, 9, .21], [1720, 830, 0, 1.2, .2]] },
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
 */
export function voiceOf(kind, speed) {
  const r = RECIPES[kind], T = pulseLength(r, speed), level = levelOf(r, speed);
  const partials = r.modes.map(([f, decay, w]) => ({ f, decay, amp: level*w*pulseGain(f, T) }));
  // A glancing click excites a narrower, lower band than a head-on break.
  const colour = Math.pow(r.T / T, kind === 'ball' ? .48 : .28);
  const bursts = r.bursts.map(([f, width, delay, decay, weight]) => ({
    f: f*colour, width: width*colour, delay: delay/1000, decay: decay/1000, amp: weight*level
  }));
  const length = Math.max(...partials.map(p => 7*p.decay), ...bursts.map(b => b.delay + 7*b.decay));
  return { partials, bursts, length };
}

/**
 * Synthesize one dry impact. A damped resonator driven by a brief, irregular force produces
 * a band of frequencies around each material resonance. The same event repeats in replay.
 * @param {SoundKind} kind @param {number} speed @param {number} rate @param {number} [seed]
 */
export function contact(kind, speed, rate, seed = 1) {
  const { partials, bursts, length } = voiceOf(kind, speed);
  const data = new Float32Array(Math.ceil(rate*length));
  let state = Math.imul(seed + 1, 0x9e3779b9) || 1;
  for (const {f, decay, amp} of partials) {
    // Recursive sine with exponential decay. No oscillator nodes per mode on the break.
    const w = 2*Math.PI*f/rate, r = Math.exp(-1/(rate*decay)), a = 2*r*Math.cos(w);
    let y = 0, prev = -amp*Math.sin(w)/r;
    for (let i = 0; i < rate*7*decay; i++) {
      data[i] += y;
      const next = a*y - r*r*prev;
      prev = y; y = next;
    }
  }
  for (const band of bursts) {
    const f = Math.min(band.f, rate*.42);
    const w = 2*Math.PI*f/rate, alpha = Math.sin(w)*band.width/(2*f);
    // Constant-peak bandpass. Normalize the noise power for bandwidth and sample rate.
    const b = alpha/(1+alpha), a1 = 2*Math.cos(w)/(1+alpha), a2 = (1-alpha)/(1+alpha);
    const end = Math.ceil((band.delay + 7*band.decay)*rate), fall = Math.exp(-1/(rate*band.decay));
    let gain = band.amp*Math.sqrt(6*b)*b, x1 = 0, x2 = 0, y1 = 0, y2 = 0, z1 = 0, z2 = 0;
    for (let i = Math.round(band.delay*rate); i < end; i++) {
      state ^= state << 13; state ^= state >>> 17; state ^= state << 5;
      const x = state/2147483648;
      const y = x - x2 + a1*y1 - a2*y2;
      // A second pass rolls off the top end of the crack and keeps low knocks out of the hiss band.
      const z = y - y2 + a1*z1 - a2*z2;
      x2 = x1; x1 = x; y2 = y1; y1 = y; z2 = z1; z1 = z;
      data[i] += z*gain;
      gain *= fall;
    }
  }
  // A randomly excited short band can be almost silent or exceptionally loud.
  // Anchor the attack to closing speed while leaving the decay and rebounds intact.
  const count = Math.round(.003*rate);
  let power = 0;
  for (let i = 0; i < count; i++) power += data[i]*data[i];
  const recipe = RECIPES[kind];
  const gain = Math.min(2.8, recipe.attack*levelOf(recipe, speed)/Math.sqrt(power/count));
  for (let i = 0; i < data.length; i++) {
    const x = data[i]*gain;
    data[i] = x/Math.sqrt(1 + .35*x*x);
  }
  return data;
}

// Delay between a ball dropping and touching a ball already in the pocket, seconds.
export const KNOCK = .05;

/** @param {Pick<import('../contracts').SoundEvent, 'ids' | 't'>} e */
export const contactSeed = e => Math.round(e.t*1e5) ^ ((e.ids[0] ?? 0) << 12) ^ ((e.ids[1] ?? 0) << 20);

/** @param {import('../contracts').SoundEvent} e @param {number} rate */
export function impacts(e, rate) {
  const seed = contactSeed(e);
  const parts = [{ delay: 0, samples: contact(e.kind, e.speed, rate, seed) }];
  if (e.kind === 'pocket' && (e.depth ?? 0) > 0) {
    parts.push({delay: KNOCK, samples: contact('ball', Math.min(2, e.speed*.7), rate, seed + 1)});
  }
  return parts;
}
