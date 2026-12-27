// Player 1's record on this device, kept between visits: racks and matches won and lost, best run and break and runs,
// for each game against each opponent, and the best set of each drill (not the table of the day). Every change first
// reads what is stored, so two tabs add up. Undo takes a shot's part back by its tag, as the profile does (progress.js).

import { GAMES, matchOver } from '../rules/index.js';
import { DRILLS, isLesson } from '../rules/drills.js';

/** @typedef {import('../contracts').MatchState} MatchState */
/** @typedef {import('../contracts').Seat} Seat */
/** @typedef {Exclude<import('../contracts').GameKey, 'drill'>} RecordGame */
/** @typedef {Exclude<import('../contracts').DrillKey, import('../contracts').LessonKey | 'daily'>} RecordDrill  the table of the day is not a set to beat: fewer visits are better */
/** @typedef {'person' | import('./ai/plan.js').Level} Opponent */
/** Racks are games in a points game. @typedef {{ won: number, lost: number, matchesWon: number, matchesLost: number, bestRun: number, breakAndRuns: number }} GameLine */
/** score: the best set's score; best: the longest streak (stop, cut) or run (line-up). @typedef {{ sets: number, score: number, best: number }} DrillLine */
/** since: the day the record began, YYYY-MM-DD, or '' before anything counts. */
/** @typedef {{ v: 1, since: string, games: Partial<Record<Opponent, Partial<Record<RecordGame, GameLine>>>>, drills: Partial<Record<RecordDrill, DrillLine>> }} PlayRecord */
/** @typedef {{ getItem(key: string): string | null, setItem(key: string, value: string): void }} Store */

export const RECORD_KEY = 'poolhall.record';
export const RECORD_VERSION = 1;
/** @type {readonly Opponent[]} */
export const OPPONENTS = Object.freeze(['person', 'club', 'strong', 'pro']);
export const RECORD_GAMES = /** @type {readonly RecordGame[]} */ (Object.freeze(Object.keys(GAMES).filter(g => g !== 'drill')));
export const RECORD_DRILLS = /** @type {readonly RecordDrill[]} */ (Object.freeze(Object.keys(DRILLS).filter(k => k !== 'daily' && !isLesson(/** @type {any} */ (k)))));

/** Counts add up over shots; the others keep the highest. */
const COUNTS = /** @type {const} */ (['won', 'lost', 'matchesWon', 'matchesLost', 'breakAndRuns', 'sets']);
const BESTS = /** @type {const} */ (['bestRun', 'score', 'best']);
/** @returns {GameLine} */
export const noGames = () => ({ won: 0, lost: 0, matchesWon: 0, matchesLost: 0, bestRun: 0, breakAndRuns: 0 });
/** @returns {DrillLine} */
const noSets = () => ({ sets: 0, score: 0, best: 0 });
/** @returns {PlayRecord} */
export const newRecord = () => ({ v: RECORD_VERSION, since: '', games: {}, drills: {} });

/** A stored line with every number checked, or null. @template {Record<string, number>} T @param {any} l @param {T} blank @returns {T | null} */
const line = (l, blank) => l && typeof l === 'object' && Object.keys(blank).every(k => Number.isInteger(l[k]) && l[k] >= 0)
  ? /** @type {T} */ (Object.fromEntries(Object.keys(blank).map(k => [k, l[k]]))) : null;

/**
 * A saved record read back, or null when the text cannot be used. Lines for a game, drill or opponent that no longer
 * exists are dropped; a damaged line refuses the whole, so the caller can put the text aside.
 * @param {string | null} text @returns {PlayRecord | null}
 */
export function parseRecord(text) {
  if (text == null) return newRecord();
  /** @type {any} */ let d;
  try { d = JSON.parse(text); } catch { return null; }
  if (d?.v !== RECORD_VERSION || typeof d.since !== 'string' || !d.games || !d.drills) return null;
  const out = newRecord(); out.since = d.since;
  for (const o of OPPONENTS) for (const g of RECORD_GAMES) {
    if (d.games[o]?.[g] == null) continue;
    const l = line(d.games[o][g], noGames()); if (!l) return null;
    (out.games[o] ??= {})[g] = l;
  }
  for (const k of RECORD_DRILLS) {
    if (d.drills[k] == null) continue;
    const l = line(d.drills[k], noSets()); if (!l) return null;
    out.drills[k] = l;
  }
  return out;
}

/** What one shot adds: `add` to the counts, `high` the values its bests reach. @typedef {{ add: Partial<Record<typeof COUNTS[number], number>>, high: Partial<Record<typeof BESTS[number], number>> }} Change */

/**
 * What a resolved shot does to Player 1's record; empty when nothing. The best run follows this shot's own visit
 * (the run carried in, plus the balls it was credited), not the match's best, which may date from another opponent.
 * @param {MatchState} before @param {MatchState} after @param {Seat} shooter @returns {Change}
 */
export function changeOf(before, after, shooter) {
  /** @type {Change} */ const c = { add: {}, high: {} };
  const ended = before.winner == null && after.winner != null;
  if (after.game === 'drill') {
    const d = after.drill;
    if (d && ended && d.key !== 'daily' && !isLesson(d.key)) { c.add.sets = 1; c.high.score = d.score; c.high.best = d.best; }
    return c;
  }
  const was = before.players[0].stats, now = after.players[0].stats;
  if (shooter === 0 && now.pots > was.pots) c.high.bestRun = before.run + now.pots - was.pots;
  if (!ended) return c;
  const won = after.winner === 0;
  c.add[won ? 'won' : 'lost'] = 1;
  if (matchOver(after) && after.race > 1) c.add[won ? 'matchesWon' : 'matchesLost'] = 1;
  if (won && now.breakAndRuns > was.breakAndRuns) c.add.breakAndRuns = 1;
  return c;
}

/**
 * The live record. `opponent` is read when a shot settles.
 * @param {{ storage?: Store | null, opponent: () => Opponent, today?: () => string, warn?: (msg: string) => void }} opts
 */
export function createRecord(opts) {
  const store = opts.storage ?? null, warn = opts.warn ?? (m => console.warn(`record: ${m}`));
  const today = opts.today ?? (() => { const d = new Date(); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, '0')).join('-'); });
  let record = newRecord(), saved = !!store;
  /** tag -> the change, where it went, and each best it raised with the value before @type {Map<number, { change: Change, to: [Opponent, RecordGame] | RecordDrill, raised: Partial<Record<typeof BESTS[number], number>>, on: boolean }>} */
  const ledger = new Map();

  /** Take in what another tab wrote. */
  function read() {
    if (!store) return;
    try {
      const text = store.getItem(RECORD_KEY), r = parseRecord(text);
      if (r) { if (text != null) record = r; } else { warn('the saved record cannot be read; it is kept as a backup'); store.setItem(RECORD_KEY + '.bak', /** @type {string} */ (text)); store.setItem(RECORD_KEY, JSON.stringify(record)); }
    } catch (e) { warn(`cannot read: ${e}`); saved = false; }
  }
  /** @param {number} tag @param {boolean} on play the shot's change, or take it back */
  function apply(tag, on) {
    const e = ledger.get(tag); if (!e || e.on === on) return;
    read(); e.on = on;
    const l = /** @type {Record<string, number>} */ (Array.isArray(e.to) ? (record.games[e.to[0]] ??= {})[e.to[1]] ??= noGames() : record.drills[e.to] ??= noSets());
    for (const k of COUNTS) if (e.change.add[k]) l[k] = Math.max(0, l[k] + (on ? 1 : -1));
    for (const k of BESTS) {
      const high = e.change.high[k]; if (high == null) continue;
      if (on) { if (high > l[k]) { e.raised[k] = l[k]; l[k] = high; } else delete e.raised[k]; }
      else if (e.raised[k] != null && l[k] === high) l[k] = /** @type {number} */ (e.raised[k]);   // unless another tab has gone higher
    }
    record.since ||= today();
    if (!store) return;
    try { store.setItem(RECORD_KEY, JSON.stringify(record)); saved = true; } catch (err) { warn(`cannot save: ${err}`); saved = false; }
  }
  read();

  return {
    /** The record now, another tab's shots included; saved false when it lasts only for this visit. */
    read() { read(); return { ...structuredClone(record), saved }; },
    /** @param {number} tag @param {{ before: MatchState, after: MatchState, shooter: Seat }} o */
    shot(tag, o) {
      const change = changeOf(o.before, o.after, o.shooter);
      if (!Object.keys(change.add).length && !Object.keys(change.high).length) return;
      const to = o.after.game === 'drill' ? /** @type {RecordDrill} */ (o.after.drill?.key) : /** @type {[Opponent, RecordGame]} */ ([opts.opponent(), o.after.game]);
      ledger.set(tag, { change, to, raised: {}, on: false }); apply(tag, true);
    },
    /** @param {number} tag */ undo(tag) { apply(tag, false); },
    /** @param {number} tag */ redo(tag) { apply(tag, true); },
  };
}
/** @typedef {ReturnType<typeof createRecord>} RecordBook */
