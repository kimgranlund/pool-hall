// The plays screen: what is still to be said about the shot, the wait, then the strategies compared in words and the
// chosen one's first shot drawn on the photographed layout. Drawn when something changes, never per frame.

import { el, turnedPockets } from './scene.js';
import { createStillTable } from './stilltable.js';
import { drawPro, hiddenIn, proMarks } from './overlay.js';
import { NAME, footText, headline, notOnText, partText, planText, sameStroke, watchText, whatIfText, whyText } from './playtext.js';

/** @typedef {import('../app/plays.js').PlaysModel} PlaysModel */
/** @typedef {import('../app/plays.js').ShownShot} ShownShot */
/** @typedef {import('./playtext.js').Line} Line */
/** @typedef {import('./playtext.js').Part} Part */

const NEED = { game: 'the game', group: 'your balls', skill: 'your level' };
const list = (/** @type {string[]} */ a) => a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a.at(-1)}`;

/** Why Claude gave no answer, by the chat's or claude.ai's code. @type {Readonly<Record<string, string>>} */
const NO_ANSWER = {
  stopped: 'Stopped.', words: 'Claude’s answer did not match the simulations, so it is not shown. Try asking in another way.',
  not_granted: 'Claude was not allowed to answer. Reload the page to be asked again.', rate_limited: 'Your Claude account has reached its usage limit. Try again later.',
  session_expired: 'Your Claude sign-in has ended. Sign in again, then reload the page.', refused: 'Claude would not answer that. Ask something else about the table.',
};
const WAITS = { idle: '', thinking: 'Claude is thinking.', simulating: 'Playing that shot out many times. This can take a while on a phone.' };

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
  const root = $('#playstable'), still = createStillTable(root, $('#playsstage'), finish);
  /** @type {import('./overlay.js').ProMarks} */ let pro;
  /** @type {HTMLElement[]} */ let ends = [];
  /** What the answer was last written for: it is rewritten only then, so focus and scroll stay. */ let written = '';
  const text = (/** @type {string} */ id, /** @type {string} */ s) => { const e = $(id); if (e.textContent !== s) e.textContent = s; };

  /** The chat as last written. @type {readonly import('../app/playchat.js').Entry[]} */ let talked = [];

  /** @param {PlaysModel} m @param {ShownShot | null} shot */
  function drawTable(m, shot) {
    const at = still.fit(); if (!at) return;
    const { map } = at, put = shot?.place, w = m.watch;
    if (at.fresh) { const ov = el('overlay', root); pro = proMarks(ov); ends = hiddenIn(ov)('proring end', 16); }
    if (w) { still.play(w.balls, w.simDt); drawPro(pro, map, w.shot); for (const e of ends) e.style.display = 'none'; return; }
    const balls = m.layout.balls.filter(b => b.id !== 0 || !put);
    still.balls(put ? [...balls, { id: 0, x: put[0], y: put[1] }] : balls);
    drawPro(pro, map, shot);
    ends.forEach((e, i) => { const b = shot?.ends[i]; e.style.display = b ? '' : 'none'; if (b) e.style.transform = `translate3d(${map.X(b.x) - map.r}px,${map.Y(b.y) - map.r}px,0)`; });
  }

  /** A line on the page; each value carries where it came from (tests/browser/plays.test.js). @param {HTMLElement} into @param {Line} line */
  function write(into, line) {
    const name = (/** @type {number} */ i) => { const n = still.pocket(i); return still.rotated() ? turnedPockets(n) : n; };
    for (const p of line) {
      if (typeof p === 'string') { into.append(p); continue; }
      const e = el('', into, 'span'); e.textContent = partText(p, name); e.dataset.from = Object.keys(p)[0];
      if ('rate' in p) { e.dataset.batch = p.rate.batch; e.dataset.event = p.rate.event; }
    }
    return into;
  }

  /** @param {NonNullable<PlaysModel['ready']>} r @param {PlaysModel['now']} now */
  function writeAnswer({ comparison: c, shown, tried }, now) {
    const box = $('#playsstrategies'), on = c.strategies.find(s => s.strategy === shown), asked = tried.find(t => t.key === shown);
    if (!box.childElementCount) for (const s of c.strategies) { const b = el('ui-button playstile', box, 'button'); b.setAttribute('type', 'button'); b.dataset.variant = 'secondary'; b.dataset.strategy = s.strategy; }
    for (const s of c.strategies) {
      const b = /** @type {HTMLElement} */ (box.querySelector(`[data-strategy="${s.strategy}"]`)), h = s.on ? headline(s.plan) : null;
      b.replaceChildren(); b.setAttribute('aria-pressed', String(s.strategy === shown));
      el('', b, 'b').textContent = NAME[s.strategy];
      if (h) { write(el('playfig', b, 'span'), [{ rate: h.rate }]); el('', b, 'small').textContent = (s.strategy === c.recommended ? 'Best. ' : '') + h.label; } else el('', b, 'small').textContent = 'Not on here';
    }
    const into = $('#playsplan'); into.replaceChildren(); if (!on && !asked) return;
    const says = now ? planText(c, now.plan, now.shot) : null, para = (/** @type {Line} */ l, cls = '') => write(el(cls, into, 'p'), l);
    if (!now || !says) { if (on && !on.on) para(notOnText(on), 'lead'); return; }
    para(says.say, 'lead');
    if (asked) para(whatIfText(asked.result));
    else if (shown === c.recommended) para(whyText(c));
    else { const best = c.strategies.find(s => s.strategy === c.recommended); if (best?.on && sameStroke(best.plan, now.plan)) para(['The same first shot as the best play.']); }
    para(says.how); if (says.after) para(says.after);
    if (says.watch.length) { el('', into, 'h3').textContent = 'Watch out'; const ul = el('', into, 'ul'); for (const w of says.watch) write(el('', ul, 'li'), w); }
    else if (says.best) para(['No other spin or speed we tried was clearly worse, and nothing else stands out to avoid.']);
    el('', into, 'h3').textContent = 'How it turns out';
    const dl = el('', into, 'dl'); for (const { label, rate } of says.rows) { el('', dl, 'dt').textContent = label; write(el('playfig', dl, 'dd'), [{ rate }]); }
    para(footText([...says.rows.map(x => x.rate), ...(says.best ? c.cautions.map(w => w.rate) : [])]), 'note');
  }

  /** What a reply rests on: its figures with what each counts, and the plays simulated for it. @param {HTMLElement} at @param {Exclude<import('../app/playchat.js').Entry, { from: 'you' }>} e @param {NonNullable<PlaysModel['ready']>} r */
  function writeProof(at, e, r) {
    const figures = e.from === 'claude' ? e.figures : []; if (figures.length) {
      const dl = el('', at, 'dl'); for (const f of figures) { const dt = el('', dl, 'dt'); write(dt, [...f.plan, `: ${f.means}`]); write(el('playfig', dl, 'dd'), [f.value]); }
    }
    for (const key of e.tried) {
      const t = r.tried.find(x => x.key === key); if (!t) continue;
      if (e.from === 'failed') write(el('', at, 'p'), whatIfText(t.result));
      if (!t.shot) continue;
      const b = el('ui-button', at, 'button'); b.setAttribute('type', 'button'); b.dataset.variant = 'secondary'; b.dataset.show = key; b.textContent = 'Show this play';
    }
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
  /** Whether the match had its shot controls out, while a photo's table on an upright phone has put them away. @type {{ shot: string | undefined } | null} */ let own = null;

  return {
    use: still.use, rotated: still.rotated,
    /** Only the balls of the stroke being watched, each frame. @param {PlaysModel} m */
    watch(m) { drawTable(m, null); },
    /** A pocket's name as the table lies on screen. @param {number} i */
    pocket: i => { const n = still.pocket(i); return still.rotated() ? turnedPockets(n) : n; },
    /** The chat, written on as it grows. @param {import('../app/playchat.js').ChatModel} chat @param {PlaysModel} m */
    chat({ entries, phase }, m) {
      const log = $('#playschatlog'), r = m.ready; if (!r) return;
      if (talked.some((e, i) => e !== entries[i])) { log.replaceChildren(); talked = []; }
      const wait = log.querySelector('[data-who=wait]'), before = log.scrollHeight; if (wait && (wait.textContent !== WAITS[phase] || entries.length > talked.length)) wait.remove();
      for (const e of entries.slice(talked.length)) {
        const at = el('playsaid', log); at.dataset.who = e.from;
        if (e.from === 'you') at.textContent = e.text;
        else { const p = el('', at, 'p'); if (e.from === 'claude') write(p, e.line); else p.textContent = NO_ANSWER[e.why] ?? 'Claude could not answer just now. Try again.'; writeProof(at, e, r); }
      }
      talked = entries;
      if (WAITS[phase] && !log.querySelector('[data-who=wait]')) { const at = el('playsaid', log); at.dataset.who = 'wait'; at.textContent = WAITS[phase]; }
      const last = log.lastElementChild; if (last && log.scrollHeight !== before) last.scrollIntoView({ block: 'nearest' });
      text('#playschatgo', phase === 'idle' ? 'Ask' : 'Stop');
    },
    /** The bar over the table while a suggested shot is played; null puts it away. @param {import('../app/phototable.js').PhotoShot | null} p */
    bar(p) {
      const key = p ? p.strategy + p.set : ''; if (key === barred) return; barred = key;
      const game = $('.game'), was = game.hasAttribute('data-photo'); game.toggleAttribute('data-photo', !!p);
      if (p && !was && matchMedia('(orientation:portrait) and (max-width:900px)').matches) { own = { shot: game.dataset.shot }; game.dataset.shot = 'closed'; }
      if (!p && own) { if (own.shot == null) delete game.dataset.shot; else game.dataset.shot = own.shot; own = null; }
      $('#photobar').hidden = !p; if (!p) return;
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
