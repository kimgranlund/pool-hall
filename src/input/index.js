// Input: binds the table, the keyboard, the shot controls and the toolbar to the controller. The held modifier
// keys live here once, so the table, the keys and the view's on-table mini controls agree on
// what a drag does right now.

import { isMac, toolOf } from './gestures.js';
import { bindTable } from './table.js';
import { bindKeys } from './keys.js';
import { bindPanel } from './panel.js';
import { bindPull } from './pull.js';
import { bindRing } from './ring.js';
import { bindPractice } from './practice.js';
import { bindLog, bindPlayer, bindReplay } from './player.js';
import { bindControls } from './controls.js';
import { capAt, helpHtml, learnKey, legendHtml } from './bindings.js';
import { bindRecord } from './record.js';
import { bindDaily } from './daily.js';
import { bindFinish } from './finish.js';
import { bindOnboarding } from './onboarding.js';
import { bindMenu } from './menu.js';
import { bindPage } from './page.js';
import { bindAdvice } from './advice.js';
export { bindSound } from './sound.js';
export { bindLayout } from './photolayout.js';
export { bindLevel } from './settings.js';
export { bindPlays } from './plays.js';
export { bindPhotoPage } from './photopage.js';
export { bindPhotoSend } from './photosend.js';
export { openPicture } from './photopicture.js';
export { bindAgent, canDo } from './agent.js';

/** @typedef {import('../app/controller.js').Controller} Controller */
/** @typedef {import('../view/index.js').View} InputView */
/** @typedef {import('./gestures.js').Mods} Mods */
/** @typedef {import('../contracts').ToolState} ToolState */
/**
 * @typedef {'again' | 'next' | 'watch' | 'plans' | 'chat' | 'leave'} PracticeTo what a press in guided practice asks for
 */
/**
 * @typedef {object} Shared
 * @property {() => boolean} replaying
 * @property {(redo: boolean) => void} history
 * @property {() => void} showChoice
 * @property {() => void} askPro   ask for the pro's shot, or hide the one showing
 * @property {Partial<Record<'points'|'race', number>>} [lengths]
 * @property {boolean} mac
 * @property {{ stroke: string }} names   key names as this platform prints them
 * @property {() => { call: boolean, angle: boolean }} held   the held letters: C calls, V sets the cue angle
 * @property {(m: Mods) => void} setMods
 * @property {(t: null | 'power' | 'spin' | 'angle') => void} lock   while a drag runs, its tool holds whatever the modifiers do (Shift then only makes it fine)
 * @property {() => ToolState} tool
 * @property {() => void} acted   a press on the table did something (aimed, called, placed, began a stroke): it is no tap,
 *   and in the full-bleed layout the controls get out of the way
 * @property {(at: { x: number, y: number } | null) => void} openRing   full bleed: show the controls, with the shot's ring round a point or without it
 * @property {(to: PracticeTo) => void} practise
 */

/**
 * @param {HTMLElement} tableEl @param {Controller} c @param {InputView} view @param {{ platform?: string, userAgent?: string }} nav
 * @param {import('./onboarding.js').FlowPorts} [flow] the first-run onboarding, when the page keeps one
 * @param {import('./advice.js').AdvicePort} [advice] Ask a pro, when the page has it
 * @param {(to: PracticeTo) => void} [practise] what guided practice's buttons do
 */
export function bindInput(tableEl, c, view, nav, flow, advice, practise = () => {}) {
  // A shot key can trigger :focus-visible without moving focus.
  addEventListener('keydown', e => {
    if (e.key === 'Tab' && !e.metaKey && !e.ctrlKey && !e.altKey) document.documentElement.dataset.nav = 'keys';
  }, true);
  addEventListener('pointerdown', () => { delete document.documentElement.dataset.nav; }, true);

  const mac = isMac(nav);
  const replay = () => /** @type {import('./player.js').Replay | undefined} */ (/** @type {any} */ (window).__pool?.replay);
  // Consume a held Escape before another layer can act on its repeats. More
  // can have focus on its invoker or on the table, outside the popover.
  const more = document.getElementById('moremenu');
  /** @type {KeyboardEvent | null} */ let firstEscape = null;
  let nativeEscape = false;
  addEventListener('keyup', e => { if (e.key === 'Escape') firstEscape = null; }, true);
  addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    if (e.repeat) {
      if (firstEscape && (nativeEscape || firstEscape.defaultPrevented)) { e.preventDefault(); e.stopImmediatePropagation(); }
      return;
    }
    // Native dialogs dismiss after keydown. Other handlers signal ownership
    // with preventDefault. Leave repeats alone when nothing took the key.
    firstEscape = e;
    nativeEscape = !!document.querySelector('dialog[open], #obcall:not([hidden])');
    if (!more?.matches(':popover-open')) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    more.hidePopover();
    document.getElementById('morebtn')?.focus({ preventScroll:true });
  }, true);
  /** @type {ToolState} */ let tool = { tool: 'aim', fine: false };
  /** @type {null | 'power' | 'spin' | 'angle'} */ let locked = null;
  let receipt = '';
  /** @type {Shared} */
  const sh = {
    showChoice: () => {},
    askPro: () => {},
    history(redo) {
      if (sh.replaying() || c.model().mode === 'run') return;
      if (!(redo ? c.redo() : c.undo())) {
        view.status(redo ? 'Nothing to redo.' : 'Nothing to undo.');
        return;
      }
      view.clearTrace();
      // Write after the board refresh. Keep the restored referee record intact.
      const m = c.model();
      receipt = redo ? (m.canRedo ? 'Next position restored.' : 'Latest position restored.')
        : (m.canUndo ? 'Previous position restored.' : 'First position restored.');
    },
    replaying: () => replay()?.state().active ?? false,
    mac, names: mac ? { stroke: 'Cmd' } : { stroke: 'Ctrl' },
    held: () => ({ call: false, angle: false }),
    setMods(m) {
      const t = locked ? { tool: locked, fine: locked !== 'spin' && m.shift } : toolOf(m);
      if (t.tool !== tool.tool || t.fine !== tool.fine) { tool = t; view.setTool(t); }
    },
    lock(t) { locked = t; },
    tool: () => tool,
    acted: () => {},
    openRing: () => {},
    practise,
  };
  // the help list and the legend are written from the bindings table, before the platform's key names go in
  const help = document.getElementById('keyhelp'), legend = document.getElementById('legend');
  const writeHelp = () => { if (help) help.innerHTML = helpHtml(); if (legend) legend.innerHTML = legendHtml(); view.setKeyNames(mac); view.setTool(tool); view.setKeyCaps(capAt); page?.keys(); };
  /** @type {ReturnType<typeof bindPage>} */ let page = null;
  writeHelp();
  // letter keys are read by position (keyAt); the caps show what this layout prints there, from the layout map where
  // the browser has one (Chromium), else learnt from each letter pressed (issue #20)
  /** @param {Iterable<[string, string]>} entries */
  const learn = entries => { let changed = false; for (const [code, key] of entries) changed = learnKey(code, key) || changed; if (changed) writeHelp(); };
  /** @type {any} */ (navigator).keyboard?.getLayoutMap?.().then((/** @type {Map<string, string>} */ m) => learn(m.entries())).catch(() => {});
  // a press teaches its position only when it prints the plain character: no Shift, Caps Lock or AltGr (Shift+, is <)
  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || e.getModifierState?.('AltGraph') || e.getModifierState?.('CapsLock') || e.isComposing) return;
    learn([[e.code, e.key]]);
  }, true);
  const updatePractice = bindPractice(c, view, sh);   // before the rest, so a judged shot's tap and a sign that is set go no further
  bindKeys(c, view, sh);
  const updateAim = bindControls(tableEl, c, sh, view);   // before the table's own listener, so a press is seen as a possible tap first
  bindTable(tableEl, c, view, sh);
  bindPanel(c, view, sh);
  const updatePull = bindPull(c, view, sh, bindRing(c, sh));
  bindDaily(c, view);
  bindFinish(view);
  bindPlayer(view);
  const updateReplay = bindReplay(replay, () => c.model().mode === 'aim');
  bindRecord(view, () => /** @type {any} */ (window).__pool?.record());
  bindLog(() => /** @type {any} */ (window).__pool?.log);
  if (flow) { bindOnboarding(c, view, sh, flow); page = bindPage(c, view, sh, flow); bindMenu(c, view, sh, flow); }
  const updateAdvice = bindAdvice(view, sh, advice);
  return (/** @type {ReturnType<Controller['model']>} */ model) => {
    updateAim(model);
    updatePractice(model);
    updatePull(model);
    updateReplay?.(model.mode === 'aim');
    updateAdvice(model);
    page?.update(model);
    if (receipt) {
      if (model.mode !== 'run') view.status(receipt);
      receipt = '';
    }
  };
}
