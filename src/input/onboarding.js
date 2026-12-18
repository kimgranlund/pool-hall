// The first-run onboarding's input: opens the screen main.js picked at entry, wires every button of the flow (each
// carries data-ob, data-game, data-opp or data-len; the view adds no handlers), feeds the view the lessons' hints
// (lessons.js, from bindings.js), presses the strip's caps as keys go down, follows the device in hand, and moves the
// flow on: a pass shows Done for a second and opens the next lesson (the setup after the last), a miss lays the
// lesson out again at once, Esc then Skip leaves from any lesson. Spec: the onboarding Claude Doc (Kim, 2026-12-18).

import { showTab } from './settings.js';
import { keyAt, SHOT_KEYS } from './bindings.js';
import { capOfEvent, lessonHints } from './lessons.js';

/** @typedef {import('../app/controller.js').Controller} Controller */
/** @typedef {import('./index.js').InputView} InputView */
/** @typedef {import('./index.js').Shared} Shared */
/** @typedef {import('../contracts').LessonKey} LessonKey */
/** @typedef {import('../view/onboarding.js').LessonDevice} LessonDevice */
/** @typedef {import('../view/onboarding.js').SetupPick} SetupPick */
/** @typedef {import('../view/onboarding.js').Opponent} Opponent */
/**
 * What input needs of the flow: the app's onboarding record (src/app/onboarding.js), the computer opponent, and the
 * screen entry() chose for this visit.
 * @typedef {object} FlowPorts
 * @property {Pick<import('../app/onboarding.js').Onboarding, 'state' | 'begin' | 'resume' | 'skip'>} record
 * @property {(level: null | 'club' | 'strong' | 'pro') => void} setOpponent
 * @property {'welcome' | 'resume' | null} first
 */

/** How long a passed lesson shows Done before the next opens, ms (spec, story 2). */
export const DONE_MS = 1000;
/** The match lengths the stepper walks: racks to win (0 is open play), or points for 14.1 (Settings' Play tab). */
export const RACES = Object.freeze([0, 1, 3, 5, 7, 9, 11]), POINTS = Object.freeze([25, 50, 100, 150]);
/** The race a rack game starts at, and the points 14.1 starts at, when the pick moves between them. */
const RACE_DEFAULT = 3, POINTS_DEFAULT = 50;
/** The order Change walks the devices in. @type {readonly LessonDevice[]} */
const DEVICES = ['desk', 'keys', 'touch'];

/**
 * The length after a stepper press: the next value in the list for the picked game, held at the ends.
 * @param {SetupPick} p @param {1 | -1} dir @returns {number}
 */
export function stepLength(p, dir) {
  const list = p.game === 'straight' ? POINTS : RACES, i = list.indexOf(p.length);
  const at = i < 0 ? list.indexOf(p.game === 'straight' ? POINTS_DEFAULT : RACE_DEFAULT) : i;
  return list[Math.max(0, Math.min(list.length - 1, at + dir))];
}
/** A new game picked: the length follows into the game's own units. @param {SetupPick} p @param {SetupPick['game']} game @returns {SetupPick} */
export function pickGame(p, game) {
  const points = game === 'straight', was = p.game === 'straight';
  return { ...p, game, length: points === was ? p.length : points ? POINTS_DEFAULT : RACE_DEFAULT };
}

/** @param {Controller} c @param {InputView} view @param {Shared} sh @param {FlowPorts} flow */
export function bindOnboarding(c, view, sh, flow) {
  const ob = view.onboarding, game = document.querySelector('.game');
  ob.setHints(d => lessonHints(d, sh.names));
  let usedMouse = false, escaped = false;
  /** @type {ReturnType<typeof setTimeout> | null} */ let advancing = null;

  /** @param {LessonDevice} d */
  const device = d => { if (ob.device() !== d) ob.setDevice(d); };
  /** @param {LessonKey} key */
  const openLesson = key => { c.newGame('drill', undefined, { drill: key }); view.clearTrace(); escaped = false; ob.show('lesson'); };
  /** The flow's lessons are over or skipped: the setup shelf, with its default. */
  const toSetup = () => { if (advancing) { clearTimeout(advancing); advancing = null; } ob.show('setup'); };
  /** The setup closes without Start: a lesson left on the table gives way to the default game. */
  const closeSetup = () => { ob.show(null); if (c.model().match.drill?.key.startsWith('lesson-')) { c.newGame('nine'); view.clearTrace(); } };
  const lessonOn = () => ob.screen() === 'lesson';

  function start() {
    const p = ob.pick();
    ob.show(null);
    if (p.game.startsWith('drill:')) {
      const k = p.game.slice('drill:'.length);
      if (k !== 'stop' && k !== 'cut' && k !== 'lineup') throw new Error(`unknown drill ${k}`);
      c.newGame('drill', undefined, { drill: k });
    } else {
      const g = /** @type {Exclude<SetupPick['game'], `drill:${string}`>} */ (p.game);
      flow.setOpponent(p.opponent === 'human' ? null : p.opponent);
      // the choices persist as Settings' values: the view syncs the game, race and goal pickers from the model; Player 2 here
      const p2 = /** @type {HTMLSelectElement | null} */ (document.querySelector('#p2'));
      if (p2) p2.value = p.opponent === 'human' ? '' : p.opponent;
      if (g === 'straight') c.newGame(g, p.length); else c.newGame(g, undefined, { race: p.length });
    }
    view.clearTrace();
  }

  /** @type {Record<string, () => void>} */
  const ACT = {
    begin() { const r = flow.record; if (ob.screen() === 'resume') r.resume(); else r.begin(); const s = r.state().step; if (s) openLesson(s); },
    skip() { flow.record.skip(); toSetup(); },
    device() { device(DEVICES[(DEVICES.indexOf(ob.device()) + 1) % DEVICES.length]); },
    start,
    more() { closeSetup(); showTab('play'); /** @type {HTMLDialogElement | null} */ (document.querySelector('#settings'))?.showModal(); },
    showme() {},   // the demo shot is not built yet (issue #115); the view offers the button after three misses
  };
  document.addEventListener('click', e => {
    const b = /** @type {Element} */ (e.target).closest?.('#obwelcome button, #obcall button, #obsetup button');
    if (!(b instanceof HTMLElement)) return;
    const d = b.dataset;
    if (d.ob) { const f = ACT[d.ob]; if (!f) throw new Error(`onboarding: no action for data-ob=${d.ob}`); f(); return; }
    const p = ob.pick();
    if (d.game) ob.setPick(pickGame(p, /** @type {SetupPick['game']} */ (d.game)));
    else if (d.opp) ob.setPick({ ...p, opponent: /** @type {Opponent} */ (d.opp) });
    else if (d.len) ob.setPick({ ...p, length: stepLength(p, +d.len < 0 ? -1 : 1) });
  });

  // the keys: a cap presses down in the strip; a shot key from a player who has not used a mouse is a keyboard player;
  // Esc in a lesson first does what it always does, and a second Esc moves focus to Skip (spec: Esc then Skip)
  addEventListener('keydown', e => {
    if (ob.screen() === 'setup' && e.key === 'Escape') { closeSetup(); e.preventDefault(); return; }
    if (!lessonOn()) return;
    const cap = capOfEvent(e.key, keyAt(e), sh.names, sh.mac); if (cap) ob.key(cap, true);
    if (!usedMouse && SHOT_KEYS.has(keyAt(e))) device('keys');
    if (e.key === 'Escape') {
      if (escaped) { /** @type {HTMLElement | null} */ (document.querySelector('#obcall [data-ob=skip]'))?.focus(); e.preventDefault(); }
      escaped = true;
    } else escaped = false;
  });
  addEventListener('keyup', e => { const cap = capOfEvent(e.key, keyAt(e), sh.names, sh.mac); if (cap) ob.key(cap, false); });
  addEventListener('blur', () => { for (const k of document.querySelectorAll('#obstrip .hit, #obcall .hit')) k.classList.remove('hit'); });
  // the pointer in hand picks the hints: a mouse the desk's, a finger the touch screen's
  addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse') { usedMouse = true; if (game?.contains(/** @type {Node} */ (e.target))) device('desk'); }
    else if (e.pointerType === 'touch') device('touch');
  }, true);

  // the lesson's end: the controller judges it (src/app/controller.js); a pass shows Done, then the next step opens
  setInterval(() => {
    if (!lessonOn() || advancing) return;
    const m = c.model(), key = m.match.drill?.key;
    if (!key?.startsWith('lesson-') || m.mode === 'run') return;
    if (m.match.winner === 0) {
      advancing = setTimeout(() => {
        advancing = null;
        // only from the lesson that passed, still showing Done: anything that replaced it meanwhile (a new game) stays
        const now = c.model().match;
        if (!lessonOn() || now.drill?.key !== key || now.winner !== 0) return;
        const next = flow.record.state().step;
        if (next && next !== key) openLesson(next); else toSetup();
      }, DONE_MS);
    } else if (m.match.choice?.options.some(o => o.id === 'again')) c.choose('again');   // a miss costs nothing (story 3)
  }, 100);

  if (flow.first) ob.show(flow.first);
}
