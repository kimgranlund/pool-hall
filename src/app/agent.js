// The agent chat: a talk with Claude about the match, pool and the player's pictures, on the player's own claude.ai account,
// or on the public site through the coach's server (coachserver.js). A picture of a real table is read and its run-out planned by the page (tablerun.js) before Claude is asked, so the
// coach talks about shots that were played out, never about what it thinks it sees. Claude gets the match and that plan in words, and tools:
// plan the run again, the pro's plays for the match, and buttons from a fixed list. It never plays, sets or starts anything.

import { ACTIONS, coachTools, coachWords } from './claudewords.js';

/** @typedef {import('./claudewords.js').Brief} Brief */
/** @typedef {{ role: 'user' | 'assistant', content: string }} Turn */
/** A picture in the chat. blob: what Claude is sent; file: as the player chose it, for the photo reader; url: to show it. @typedef {{ blob: Blob, file: Blob, url: string }} ChatPicture */
/** One of the pro's plays. role: what shows it on the table; words: the game's own sentence about it. @typedef {{ role: import('./ai/choices.js').Role, words: string }} ProPlay */
/** What the page draws under a reply. do: an action's name, or `say:` and the player's next words. @typedef {{ kind: 'plays', plays: ProPlay[] } | { kind: 'buttons', buttons: { do: string, label: string }[] }} Card */
/** cut: the answer was too long and stops; left: a sentence with odds nobody worked out was left out; other: a model other than `MODEL` answered. @typedef {{ from: 'claude', text: string, cards: Card[], cut: boolean, left: boolean, other?: boolean }} Said */
/** The player's own table as far as it is read and planned. @typedef {{ from: 'table', table: import('./tablerun.js').TableModel }} TableSaid */
/** @typedef {{ from: 'you', text: string, pictures: readonly ChatPicture[] } | Said | TableSaid | { from: 'failed', why: string, text: string, cards: Card[] }} AgentEntry */
/** live: the answer as far as it has come. @typedef {{ entries: readonly AgentEntry[], phase: 'idle' | 'table' | 'thinking' | 'pro' | 'writing', live: Said | null }} AgentModel */
/** @typedef {{ name: string, description: string, inputSchema?: object, execute: (input: any, context: { signal: AbortSignal }) => unknown }} Tool */
/** claude.ai's `sample`, as this chat uses it (runtime contract 0.2.114, read 2026-12-31). A named model answers where the player could pick it in Claude's own chat, else the tier's, without `modelApplied`. @typedef {((turns: Turn[], opts: { cache: false, model: string, modelTier: 'default', signal: AbortSignal, onText: (t: { text: string }) => void, tools?: Tool[], images?: Blob[], brief?: Brief }) => Promise<{ text: string, truncated: boolean, modelApplied?: string }>) & { server?: boolean, limits(): Promise<{ images?: { maxCount: number }, tools?: unknown } | null> }} SampleChat */
/** How to ask from this page. pictures: the most one question may carry; server: it is asked through the coach's server, which writes the instructions itself from the brief. @typedef {{ sample: SampleChat, pictures: number, tools: boolean, server?: boolean }} Line */

const LONGEST = 1000, TURNS = 16, MOST_BUTTONS = 4;
/** Who the coach is (Kim, 2026-12-31: "Use sonnet 5.6"). */
export const MODEL = 'claude-sonnet-5-6';
/** What a picture sent without words asks. */
const RUN = 'How do I run this out?';

export { ACTIONS };
/** @typedef {keyof typeof ACTIONS} ActionName */

/** Odds in words: a percentage of anything but power, spin or how full a ball is hit, or so many in or out of so many. */
const SHARE = /\d\s*(?:%|per ?cent\b)(?!\s*(?:power|speed|pace|spin|english|draw|follow|full|ball|of (?:the|your|a) (?:ball|power|speed|tip)))/i;
const NUMBER = 'one|two|three|four|five|six|seven|eight|nine|ten|\\d+';
const ODDS = new RegExp(String.raw`\b(${NUMBER})(?:\s+times?)?\s+(?:in|out of(?: every)?)\s+(${NUMBER})\b(?!\s*(?:-?ball|racks?|feet|foot|inch))|\b\d+\s*[/-]\s*\d+\s+(?:chance|shot|odds)|\bfifty[- ]fifty\b`, 'gi');
const plain = (/** @type {string} */ s) => { const i = NUMBER.split('|').indexOf(s.toLowerCase()); return i >= 0 && i < 10 ? String(i + 1) : s; };
/** The odds a text states, each as one word. @param {string} text @returns {string[]} */
export const oddsIn = text => [...text.matchAll(ODDS)].map(m => m[1] ? `${plain(m[1])}/${plain(m[2])}` : m[0].toLowerCase());
/**
 * A reply without the sentences that state odds the game has not worked out in this talk. While it is still being written, only its whole sentences.
 * @param {string} text @param {ReadonlySet<string>} known @param {boolean} [whole] @returns {{ text: string, left: boolean }}
 */
export function soundWords(text, known, whole = true) {
  const parts = text.split(/((?<=[.!?][)"”’]?)\s+|\n+)/); if (!whole) parts.pop();
  let out = '', left = false;
  for (let i = 0; i < parts.length; i += 2) {
    if (SHARE.test(parts[i]) || oddsIn(parts[i]).some(o => !known.has(o))) { left = true; continue; }
    out += parts[i] + (parts[i + 1] ?? '');
  }
  return { text: out.trim(), left };
}

/**
 * @param {{ line: Promise<Line | null>, table: () => string, pro: (signal: AbortSignal) => Promise<ProPlay[]>, can: (name: ActionName) => boolean, changed?: () => void, free?: (p: ChatPicture) => void,
 *   real?: import('./tablerun.js').TableRunner | null, level?: () => import('../contracts').SkillKey }} ports
 *   table: the match in words; pro: the pro's plays for it, or an error that says why there are none; can: whether an action can be done now; free: a picture is no longer kept;
 *   real: reads a picture of the player's own table and plans it, null where photos cannot be read; level: the player's
 */
export function createAgentChat({ line, table, pro, can, changed = () => {}, free = () => {}, real = null, level = () => 'strong' }) {
  /** @type {AgentEntry[]} */ let entries = [];
  /** @type {Turn[]} */ let talk = [];
  /** @type {AgentModel['phase']} */ let phase = 'idle';
  /** @type {Said | null} */ let live = null;
  /** @type {AbortController | null} */ let run = null;
  /** The pictures sent last. Claude keeps none, so they go along with the questions after them. @type {readonly ChatPicture[]} */ let pictures = [];
  /** The player's table as it is being read and planned, the newest. @type {TableSaid | null} */ let drawn = null;
  /** Why the last picture gave no plan. */ let unread = '';
  /** Odds a tool gave in this talk. @type {Set<string>} */ const known = new Set();
  const set = (/** @type {AgentModel['phase']} */ p) => { phase = p; changed(); };

  /** Work on the player's table, shown in the talk as it goes. @param {() => Promise<boolean>} work */
  async function look(work) {
    const mine = drawn = /** @type {TableSaid} */ ({ from: 'table', table: { state: 'reading', text: '', asks: [], run: null } }); entries = [...entries, mine]; set('table');
    const ok = await work(); if (drawn && entries.includes(drawn)) show(); unread = ok ? '' : real?.model().text ?? ''; return ok;
  }
  /** The newest table entry as it now stands. */
  const show = () => { if (!real || !drawn) return; const e = /** @type {TableSaid} */ ({ from: 'table', table: real.model() }); entries = entries.map(x => x === drawn ? e : x); drawn = e; changed(); };

  /** A tool's name, description and input, as Claude is told of them. @param {Brief} brief @param {import('./claudewords.js').ToolName} name */
  const told = (brief, name) => /** @type {{ name: string, description: string, inputSchema?: object }} */ (coachTools(brief).find(t => t.name === name));
  /** @param {Card[]} cards what this reply shows, added to @param {AbortSignal} mine @param {Brief} brief @returns {Tool[]} */
  const tools = (cards, mine, brief) => [...(real && brief.table === 'planned' ? [planAgain(real, mine, brief)] : []), {
    ...told(brief, 'ask_pro'),
    async execute(_input, { signal }) {
      set('pro');
      try {
        const plays = await pro(signal); mine.throwIfAborted();
        for (const p of plays) for (const o of oddsIn(p.words)) known.add(o);
        for (const i of cards.keys()) if (cards[i].kind === 'plays') cards.splice(i, 1);
        cards.push({ kind: 'plays', plays }); return plays.map(p => p.words);
      } finally { if (!mine.aborted) set('thinking'); }
    },
  }, {
    ...told(brief, 'show_buttons'),
    execute(input) {
      const list = (/** @type {unknown} */ v) => Array.isArray(v) ? v.filter(s => typeof s === 'string') : [];
      const asked = list(input?.actions).filter(a => Object.hasOwn(ACTIONS, a)), now = asked.filter(a => can(/** @type {ActionName} */ (a)));
      const buttons = [...now.map(a => ({ do: a, label: ACTIONS[/** @type {ActionName} */ (a)] })), ...list(input?.replies).map(s => s.trim()).filter(s => s && s.length <= 60).map(s => ({ do: `say:${s}`, label: s }))].slice(0, MOST_BUTTONS);
      for (const i of cards.keys()) if (cards[i].kind === 'buttons') cards.splice(i, 1);
      if (buttons.length) cards.push({ kind: 'buttons', buttons });
      changed(); return { shown: buttons.map(b => b.label), notPossibleNow: asked.filter(a => !now.includes(a)) };
    },
  }];

  /** @param {import('./tablerun.js').TableRunner} real @param {AbortSignal} mine @param {Brief} brief @returns {Tool} */
  const planAgain = (real, mine, brief) => ({
    ...told(brief, 'plan_run'),
    async execute(input) {
      const list = (/** @type {unknown} */ v) => Array.isArray(v) ? v : [], id = (/** @type {unknown} */ n) => Number.isInteger(n) && Number(n) >= 0 && Number(n) <= 15, names = real.pockets();
      const pockets = Object.fromEntries(list(input?.pockets).filter(p => id(p?.ball) && names.includes(p.pocket)).map(p => [p.ball, names.indexOf(p.pocket)]));
      const ok = await look(() => real.again({ wish: { pockets, ...(id(input?.first) ? { first: input.first } : {}) }, ...(typeof input?.in_hand === 'boolean' ? { inHand: input.in_hand } : {}),
        ...(['eight', 'nine'].includes(input?.game) ? { game: input.game } : {}), ...(['solids', 'stripes', 'open'].includes(input?.group) ? { group: input.group } : {}), rename: list(input?.misread).filter(m => id(m?.read) && id(m?.is)).map(m => [m.read, m.is]), gone: list(input?.not_there).filter(id) }));
      mine.throwIfAborted(); set('thinking'); return ok ? real.facts() : unread;
    },
  });

  /** @param {string} question @param {AbortController} mine */
  async function answer(question, mine) {
    /** @type {Card[]} */ const cards = [], { signal } = mine;
    const said = (/** @type {string} */ raw, /** @type {boolean} */ whole, cut = false) => /** @type {Said} */ ({ from: 'claude', cards, cut, ...soundWords(raw, known, whole) });
    try {
      const to = await line, theirs = real?.facts(); signal.throwIfAborted(); if (!to) throw Object.assign(new Error('This page cannot ask Claude.'), { code: 'not_granted' });
      const images = pictures.slice(0, to.pictures).map(p => p.blob);
      const now = `The match on the screen now:\n${table()}${theirs ? `\n\nThe player's own table, from their picture:\n${theirs}` : ''}${images.length ? `\n\nPictures from the player: ${images.length}, sent with this message or an earlier one.${theirs || !unread ? '' : ` It gave no table to plan on: ${unread}`}` : ''}\n\nThe player says:\n${question}`;
      /** @type {Brief} */ const brief = { level: level(), table: theirs ? 'planned' : images.length ? 'unread' : 'none', tools: to.tools, pockets: theirs ? real?.pockets() ?? [] : [] };
      const r = await to.sample([{ role: 'user', content: coachWords(brief) }, ...talk.slice(-TURNS), { role: 'user', content: now }], {
        cache: false, model: MODEL, modelTier: 'default', signal, onText({ text }) { if (signal.aborted) return; live = said(text, false); phase = live.text ? 'writing' : phase; changed(); },
        ...(to.tools ? { tools: tools(cards, signal, brief) } : {}), ...(images.length ? { images } : {}), ...(to.server ? { brief } : {}),
      });
      signal.throwIfAborted();
      const e = { ...said(r.text, true, r.truncated), ...(r.modelApplied ? {} : { other: true }) };
      talk.push({ role: 'user', content: question }, { role: 'assistant', content: e.text || '(nothing)' });
      return e.text || cards.length ? e : /** @type {AgentEntry} */ ({ from: 'failed', why: 'words', text: '', cards });
    } catch (e) {
      const { code, text } = /** @type {{ code?: string, text?: string }} */ (e ?? {}), why = signal.aborted ? 'stopped' : String(code ?? 'other');
      if (why === 'other') console.warn('agent chat:', e);
      return /** @type {AgentEntry} */ ({ from: 'failed', why, text: why === 'refused' ? '' : soundWords(text ?? live?.text ?? '', known, false).text, cards });
    }
  }
  /** @param {string} question @param {(() => Promise<boolean>) | null} [first] work on the player's table that comes before the answer */
  async function ask(question, first = null) {
    const mine = run = new AbortController(); live = null;
    if (first) { await look(first); if (run !== mine) return; if (mine.signal.aborted) { run = null; set('idle'); return; } }
    set('thinking');
    const e = await answer(question, mine); if (run !== mine) return;
    run = null; live = null; entries = [...entries, e]; set('idle');
  }

  return {
    /** Ask, with new pictures or about the ones sent last. False when nothing was asked. @param {string} text @param {readonly ChatPicture[]} [added] */
    say(text, added = []) {
      const question = text.trim().slice(0, LONGEST); if (run || !question && !added.length) return false;
      if (added.length) pictures = added;
      const photo = added.at(-1);
      entries = [...entries, { from: 'you', text: question, pictures: added }]; void ask(question || RUN, real && photo ? () => real.read(photo.file) : null); return true;
    },
    /** An answer to what the newest table asks, or its size put right. @param {string} what @param {string} label */
    tell(what, label) {
      if (!real || run && phase !== 'table' || !drawn?.table.asks.some(a => a.do === what)) return; if (run) { void real.answer(what); return; }
      entries = [...entries, { from: 'you', text: label, pictures: [] }]; void ask(`${label}. ${RUN}`, () => real.answer(what) ?? Promise.resolve(false));
    },
    /** What the player's table has come to, told by the table run. */
    draw: show,
    /** Ask the last question once more, after a failure. */
    again() {
      const last = entries.at(-1), q = entries.findLast(e => e.from === 'you'); if (run || last?.from !== 'failed' || q?.from !== 'you') return;
      entries = entries.slice(0, -1); void ask(q.text || RUN);
    },
    /** Stop the answer under way; what has come stays. */
    stop() { run?.abort(); if (phase === 'table') real?.stop(); },
    /** Start afresh. */
    clear() { run?.abort(); run = null; drawn = null; unread = ''; real?.clear(); for (const e of entries) if (e.from === 'you') e.pictures.forEach(free); entries = []; talk = []; pictures = []; live = null; known.clear(); set('idle'); },
    /** The picture sent last, for the photo reader. */
    picture: () => pictures.at(-1) ?? null,
    /** What the player last asked. */
    question: () => { const q = entries.findLast(e => e.from === 'you'); return q?.from === 'you' ? q.text : ''; },
    /** @returns {AgentModel} */ model: () => ({ entries, phase, live }),
  };
}
/** @typedef {ReturnType<typeof createAgentChat>} AgentChat */

/** The way to Claude from this page, or null where there is none. @param {{ use?: (name: string) => Promise<any> } | undefined} host  window.claude @returns {Promise<Line | null>} */
export async function agentLine(host) {
  try {
    /** @type {SampleChat | null | undefined} */ const sample = await host?.use?.('sample'); if (!sample) return null;
    const limits = await sample.limits().catch(() => null);
    return { sample, pictures: Math.min(4, limits?.images?.maxCount ?? 0), tools: !!limits?.tools, ...(sample.server ? { server: true } : {}) };
  } catch { return null; }
}

/**
 * The match in words, for Claude. @param {import('./controller.js').Model} m
 * @param {{ game: import('../contracts').GameDef, opponent: string | null, pocket: (i: number) => string }} how opponent: the computer's level, or null for a person
 */
export function tableWords(m, { game, opponent, pocket }) {
  const s = m.match, name = (/** @type {number} */ i) => i === 1 && opponent ? `the computer (${opponent})` : s.players[i].name, on = m.balls.filter(b => b.on && b.id !== 0);
  const near = (/** @type {{ x: number, y: number }} */ b) => pocket(m.table.pockets.reduce((a, p) => Math.hypot(p.x - b.x, p.y - b.y) < Math.hypot(a.x - b.x, a.y - b.y) ? p : a).i);
  const out = [`Table: ${m.params.size.replace('ft', ' ft')}.`, `Game: ${s.drill ? `a practice drill or lesson (${s.drill.key})` : `${game.name}. To win a rack: ${game.target(s)}`}.`];
  if (!s.drill) out.push(`Racks won: ${name(0)} ${s.players[0].racks}, ${name(1)} ${s.players[1].racks}${s.race ? `, first to ${s.race}` : ''}. Fouls in a row: ${s.players[0].fouls} and ${s.players[1].fouls}.`);
  out.push(s.winner != null ? `The rack is over: ${name(s.winner)} won it.` : m.mode === 'run' ? 'A shot is being played; the balls are moving.' : `${name(s.turn)} is to shoot${s.brk ? ', and it is the break' : ''}${s.inHand !== 'none' ? ', with the cue ball in hand' : ''}.`);
  if (s.winner == null && m.legal.length) out.push(`Balls that may be hit first: ${m.legal.join(', ')}.`);
  out.push(`On the table: ${on.map(b => `${b.id} (nearest pocket ${near(b)})`).join(', ') || 'no object balls'}.`);
  if (s.msg) out.push(`The referee last said: ${s.msg}`);
  return out.join('\n');
}
