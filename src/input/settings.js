// The settings dialog's tabs: Play (the game, the race, Player 2, the game log), Equipment (table, cues, balls),
// Aim & view (aim aids, playback speed, the phone layout) and Controls (the touch gestures and the key list).
//
// The WAI-ARIA tabs pattern with automatic activation: a click or an arrow key shows a tab's panel at once, Home and
// End go to the first and last tab, and only the chosen tab is in the Tab order. The tab last shown is kept for the
// next visit; a caller that opens the dialog for one setting (Change game on the end card) shows that setting's tab.

/** localStorage key: the settings tab last shown. */
const TAB_KEY = 'pool.settingsTab';

/** The tab buttons, in order. */
const tabs = () => /** @type {HTMLButtonElement[]} */ ([...document.querySelectorAll('#settings [role=tab]')]);

/**
 * Show one tab's panel and hide the others. @param {string} name a tab's data-tab (play, gear, view or ctl)
 * @param {boolean} [focus] move focus to the tab, as an arrow key does
 */
export function showTab(name, focus = false) {
  const all = tabs(), on = all.find(t => t.dataset.tab === name);
  if (!on) throw new Error(`no settings tab ${name}`);
  for (const t of all) {
    const sel = t === on, panel = document.getElementById(/** @type {string} */ (t.getAttribute('aria-controls')));
    if (!panel) throw new Error(`settings tab ${t.dataset.tab} has no panel`);
    t.setAttribute('aria-selected', String(sel)); t.tabIndex = sel ? 0 : -1; panel.hidden = !sel;
  }
  if (focus) on.focus();
  try { localStorage.setItem(TAB_KEY, name); } catch { /* storage refused: this visit only */ }
}

/** Show the tab that holds a setting, so the caller can focus it. @param {string} sel the setting's selector */
export function showTabOf(sel) {
  const name = /** @type {HTMLElement | null} */ (document.querySelector(sel)?.closest('[role=tabpanel]') ?? null)?.dataset.tab;
  if (name) showTab(name);
}

export function bindSettingsTabs() {
  const list = document.querySelector('#settings [role=tablist]');
  if (!list) return;
  let last = null; try { last = localStorage.getItem(TAB_KEY); } catch { /* no storage: Play */ }
  if (last && tabs().some(t => t.dataset.tab === last)) showTab(last);
  list.addEventListener('click', e => {
    const t = /** @type {HTMLElement} */ (e.target).closest('[role=tab]');
    if (t instanceof HTMLElement && t.dataset.tab) showTab(t.dataset.tab);
  });
  list.addEventListener('keydown', e => {
    const all = tabs(), i = all.findIndex(t => t.getAttribute('aria-selected') === 'true');
    const to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: all.length - 1 }[/** @type {KeyboardEvent} */ (e).key];
    if (to === undefined) return;
    e.preventDefault(); e.stopPropagation();
    showTab(/** @type {string} */ (all[(to + all.length) % all.length].dataset.tab), true);
  });
}
