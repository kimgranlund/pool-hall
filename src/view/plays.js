// The plays screen: what is still to be said about the shot, the wait, then the strategies compared in words and the
// chosen one's first shot drawn on the photographed layout. Drawn when something changes, never per frame.

import { el } from './scene.js';
import { createPlanTable, createPlanWords, createTalk } from './planview.js';
import { NAME, headline, watchText } from './playtext.js';

/** @typedef {import('../app/plays.js').PlaysModel} PlaysModel */

const NEED = { game: 'the game', group: 'your balls', skill: 'your level' };
const list = (/** @type {string[]} */ a) => a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a.at(-1)}`;

/** What the page says above the questions, the wait and the answer. @param {PlaysModel} m */
export function playsText(m) {
  if (m.phase === 'failed') return 'No play could be worked out for this table. Check the balls and your answers, then try again.';
  if (m.phase === 'working') return 'Playing each shot out many times with your kind of error. This can take half a minute, or longer on a phone.';
  if (m.phase === 'ready') return '';
  if (!m.games.length) return 'The game ball is not on the table, so there is no rack to finish. Go back and add the 8, or the 9 with no ball over it.';
  return m.needs.length ? `For the player about to shoot. Choose ${list(m.needs.map(n => NEED[n]))}.` : `For the player about to shoot.${m.cueMissing ? ' With no cue ball on the table, it is in hand.' : ''}`;
}

/** @param {() => import('./stilltable.js').Finish} finish the game's own ball set, rails and castings */
export function createPlaysView(finish) {
  const $ = (/** @type {string} */ s) => /** @type {HTMLElement} */ (document.querySelector(s));
  const { still, draw: drawTable, pocket } = createPlanTable($('#playstable'), $('#playsstage'), finish), { write, writePlan } = createPlanWords(pocket), talk = createTalk($('#playschatlog'), write);
  /** What the answer was last written for: it is rewritten only then, so focus and scroll stay. */ let written = '';
  const text = (/** @type {string} */ id, /** @type {string} */ s) => { const e = $(id); if (e.textContent !== s) e.textContent = s; };

  /** @param {NonNullable<PlaysModel['ready']>} r @param {PlaysModel['now']} now */
  function writeAnswer(r, now) {
    const { comparison: c, shown, tried } = r, box = $('#playsstrategies'), on = c.strategies.find(s => s.strategy === shown), asked = tried.find(t => t.key === shown);
    if (!box.childElementCount) for (const s of c.strategies) { const b = el('ui-button playstile', box, 'button'); b.setAttribute('type', 'button'); b.dataset.variant = 'secondary'; b.dataset.strategy = s.strategy; }
    for (const s of c.strategies) {
      const b = /** @type {HTMLElement} */ (box.querySelector(`[data-strategy="${s.strategy}"]`)), h = s.on ? headline(s.plan) : null;
      b.replaceChildren(); b.setAttribute('aria-pressed', String(s.strategy === shown));
      el('', b, 'b').textContent = NAME[s.strategy];
      if (h) { write(el('playfig', b, 'span'), [{ rate: h.rate }]); el('', b, 'small').textContent = (s.strategy === c.recommended ? 'Best. ' : '') + h.label; } else el('', b, 'small').textContent = 'Not on here';
    }
    const into = $('#playsplan'); into.replaceChildren(); if (!on && !asked) return;
    writePlan(into, r, now);
  }

  /** The stroke the watch row was last written for. */ let watched = '';
  /** The row under the title: watch the plan, or the stroke being played and the ways on from it. @param {PlaysModel} m */
  function writeWatch({ now, watch: w }) {
    $('#playswatch').hidden = !now; $('#playswatch').toggleAttribute('data-on', !!w);
    const key = w ? [w.step, w.of, still.rotated(), JSON.stringify(w.stroke)].join() : ''; if (key === watched) return;
    watched = key; const say = $('#watchsay'), how = $('#watchhow'); say.replaceChildren(); how.replaceChildren(); if (!w) return;
    const says = watchText(w); el('', say, 'b').textContent = `Shot ${w.step + 1} of ${w.of}`; write(el('', say, 'span'), says.say); write(how, says.how);
    /** @type {HTMLButtonElement} */ ($('#watchback')).disabled = w.step === 0; /** @type {HTMLButtonElement} */ ($('#watchnext')).disabled = w.step === w.of - 1;
  }

  /** The bar as last drawn. */ let barred = '';
  /** Where the page was scrolled to when practice took the whole screen from a match that was not in player mode. @type {number | null} */ let lent = null;
  /** Whether the match had its shot controls out, while a photo's table on an upright phone has put them away. @type {{ shot: string | undefined } | null} */ let own = null;

  return {
    use: still.use, rotated: still.rotated,
    /** Only the balls of the stroke being watched, each frame. @param {PlaysModel} m */
    watch(m) { drawTable(m, null); },
    /** A pocket's name as the table lies on screen. @param {number} i */
    pocket,
    /** The chat, written on as it grows. @param {import('../app/playchat.js').ChatModel} chat @param {PlaysModel} m */
    chat(chat, m) {
      if (m.ready) talk.render(chat, m.ready);
      text('#playschatgo', chat.phase === 'idle' ? 'Ask' : 'Stop');
    },
    /** The bar over the table while a suggested shot is played; null puts it away. Guided practice has its own line and buttons instead. @param {import('../app/phototable.js').PhotoShot | null} p @param {boolean} [guided] */
    bar(p, guided = false) {
      const key = p ? p.strategy + p.set + guided : ''; if (key === barred) return; barred = key;
      const game = $('.game'), was = game.hasAttribute('data-photo'); game.toggleAttribute('data-photo', !!p); game.toggleAttribute('data-practice', !!p && guided);
      const root = document.documentElement;
      if (p && guided) { if (lent == null && !root.hasAttribute('data-player')) { lent = scrollY; root.setAttribute('data-player', ''); } } else if (lent != null) { root.removeAttribute('data-player'); scrollTo(0, lent); lent = null; }
      if (p && !was && matchMedia('(orientation:portrait) and (max-width:900px)').matches) { own = { shot: game.dataset.shot }; game.dataset.shot = 'closed'; }
      if (!p && own) { if (own.shot == null) delete game.dataset.shot; else game.dataset.shot = own.shot; own = null; }
      $('#photobar').hidden = !p || guided; if (!p) return;
      $('#photoname').textContent = NAME[p.strategy]; $('#photoshoot').textContent = p.set ? 'Shoot' : 'Reset shot';
    },
    /** @param {PlaysModel} m */
    render(m) {
      const { phase, answers: a } = m;
      const { now } = m; drawTable(m, now?.shot ?? null);
      $('#plays').dataset.phase = phase;
      text('#playstitle', phase === 'ready' && m.ready ? `Best play: ${NAME[m.ready.comparison.recommended].toLowerCase()}` : phase === 'working' ? 'Comparing the plays' : 'About this shot');
      text('#playssay', playsText(m));
      $('#playscount').replaceChildren(); if (phase === 'working') { const e = el('', $('#playscount'), 'span'); e.dataset.from = 'played'; e.textContent = String(m.played); $('#playscount').append(' strokes and play-outs so far'); }
      const show = { playsgame: m.games.length > 1, playsgroup: a.game === 'eight', playsskill: m.games.length > 0, playshand: m.games.length > 0 && !m.cueMissing, playsmine: a.game === 'nine', playstheirs: a.game === 'nine' };
      for (const [id, yes] of Object.entries(show)) $('#' + id).hidden = !yes;
      const said = { playsgame: a.game, playsgroup: a.group, playsskill: a.skill, playshand: a.inHand ? 'yes' : 'no', playsmine: String(a.fouls[0]), playstheirs: String(a.fouls[1]) };
      for (const [name, v] of Object.entries(said)) for (const r of /** @type {NodeListOf<HTMLInputElement>} */ (document.querySelectorAll(`#plays input[name=${name}]`))) r.checked = r.value === v;
      const go = /** @type {HTMLButtonElement} */ ($('#playsgo'));
      text('#playsgo', { asking: 'Compare the plays', working: 'Stop', ready: 'Play this shot', failed: 'Change answers' }[phase]);
      writeWatch(m); text('#playsback', m.watch ? 'Back to the plan' : phase === 'ready' ? 'Change answers' : 'Back to the balls');
      go.disabled = m.ready ? !now : phase === 'asking' && (!m.games.length || m.needs.length > 0);
      const key = m.ready ? JSON.stringify([m.ready.comparison.situation, m.layout, m.ready.shown, still.rotated()]) : '';
      if (key !== written) { written = key; if (m.ready) writeAnswer(m.ready, now); }
    },
  };
}
/** @typedef {ReturnType<typeof createPlaysView>} PlaysView */
