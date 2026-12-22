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
  const changed = on.getAttribute('aria-selected') !== 'true';
  for (const t of all) {
    const sel = t === on, panel = document.getElementById(/** @type {string} */ (t.getAttribute('aria-controls')));
    if (!panel) throw new Error(`settings tab ${t.dataset.tab} has no panel`);
    t.setAttribute('aria-selected', String(sel)); t.tabIndex = sel ? 0 : -1; panel.hidden = !sel;
  }
  if (changed) document.querySelector('#settings .setbody')?.scrollTo(0, 0);
  if (focus) on.focus();
  try { localStorage.setItem(TAB_KEY, name); } catch { /* storage refused: this visit only */ }
}

/** Show the tab that holds a setting, so the caller can focus it. @param {string} sel the setting's selector */
export function showTabOf(sel) {
  const name = /** @type {HTMLElement | null} */ (document.querySelector(sel)?.closest('[role=tabpanel]') ?? null)?.dataset.tab;
  if (name) showTab(name);
}

/** @param {() => void} refreshRack Read the live cue after a game or player change in Play. */
export function bindSettingsTabs(refreshRack) {
  const list = document.querySelector('#settings [role=tablist]');
  if (!list) return;
  bindDescriptions();
  let last = null; try { last = localStorage.getItem(TAB_KEY); } catch { /* no storage: Play */ }
  if (last && tabs().some(t => t.dataset.tab === last)) showTab(last);
  const activate = (/** @type {string} */ name) => {
    showTab(name, true);
    if (name === 'gear') refreshRack();
  };
  list.addEventListener('click', e => {
    const t = /** @type {HTMLElement} */ (e.target).closest('[role=tab]');
    if (t instanceof HTMLElement && t.dataset.tab) activate(t.dataset.tab);
  });
  list.addEventListener('keydown', e => {
    const all = tabs(), i = all.findIndex(t => t.getAttribute('aria-selected') === 'true');
    const to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: all.length - 1 }[/** @type {KeyboardEvent} */ (e).key];
    if (to === undefined) return;
    e.preventDefault(); e.stopPropagation();
    activate(/** @type {string} */ (all[(to + all.length) % all.length].dataset.tab));
  });
}

// Keep the live explanations inside the modal. A shelf draft has no live
// match to undo. The table's ordinary status is inert while Settings is open.
function bindDescriptions() {
  const byId = (/** @type {string} */ id) => /** @type {HTMLElement} */ (document.getElementById(id));
  const checked = (/** @type {string} */ id) => /** @type {HTMLInputElement} */ (byId(id)).checked;
  const settings = byId('settings');
  const resetTarget = () => { byId('racenote').textContent = byId('goalnote').textContent = ''; };
  settings.addEventListener('close', resetTarget);
  byId('game').addEventListener('change', resetTarget);
  for (const id of ['race', 'goal']) {
    const field = /** @type {HTMLSelectElement} */ (byId(id));
    field.addEventListener('change', () => {
      resetTarget();
      if (byId('obsetup').hasAttribute('open')) return;
      const target = id === 'goal' ? field.value + ' points per game' : field.value === '0' ? 'open play' : 'first to ' + field.value;
      byId(id + 'note').textContent = 'New match · ' + target + '. Close Settings to Undo.';
    });
  }

  const prediction = /** @type {HTMLSelectElement} */ (byId('previewlen'));
  function marks() {
    const path = byId('predictkey'), ghost = byId('ghostkey');
    path.hidden = prediction.value === 'off';
    path.textContent = path.hidden ? '' : prediction.selectedOptions[0].textContent + ' prediction';
    ghost.hidden = !checked('guide');
    byId('nomarks').hidden = !(path.hidden && ghost.hidden);
  }
  prediction.addEventListener('change', marks);
  byId('guide').addEventListener('change', marks);
  byId('settingsbtn').addEventListener('click', marks);
  marks();
  const dots = () => { byId('sethint').textContent = 'Cue ball dots stay ' + (checked('spots') ? 'on' : 'off') + '. Change them in Aim & view.'; };
  byId('spots').addEventListener('change', dots);
  dots();
  const phone = () => {
    byId('bleedhint').textContent = (checked('bleedset') ? 'Fill the screen.' : 'Keep the rails in view.')
      + ' Saved for portrait phones in full screen.'
      + (matchMedia('(pointer: coarse)').matches ? ' Tap Done to see the table.' : ' Desktop stays the same.');
  };
  byId('bleedset').addEventListener('change', phone);
  phone();
}
