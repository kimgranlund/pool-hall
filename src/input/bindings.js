// Every key and pointer binding, once. The keyboard dispatches from this table (keys.js), the replay keys are
// read from it (replayKey, below), the help list in Settings and the key legend at the top of the window are generated from it
// (helpHtml, legendHtml), and the step sizes in the help are printed from the constants the keys use.
// tests/bindings.test.js checks that no two contexts claim one key, that the keys handled elsewhere (replay,
// player mode, the call key) answer to exactly the keys listed here, and that index.html holds no hand-written copy.
//
// dt strings: {shift} {stroke} print the platform's modifier name; [X] prints X as a key, and [x@] prints the key at
// US position x on this keyboard's layout (keyAt reads letter keys by position).

import { CUE_STEP, FINE, REPLAY_RATES, REPLAY_SCRUB, STEP } from './gestures.js';

/**
 * A key the shot keys act on. Every one has a handler in keys.js (a typed record, so a missing one fails the type check).
 * @typedef {'aimLeft' | 'aimRight' | 'tipUp' | 'tipDown' | 'tipLeft' | 'tipRight' | 'angleDown' | 'angleUp'
 *   | 'powerUp' | 'powerDown' | 'shoot' | 'callBall' | 'callPocket' | 'cueUp' | 'cueDown' | 'cueLeft' | 'cueRight'} ShotAction
 */
/** @typedef {'undo' | 'redo'} ModAction */
/** @typedef {'toggle' | 'slower' | 'faster'} ReplayAction what a replay key does at any time */
/** @typedef {'pause' | 'back' | 'forward' | 'stop'} ReplayingAction what a key does while a replay runs */
/** @typedef {import('../contracts').ToolState['tool'] | 'fine'} LegendKey */
/**
 * @typedef {{ ctx: 'shot', keys: Readonly<Record<string, ShotAction>>, help: string, dt?: string }
 *   | { ctx: 'mod', keys: Readonly<Record<string, ModAction>>, help: string, dt?: string, notMac?: readonly string[] }
 *   | { ctx: 'replay', keys: Readonly<Record<string, ReplayAction>>, help: string, dt?: string }
 *   | { ctx: 'replaying', keys: Readonly<Record<string, ReplayingAction>>, help: string, dt?: string }
 *   | { ctx: 'cancel' | 'player' | 'controls' | 'sound', keys: readonly string[], help: string, dt?: string }
 *   | { ctx: 'hold', keys: readonly string[], help: string, dt: string, legend: { k: LegendKey, text: string } }
 *   | { ctx: 'pointer' | 'note', dt: string, help: string, legend?: { k: LegendKey, text: string } }} Binding
 */

/** KeyboardEvent.key, lower-cased for letters, as the table writes it; ' ' is Space. */
export const keyOf = (/** @type {string} */ key) => key.toLowerCase();
/**
 * The game key a press means. Letter keys are read by where they sit (KeyboardEvent.code), named by the letter at
 * that place on a US keyboard, so W A S D, I J K L, Q E and R F keep their shape on AZERTY, Dvorak or any layout
 * (issue #20). Every other key is read by its character. The undo and redo shortcuts (the 'mod' row) are read by
 * character instead, as the system's own Cmd/Ctrl+Z is.
 * @param {{ key: string, code?: string }} e
 */
export const keyAt = e => { const m = /^Key([A-Z])$/.exec(e.code ?? ''); return m ? m[1].toLowerCase() : keyOf(e.key); };

/** The letter each US key position prints on this keyboard, from navigator.keyboard.getLayoutMap or learnt from presses. */
const layout = /** @type {Map<string, string>} */ (new Map());
/**
 * Record what a key position prints on this layout ('KeyQ' -> 'a' on AZERTY). Returns true when the help changes.
 * @param {string} code @param {string} key
 */
export function learnKey(code, key) {
  const m = /^Key([A-Z])$/.exec(code);
  if (!m || key.length !== 1 || key === ' ') return false;
  const k = key.toLowerCase(), was = layout.get(m[1].toLowerCase()) ?? m[1].toLowerCase();
  layout.set(m[1].toLowerCase(), k);
  return k !== was;
}
/** The letter printed on the key at a US position, upper-cased for a key cap. @param {string} k a-z */
export const capAt = k => (layout.get(k) ?? k).toUpperCase();

/** A number as the help prints it: no trailing zeros. @param {number} x */
const num = x => String(Number(x.toPrecision(3)));
const deg = (/** @type {number} */ r) => num(r*180/Math.PI);
const FRACTION = /** @type {Record<number, string>} */ ({ 0.25: '¼', 0.5: '½', 0.75: '¾', 1: '1' });

/** @type {readonly Binding[]} */
export const BINDINGS = Object.freeze(/** @type {Binding[]} */ ([
  { ctx: 'pointer', dt: 'Drag on the table', help: 'Aim: drag anywhere to turn the cue around the cue ball, as far as the pointer turns around it. The cue never jumps to the pointer, and a click alone leaves the aim where it is. Close to the cue ball the aim turns no faster than it does a hand\'s width away', legend: { k: 'aim', text: 'Drag: turn the aim' } },
  { ctx: 'pointer', dt: '{shift} + drag', help: 'Fine: one tenth of the pointer\'s movement for aim, cue angle and the spin and power controls; press it during a stroke drag for a fine stroke', legend: { k: 'fine', text: '{shift} fine ×0.1' } },
  { ctx: 'note', dt: 'Hold {stroke} + {shift}', help: 'Show the cue ball face and cue angle beside the cue ball. Option (Alt) is not used: in Claude\'s artifact viewer it opens commenting' },
  { ctx: 'pointer', dt: '{stroke} + {shift} + drag', help: 'Spin: where the tip meets the ball', legend: { k: 'spin', text: '{stroke}+{shift} spin' } },
  { ctx: 'hold', keys: ['v'], dt: '[v@] + drag', help: 'Cue angle: drag up to raise the butt ([q@] and [e@] step it too)', legend: { k: 'angle', text: '[v@]+drag: cue angle' } },
  { ctx: 'pointer', dt: '{stroke} + drag', help: 'Stroke: drag away from where you pressed, in any direction; the distance is the power. Release to shoot; back to the start, Esc or letting go of {stroke} first cancels', legend: { k: 'power', text: '{stroke} drag: stroke, release to shoot' } },
  { ctx: 'pointer', dt: 'Touch: pull back on the cue', help: 'On a touch screen, press on the cue behind the cue ball and pull back along it; the pull is the power. Let go to shoot; slide back to the start to call it off' },
  { ctx: 'hold', keys: ['c'], dt: '[c@] + click a ball', help: 'Call that ball; click a pocket ring to call the pocket', legend: { k: 'call', text: '[c@]+click: call a ball' } },
  { ctx: 'pointer', dt: 'Touch: tap a ball, then a pocket', help: 'On a phone in full screen, a tap on a ball aims at it full; a tap on a pocket then aims the cut that pots it there. A drag turns the aim finer the farther your finger is from the cue ball; the ‹ › buttons with the controls turn it 0.05° a tap' },
  { ctx: 'pointer', dt: 'Touch: tap the cue ball', help: 'On a phone in full screen, open the spin control beside the cue ball, with Stop, Follow, Draw, Left and Right (tap one again for more); tap anywhere else to close it' },
  { ctx: 'pointer', dt: 'Ball in hand: drag the cue ball', help: 'Place it anywhere the rules allow; it never lands on another ball' },
  { ctx: 'shot', keys: { arrowleft: 'aimLeft', arrowright: 'aimRight' }, help: `Aim ${deg(STEP.aim)}° a press (${deg(STEP.aim*FINE)}° with Shift)` },
  { ctx: 'shot', keys: { w: 'tipUp', a: 'tipLeft', s: 'tipDown', d: 'tipRight' }, help: 'Move the cue tip on the ball' },
  { ctx: 'shot', keys: { q: 'angleDown', e: 'angleUp' }, help: `Lower or raise the cue ${num(STEP.elevation)}° (${num(STEP.elevation*FINE)}° with Shift)` },
  { ctx: 'shot', keys: { r: 'powerUp', f: 'powerDown', arrowup: 'powerUp', arrowdown: 'powerDown' }, help: 'More or less power' },
  { ctx: 'pointer', dt: 'Power bar', help: 'Drag down to load power, release to shoot. A click alone does nothing; Esc or a push back to the top calls it off' },
  { ctx: 'shot', keys: { ' ': 'shoot', enter: 'shoot' }, dt: '[Space] or [Enter]', help: 'Shoot at the loaded power. In a drill, after a shot, set up the next one' },
  { ctx: 'cancel', keys: ['escape'], help: 'Call off a stroke being loaded' },
  { ctx: 'shot', keys: { b: 'callBall' }, help: 'Call the next ball by number (with Shift, the one before) when the game asks for a called ball. After the last comes "from your aim" again' },
  { ctx: 'shot', keys: { o: 'callPocket' }, help: 'Call the next pocket clockwise round the table (with Shift, back the other way). After the last comes "from your aim" again' },
  { ctx: 'shot', keys: { i: 'cueUp', j: 'cueLeft', k: 'cueDown', l: 'cueRight' }, help: `Ball in hand: move the cue ball ${num(CUE_STEP*100)} cm up, left, down or right on the screen (${num(CUE_STEP*FINE*1000)} mm with Shift)` },
  { ctx: 'pointer', dt: 'Spin control (spin button)', help: 'Shown by the spin button in the toolbar, and from the start on a touch screen. The cue ball seen down the cue: press or drag on it for the tip. Drag the knob on its rim, or scroll with two fingers over it (two fingers on a touch screen), to raise or lower the cue; the ball tilts with the angle. The cloth shows while you hover or swipe' },
  { ctx: 'note', dt: 'End of a rack or match', help: 'A card over the table gives the result, the score in the race and each player\'s match stats, with Next rack (Rematch once the race is won, Go again after a drill), Undo shot, New match and Change game. Enter takes the next step; Esc or × hides the card so you can look at the table' },
  { ctx: 'note', dt: 'After each shot', help: 'Spin returns to a centre hit; the cue angle stays' },
  { ctx: 'mod', keys: { z: 'undo', y: 'redo' }, notMac: ['y'], dt: '{stroke} + [Z]', help: 'Undo; add Shift to redo (Ctrl + Y also redoes off a Mac)' },
  { ctx: 'replay', keys: { p: 'toggle' }, help: 'Replay the last shot; again to stop. The Replay button in the toolbar does the same; the scrub bar and speeds show beside the table while a replay runs' },
  { ctx: 'replay', keys: { '[': 'slower', ']': 'faster' }, dt: '[[] []]', help: `Replay speed (${REPLAY_RATES.map(r => `${FRACTION[r] ?? num(r)}×`).join(', ')})` },
  { ctx: 'replaying', keys: { ' ': 'pause', arrowleft: 'back', arrowright: 'forward', escape: 'stop' }, dt: 'During a replay', help: `[Space] pauses, [←] [→] scrub ${FRACTION[REPLAY_SCRUB] ?? num(REPLAY_SCRUB)} s, [Esc] returns to the table` },
  { ctx: 'player', keys: ['\\'], dt: '[\\] or the full-screen button', help: 'Player mode: the game alone, full screen where the browser allows it (on an iPhone it fills the window). [Esc] leaves browser full screen; [\\] or the button leaves player mode. A link ending in #play opens in it' },
  { ctx: 'controls', keys: ['h'], dt: '[h@], or a tap on the table', help: 'Phone held upright in player mode, with the table filling the screen: show or hide the score line and the toolbar. They hide again when you aim, place the cue ball or start a stroke' },
  { ctx: 'sound', keys: ['m'], help: 'Sound on or off: the balls, cushions, pockets and cue. Volume is in Settings, Aim & view' },
  { ctx: 'note', dt: 'Keys button', help: 'Shows the key legend at the top of the window; it also shows by itself while a modifier is held' },
  { ctx: 'note', dt: 'Toolbar', help: 'Under the table (down the left side on a phone on its side): Settings, Full screen; Keys, Spin and power, Playback speed (steps through the speeds in Settings), Replay, Copy link; Restart, Undo, Redo. Hover or tab to a button to see its name. Holding {stroke} shows the power bar while the spin and power controls are hidden' },
  { ctx: 'note', dt: 'Upright phone or tall window', help: 'The table turns on its side when that makes it at least 15% longer (5% on a tablet held upright, and on a phone held upright unless that makes it more than 15% shorter), with the head end at the bottom; the trays stay under it' },
]));

/**
 * One context's key lookup: the key as keyAt names it (a letter by its US position) to its action. Throws at load if two rows claim one key.
 * @template {string} A @param {'shot' | 'replay' | 'replaying'} ctx @returns {Map<string, A>}
 */
function lookup(ctx) {
  /** @type {Map<string, A>} */ const m = new Map();
  for (const b of BINDINGS) if (b.ctx === ctx) for (const [k, a] of Object.entries(b.keys)) {
    if (m.has(k)) throw new Error(`bindings: key ${JSON.stringify(k)} is bound twice in ${ctx}`);
    m.set(k, /** @type {A} */ (a));
  }
  return m;
}
/** @type {Map<string, ShotAction>} */ export const SHOT_KEYS = lookup('shot');
/** @type {Map<string, ReplayAction>} */ export const REPLAY_KEYS = lookup('replay');
/** @type {Map<string, ReplayingAction>} */ export const REPLAYING_KEYS = lookup('replaying');

/** @typedef {{ active: boolean, t: number, duration: number, rate: number, paused: boolean }} ReplayState */
/** @typedef {{ do: 'play' | 'stop' | 'pause' | 'resume' } | { do: 'rate', rate: number } | { do: 'seek', fraction: number } | { do: 'block' } | null} ReplayCommand */
/**
 * What a key does to the replay, by the replay rows above. At any time: play the last shot or stop one running,
 * step the rate. While a replay runs: pause or resume, scrub, stop, and every other key is blocked ('block').
 * null: not a replay key, so the normal shot keys apply.
 * @param {string} key the key as keyAt names it @param {ReplayState} s @param {number} count shots kept @returns {ReplayCommand}
 */
export function replayKey(key, s, count) {
  const k = keyOf(key), any = REPLAY_KEYS.get(k);
  if (any === 'toggle') return s.active ? { do: 'stop' } : count > 0 ? { do: 'play' } : null;
  if (any === 'slower' || any === 'faster') {
    const i = REPLAY_RATES.indexOf(s.rate), at = i < 0 ? REPLAY_RATES.length - 1 : i;
    const j = Math.max(0, Math.min(REPLAY_RATES.length - 1, at + (any === 'faster' ? 1 : -1)));
    return { do: 'rate', rate: REPLAY_RATES[j] };
  }
  if (!s.active) return null;
  const run = REPLAYING_KEYS.get(k);
  if (run === 'pause') return { do: s.paused ? 'resume' : 'pause' };
  if (run === 'stop') return { do: 'stop' };
  if ((run === 'back' || run === 'forward') && s.duration > 0) {
    const t = s.t + (run === 'forward' ? REPLAY_SCRUB : -REPLAY_SCRUB);
    return { do: 'seek', fraction: Math.max(0, Math.min(1, t/s.duration)) };
  }
  return { do: 'block' };
}

/** @param {string} k */
const keyName = k => ({ ' ': 'Space', arrowleft: '←', arrowright: '→', arrowup: '↑', arrowdown: '↓', enter: 'Enter', escape: 'Esc' })[k] ?? (/^[a-z]$/.test(k) ? `${k}@` : k.toUpperCase());
const esc = (/** @type {string} */ s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
/** {stroke} {shift} and [X] to key markup; the view's setKeyNames prints the platform's names. @param {string} s */
export const keyMarkup = s => esc(s).replace(/\{(stroke|shift)\}/g, (_, k) => `<kbd data-key="${k}">${({ stroke: 'Ctrl', shift: 'Shift' })[/** @type {'stroke'} */ (k)]}</kbd>`)
  .replace(/\[(\]|[^\]]+)\]/g, (_, k) => `<kbd>${/^[a-z]@$/.test(k) ? esc(capAt(k[0])) : k}</kbd>`);

/** The help term for a row: its dt, or its keys as key caps. @param {Binding} b */
export function termOf(b) {
  if (b.dt) return b.dt;
  const keys = !('keys' in b) ? [] : Array.isArray(b.keys) ? /** @type {readonly string[]} */ (b.keys) : Object.keys(b.keys);
  const caps = keys.map(k => `[${keyName(k)}]`);
  // the arrows as a pair with their letters: "R F or ↑ ↓"
  const letters = caps.filter(c => /^\[([a-z]@|[A-Z\\[\]])\]$/.test(c)), rest = caps.filter(c => !letters.includes(c));
  return letters.length && rest.length ? `${letters.join(' ')} or ${rest.join(' ')}` : caps.join(' ');
}

/** The Settings help list, as `<dt>`/`<dd>` markup. @param {readonly Binding[]} [rows] */
export const helpHtml = (rows = BINDINGS) => rows.map(b => `<dt>${keyMarkup(termOf(b))}</dt><dd>${keyMarkup(b.help)}</dd>`).join('');
/** The key legend at the top of the window: the rows that name a drag tool. @param {readonly Binding[]} [rows] */
export const legendHtml = (rows = BINDINGS) => rows.flatMap(b => 'legend' in b && b.legend ? [`<span data-k="${b.legend.k}">${keyMarkup(b.legend.text)}</span>`] : []).join('\n');
