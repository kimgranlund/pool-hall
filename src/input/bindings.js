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
 *   | 'powerUp' | 'powerDown' | 'shoot' | 'callBall' | 'callPocket' | 'askPro' | 'cueUp' | 'cueDown' | 'cueLeft' | 'cueRight'} ShotAction
 */
/** @typedef {'undo' | 'redo'} ModAction */
/** @typedef {'toggle' | 'slower' | 'faster'} ReplayAction what a replay key does at any time */
/** @typedef {'pause' | 'back' | 'forward' | 'stop'} ReplayingAction what a key does while a replay runs */
/** @typedef {import('../contracts').ToolState['tool'] | 'fine'} LegendKey */
/**
 * @typedef {({ ctx: 'shot', keys: Readonly<Record<string, ShotAction>>, help: string, dt?: string }
 *   | { ctx: 'mod', keys: Readonly<Record<string, ModAction>>, help: string, dt?: string, notMac?: readonly string[] }
 *   | { ctx: 'replay', keys: Readonly<Record<string, ReplayAction>>, help: string, dt?: string }
 *   | { ctx: 'replaying', keys: Readonly<Record<string, ReplayingAction>>, help: string, dt?: string }
 *   | { ctx: 'cancel' | 'player' | 'controls' | 'sound', keys: readonly string[], help: string, dt?: string }
 *   | { ctx: 'hold', keys: readonly string[], help: string, dt: string, legend: { k: LegendKey, text: string } }
 *   | { ctx: 'pointer' | 'note', dt: string, help: string, legend?: { k: LegendKey, text: string } }) & {topic?: string}} Binding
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
  { topic: 'Aim and place the cue ball', ctx: 'pointer', dt: 'Click or tap an object ball', help: 'Aim at the centre of the ball. Click or tap a pocket to aim the cut. Use the call controls to call the shot.' },
  { ctx: 'pointer', dt: 'Drag on the table', help: 'Turn the cue. Drag farther from the cue ball for finer aim. A click or tap on empty cloth leaves the aim unchanged.', legend: { k: 'aim', text: 'Drag: turn the aim' } },
  { ctx: 'shot', keys: { arrowleft: 'aimLeft', arrowright: 'aimRight' }, help: `Aim ${deg(STEP.aim)}° per press (${deg(STEP.aim*FINE)}° with Shift).` },
  { ctx: 'pointer', dt: '{shift} + drag', help: 'Move one tenth as far to adjust aim, spin, cue angle or power.', legend: { k: 'fine', text: '{shift} fine ×0.1' } },
  { ctx: 'pointer', dt: 'Drag the cue ball', help: 'With ball in hand, place the cue ball where the rules allow.' },
  { ctx: 'shot', keys: { i: 'cueUp', j: 'cueLeft', k: 'cueDown', l: 'cueRight' }, help: `With ball in hand, move the cue ball ${num(CUE_STEP*100)} cm up, left, down or right on the screen (${num(CUE_STEP*FINE*1000)} mm with Shift).` },
  { topic: 'Call a shot', ctx: 'hold', keys: ['c'], dt: '[c@] + click a ball', help: 'Call the ball. Click a pocket ring to call the pocket.', legend: { k: 'call', text: '[c@]+click: call a ball' } },
  { ctx: 'shot', keys: { b: 'callBall' }, help: 'Call the next ball by number. Hold Shift to go back. Cycle past the last ball to clear the selection.' },
  { ctx: 'shot', keys: { o: 'callPocket' }, help: 'Call the next pocket. Hold Shift to go back. Cycle past the last pocket to clear the selection.' },
  { topic: 'Ask a pro', ctx: 'shot', keys: { g: 'askPro' }, help: 'Show the shot the pro computer would play. Press again to hide it. Your aim stays as you set it.' },
  { topic: 'Power and shooting', ctx: 'pointer', dt: '{stroke} + drag', help: 'Drag farther for more power. Release the mouse button to shoot. Release {stroke} first to cancel. For finer power, press {shift} after the cue starts moving.', legend: { k: 'power', text: '{stroke} drag: stroke, release to shoot' } },
  { ctx: 'pointer', dt: 'Pull back on the cue', help: 'Pull farther for more power. Release to shoot. Slide back to the start to cancel.' },
  { ctx: 'shot', keys: { r: 'powerUp', f: 'powerDown', arrowup: 'powerUp', arrowdown: 'powerDown' }, help: 'Increase or decrease power.' },
  { ctx: 'shot', keys: { ' ': 'shoot', enter: 'shoot' }, dt: '[Space] or [Enter]', help: 'Shoot at the set power. After a drill shot, advance to the next shot.' },
  { ctx: 'pointer', dt: 'Power bar', help: 'Drag down to set power. Release to shoot. Drag back to the top to cancel.' },
  { ctx: 'cancel', keys: ['escape'], help: 'Cancel the stroke before you release.' },
  { topic: 'Spin and cue angle', ctx: 'note', dt: 'Hold {stroke} + {shift}', help: 'Show the cue ball and cue angle beside the shot.' },
  { ctx: 'pointer', dt: '{stroke} + {shift} + drag', help: 'Move the cue tip to set spin. Hold both keys before you drag.', legend: { k: 'spin', text: '{stroke}+{shift} spin' } },
  { ctx: 'shot', keys: { w: 'tipUp', a: 'tipLeft', s: 'tipDown', d: 'tipRight' }, help: 'Move the cue tip on the cue ball.' },
  { ctx: 'hold', keys: ['v'], dt: '[v@] + drag', help: 'Drag up to raise the cue. Drag down to lower it.', legend: { k: 'angle', text: '[v@]+drag: cue angle' } },
  { ctx: 'shot', keys: { q: 'angleDown', e: 'angleUp' }, help: `Lower or raise the cue by ${num(STEP.elevation)}° (${num(STEP.elevation*FINE)}° with Shift).` },
  { ctx: 'pointer', dt: 'Spin control', help: 'If the panel is hidden, select Show spin, cue angle and power on the toolbar. Drag on the ball to set spin. Drag the handle on the rim or scroll over the ball to change the cue angle.' },
  { ctx: 'pointer', dt: 'Tap the cue ball', help: 'In portrait Player mode with Phone layout on, open the spin control. Stop centres the tip. Tap Draw, Follow, Left or Right again to switch strength. Tap outside to close.' },
  { ctx: 'note', dt: 'After each shot', help: 'Spin returns to a centre hit. The cue angle stays set.' },
  { topic: 'Results and history', ctx: 'note', dt: 'Results', help: 'Press [Enter] for the main action. Press [Esc] or select × to hide the result and inspect the table.' },
  { ctx: 'mod', keys: { z: 'undo', y: 'redo' }, notMac: ['y'], dt: '{stroke} + [Z]', help: 'Restore the previous table and score. Add {shift} to redo. Outside macOS, you can also redo with [Ctrl] + [Y].' },
  { topic: 'Replay', ctx: 'replay', keys: { p: 'toggle' }, help: 'Replay the last shot. Press again to stop.' },
  { ctx: 'replay', keys: { '[': 'slower', ']': 'faster' }, dt: '[[] []]', help: `Replay speed (${REPLAY_RATES.map(r => `${FRACTION[r] ?? num(r)}×`).join(', ')})` },
  { ctx: 'replaying', keys: { ' ': 'pause', arrowleft: 'back', arrowright: 'forward', escape: 'stop' }, dt: 'During a replay', help: `[Space] pauses or resumes. [←] and [→] scrub ${FRACTION[REPLAY_SCRUB] ?? num(REPLAY_SCRUB)} s. [Esc] returns to the table.` },
  { topic: 'Table and toolbar', ctx: 'player', keys: ['\\'], dt: '[\\] or the player mode button', help: 'Enter or leave Player mode. [Esc] exits browser full screen.' },
  { ctx: 'controls', keys: ['h'], dt: '[h@]', help: 'Focus the toolbar. In portrait Player mode with Phone layout on, press [h@] or tap empty cloth to show or hide the toolbar and score.' },
  { ctx: 'sound', keys: ['m'], help: 'Turn all sound on or off. Adjust volume and ambience in Settings → Aim & view.' },
  { ctx: 'note', dt: 'Keys button', help: 'Show the keyboard shortcuts. Holding a modifier key also shows them.' },
  { ctx: 'note', dt: 'Toolbar', help: 'Where the toolbar has More, focus it and press [↓] or [↑] to open the menu. Use the arrows, [Home] or [End] to move. Press [Esc] to return to More.' },
  { ctx: 'note', dt: 'Portrait layout', help: 'When the table turns, the head end is at the bottom. In the standard layout, ball trays stay below the table.' },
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

/**
 * The first binding in each task starts a new list. Keep the heading outside
 * the list so every term still has exactly one action.
 * @param {readonly Binding[]} [rows]
 */
export function helpHtml(rows = BINDINGS) {
  let html = '';
  for (const b of rows) {
    if (b.topic || !html) {
      if (html) html += '</dl>';
      if (b.topic) html += '<h3>' + esc(b.topic) + '</h3>';
      html += '<dl class="keys ui-list" data-variant="recessed">';
    }
    html += `<dt>${keyMarkup(termOf(b))}</dt><dd>${keyMarkup(b.help)}</dd>`;
  }
  return html ? html + '</dl>' : '';
}
/** The key legend at the top of the window: the rows that name a drag tool. @param {readonly Binding[]} [rows] */
export const legendHtml = (rows = BINDINGS) => rows.flatMap(b => 'legend' in b && b.legend ? [`<span data-k="${b.legend.k}">${keyMarkup(b.legend.text)}</span>`] : []).join('\n');
