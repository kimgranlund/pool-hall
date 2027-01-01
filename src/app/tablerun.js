// The coach's look at a real table: from the player's picture to the balls, the game and the whole run-out, without a screen in
// between. What a picture leaves open is settled by the likeliest reading and said (`notes`); only the table's size and the
// player's group in 8-ball, which change every shot, are asked. It draws nothing and never touches the match.

import { planRunOut } from './ai/runout.js';
import { stateFor } from './ai/situation.js';
import { bedOf, createLayoutCheck } from './photolayout.js';
import { likelyBalls } from './photoflow.js';
import { gamesOf, inLots } from './plays.js';
import { placeIn } from './photosolve.js';
import { nearRail, pocketSeen, runWords, seenFrom } from './runwords.js';

/** @typedef {import('../contracts').CheckedLayout} CheckedLayout */
/** @typedef {import('../contracts').TableSize} TableSize */
/** @typedef {import('./photoreading.js').ReadPhoto} ReadPhoto */
/** @typedef {import('./photoreading.js').PhotoReading} PhotoReading */
/** @typedef {import('./runwords.js').Near} Near */
/** @typedef {import('./ai/runout.js').RunPlan} RunPlan */
/** @typedef {import('./ai/runout.js').RunWish} RunWish */
/** @typedef {'solids' | 'stripes' | 'open'} Group */
/** What the player or the coach changes: balls read wrongly, as [read, is]; balls that are not there; the game; the group; ball in hand; the shots wanted.
 * @typedef {{ rename?: readonly (readonly [number, number])[], gone?: readonly number[], game?: 'eight' | 'nine', group?: Group, inHand?: boolean, wish?: RunWish }} Change */
/** A plan to draw and read: words: a shot each; bed and seen: the table, and how it lies before the player; notes: what was taken for granted; ending: how it ends, when not with the rack.
 * @typedef {{ layout: CheckedLayout, game: 'eight' | 'nine' | null, group: Group | null, inHand: boolean, bed: import('./photolayout.js').Bed, seen: import('./runwords.js').Seen, plan: RunPlan, words: import('./runwords.js').ShotWords[], notes: string[], ending: string }} TableRun */
/** state: reading the picture, asking (`asks`), planning, done, or none: no plan, and why in `text`. @typedef {{ state: 'reading' | 'asking' | 'planning' | 'done' | 'none', text: string, asks: { do: string, label: string }[], run: TableRun | null }} TableModel */

export const SIZE_KEY = 'poolhall.photosize';
const SIZES = /** @type {const} */ ({ '7ft': '7 ft', '8ft': '8 ft', '9ft': '9 ft' }), GROUPS = /** @type {const} */ ({ solids: 'Solids', stripes: 'Stripes', open: 'Open table' });
const GAMES = { eight: '8-ball', nine: '9-ball' };
const list = (/** @type {readonly (string | number)[]} */ a) => a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a.at(-1)}`;
const balls = (/** @type {readonly number[]} */ ids) => list(ids.map(id => id ? `the ${id}` : 'the cue ball'));

/** A reading's doubts settled by their likeliest answer; layout: null when two balls cannot be told apart or moved clear. @param {import('../contracts').PhotoLayout} read @returns {{ layout: CheckedLayout | null, unsure: number[] }} */
export function settled(read) {
  const c = createLayoutCheck(read), /** @type {Set<number>} */ unsure = new Set();
  for (let left = 2*read.balls.length; left && c.next(); left--) {
    const m = c.model(), i = /** @type {number} */ (m.selected), b = m.balls[i];
    if (b.doubt !== 'same') { if (b.doubt === 'unsure') unsure.add(b.id); c.approve(); continue; }
    // the less surely read of the two is the other ball it may be
    const twins = m.balls.flatMap((o, k) => o.id === b.id ? [k] : []).sort((j, k) => read.balls[j].sure - read.balls[k].sure);
    c.select(twins[0]); const id = likelyBalls(m.balls, twins[0]).find(n => n !== b.id); if (id == null) break;
    c.label(id); unsure.add(id);
  }
  return { layout: c.confirm(), unsure: [...unsure].sort((a, b) => a - b) };
}

/**
 * @param {{ reading: (ports: { done: (r: ReadPhoto, more: boolean) => void, changed: () => void }) => PhotoReading, runner: import('./ai/compare.js').Runner, size: () => number, level: () => import('../contracts').SkillKey, storage?: Pick<Storage, 'getItem' | 'setItem'> | null, changed?: () => void }} ports
 *   reading: a photo reader of its own; runner and size: the workers the search runs on
 */
export function createTableRun({ reading: make, runner, size, level, storage, changed = () => {} }) {
  const NOTHING = /** @type {TableModel} */ ({ state: 'none', text: '', asks: [], run: null });
  let now = NOTHING;
  /** What the picture gave. @type {{ layout: CheckedLayout, near: Near, notes: string[], read: ReadPhoto } | null} */ let table = null;
  /** What the player and the coach have put right since. @type {Change} */ let change = {};
  /** Ends the wait for the reading or an answer: whether there is a table. @type {((ok: boolean) => void) | null} */ let settle = null;
  /** @type {ReturnType<typeof inLots> | null} */ let run = null;
  let hidden = false;
  /** The size the player gave, for this table or the last one. @type {TableSize | null} */ let told = null;
  const set = (/** @type {Partial<TableModel>} */ m) => { now = { ...now, asks: [], ...m }; changed(); };
  const end = (/** @type {boolean} */ ok) => { const s = settle; settle = null; s?.(ok); };
  const none = (/** @type {string} */ text) => { set({ state: 'none', text, run: null }); end(false); };
  const wait = () => new Promise((/** @type {(ok: boolean) => void} */ ok) => { settle = ok; });
  const sizes = (/** @type {TableSize | null} */ but = null) => /** @type {TableSize[]} */ (Object.keys(SIZES)).filter(s => s !== but).map(s => ({ do: `size:${s}`, label: SIZES[s] }));
  const halt = () => { run?.stop(); run = null; };

  const reading = make({
    changed() {
      if (!settle) return;
      const m = reading.model();
      // the size is asked while the picture is read, so that nobody waits twice
      if (m.state === 'busy') set({ state: 'reading', text: m.text, asks: told ? [] : sizes() });
      else if (m.state === 'size') { const s = told; if (s) queueMicrotask(() => reading.size(s)); else set({ state: 'asking', text: 'Which size is this table?', asks: sizes() }); }
      else if (m.state === 'more') { hidden = true; queueMicrotask(() => reading.answer(false)); }
      else if (m.state === 'failed') none(m.text);
    },
    done(read) {
      const { layout, unsure } = settled(read.layout); if (!layout) { none('Two balls in this picture cannot be told apart. Try one taken from nearer.'); return; }
      table = { layout, read, near: nearRail(bedOf(layout.size).params, at => placeIn(read.pose, read.marks, at)),
        notes: [...(unsure.length ? [`Least sure of ${balls(unsure)}.`] : []), ...(hidden ? ['Some of the table is out of the picture or hard to see, so a ball may be missing.'] : []), ...(read.fit.sized === 'measured' ? [] : [`Taken for a ${SIZES[layout.size]} table.`])] };
      end(true);
    },
  });

  /** The balls as put right. @param {CheckedLayout} l @returns {CheckedLayout} */
  const mended = l => { const to = new Map((change.rename ?? []).flatMap(([a, b]) => [[a, b], [b, a]])); return { ...l, balls: l.balls.map(b => ({ ...b, id: to.get(b.id) ?? b.id })).filter(b => !change.gone?.includes(b.id)) }; };
  /** Plan the table as it stands. True when there is a plan to talk about. @returns {Promise<boolean>} */
  async function work() {
    halt(); const t = table; if (!t) return false;
    const layout = mended(t.layout), games = gamesOf(layout), game = change.game && games.includes(change.game) ? change.game : games.at(-1), inHand = change.inHand || !layout.balls.some(b => b.id === 0);
    if (!game) { none('Neither the 8 nor the 9 can be the last ball here, so there is no rack to run.'); return false; }
    if (game === 'eight' && !change.group) { set({ state: 'asking', text: 'Which balls are yours?', asks: Object.entries(GROUPS).map(([k, label]) => ({ do: `group:${k}`, label })) }); return await wait() && work(); }
    const group = game === 'eight' ? change.group ?? null : null, skill = level(), bed = bedOf(layout.size), seen = seenFrom(bed.params, t.near), mine = run = inLots(runner, Math.max(1, size()), () => {});
    const view = (/** @type {RunPlan} */ plan) => /** @type {TableRun} */ ({ layout, game, group, inHand, bed, seen, plan, notes: t.notes, words: runWords(plan, bed.params, bed.table.pockets, seen, skill),
      ending: plan.done || !plan.shots.length && plan.stops == null ? '' : plan.stops == null ? 'The run ends there.' : `No pot on the ${plan.stops} from there.` });
    set({ state: 'planning', text: 'Planning the run.', run: view({ shots: [], done: false, stops: null }) });
    try {
      const s = stateFor(layout, { game, group: group === 'open' ? null : group, inHand, fouls: [0, 0], skill, opponent: null });
      const plan = await planRunOut(s, skill, mine.runner.evalBatch, { wish: change.wish, step: shots => { if (run === mine) set({ run: view({ shots: [...shots], done: false, stops: null }) }); } });
      if (run !== mine) return false;
      run = null; set({ state: 'done', text: '', run: view(plan), asks: t.read.fit.sized === 'measured' ? [] : sizes(layout.size) }); return true;
    } catch (e) {
      if (run !== mine) return false;
      run = null; console.warn('run-out:', e); none('The run could not be worked out.'); return false;
    }
  }

  return {
    /** @returns {TableModel} */ model: () => now,
    /** A new picture: its balls, then the run. False when there is no plan; `model().text` says why. @param {Blob} file */
    async read(file) {
      this.stop(); table = null; change = {}; hidden = false; try { told = /** @type {TableSize[]} */ (Object.keys(SIZES)).find(s => s === storage?.getItem(SIZE_KEY)) ?? told; } catch { /* storage refused */ }
      now = NOTHING; const ok = wait(); reading.begin(); void reading.choose(file); return await ok && work();
    },
    /** An answer to one of `asks`. Gives the new plan's promise when the table was already planned, else null. @param {string} say */
    answer(say) {
      const [what, v] = say.split(':');
      if (what === 'group') { change = { ...change, group: /** @type {Group} */ (v) }; end(true); return null; }
      told = /** @type {TableSize} */ (v); try { storage?.setItem(SIZE_KEY, told); } catch { /* storage refused: for this visit only */ }
      if (settle) { if (reading.model().state === 'size') reading.size(told); else set({}); return null; }
      const ok = wait(); reading.size(told); return ok.then(yes => yes && work());
    },
    /** Plan again with something put right or wanted. What was changed before stays, but for the shots wanted. @param {Change} c */
    again(c) { if (!table) return Promise.resolve(false); change = { ...change, ...c, rename: [...(change.rename ?? []), ...(c.rename ?? [])], gone: [...(change.gone ?? []), ...(c.gone ?? [])], wish: c.wish }; return work(); },
    stop() { halt(); reading.cancel(); if (now.state !== 'done') now = NOTHING; end(false); },
    /** Forget the table. */
    clear() { this.stop(); reading.end(); table = null; now = NOTHING; },
    /** The picture's own layout, for the screen where balls are moved by hand. */
    photo: () => table?.read ?? null,
    /** Each pocket as the player sees it, by its index. */
    pockets() { const bed = table && bedOf(table.layout.size), seen = table && bed && seenFrom(bed.params, table.near); return bed && seen ? bed.table.pockets.map(p => pocketSeen(seen, p)) : []; },
    /** The table and its plan for Claude, or null while there is none. */
    facts() {
      const r = now.state === 'done' ? now.run : null; if (!r?.game) return null;
      const on = r.layout.balls.map(b => b.id).filter(Boolean).sort((a, b) => a - b), tough = r.words.find(w => w.tough);
      return [`Game: ${GAMES[r.game]}${r.group ? `, the player has ${r.group === 'open' ? 'an open table' : r.group}` : ''}. On the table: ${list(on)}. The cue ball is ${r.inHand ? 'in hand' : 'where it lies'}. Table: ${SIZES[r.layout.size]}.`, ...r.notes,
        r.words.length ? 'The run, each shot played out with real physics from where the one before leaves the cue ball:' : 'There is no pot on.',
        ...r.words.map((w, i) => `${i + 1}. ${w.pot}. ${w.how[0].toUpperCase()}${w.how.slice(1)}. ${w.cue[0].toUpperCase()}${w.cue.slice(1)}.`), ...(r.ending ? [r.ending] : []), ...(tough ? [`The shot most often missed: the ${tough.ball}.`] : [])].join('\n');
    },
  };
}
/** @typedef {ReturnType<typeof createTableRun>} TableRunner */
