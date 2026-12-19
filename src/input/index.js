// Input: binds the table, the keyboard, the shot controls and the toolbar to the controller. The held modifier
// keys live here once, so the table, the keys and the view's on-table mini controls agree on
// what a drag does right now.

import { isMac, toolOf } from './gestures.js';
import { bindTable } from './table.js';
import { bindKeys } from './keys.js';
import { bindPanel } from './panel.js';
import { bindLog, bindPlayer, bindReplay } from './player.js';
import { bindControls } from './controls.js';
import { bindSettingsTabs } from './settings.js';
import { capAt, helpHtml, learnKey, legendHtml } from './bindings.js';
import { bindOnboarding } from './onboarding.js';
export { bindSound } from './sound.js';

/** @typedef {import('../app/controller.js').Controller} Controller */
/** @typedef {import('../view/index.js').View} InputView */
/** @typedef {import('./gestures.js').Mods} Mods */
/** @typedef {import('../contracts').ToolState} ToolState */
/**
 * @typedef {object} Shared
 * @property {boolean} mac
 * @property {{ stroke: string }} names   key names as this platform prints them
 * @property {() => { call: boolean, angle: boolean }} held   the held letters: C calls, V sets the cue angle
 * @property {(m: Mods) => void} setMods
 * @property {(t: null | 'power' | 'spin' | 'angle') => void} lock   while a drag runs, its tool holds whatever the modifiers do (Shift then only makes it fine)
 * @property {() => ToolState} tool
 * @property {() => void} acted   a press on the table did something (aimed, called, placed, began a stroke): it is no tap,
 *   and in the full-bleed layout the controls get out of the way
 */

/**
 * @param {HTMLElement} tableEl @param {Controller} c @param {InputView} view @param {{ platform?: string, userAgent?: string }} nav
 * @param {import('./onboarding.js').FlowPorts} [flow] the first-run onboarding, when the page keeps one
 */
export function bindInput(tableEl, c, view, nav, flow) {
  const mac = isMac(nav);
  /** @type {ToolState} */ let tool = { tool: 'aim', fine: false };
  /** @type {null | 'power' | 'spin' | 'angle'} */ let locked = null;
  /** @type {Shared} */
  const sh = {
    mac, names: mac ? { stroke: 'Cmd' } : { stroke: 'Ctrl' },
    held: () => ({ call: false, angle: false }),
    setMods(m) {
      const t = locked ? { tool: locked, fine: locked !== 'spin' && m.shift } : toolOf(m);
      if (t.tool !== tool.tool || t.fine !== tool.fine) { tool = t; view.setTool(t); }
    },
    lock(t) { locked = t; },
    tool: () => tool,
    acted: () => {},
  };
  // the help list and the legend are written from the bindings table, before the platform's key names go in
  const help = document.getElementById('keyhelp'), legend = document.getElementById('legend');
  const writeHelp = () => { if (help) help.innerHTML = helpHtml(); if (legend) legend.innerHTML = legendHtml(); view.setKeyNames(mac); view.setTool(tool); view.setKeyCaps(capAt); };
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
  bindKeys(c, view, sh);
  bindControls(tableEl, c, sh, view);   // before the table's own listener, so a press is seen as a possible tap first
  bindTable(tableEl, c, view, sh);
  bindPanel(c, view, sh);
  bindSettingsTabs();
  bindPlayer();
  bindReplay(() => /** @type {any} */ (window).__pool?.replay);
  bindLog(() => /** @type {any} */ (window).__pool?.log);
  if (flow) bindOnboarding(c, view, sh, flow);
}
