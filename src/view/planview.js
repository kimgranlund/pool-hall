// A plan as the page shows it: drawn on a still table, written out with every value's source beside it, and the talk about
// it. The plays screen and the phone's photo page are both made of these.

import { el, turnedPockets } from './scene.js';
import { createStillTable } from './stilltable.js';
import { drawPro, hiddenIn, proMarks } from './overlay.js';
import { footText, notOnText, partText, planText, sameStroke, whatIfText, whyText } from './playtext.js';

/** @typedef {import('../app/plays.js').PlaysModel} PlaysModel */
/** @typedef {import('../app/plays.js').ShownShot} ShownShot */
/** @typedef {import('./playtext.js').Line} Line */

/** @param {HTMLElement} root @param {HTMLElement} stage the room it has @param {() => import('./stilltable.js').Finish} finish */
export function createPlanTable(root, stage, finish) {
  const still = createStillTable(root, stage, finish);
  /** @type {import('./overlay.js').ProMarks} */ let pro;
  /** @type {HTMLElement[]} */ let ends = [];
  return {
    still,
    /** The layout with a plan's first shot, or the stroke being watched. @param {Pick<PlaysModel, 'layout' | 'watch'>} m @param {ShownShot | null} shot */
    draw(m, shot) {
      const at = still.fit(); if (!at) return;
      const { map } = at, put = shot?.place, w = m.watch;
      if (at.fresh) { const ov = el('overlay', root); pro = proMarks(ov); ends = hiddenIn(ov)('proring end', 16); }
      if (w) { still.play(w.balls, w.simDt); drawPro(pro, map, w.shot); for (const e of ends) e.style.display = 'none'; return; }
      const balls = m.layout.balls.filter(b => b.id !== 0 || !put);
      still.balls(put ? [...balls, { id: 0, x: put[0], y: put[1] }] : balls);
      drawPro(pro, map, shot);
      ends.forEach((e, i) => { const b = shot?.ends[i]; e.style.display = b ? '' : 'none'; if (b) e.style.transform = `translate3d(${map.X(b.x) - map.r}px,${map.Y(b.y) - map.r}px,0)`; });
    },
    /** A pocket's name as the table lies on screen. @param {number} i */
    pocket: i => { const n = still.pocket(i); return still.rotated() ? turnedPockets(n) : n; },
  };
}

/** @param {(i: number) => string} pocket a pocket's name as the table lies on screen */
export function createPlanWords(pocket) {
  /** A line on the page; each value carries where it came from (tests/browser/plays.test.js). @param {HTMLElement} into @param {Line} line */
  function write(into, line) {
    for (const p of line) {
      if (typeof p === 'string') { into.append(p); continue; }
      const e = el('', into, 'span'); e.textContent = partText(p, pocket); e.dataset.from = Object.keys(p)[0];
      if ('rate' in p) { e.dataset.batch = p.rate.batch; e.dataset.event = p.rate.event; }
    }
    return into;
  }
  /** Everything about the plan on show: what to do, why, how, what to watch out for and how it turns out. @param {HTMLElement} into @param {NonNullable<PlaysModel['ready']>} r @param {PlaysModel['now']} now */
  function writePlan(into, { comparison: c, shown, tried }, now) {
    const on = c.strategies.find(s => s.strategy === shown), asked = tried.find(t => t.key === shown);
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
  return { write, writePlan };
}

/** Why Claude gave no answer, by the chat's or claude.ai's code. @type {Readonly<Record<string, string>>} */
export const NO_ANSWER = {
  stopped: 'Stopped.', words: 'Claude’s answer did not match the simulations, so it is not shown. Try asking in another way.',
  not_granted: 'Claude was not allowed to answer. Reload the page to be asked again.', rate_limited: 'Your Claude account has reached its usage limit. Try again later.',
  session_expired: 'Your Claude sign-in has ended. Sign in again, then reload the page.', refused: 'Claude would not answer that. Ask something else about the table.',
  limit_visitor: 'You have used up today’s questions for the coach. It is back at midnight UTC.', limit_day: 'The coach has reached its limit for today. It is back at midnight UTC.',
  limit_month: 'The coach has reached its limit for this month. It is back on the 1st.', busy: 'Claude is busy just now. Try again in a minute.',
};
export const WAITS = { idle: '', thinking: 'Claude is thinking.', simulating: 'Playing that shot out many times. This can take a while on a phone.' };

/** The talk about the plays, written on as it grows. @param {HTMLElement} log @param {ReturnType<typeof createPlanWords>['write']} write */
export function createTalk(log, write) {
  /** The talk as last written. @type {readonly import('../app/playchat.js').Entry[]} */ let talked = [];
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
  return {
    /** @param {import('../app/playchat.js').ChatModel} chat @param {NonNullable<PlaysModel['ready']>} r */
    render({ entries, phase }, r) {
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
    },
  };
}
