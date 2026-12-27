// The table of the day on this device: which day it is, the first result of each day, a first try left part way, the
// text to share and the link that opens a day (#day-2026-12-27). The layout and the rules are in src/rules/; the
// controller plays it. The first time a day's table is cleared counts; every later try at it is practice.

import { isDay } from '../rules/index.js';
import { snapshotShape } from './savedgame.js';
import { count, obj } from './shape.js';

/** @typedef {import('../contracts').MatchState} MatchState */
/** @typedef {import('./controller.js').Snapshot} Snapshot */
/** @typedef {import('./savedgame.js').Store} Store */
/** A day's first result. best: the most balls potted in one visit. @typedef {{ visits: number, shots: number, best: number }} DailyResult */
/** By day. tries: first tries not finished, at rest after their last stroke. @typedef {{ v: 1, results: Record<string, DailyResult>, tries: Record<string, Snapshot> }} DailyRecord */
/**
 * What the page reads. today: the player's own calendar date; done: today's first result, or null; saved: false when
 * results last only for this visit. table: the day being played, or null on any other table; counted: this is the first
 * try, or the finished table that set the result; result: that day's first result, or null.
 * @typedef {{ today: string, done: DailyResult | null, saved: boolean, table: { day: string, counted: boolean, result: DailyResult | null } | null }} DailyState
 */

export const DAILY_KEY = 'poolhall.daily';
export const DAILY_VERSION = 1;
/** First tries kept unfinished, the latest days: each holds a whole table, about 3 kB. */
export const KEEP_TRIES = 7;

/** A date in the player's own time zone as YYYY-MM-DD. */
export const localDay = (d = new Date()) => [String(d.getFullYear()).padStart(4, '0'), ...[d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, '0'))].join('-');

/** @param {string} day */
export const dayLink = day => `#day-${day}`;
/**
 * The day a link opens, or null. Tomorrow opens too: a friend further east may already be playing it. Later days do
 * not, so nobody practises a table before it comes round.
 * @param {string} hash @param {string} today @returns {string | null}
 */
export function dayOfLink(hash, today) {
  const day = hash.startsWith('#day-') ? hash.slice('#day-'.length) : null;
  if (!isDay(day)) return null;
  const last = new Date(`${today}T00:00:00Z`); last.setUTCDate(last.getUTCDate() + 1);
  return day <= last.toISOString().slice(0, 10) ? day : null;
}

/** @param {number} n @param {string} one */
const many = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;
/** @param {string} day @param {DailyResult} r @param {string} url where the game is published */
export function shareText(day, r, url) {
  const date = new Date(`${day}T00:00:00Z`).toLocaleDateString('en-US', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  return `Pool Hall table of the day, ${date}\nCleared in ${many(r.visits, 'visit')}: ${many(r.shots, 'shot')}, best run ${r.best}\n${url}${dayLink(day)}`;
}

/** @param {MatchState} m @returns {DailyResult} */
const resultOf = m => ({ visits: m.drill?.tries ?? 0, shots: m.players[0].stats.shots, best: m.drill?.best ?? 0 });

const isResult = obj(/** @satisfies {import('./shape.js').Fields<DailyResult>} */ ({ visits: count, shots: count, best: count }));
/** @returns {DailyRecord} */
const blank = () => ({ v: DAILY_VERSION, results: {}, tries: {} });

/**
 * A saved record read back; null when the text cannot be used at all. A damaged day is dropped alone.
 * @param {string | null} text @returns {DailyRecord | null}
 */
export function parseDaily(text) {
  if (text == null) return blank();
  /** @type {any} */ let d;
  try { d = JSON.parse(text); } catch { return null; }
  if (d?.v !== DAILY_VERSION || !d.results || typeof d.results !== 'object' || !d.tries || typeof d.tries !== 'object') return null;
  const out = blank();
  for (const [day, r] of Object.entries(d.results)) if (isDay(day) && isResult(r)) out.results[day] = r;
  for (const [day, s] of Object.entries(d.tries)) if (snapshotShape(s) && s.match.drill?.day === day && s.match.winner == null) out.tries[day] = s;
  return out;
}

/**
 * The live record. Every change first takes in what another tab wrote, and the first result stored for a day stays.
 * @param {{ storage?: Store | null, url?: string, today?: () => string, warn?: (msg: string) => void }} [opts]
 */
export function createDaily(opts = {}) {
  const store = opts.storage ?? null, today = opts.today ?? localDay, warn = opts.warn ?? (m => console.warn(`table of the day: ${m}`));
  let mine = blank(), saved = !!store;

  function read() {
    if (!store) return;
    try {
      const text = store.getItem(DAILY_KEY), theirs = parseDaily(text);
      if (!theirs) { warn('the saved results cannot be read; they are kept as a backup'); store.setItem(DAILY_KEY + '.bak', /** @type {string} */ (text)); store.setItem(DAILY_KEY, JSON.stringify(mine)); return; }
      mine.results = { ...mine.results, ...theirs.results };
      // after a failed save this visit's tries are the newer ones
      mine.tries = saved ? { ...mine.tries, ...theirs.tries } : { ...theirs.tries, ...mine.tries };
      tidy();
    } catch (e) { warn(`cannot read: ${e}`); saved = false; }
  }
  /** Drop the tries at days that have a result, and all but the latest days. */
  function tidy() {
    mine.tries = Object.fromEntries(Object.entries(mine.tries).filter(([day]) => !mine.results[day]).sort(([a], [b]) => a < b ? 1 : -1).slice(0, KEEP_TRIES));
  }
  function write() {
    tidy(); if (!store) return;
    try { store.setItem(DAILY_KEY, JSON.stringify(mine)); saved = true; } catch (e) { warn(`cannot save: ${e}`); saved = false; }
  }
  read();

  return {
    today,
    /** A day's first result, or null. From memory: the controller asks every frame. @param {string} day @returns {DailyResult | null} */
    result: day => mine.results[day] ?? null,
    /** The first try at a day as it was left, or null. @param {string} day @returns {Snapshot | null} */
    attempt(day) { read(); const s = mine.tries[day]; return s ? structuredClone(s) : null; },
    /** A stroke of a first try has settled: keep the table, or the result once it is cleared. @param {Snapshot} s */
    settled(s) {
      const day = s.match.drill?.day; if (day == null) return;
      read();
      if (s.match.winner == null) mine.tries[day] = s;
      else mine.results[day] ??= resultOf(s.match);
      write();
    },
    /** @param {string} day @returns {string | null} */
    share(day) { const r = mine.results[day]; return r ? shareText(day, r, opts.url ?? '') : null; },
    /** @param {MatchState} match the match on the table @returns {DailyState} */
    state(match) {
      const now = today(), day = match.drill?.day, result = day == null ? null : mine.results[day] ?? null, end = resultOf(match);
      // a finished table is the one that counted when its numbers are the result's: no flag to keep through undo and reload
      const counted = !result || (match.winner != null && end.visits === result.visits && end.shots === result.shots && end.best === result.best);
      return { today: now, done: mine.results[now] ?? null, saved, table: day == null ? null : { day, counted, result } };
    },
  };
}
/** @typedef {ReturnType<typeof createDaily>} Daily */
