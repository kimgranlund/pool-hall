// The first-run lessons' hints, built from the bindings table: the rows each lesson's callout lists and the caps of the
// lit key strip, for each device (desk: mouse and keys; keys: keyboard alone; touch). Pure, tested without a DOM
// (tests/lessons.test.js). The view holds no copy of a binding (src/view/onboarding.js, setHints): every key named
// here is looked up in bindings.js by the action it does, so a rebinding changes the lessons too. The words for what
// each row does, and the touch gestures, are the lessons' own copy. Spec: the onboarding Claude Doc, Lesson catalogue.

import { BINDINGS, SHOT_KEYS, capAt } from './bindings.js';
import { FINE, STEP } from './gestures.js';

/** @typedef {import('../contracts').LessonKey} LessonKey */
/** @typedef {import('./bindings.js').ShotAction} ShotAction */
/** @typedef {import('../view/onboarding.js').LessonDevice} LessonDevice */
/** @typedef {import('../view/onboarding.js').LessonHints} LessonHints */
/** @typedef {import('../view/onboarding.js').LessonRow} LessonRow */
/** @typedef {import('../view/onboarding.js').StripCap} StripCap */
/**
 * A key a row names: a shot action (every key bound to it), the stroke or Shift modifier, or a held letter by the tool
 * its legend names ('hold:call' is C, 'hold:angle' is V).
 * @typedef {ShotAction | 'stroke' | 'shift' | 'hold:call' | 'hold:angle'} KeyRef
 */
/**
 * One row as the lessons write it. keys resolve through bindings.js; chip is the touch strip's short name for a gesture.
 * @typedef {{ keys?: readonly KeyRef[], chord?: boolean, gesture?: string, chip?: string, what: string }} RowSpec
 */

const num = (/** @type {number} */ x) => String(Number(x.toPrecision(3)));
const POWER = /** @type {const} */ (['powerUp', 'powerDown']), SHOOT = /** @type {const} */ (['shoot']);
const deg = num(STEP.aim*180/Math.PI), fine = num(STEP.aim*FINE*180/Math.PI);
const AIM_KEYS = /** @type {const} */ ([
  { keys: ['aimLeft','aimRight'], what: `Turn the cue ${deg}° per press.` },
  { keys: ['shift'], gesture: 'arrows', what: `Turn the cue ${fine}° per press.` },
]);
const AIM_TAPS = { gesture: 'Tap the 1.', chip: 'Tap the 1', what: 'Tap the marked corner.' };
const SHOOT_KEYS = /** @type {const} */ ([
  { keys: ['aimLeft','aimRight'], what: 'Aim.' }, { keys: POWER, what: 'Set power.' }, { keys: SHOOT, what: 'Shoot.' },
]);
const DRAW_KEYS = /** @type {const} */ ([
  { keys: ['tipDown'], what: 'Lower the tip.' }, { keys: POWER, what: 'Set power.' }, { keys: SHOOT, what: 'Shoot.' },
]);

/** Each lesson's rows, by device (spec, Lesson catalogue; desk lists the pointer way first, then its keys). @type {Readonly<Record<LessonKey, Readonly<Record<LessonDevice, readonly RowSpec[]>>>>} */
export const LESSON_ROWS = Object.freeze({
  'lesson-aim': {
    desk: [{ gesture: 'Drag on the table', what: 'Aim.' }, ...AIM_KEYS],
    keys: AIM_KEYS,
    touch: [AIM_TAPS],
  },
  'lesson-shoot': {
    desk: [{ keys: ['stroke'], gesture: 'drag away', what: 'Release to shoot.' }, ...SHOOT_KEYS],
    keys: SHOOT_KEYS,
    touch: [AIM_TAPS, { gesture: 'Pull back on the cue.', chip: 'Pull back', what: 'Release to shoot.' }],
  },
  'lesson-power': {
    desk: [{ keys: ['stroke'], gesture: 'drag away', what: 'Drag less for a softer shot.' }, { keys: POWER, what: 'Set power.' }, { keys: SHOOT, what: 'Shoot.' }],
    keys: [{ keys: POWER, what: 'Set power.' }, { keys: SHOOT, what: 'Shoot.' }],
    touch: [{ gesture: 'Pull back a little.', chip: 'Pull back', what: 'Release to shoot.' }],
  },
  'lesson-draw': {
    desk: [{ keys: ['stroke', 'shift'], chord: true, gesture: 'drag down', what: 'Lower the tip.' }, { gesture: 'Spin control', what: 'Press below centre.' }, ...DRAW_KEYS],
    keys: DRAW_KEYS,
    touch: [{ gesture: 'Tap the cue ball.', chip: 'Tap the cue ball', what: 'Tap Draw.' }, { gesture: 'Pull back on the cue.', chip: 'Pull back', what: 'Release to shoot.' }],
  },
  'lesson-angle': {
    desk: [{ keys: ['hold:angle'], gesture: 'drag up', what: 'Raise the cue.' }, { gesture: 'Drag the knob on the spin control’s rim', what: 'Adjust the cue angle.' }, { keys: ['angleUp', 'angleDown'], what: `Adjust by ${num(STEP.elevation)}° per press.` }],
    keys: [{ keys: ['angleUp', 'angleDown'], what: `Adjust by ${num(STEP.elevation)}° per press.` }],
    touch: [{ gesture: 'Tap the cue ball', chip: 'Tap the cue ball', what: 'Open the spin control.' }, { gesture: 'Drag the knob on its rim', chip: 'Rim knob', what: 'Raise the cue.' }],
  },
  'lesson-call': {
    desk: [{ gesture: 'Drag the cue ball', what: 'place it' }, { keys: ['hold:call'], gesture: 'click a ball', what: 'call it' }, { gesture: 'Click a pocket ring', what: 'call the pocket' }],
    keys: [{ keys: ['cueUp', 'cueLeft', 'cueDown', 'cueRight'], what: 'move the cue ball' }, { keys: ['callBall'], what: 'call the next ball' }, { keys: ['callPocket'], what: 'call the next pocket' }, { keys: SHOOT, what: 'Shoot.' }],
    touch: [{ gesture: 'Drag the cue ball', chip: 'Drag the cue ball', what: 'place it' }, { gesture: 'Next ball', chip: 'Next ball', what: 'Call the ball.' }, { gesture: 'Next pocket', chip: 'Next pocket', what: 'Call the pocket.' }],
  },
});

/** The strip's word under each key, by what it does. @type {Readonly<Record<KeyRef, string>>} */
const LABEL = Object.freeze({
  aimLeft: 'aim', aimRight: 'aim', tipUp: 'spin', tipDown: 'draw', tipLeft: 'spin', tipRight: 'spin',
  angleDown: 'lower', angleUp: 'raise', powerUp: 'power', powerDown: 'power', shoot: 'shoot',
  callBall: 'ball', callPocket: 'pocket', askPro: 'ask a pro', cueUp: 'place', cueDown: 'place', cueLeft: 'place', cueRight: 'place',
  stroke: 'stroke', shift: 'fine', 'hold:call': 'call', 'hold:angle': 'angle',
});

/** A key as its cap prints it: arrows as glyphs, letters as this layout prints them at that position. @param {string} k a key as bindings.js writes it */
export const capOf = k => ({ ' ': 'Space', arrowleft: '←', arrowright: '→', arrowup: '↑', arrowdown: '↓', enter: 'Enter', escape: 'Esc' })[k] ?? (/^[a-z]$/.test(k) ? capAt(k) : k.toUpperCase());

/** @param {'call' | 'angle'} tool the held letter whose legend names this tool */
const holdKey = tool => {
  const b = BINDINGS.find(r => r.ctx === 'hold' && r.legend.k === tool);
  if (!b || b.ctx !== 'hold') throw new Error(`lessons: no held key for ${tool} in bindings.js`);
  return b.keys[0];
};

/**
 * The caps a key ref names, in the bindings table's order. A shot action no key is bound to throws: a lesson must not
 * teach a key that does nothing. @param {KeyRef} ref @param {{ stroke: string }} names
 */
export function capsOf(ref, names) {
  if (ref === 'stroke') return [names.stroke];
  if (ref === 'shift') return ['Shift'];
  if (ref === 'hold:call' || ref === 'hold:angle') return [capOf(holdKey(ref === 'hold:call' ? 'call' : 'angle'))];
  const caps = [...SHOT_KEYS].filter(([, a]) => a === ref).map(([k]) => capOf(k));
  if (!caps.length) throw new Error(`lessons: no key is bound to ${ref}`);
  return caps;
}

/**
 * The hints for one device: each lesson's rows with their caps, and the strip of every cap (or, on touch, every
 * gesture chip) the lessons use, each with the lessons it is lit in.
 * @param {LessonDevice} device @param {{ stroke: string }} names the platform's name for the stroke key (Cmd or Ctrl)
 * @returns {LessonHints}
 */
export function lessonHints(device, names) {
  /** @type {Map<string, StripCap & { lessons: LessonKey[] }>} */ const strip = new Map();
  /** @param {string} cap @param {string} label @param {LessonKey} key @param {boolean} gesture */
  const lit = (cap, label, key, gesture) => {
    const s = strip.get(cap) ?? { cap, label, lessons: [], ...(gesture ? { gesture: true } : {}) };
    if (!s.lessons.includes(key)) s.lessons.push(key);
    strip.set(cap, s);
  };
  const rows = /** @type {Record<LessonKey, LessonRow[]>} */ ({});
  for (const key of /** @type {LessonKey[]} */ (Object.keys(LESSON_ROWS))) {
    rows[key] = LESSON_ROWS[key][device].map(r => {
      const keys = (r.keys ?? []).flatMap(ref => capsOf(ref, names).map(cap => (lit(cap, LABEL[ref], key, false), cap)));
      if (r.chip) lit(r.chip, '', key, true);
      return { ...(keys.length ? { keys } : {}), ...(r.chord ? { chord: true } : {}), ...(r.gesture ? { gesture: r.gesture } : {}), what: r.what };
    });
  }
  return { rows, strip: [...strip.values()] };
}

/**
 * The cap a key event presses in the strip and callout, or null. Letters are read by position (keyAt), as the game reads them.
 * @param {string} key KeyboardEvent.key @param {string} at the key as keyAt names it @param {{ stroke: string }} names @param {boolean} mac
 */
export function capOfEvent(key, at, names, mac) {
  if (key === 'Shift') return 'Shift';
  if (key === (mac ? 'Meta' : 'Control')) return names.stroke;
  if (key === 'Control' || key === 'Meta' || key === 'Alt') return null;
  return capOf(at);
}
