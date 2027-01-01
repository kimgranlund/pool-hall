// The coach's chat: opening it from the Menu, the phone's top corner or the toolbar at any point of a match, which stays as it is; asking; adding
// pictures by camera, file, paste or drop; and the buttons a reply brings, which press the controls the page already has.

import { openPicture } from './photopicture.js';
import { showTabOf } from './settings.js';

/** @typedef {import('../app/agent.js').ActionName} ActionName */
/** @typedef {import('../app/agent.js').ChatPicture} ChatPicture */

/** The control each action presses, so that each is wired once. @type {Record<ActionName, string>} */
const PRESS = { 'new:eight': '#writeup [data-pick=eight]', 'new:nine': '#writeup [data-pick=nine]', 'new:ten': '#writeup [data-pick=ten]', 'new:straight': '#writeup [data-pick=straight]', 'new:onepocket': '#writeup [data-pick=onepocket]', 'new:bank': '#writeup [data-pick=bank]',
  daily: '[data-menu=daily]', lessons: '#lessonsbtn', record: '#recordbtn', settings: '#settingsbtn', replay: '#replaybtn', photo: '#photobtn' };
const control = (/** @type {ActionName} */ a) => /** @type {HTMLButtonElement | null} */ (document.querySelector(PRESS[a]));
/** Whether an action can be done now. @param {ActionName} a @param {boolean} rolling whether the balls are moving */
export function canDo(a, rolling) { const b = control(a); return !!b && !b.disabled && (a !== 'photo' || !b.hidden) && !(rolling && (a === 'daily' || a === 'replay' || a.startsWith('new:'))); }

/** A picture as Claude is sent it: turned upright and scaled, without what the camera wrote in the file. @param {Blob} file @returns {Promise<ChatPicture>} */
async function chatPicture(file) {
  const p = await openPicture(file), { blob } = await p.piece({ x: 0, y: 0, w: p.w, h: p.h });
  return { blob, file, url: URL.createObjectURL(blob) };
}

/**
 * @param {import('../app/agent.js').AgentChat} chat @param {import('../view/agent.js').AgentView} view
 * @param {{ line: Promise<import('../app/agent.js').Line | null>, show: (role: import('../app/ai/choices.js').Role) => boolean, read: (file: Blob, question: string) => void, fix: () => void, level: () => import('../contracts').SkillKey }} ports
 *   line: whether this page can ask Claude; show: draw one of the pro's plays, false when the table has changed since; read: hand a photo to the photo reader; fix: open the balls of the player's table to move them by hand; level: the player's
 */
export function bindAgent(chat, view, { line, show, read, fix, level }) {
  const $ = (/** @type {string} */ s) => /** @type {HTMLElement} */ (document.querySelector(s));
  const panel = $('#agent'), box = /** @type {HTMLInputElement} */ ($('#agentbox')), wide = matchMedia('(min-width:901px) and (min-height:521px)');
  const files = { take: /** @type {HTMLInputElement} */ ($('#agenttake')), choose: /** @type {HTMLInputElement} */ ($('#agentchoose')) };
  const openers = [$('#coachbtn'), $('#coachtop')];
  /** @type {ChatPicture[]} */ let staged = [];
  let most = 0, note = '';
  /** Pictures chosen from the start screen are sent at once: there is nothing to add to "here is my table". */ let atOnce = false;
  /** @type {HTMLElement | null} */ let from = null;
  const draw = () => { if (!panel.hidden) view.render(chat.model(), { pictures: staged, note, sends: most > 0, level: level() }); };
  const open = (/** @type {boolean} */ on) => {
    if (on === !panel.hidden) return;
    if (on) from = /** @type {HTMLElement | null} */ (document.activeElement);
    panel.hidden = !on; for (const b of openers) b.setAttribute('aria-expanded', String(on));
    note = ''; draw();
    if (on) (wide.matches ? box : $('#agentl')).focus({ preventScroll: true });   // on a phone a focused box would bring up the keyboard over the photo buttons
    else (from?.getClientRects().length ? from : $('#table')).focus({ preventScroll: true });
  };
  const add = async (/** @type {readonly File[]} */ list) => {
    const pics = list.filter(f => f.type.startsWith('image/') || !f.type); note = '';   // some phones give a photo no type
    if (list.length && !pics.length) note = 'Only pictures can be added.';
    if (staged.length + pics.length > most) note = `One question can carry ${most} pictures.`;
    for (const f of pics.slice(0, most - staged.length)) { try { const p = await chatPicture(f); if (staged.length < most) staged = [...staged, p]; else URL.revokeObjectURL(p.url); } catch { note = 'This file cannot be opened as a picture. Choose a JPEG or PNG photo.'; } }
    if (atOnce && staged.length && !note) ask(box.value); atOnce = false;
    draw();
  };
  const ask = (/** @type {string} */ text) => { const pics = staged; staged = []; note = ''; if (!chat.say(text, pics)) staged = pics; draw(); };

  /** @type {Record<string, (v: string) => void>} */
  const acts = {
    close: () => open(false), new() { chat.clear(); draw(); $('#agentl').focus(); }, again: () => chat.again(), say: ask,
    pictures: v => files[/** @type {'take' | 'choose'} */ (v)].click(),
    table(v) { atOnce = true; files[/** @type {'take' | 'choose'} */ (v)].click(); },
    fix() { open(false); fix(); }, level() { open(false); control('settings')?.click(); showTabOf('#level'); document.getElementById('level')?.focus(); },
    drop(v) { const [p] = staged.splice(Number(v), 1); if (p) URL.revokeObjectURL(p.url); draw(); box.focus(); },
    play(v) { if (!show(/** @type {any} */ (v))) { note = 'The table has changed since. Ask again.'; draw(); } else if (!wide.matches) open(false); },
  };
  panel.addEventListener('click', e => {
    const b = /** @type {HTMLElement} */ (e.target).closest('button'), act = b?.dataset.do; if (!b || !act) return;
    if (Object.hasOwn(PRESS, act)) {
      const p = act === 'photo' ? chat.picture() : null; open(false);
      if (p) read(p.file, chat.question()); else control(/** @type {ActionName} */ (act))?.click();
      return;
    }
    const [name, v = ''] = act.split(/:(.*)/s); if (name === 'tell') chat.tell(v, b.textContent ?? ''); else acts[name]?.(v);
  });
  for (const f of Object.values(files)) f.addEventListener('change', () => { const list = [...(f.files ?? [])]; f.value = ''; void add(list); });   // emptied, so that the same file can be chosen again
  $('#agentform').addEventListener('submit', e => { e.preventDefault(); if (chat.model().phase !== 'idle') { chat.stop(); return; } const q = box.value; if (!q.trim() && !staged.length) return; box.value = ''; ask(q); });
  panel.addEventListener('paste', e => { const list = [...(e.clipboardData?.files ?? [])]; if (list.length && most) { e.preventDefault(); void add(list); } });
  panel.addEventListener('dragover', e => { e.preventDefault(); });
  panel.addEventListener('drop', e => { e.preventDefault(); if (most) void add([...(e.dataTransfer?.files ?? [])]); });
  // the game's keys rest while the chat has the focus; Escape closes it
  panel.addEventListener('keydown', e => { if (e.key === 'Escape') { e.preventDefault(); open(false); } if (e.key !== 'Tab') e.stopPropagation(); });
  for (const b of openers) b.addEventListener('click', () => open(!!panel.hidden));
  // over a phone's keyboard the panel keeps to the room that is left
  const room = window.visualViewport, fit = () => panel.style.setProperty('--room', `${Math.round(room?.height ?? innerHeight)}px`); room?.addEventListener('resize', fit); fit();
  void line.then(to => { most = to?.pictures ?? 0; for (const b of openers) b.hidden = !to; draw(); });
  let rolling = false;
  return {
    draw,
    /** Each frame, whether the balls are moving: the sheet does without its blur then, which would be worked out again for every frame. @param {boolean} on */
    rolls(on) { if (on !== rolling) panel.toggleAttribute('data-rolling', rolling = on); },
  };
}
