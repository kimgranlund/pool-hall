// The coach's chat (src/app/agent.js): a panel beside the table, or over its upper part on a phone, with the match in sight. It writes the talk as
// text only, what is being answered while it comes, and the buttons a reply brings. What a press does is src/input/agent.js.

import { drawIcon, icons } from './icons.js';
import { PLAY_NAMES } from './hud.js';
import { NO_ANSWER } from './planview.js';
import { writeRun } from './rundiagram.js';
import { el } from './scene.js';

/** @typedef {import('../app/agent.js').AgentModel} AgentModel */
/** @typedef {import('../app/agent.js').AgentEntry} AgentEntry */
/** @typedef {import('../app/agent.js').ChatPicture} ChatPicture */

const WAITS = { idle: '', table: '', thinking: 'The coach is thinking.', pro: 'Working out the best shots.', writing: '' };
const LEFT = 'A sentence was left out: it gave odds the game has not worked out.', CUT = 'The answer was too long and stops here. Ask for the rest.', OTHER = 'Sonnet 5.6 was not available on your account, so your usual Claude model answered.';
const LEVELS = { beginner: 'Beginner', club: 'Club player', strong: 'A player', pro: 'Pro' };
/** Why there is no answer, where the plays' chat says it for its own case. @type {Readonly<Record<string, string>>} */
const WHY = { words: 'There was no answer that can be shown. Try asking in another way.', refused: 'Claude would not answer that. Ask something else.', image_rejected: 'Claude could not open that picture. Choose another one.', prompt_too_large: 'This talk has grown too long. Start a new one.' };

/** @param {() => import('./scene.js').BallSet} set the game's own ball set */
export function createAgentView(set) {
  const $ = (/** @type {string} */ s) => /** @type {HTMLElement} */ (document.querySelector(s));
  const log = $('#agentlog'), talk = $('#agenttalk'), staged = $('#agentpics'), box = /** @type {HTMLInputElement} */ ($('#agentbox')), go = /** @type {HTMLButtonElement} */ ($('#agentgo'));
  /** What is written, entry by entry. @type {AgentEntry[]} */ let written = [];
  /** @type {HTMLElement | null} */ let live = null;
  const button = (/** @type {HTMLElement} */ into, /** @type {string} */ act, /** @type {string} */ name) => { const b = el('ui-button', into, 'button'); b.setAttribute('type', 'button'); b.dataset.variant = 'secondary'; b.dataset.do = act; b.textContent = name; return b; };
  const words = (/** @type {HTMLElement} */ at, /** @type {string} */ text, cls = '') => { for (const p of text.split(/\n+/)) if (p.trim()) el(cls, at, 'p').textContent = p; };
  const picture = (/** @type {HTMLElement} */ into, /** @type {ChatPicture} */ p, /** @type {string} */ alt) => { const i = /** @type {HTMLImageElement} */ (el('agentpic', into, 'img')); i.src = p.url; i.alt = alt; };

  /** The player's table: what is being read or asked, then the run as it is found. @param {HTMLElement} at @param {import('../app/tablerun.js').TableModel} t */
  function writeTable(at, { state, text, asks, run }) {
    if (run) writeRun(at, run, { set, busy: state === 'planning' });
    if (run && state === 'done') { if (run.ending) words(at, run.ending); if (run.notes.length) words(at, run.notes.join(' '), 'note'); }
    if (text) words(at, text, state === 'asking' ? '' : 'note');
    const row = el('agentbuttons', at);
    if (asks.length && state === 'reading') el('note', row, 'span').textContent = 'Table size';
    for (const a of asks) button(row, `tell:${a.do}`, state === 'done' ? `It is ${a.label}` : a.label);
    if (state === 'done') button(row, 'fix', 'Move the balls');
  }
  /** @param {HTMLElement} at @param {AgentEntry} e */
  function write(at, e) {
    at.dataset.who = e.from;
    if (e.from === 'you') { for (const p of e.pictures) picture(at, p, 'Your picture'); words(at, e.text); return; }
    if (e.from === 'table') { writeTable(at, e.table); return; }
    words(at, e.text);
    for (const c of e.cards) {
      const row = el(c.kind === 'plays' ? 'agentplays' : 'agentbuttons', at);
      if (c.kind === 'buttons') for (const b of c.buttons) button(row, b.do, b.label);
      else for (const p of c.plays) { const b = button(row, `play:${p.role}`, ''); el('', b, 'b').textContent = PLAY_NAMES[p.role]; el('', b, 'small').textContent = p.words.replace(`${PLAY_NAMES[p.role]}: `, '').replace(/^./, c => c.toUpperCase()); el('', b, 'span').textContent = 'Show it on the table'; }
    }
    if (e.from === 'failed') { words(at, WHY[e.why] ?? NO_ANSWER[e.why] ?? 'Claude could not answer just now.', 'note'); if (e.why !== 'refused' && e.why !== 'not_granted') button(el('agentbuttons', at), 'again', 'Ask again'); }
    else { if (e.other) words(at, OTHER, 'note'); if (e.left) words(at, LEFT, 'note'); if (e.cut) words(at, CUT, 'note'); }
  }

  return {
    /** @param {AgentModel} m @param {{ pictures: readonly ChatPicture[], note: string, sends: boolean, level: import('../contracts').SkillKey }} on pictures: added to the next question; note: what a press or a file led to; sends: whether pictures can be sent; level: the player's */
    render({ entries, phase, live: now }, { pictures, note, sends, level }) {
      const end = log.scrollHeight - log.scrollTop - log.clientHeight < 40, asked = entries.length > written.length && entries.at(-1)?.from !== 'claude', from = entries.findLastIndex(e => e.from === 'you'), plan = entries.findIndex((e, i) => i > from && e.from === 'table');
      live?.remove(); live = null;
      if (written.some((e, i) => e !== entries[i])) { const same = written.findIndex((e, i) => e !== entries[i]); while (talk.children.length > same) talk.lastElementChild?.remove(); written = written.slice(0, same); }
      for (const e of entries.slice(written.length)) write(el('agentsaid', talk), e);
      written = [...entries];
      if (phase !== 'idle' && phase !== 'table') { live = el('agentsaid', talk); live.dataset.who = 'claude'; if (now?.text) words(live, now.text); if (WAITS[phase]) words(live, WAITS[phase], 'note'); }
      // the last reply's buttons only: an older one is about a table that has moved on
      talk.querySelectorAll('.agentsaid').forEach((e, i) => { for (const r of e.querySelectorAll('.agentplays,.agentbuttons')) r.toggleAttribute('inert', i < (plan < 0 ? entries.length - 1 : plan) || phase !== 'idle' && phase !== 'table'); });
      $('#agentstart').hidden = entries.length > 0; $('#agent').toggleAttribute('data-table', plan >= 0 || entries.some(e => e.from === 'table')); $('#agentlevel').textContent = LEVELS[level]; $('#agentnew').hidden = !entries.length;
      staged.replaceChildren(); staged.hidden = !pictures.length;
      pictures.forEach((p, i) => { const b = button(staged, `drop:${i}`, ''); b.dataset.variant = 'quiet'; b.setAttribute('aria-label', `Leave out picture ${i + 1}`); picture(b, p, ''); b.append(drawIcon(icons.close)); });
      for (const e of /** @type {NodeListOf<HTMLElement>} */ (document.querySelectorAll('#agent [data-pictures]'))) e.hidden = !sends;
      box.placeholder = pictures.length ? 'Ask about this picture' : 'Ask the coach'; go.textContent = phase === 'idle' ? 'Ask' : 'Stop';
      $('#agentnote').textContent = note; $('#agentnote').hidden = !note;
      const last = entries.at(-1), says = phase === 'idle' ? last && last.from !== 'you' && last.from !== 'table' ? /** @type {HTMLElement} */ (talk.lastElementChild).innerText : '' : WAITS[phase];
      if (says || phase === 'idle') { const at = $('#agentsay'); if (at.textContent !== says) at.textContent = says; }   // heard once whole, not word by word
      // a plan keeps its top in sight while the words under it come; else the newest words are
      if (entries.length && (end || asked)) log.scrollTop = plan >= 0 ? /** @type {HTMLElement} */ (talk.children[plan]).offsetTop - log.offsetTop : log.scrollHeight;
    },
  };
}
/** @typedef {ReturnType<typeof createAgentView>} AgentView */
