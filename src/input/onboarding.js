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
 * @property {Pick<import('../app/onboarding.js').Onboarding, 'state' | 'begin' | 'resume' | 'skip' | 'open'>} record
 * @property {(key: LessonKey) => void} demonstrate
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
/** Remember each unit separately for the life of the open shelf, including its settings dialog.
 * @param {SetupPick} p @param {SetupPick['game']} game @param {Shared['lengths']} [lengths] @returns {SetupPick} */
export function pickGame(p, game, lengths = {}) {
  const points = game === 'straight', was = p.game === 'straight';
  if (!p.game.startsWith('drill:')) lengths[was ? 'points' : 'race'] = p.length;
  return { ...p, game, length: points ? lengths.points ?? POINTS_DEFAULT : lengths.race ?? RACE_DEFAULT };
}

const DRILLS = /** @type {const} */ (['stop', 'cut', 'lineup', 'daily']);
/** The drill a picker's `drill:<key>` names; throws on one the pickers do not offer. @param {string} pick */
export function drillOf(pick) {
  const k = DRILLS.find(d => pick === `drill:${d}`); if (!k) throw new Error(`unknown drill ${pick}`);
  return k;
}

/** @param {Controller} c @param {InputView} view @param {Shared} sh @param {FlowPorts} flow */
export function bindOnboarding(c, view, sh, flow) {
  const ob = view.onboarding, game = document.querySelector('.game');
  ob.setHints(d => lessonHints(d, sh.names));
  ob.setLengthStep(stepLength);
  sh.lengths = {};
  let usedMouse = false, manualHints = false, escaped = false;
  const setup = /** @type {HTMLDialogElement} */ (document.querySelector('#obsetup'));
  const settings = /** @type {HTMLDialogElement} */ (document.querySelector('#settings'));
  /** @type {ReturnType<typeof setTimeout> | null} */ let advancing = null;

  /** @param {LessonDevice} d */
  const device = d => { if (ob.device() !== d) ob.setDevice(d); };
  /** @param {LessonKey} key */
  const openLesson = key => { c.newGame('drill', undefined, { drill: key }); view.clearTrace(); escaped = false; ob.skipHint(false); ob.show('lesson'); };
  /** The flow's lessons are over or skipped: the setup shelf, with its default. */
  const toSetup = () => { if (advancing) { clearTimeout(advancing); advancing = null; } ob.show('setup'); };
  /** The setup closes without Start: a lesson left on the table gives way to the default game. */
  const closeSetup = () => { sh.lengths = {}; ob.show(null); if (c.model().match.drill?.key.startsWith('lesson-')) { c.newGame('nine'); view.clearTrace(); } };
  const lessonOn = () => ob.screen() === 'lesson';

  const list = /** @type {HTMLDialogElement} */ (document.querySelector('#lessonlist'));
  const wait = /** @type {HTMLElement} */ (document.querySelector('#lessonwait'));
  document.getElementById('lessonsbtn')?.addEventListener('click', () => {
    ob.listLessons(flow.record.state());
    wait.hidden = true;
    list.showModal();
    list.querySelector('.setbody')?.scrollTo(0, 0);
  });
  list.addEventListener('click', e => {
    const button = e.target instanceof Element ? e.target.closest('button') : null;
    if (e.target === list || button?.id === 'lessonsback') { list.close(); return; }
    if (!button) return;
    if (c.model().mode === 'run') { wait.hidden = false; wait.scrollIntoView({ block: 'nearest' }); return; }
    const key = /** @type {LessonKey | undefined} */ (button.dataset.startLesson);
    if (key) flow.record.open(key);
    else if (button.id === 'lessonsall') flow.record.begin();
    else return;
    if (advancing) { clearTimeout(advancing); advancing = null; }
    list.close();
    settings.close();
    const step = flow.record.state().step;
    if (step) openLesson(step);
    requestAnimationFrame(() => document.getElementById('table')?.focus({ preventScroll: true }));
  });

  // Native cancel also covers the system Back gesture. Only the top dialog receives it.
  setup.addEventListener('cancel', e => { e.preventDefault(); closeSetup(); });
  setup.addEventListener('keydown', e => {
    if (e.key !== 'Tab') return;
    const first = setup.querySelector('#setup-room'), last = setup.querySelector('[data-ob=start]');
    if (e.target !== (e.shiftKey ? first : last)) return;
    e.preventDefault();
    const next = e.shiftKey ? last : first;
    if (next instanceof HTMLElement) next.focus();
  });

  // Play edits the shelf pick until Start. Escape abandons just this round of edits.
  function more() {
    const before = ob.pick(), lengths = { ...sh.lengths };
    const cancel = () => { sh.lengths = lengths; ob.setPick(before); };
    showTab('play');
    settings.showModal();
    settings.addEventListener('cancel', cancel);
    settings.addEventListener('close', () => {
      settings.removeEventListener('cancel', cancel);
      const opener = setup.querySelector('[data-ob=more]');
      if (opener instanceof HTMLElement) opener.focus();
    }, { once: true });
  }

  const busy = /** @type {HTMLElement | null} */ (document.querySelector('#obwait'));
  setup.addEventListener('close', () => { if (busy) busy.hidden = true; });
  function start() {
    // the computer plays on behind the shelf, and newGame refuses while the balls move: keep the shelf and the choices
    const moving = c.model().mode === 'run';
    if (busy) busy.hidden = !moving;
    if (moving) return;
    const p = ob.pick();
    sh.lengths = {};
    ob.show(null);
    if (p.game.startsWith('drill:')) c.newGame('drill', undefined, { drill: drillOf(p.game), size: p.size });
    else {
      const g = /** @type {Exclude<SetupPick['game'], `drill:${string}`>} */ (p.game);
      flow.setOpponent(p.opponent === 'human' ? null : p.opponent);
      // the choices persist as Settings' values: the view syncs the game, race and goal pickers from the model; Player 2 here
      const p2 = /** @type {HTMLSelectElement | null} */ (document.querySelector('#p2'));
      if (p2) p2.value = p.opponent === 'human' ? '' : p.opponent;
      if (g === 'straight') c.newGame(g, p.length, { size: p.size }); else c.newGame(g, undefined, { race: p.length, size: p.size });
    }
    view.clearTrace();
  }

  /** @type {Record<string, () => void>} */
  const ACT = {
    begin() {
      // newGame rejects a moving table. Keep the current record and card intact.
      if (c.model().mode === 'run') return;
      const r = flow.record;
      if (ob.screen() === 'resume') r.resume(); else r.begin();
      const s = r.state().step;
      if (s) openLesson(s);
    },
    skip() {
      if (!lessonOn() && c.model().mode === 'run') return;
      flow.record.skip(); toSetup();
    },
    showme() {
      const m = c.model(), step = m.onboarding?.step;
      if (!lessonOn() || !step || !m.onboarding?.showMe || m.match.drill?.key !== step ||
          m.mode !== 'aim' || m.match.winner != null || m.match.choice || sh.replaying()) return;
      flow.demonstrate(step);
      document.getElementById('table')?.focus({ preventScroll: true });
    },
    raise() { c.setElevation(40); document.getElementById('table')?.focus({ preventScroll: true }); },
    ball() { c.cycleCall('ball', 1); },
    pocket() { c.cycleCall('pocket', 1); },
    back: closeSetup,
    device() { manualHints = true; device(DEVICES[(DEVICES.indexOf(ob.device()) + 1) % DEVICES.length]); },
    start,
    more,
  };
  setup.addEventListener('change', e => {
    if (e.target instanceof HTMLInputElement && e.target.name === 'opponent') {
      ob.setPick({ ...ob.pick(), opponent: /** @type {Opponent} */ (e.target.value) });
    } else if (e.target instanceof HTMLInputElement && e.target.name === 'tablesize') {
      ob.setPick({ ...ob.pick(), size: /** @type {SetupPick['size']} */ (e.target.value) });
    }
  });
  document.addEventListener('click', e => {
    const b = /** @type {Element} */ (e.target).closest?.('#obwelcome button, #obcall button, #obsetup button');
    if (!(b instanceof HTMLElement)) return;
    const d = b.dataset;
    if (d.ob === 'place') return; // The table owns placement, including cancelling it.
    if (d.ob) { const f = ACT[d.ob]; if (!f) throw new Error(`onboarding: no action for data-ob=${d.ob}`); f(); return; }
    const p = ob.pick();
    if (d.game) ob.setPick(pickGame(p, /** @type {SetupPick['game']} */ (d.game), sh.lengths));
    else if (d.len && b.ariaDisabled !== 'true') ob.setPick({ ...p, length: stepLength(p, +d.len < 0 ? -1 : 1) });
  });

  // the keys: a cap presses down in the strip; a shot key from a player who has not used a mouse is a keyboard player;
  // Esc in a lesson first does what it always does, and a second Esc moves focus to Skip (spec: Esc then Skip)
  addEventListener('keydown', e => {
    if (!lessonOn() || settings.open || sh.replaying()) return;
    const cap = capOfEvent(e.key, keyAt(e), sh.names, sh.mac); if (cap) ob.key(cap, true);
    if (!manualHints && !usedMouse && SHOT_KEYS.has(keyAt(e))) device('keys');
    if (e.key === 'Escape') {
      if (e.repeat || e.defaultPrevented) return;
      if (escaped) { /** @type {HTMLElement | null} */ (document.querySelector('#obcall [data-ob=skip]'))?.focus(); e.preventDefault(); }
      ob.skipHint(!escaped);
      escaped = true;
    } else if (escaped) { escaped = false; ob.skipHint(false); }
  });
  addEventListener('keyup', e => { const cap = capOfEvent(e.key, keyAt(e), sh.names, sh.mac); if (cap) ob.key(cap, false); });
  addEventListener('blur', () => ob.release());
  // the pointer in hand picks the hints: a mouse the desk's, a finger the touch screen's
  addEventListener('pointerdown', e => {
    if (escaped) { escaped = false; ob.skipHint(false); }
    if (manualHints || (e.target instanceof Element && e.target.closest('[data-ob=device]'))) return;
    if (e.pointerType === 'mouse') { usedMouse = true; if (game?.contains(/** @type {Node} */ (e.target))) device('desk'); }
    else if (e.pointerType === 'touch') device('touch');
  }, true);

  // the lesson's end: the controller judges it (src/app/controller.js); a pass shows Done, then the next step opens
  setInterval(() => {
    if (!lessonOn() || settings.open) return;
    const m = c.model(), key = m.match.drill?.key;
    if (m.mode === 'run') return;
    // A live game change in Settings replaces the lesson, even during Done.
    if (!key?.startsWith('lesson-')) {
      if (advancing) { clearTimeout(advancing); advancing = null; }
      flow.record.skip();
      ob.show(null);
      return;
    }
    if (advancing) return;
    if (m.match.winner === 0) {
      advancing = setTimeout(() => {
        advancing = null;
        // only from the lesson that passed, still showing Done: anything that replaced it meanwhile (a new game) stays
        const now = c.model().match;
        if (!lessonOn() || settings.open || now.drill?.key !== key || now.winner !== 0) return;
        // still dragging the cue or the ball: the drag would carry on into the next lesson, so show Done for another second
        if (c.model().mode !== 'aim') return;
        const next = flow.record.state().step;
        if (next && next !== key) openLesson(next); else toSetup();
      }, DONE_MS);
    } else if (m.match.choice?.options.some(o => o.id === 'again')) {
      // The retry replaces the balls, sometimes before another frame can draw their final positions.
      if (key === 'lesson-power') ob.markStop(c.cuePos());
      c.choose('again');
    }
  }, 100);

  if (flow.first) ob.show(flow.first);
}
