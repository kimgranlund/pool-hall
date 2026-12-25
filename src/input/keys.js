// Keyboard: shot keys for the left hand while the right holds the mouse. Which key does what is the
// table in bindings.js; this file only says how each action is carried out. Shift makes every step a
// tenth, except on B and O, where it cycles the call backwards. Letter keys are ignored while Cmd or Ctrl is held, so browser shortcuts (reload, close,
// find) keep working; Alt+arrows and Cmd+arrows are left to the browser (back, forward, scroll).

import { CUE_STEP, FINE, STEP, modsOf, screenToWorldStep } from './gestures.js';
import { BINDINGS, SHOT_KEYS, capAt, keyAt, keyOf, replayKey } from './bindings.js';

/** @typedef {import('./bindings.js').ShotAction} ShotAction */
const MOD_ROW = /** @type {Extract<import('./bindings.js').Binding, { ctx: 'mod' }>} */ (BINDINGS.find(b => b.ctx === 'mod'));
/** @param {string} k the held letter whose legend names this tool */
const holdKey = k => /** @type {Extract<import('./bindings.js').Binding, { ctx: 'hold' }>} */ (BINDINGS.find(b => b.ctx === 'hold' && b.legend.k === k)).keys[0];
const CALL_KEY = holdKey('call'), ANGLE_KEY = holdKey('angle');
const CANCEL_KEYS = BINDINGS.flatMap(b => b.ctx === 'cancel' ? b.keys : []);
/** The letter key that adds power, for the status text. */
const POWER_KEY = [...SHOT_KEYS].find(([k, a]) => a === 'powerUp' && /^[a-z]$/.test(k))?.[0] ?? '';

/** @typedef {import('../app/controller.js').Controller} Controller */
/** @typedef {import('./index.js').InputView} InputView */
/** @typedef {import('./index.js').Shared} Shared */

/** @param {Controller} c @param {InputView} view @param {Shared} sh */
export function bindKeys(c, view, sh) {
  let callDown = false, angleDown = false;
  sh.held = () => ({ call: callDown, angle: angleDown });
  /** Move the cue ball by a screen direction: on a turned table screen up is +x and screen right is -y. @param {number} sx @param {number} sy screen right, screen up */
  const moveCue = (sx, sy, /** @type {number} */ f) => {
    const [dx, dy] = screenToWorldStep(sx, sy, view.rotated());
    const r = c.nudgeCue(dx*CUE_STEP*f, dy*CUE_STEP*f);
    if (r !== 'moved') view.status(r === 'busy' ? busyText() : r === 'no-hand' ? 'The cue ball moves only with ball in hand.' : 'Something is in the way there: another ball, a rail or the head string. Shift takes smaller steps.');
  };
  /** @param {'ball' | 'pocket'} kind @param {1 | -1} dir */
  const call = (kind, dir) => {
    const r = c.cycleCall(kind, dir), m = c.model();
    if (r === 'busy') { if (m.mode === 'aim') view.status(busyText()); return; }
    if (r === 'no-call') { view.status(kind === 'ball' ? 'This shot has no ball to call.' : 'This shot has no pocket to call.'); return; }
    if (m.match.drill?.key === 'lesson-call') return; // updateAim reports both picks together
    const v = kind === 'ball' ? m.picks.ball : m.picks.pocket;
    view.status(v == null ? `${kind === 'ball' ? 'Ball' : 'Pocket'} called from your aim.` : kind === 'ball' ? `Called ball ${v}.` : `Called the ${m.table.pockets[v].name}.`);
  };
  const busyText = () => c.model().match.choice ? 'Choose an option first.' : 'The rack is over.';
  /** What each shot key does; f is 1, or FINE with Shift. @type {Record<ShotAction, (f: number, shift: boolean, repeat: boolean) => void>} */
  const ACT = {
    aimLeft: f => c.nudgeAim(STEP.aim*f), aimRight: f => c.nudgeAim(-STEP.aim*f),
    tipUp: f => c.nudgeTip(0, STEP.tip*f), tipDown: f => c.nudgeTip(0, -STEP.tip*f),
    tipLeft: f => c.nudgeTip(-STEP.tip*f, 0), tipRight: f => c.nudgeTip(STEP.tip*f, 0),
    angleDown: f => c.setElevation(c.elevation() - STEP.elevation*f), angleUp: f => c.setElevation(c.elevation() + STEP.elevation*f),
    powerUp: f => c.setPower(c.power().fraction + STEP.power*f), powerDown: f => c.setPower(c.power().fraction - STEP.power*f),
    shoot: (_f, _shift, repeat) => {
      const m = c.model(), next = m.match.choice?.options.find(o => o.id === 'next');
      if (next && !m.match.choice?.options.some(o => o.id === 'take' || o.id === 'accept')) { if (!repeat) c.choose('next'); return; }   // a held key never skips the result   // a drill: Space sets up the next attempt
      if (c.fire()) return;
      if (m.match.choice) { sh.showChoice(); return; }
      if (m.match.drill?.key === 'lesson-call' && c.power().V && (m.picks.ball == null || m.picks.pocket == null)) {
        view.status(c.model().match.msg);
        return;
      }
      view.status(m.stroke.pull && !c.power().V ? 'Below minimum. Add more power to shoot.' : `Load power first: ${sh.names.stroke}-drag on the table, press ${capAt(POWER_KEY)}, or drag the power bar and let go.`); },
    callBall: (_, shift) => call('ball', shift ? -1 : 1), callPocket: (_, shift) => call('pocket', shift ? -1 : 1),
    askPro: (_f, _shift, repeat) => { if (!repeat) sh.askPro(); },
    cueUp: f => moveCue(0, 1, f), cueDown: f => moveCue(0, -1, f), cueLeft: f => moveCue(-1, 0, f), cueRight: f => moveCue(1, 0, f),
  };

  /** Shot keys apply only when nothing else wants the key: no form field, no open dialog, and the table on screen. @param {KeyboardEvent} e */
  const forGame = e => {
    const t = e.target;
    if (t instanceof Element && (t.matches('input,select,textarea,[contenteditable]') || t.closest('dialog'))) return false;
    if (document.querySelector('dialog[open],#obwelcome:not([hidden]),#moremenu:popover-open')) return false;
    return view.tableOnScreen();
  };

  window.addEventListener('keydown', e => {
    // a Mac sends no keyup for a letter let go while Cmd is down, so Cmd ends a held C or V (holding V, then Cmd, is how a
    // player moves from the cue angle to a stroke)
    if (e.key === 'Meta') callDown = angleDown = false;
    if (!e.metaKey && !e.ctrlKey && !e.altKey && forGame(e)) { if (keyAt(e) === CALL_KEY) callDown = true; if (keyAt(e) === ANGLE_KEY) angleDown = true; }
    sh.setMods(modsOf(e, sh.mac, sh.held()));
    const scrub = e.target instanceof HTMLInputElement && e.target.id === 'scrub';
    if (scrub && (e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented)) return;
    // Leave focus traversal to the browser, including during a paused replay.
    if (e.key === 'Tab' || (!scrub && !forGame(e))) return;
    // undo and redo read the character, as the system's shortcuts do; every game key reads letters by position
    const mod = sh.mac ? e.metaKey : e.ctrlKey, ch = keyOf(e.key), k = keyAt(e), f = e.shiftKey ? FINE : 1;
    const ma = mod ? MOD_ROW.keys[ch] : undefined;
    if (ma && !(sh.mac && MOD_ROW.notMac?.includes(ch))) {
      e.preventDefault();
      sh.history(ma === 'redo' || e.shiftKey);
      return;
    }
    // replay (window.__pool.replay, wired in main.js when the page has it) comes before every shot key
    const rp = /** @type {any} */ (window).__pool?.replay;
    if (rp && !e.metaKey && !e.ctrlKey && !e.altKey && !(e.target instanceof HTMLButtonElement && SHOT_KEYS.get(k) === 'shoot')) {
      const act = replayKey(k, rp.state(), rp.count());
      // The range keeps native Home, End and other unbound input. Its
      // arrows and Space use the same transport commands as the table.
      if (scrub && (!act || act.do === 'block')) return;
      if (act) {
        e.preventDefault();
        if (act.do === 'play' && c.model().mode !== 'aim') return;
        if (act.do === 'rate') rp.setRate(act.rate);
        else if (act.do === 'seek') rp.seek(act.fraction);
        else if (act.do !== 'block' && !e.repeat) rp[act.do]();
        return;
      }
    }
    if (scrub) return;
    if (CANCEL_KEYS.includes(k)) { c.cancelPull(); return; }   // also while the stroke key is still held
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const m = c.model();
    if (m.mode === 'run') return;
    const a = SHOT_KEYS.get(k);
    if (!a) return;
    if (a === 'shoot' && e.target instanceof HTMLButtonElement) return;   // a focused button takes its own key
    ACT[a](f, e.shiftKey, e.repeat); e.preventDefault();
  });
  window.addEventListener('keyup', e => {
    if (keyAt(e) === CALL_KEY) callDown = false;
    if (keyAt(e) === ANGLE_KEY || e.key === 'Meta') angleDown = false;
    if (e.key === 'Meta') callDown = false;
    sh.setMods(modsOf(e, sh.mac, sh.held()));
  });
  window.addEventListener('blur', () => { callDown = angleDown = false; sh.setMods({ shift: false, stroke: false, call: false, angle: false }); });
}
