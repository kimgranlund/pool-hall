// The game in progress, kept on the device between visits: the balls at rest, the match, the pockets and cloth, who
// Player 2 is, and this rack's experience points. Saved whenever the table comes to rest or one of those changes, and
// put back when the page opens. Undo steps, replays and the game log belong to the visit and are not kept.

import { CLOTHS, DEFAULT_PARAMS, POCKETS } from '../physics/index.js';
import { GAMES } from '../rules/index.js';
import { DRILLS, isLesson } from '../rules/drills.js';
import { LEVELS } from './ai/plan.js';

/** @typedef {import('./controller.js').Snapshot} Snapshot */
/** @typedef {import('./controller.js').Model} Model */
/** @typedef {import('./ai/plan.js').Level} Level */
/** level: Player 2's, or null for a person; rackXp: the points earned this rack, for its end card. */
/** @typedef {{ v: 1, snap: Snapshot, level: Level | null, rackXp: number }} SavedGame */
/** @typedef {{ getItem(key: string): string | null, setItem(key: string, value: string): void }} Store */

export const GAME_KEY = 'poolhall.game';
/** Bump when the shape of Snapshot, MatchState or BallState changes: an older game is dropped, never half read. */
export const GAME_VERSION = 1;

const num = (/** @type {unknown} */ v) => typeof v === 'number' && Number.isFinite(v);
const nums = (/** @type {any} */ o, /** @type {string[]} */ keys) => !!o && typeof o === 'object' && keys.every(k => num(o[k]));
const seat = (/** @type {unknown} */ v) => v === 0 || v === 1;
const pocketOrNull = (/** @type {unknown} */ v) => v === null || (Number.isInteger(v) && Number(v) >= 0 && Number(v) < 6);
const options = (/** @type {any} */ c) => c === null || (typeof c?.prompt === 'string' && Array.isArray(c.options) && c.options.length > 0
  && c.options.every((/** @type {any} */ o) => typeof o?.id === 'string' && typeof o.label === 'string'));

/** @param {any} b */
const ballOk = b => nums(b, ['id', 'x', 'y', 'vx', 'vy', 'wx', 'wy', 'wz', 'z', 'vz']) && typeof b.on === 'boolean' && pocketOrNull(b.pocket)
  && Array.isArray(b.Q) && b.Q.length === 9 && b.Q.every(num)
  && (!b.on || (b.x >= 0 && b.x <= DEFAULT_PARAMS.L && b.y >= 0 && b.y <= DEFAULT_PARAMS.W));
/** @param {any} p */
const playerOk = p => nums(p, ['score', 'fouls', 'racks']) && typeof p.name === 'string' && [null, 'solids', 'stripes'].includes(p.group)
  && pocketOrNull(p.pocket) && nums(p.stats, ['shots', 'pots', 'made', 'fouls', 'bestRun', 'breakAndRuns']);
/** @param {any} d */
const drillOk = d => nums(d, ['tries', 'of', 'score', 'streak', 'best']) && Object.hasOwn(DRILLS, d.key) && typeof d.name === 'string'
  && pocketOrNull(d.pocket) && (d.target === null || nums(d.target, ['x', 'y', 'r']))
  && Array.isArray(d.layout) && d.layout.every((/** @type {any} */ l) => Array.isArray(l) && l.length === 3 && l.every(num));
/** @param {any} m */
const matchOk = m => nums(m, ['goal', 'race', 'run']) && Object.hasOwn(GAMES, m.game) && seat(m.turn) && seat(m.breaker)
  && (m.winner === null || seat(m.winner)) && ['none', 'kitchen', 'kitchen-rerack', 'anywhere'].includes(m.inHand)
  && ['brk', 'pushAvail', 'clean'].every(k => typeof m[k] === 'boolean') && typeof m.msg === 'string' && options(m.choice)
  && Array.isArray(m.players) && m.players.length === 2 && m.players.every(playerOk)
  && (m.game === 'drill' ? drillOk(m.drill) && !isLesson(m.drill.key) : m.drill === null);

/**
 * A saved game read back, or null when there is none or any part of it cannot be used. It is refused whole: a table put
 * back wrong would fail on every load, and a fresh rack costs less.
 * @param {string | null} text @returns {SavedGame | null}
 */
export function parseGame(text) {
  if (text == null) return null;
  /** @type {any} */ let d;
  try { d = JSON.parse(text); } catch { return null; }
  const s = d?.snap;
  if (d?.v !== GAME_VERSION || !s || !num(d.rackXp) || !(d.level === null || Object.hasOwn(LEVELS, d.level))) return null;
  if (!Object.hasOwn(POCKETS, s.pockets) || !Object.hasOwn(CLOTHS, s.cloth) || !matchOk(s.match)) return null;
  if (!Array.isArray(s.balls) || !s.balls.every(ballOk)) return null;
  const ids = new Set(s.balls.map((/** @type {any} */ b) => b.id));
  if (ids.size !== s.balls.length || !s.balls.some((/** @type {any} */ b) => b.id === 0 && b.on)) return null;
  if (!Array.isArray(s.potted) || !s.potted.every((/** @type {any} */ p) => ids.has(p?.id) && seat(p.seat))) return null;
  return d;
}

/**
 * Keeps the game saved. `watch` runs every frame and compares identities only: the controller replaces the match and
 * the balls when they change, and moves the cue ball in place. Storage that throws leaves the game to this visit.
 * @param {{ storage?: Store | null, warn?: (msg: string) => void }} [opts]
 */
export function createSavedGame(opts = {}) {
  const store = opts.storage ?? null, warn = opts.warn ?? (m => console.warn(`saved game: ${m}`));
  /** @type {readonly unknown[] | null} */ let seen = null;
  return {
    /** @returns {SavedGame | null} */
    load() {
      if (!store) return null;
      try {
        const text = store.getItem(GAME_KEY), game = parseGame(text);
        if (text != null && !game) warn('cannot be used here, so a new game starts');
        return game;
      } catch (e) { warn(`cannot read: ${e}`); return null; }
    },
    /**
     * The first call only notes what the page opened with, so a tab that is only looked at never writes over another's
     * game. Lessons are left out: the onboarding record keeps the place there, and the game before them stays saved.
     * @param {Model} m the live model, never a replay's @param {Level | null} level @param {() => Snapshot} snapshot
     */
    watch(m, level, snapshot) {
      if (m.mode !== 'aim' || (m.match.drill && isLesson(m.match.drill.key))) return;
      const cue = m.balls.find(b => b.id === 0);
      const now = [m.match, m.balls, m.pockets, m.cloth, level, cue?.x, cue?.y], was = seen;
      if (was && now.every((v, i) => v === was[i])) return;
      seen = now;
      if (!was || !store) return;
      /** @type {SavedGame} */ const game = { v: GAME_VERSION, snap: snapshot(), level, rackXp: m.xp?.rack ?? 0 };
      try { store.setItem(GAME_KEY, JSON.stringify(game)); } catch (e) { warn(`cannot save: ${e}`); }
    },
  };
}
