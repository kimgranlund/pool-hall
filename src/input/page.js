// The page below the game: today's table, the games and drills to pick, and the keys its shooting tips name. A pick
// opens Choose a game with it selected, so a match on the table is given up only when the player presses Start there.

import { capsOf } from './lessons.js';
import { drillOf, pickGame } from './onboarding.js';

/** @typedef {import('../app/controller.js').Controller} Controller */
/** @typedef {import('./index.js').InputView} InputView */
/** @typedef {import('./index.js').Shared} Shared */
/** @typedef {import('./onboarding.js').FlowPorts} FlowPorts */
/** @typedef {import('../view/onboarding.js').SetupPick} SetupPick */

/** Whether starting something else would lose play: shots taken in a match not over yet, between its racks included. @param {ReturnType<Controller['model']>} model */
const underWay = ({ match: m, over }) => !over && !m.drill?.key.startsWith('lesson-') && m.players.some(p => p.stats.shots > 0);

/**
 * Choose a game, with one selected. The opponent, length and table size in play stay as they are; a first visit gets the shelf's own easier start.
 * @param {Controller} c @param {InputView} view @param {Shared} sh @param {FlowPorts} flow @param {SetupPick['game']} [game] left out, the shelf's last pick
 */
export function openShelf(c, view, sh, flow, game) {
  const ob = view.onboarding;
  if (sh.replaying()) /** @type {any} */ (window).__pool.replay.stop();
  // as the card's own Choose a game does: the lessons stay in Settings
  if (ob.screen()) flow.record.skip();
  else {
    const { match: m, params } = c.model(), was = ob.pick();
    // from the computer player itself: Settings' own Player 2 picker says Person until Settings first opens
    const ai = /** @type {any} */ (window).__pool?.ai;
    const opponent = ai ? /** @type {SetupPick['opponent']} */ (ai.level() ?? 'human') : was.opponent;
    const size = m.drill?.day ? was.size : params.size;   // the table of the day is out on the house's table, not the player's
    ob.setPick(m.game === 'drill' ? { ...was, opponent, size } : { game: m.game, opponent, size, length: m.game === 'straight' ? m.goal : m.race });
  }
  ob.setPick(pickGame(ob.pick(), game ?? ob.pick().game, sh.lengths)); ob.show('setup');
}

/** Play today's table or go on with it; over a match under way, Choose a game asks first. The balls are at rest. @param {Controller} c @param {InputView} view @param {Shared} sh @param {FlowPorts} flow @returns {boolean} whether it is on the table */
export function playToday(c, view, sh, flow) {
  const m = c.model(); if (!m.daily) return false;
  const on = m.daily.table?.day === m.daily.today && m.match.winner == null;
  if (!on && underWay(m)) { openShelf(c, view, sh, flow, 'drill:daily'); return false; }
  if (sh.replaying()) /** @type {any} */ (window).__pool.replay.stop();
  if (view.onboarding.screen()) flow.record.skip();
  if (!on) { c.newGame('drill', undefined, { drill: 'daily' }); view.clearTrace(); }
  view.onboarding.show(null);
  return true;
}

/**
 * @param {Controller} c @param {InputView} view @param {Shared} sh @param {FlowPorts} flow
 * @returns {{ keys(): void, update(m: ReturnType<Controller['model']>): void } | null} null on a page without the section (the design guide's frames)
 */
export function bindPage(c, view, sh, flow) {
  const page = document.getElementById('writeup'), ob = view.onboarding;
  if (!page) return null;
  const notes = /** @type {NodeListOf<HTMLElement>} */ (page.querySelectorAll('.pagenote'));

  // the setup shelf's own tiles, so a game has one name, one line and one rack picture
  for (const shelf of page.querySelectorAll('[data-shelf]')) {
    const drills = shelf.getAttribute('data-shelf') === 'Drills';
    for (const tile of document.querySelectorAll('#obsetup [data-game]')) {
      const game = tile.getAttribute('data-game') ?? '';
      if (game === 'drill:daily' || game.startsWith('drill:') !== drills) continue;
      const copy = /** @type {HTMLElement} */ (tile.cloneNode(true));
      copy.removeAttribute('aria-pressed'); copy.removeAttribute('data-game');
      copy.dataset.pick = game; copy.setAttribute('aria-haspopup', 'dialog');
      shelf.append(copy);
    }
  }

  /** Whether a new game can start now; while the balls move, say why not beside the button. @param {Element} from */
  const ready = from => {
    if (c.model().mode === 'run') {
      const note = /** @type {HTMLElement} */ ((from.closest('[data-shelf]')?.previousElementSibling ?? from.closest('section')?.querySelector('.pagenote')));
      note.textContent = 'Wait for the balls to stop.'; note.hidden = false;
      return false;
    }
    return true;
  };
  const toTable = () => { window.scrollTo({ top: 0, behavior: 'instant' }); document.getElementById('table')?.focus({ preventScroll: true }); };

  page.addEventListener('click', e => {
    const b = e.target instanceof Element ? e.target.closest('button') : null;
    if (!b || !ready(b)) return;
    const pick = b.dataset.pick;
    if (pick) { openShelf(c, view, sh, flow, pick.startsWith('drill:') ? `drill:${drillOf(pick)}` : /** @type {SetupPick['game']} */ (pick)); return; }
    if (!playToday(c, view, sh, flow)) return;
    // the card's controls stay inert until the next frame draws the change of screen
    requestAnimationFrame(() => requestAnimationFrame(toTable));
  });
  // a match started from the shelf is played at the table, not where the reader left the page; Back leaves them there
  document.querySelector('#obsetup')?.addEventListener('close', () => { if (started) toTable(); started = false; });
  let started = false;
  document.querySelector('#obsetup [data-ob=start]')?.addEventListener('click', () => { started = c.model().mode !== 'run'; });

  const keys = () => {
    for (const k of /** @type {NodeListOf<HTMLElement>} */ (page.querySelectorAll('kbd[data-cap]')))
      k.textContent = capsOf(/** @type {import('./lessons.js').KeyRef} */ (k.dataset.cap), sh.names).join(' ');
  };
  keys();
  return {
    keys,
    /** Each frame: the tips for the device in hand, and no waiting note once the balls stop. */
    update(m) {
      const d = ob.device() === 'touch' ? 'touch' : 'desk';
      if (page.dataset.device !== d) page.dataset.device = d;
      if (m.mode !== 'run') for (const n of notes) if (!n.hidden) n.hidden = true;
    },
  };
}
