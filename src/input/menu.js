// The full-bleed phone's Menu, top left: the game as a whole, where the toolbar is this match and the ring this shot. Its rows
// press the controls the other layouts already have, so each action is wired once. New game and the table of the day share
// page.js's way into Choose a game, which gives up the match only at Start.

import { openShelf, playToday } from './page.js';

/** @typedef {import('../app/controller.js').Controller} Controller */

/** @param {Controller} c @param {import('./index.js').InputView} view @param {import('./index.js').Shared} sh @param {import('./onboarding.js').FlowPorts} flow */
export function bindMenu(c, view, sh, flow) {
  const $ = (/** @type {string} */ id) => /** @type {HTMLElement} */ (document.getElementById(id));
  const menu = /** @type {HTMLDialogElement} */ ($('gamemenu')), settings = /** @type {HTMLDialogElement} */ ($('settings'));
  const lessons = /** @type {HTMLDialogElement} */ ($('lessonlist')), wait = $('menuwait');
  const row = (/** @type {string} */ name) => /** @type {HTMLElement} */ (menu.querySelector(`[data-menu=${name}]`));

  $('menubtn').addEventListener('click', () => {
    row('photo').hidden = $('photobtn').hidden; row('coach').hidden = $('coachbtn').hidden;   // shown once this page can ask Claude
    row('daily').hidden = !c.model().daily;
    wait.hidden = true;
    menu.showModal();
  });

  /** @type {Record<string, () => void>} */
  const acts = {
    new() { const { game, drill } = c.model().match; openShelf(c, view, sh, flow, !drill ? /** @type {import('./onboarding.js').SetupPick['game']} */ (game) : drill.key.startsWith('lesson-') ? undefined : `drill:${/** @type {'stop'} */ (drill.key)}`); },
    daily: () => playToday(c, view, sh, flow),
    practice: () => $('lessonsbtn').click(),
    coach: () => $('coachtop').click(),
    photo: () => $('photobtn').click(),
    record: () => $('recordbtn').click(),
    // what the menu holds itself stays out of Settings when it is opened from here
    settings() { settings.dataset.from = 'menu'; $('settingsbtn').click(); },
  };
  menu.addEventListener('click', e => {
    if (e.target === menu) { menu.close(); return; }
    const act = /** @type {HTMLElement} */ (e.target).closest('button')?.dataset.menu; if (!act) return;
    if (act === 'daily' && c.model().mode === 'run') { wait.hidden = false; return; }
    menu.close(); acts[act]();
  });
  settings.addEventListener('close', () => { delete settings.dataset.from; });

  $('drillsbtn').addEventListener('click', () => { lessons.close(); settings.close(); openShelf(c, view, sh, flow, 'drill:stop'); });
}
