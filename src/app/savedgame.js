// The game in progress, kept on the device between visits: the balls at rest, the match, the table's size, pockets and cloth, who
// Player 2 is, and this rack's experience points. Saved whenever the table comes to rest or one of those changes, and
// put back when the page opens. Undo steps, replays and the game log belong to the visit and are not kept.

import { CLOTHS, POCKETS, TABLE_SIZES } from '../physics/index.js';
import { GAMES, isDay } from '../rules/index.js';
import { DRILLS, isLesson } from '../rules/drills.js';
import { FOUL_TEXT, IN_HAND_TEXT } from '../rules/outcome.js';
import { LEVELS } from './ai/plan.js';
import { bool, keyOf, list, lit, nil, nullable, num, obj, optional, str, tuple, where } from './shape.js';

/** @typedef {import('./controller.js').Snapshot} Snapshot */
/** @typedef {import('./controller.js').Model} Model */
/** @typedef {import('./ai/plan.js').Level} Level */
/** level: Player 2's, or null for a person; rackXp: the points earned this rack, for its end card. */
/** @typedef {{ v: 1, snap: Snapshot, level: Level | null, rackXp: number }} SavedGame */
/** @typedef {{ getItem(key: string): string | null, setItem(key: string, value: string): void }} Store */

export const GAME_KEY = 'poolhall.game';
/** Bump when a saved field changes its meaning: an older game is dropped, never misread. A field added or renamed needs no bump; the checks below refuse a game without it. */
export const GAME_VERSION = 1;

/** @template T @typedef {import('./shape.js').Is<T>} Is */
/** @template T @typedef {import('./shape.js').Fields<T>} Fields */
/** @typedef {import('../contracts').ChoiceId} ChoiceId */
/** Every choice but a pocket pick. @type {Readonly<Record<Exclude<ChoiceId, `pocket:${number}`>, true>>} */
const CHOICES = { take: true, give: true, accept: true, rerack: true, next: true, again: true };
/** @type {Readonly<Record<import('../contracts').Group, true>>} */
const GROUPS = { solids: true, stripes: true };

const seat = lit(0, 1), pocket = nullable(lit(0, 1, 2, 3, 4, 5));
const pocketChoice = /** @type {Is<`pocket:${number}`>} */ (v => typeof v === 'string' && /^pocket:[0-5]$/.test(v));
const choiceId = /** @type {Is<ChoiceId>} */ (v => keyOf(CHOICES)(v) || pocketChoice(v));

/** @type {Is<import('../contracts').BallState>} */
const ball = obj(/** @satisfies {Fields<import('../contracts').BallState>} */ ({
  id: num, x: num, y: num, vx: num, vy: num, wx: num, wy: num, wz: num, z: num, vz: num,
  Q: tuple(num, num, num, num, num, num, num, num, num), on: bool, pocket,
}));
/** @type {Is<import('../contracts').Player>} */
const player = obj(/** @satisfies {Fields<import('../contracts').Player>} */ ({
  name: str, score: num, fouls: num, racks: num, group: nullable(keyOf(GROUPS)), pocket,
  stats: obj(/** @satisfies {Fields<import('../contracts').PlayerStats>} */ ({ shots: num, pots: num, made: num, fouls: num, bestRun: num, breakAndRuns: num })),
}));
/** @type {Is<import('../contracts').DrillState>} */
const drill = where(obj(/** @satisfies {Fields<import('../contracts').DrillState>} */ ({
  key: keyOf(DRILLS), name: str, tries: num, of: num, score: num, streak: num, best: num, pocket,
  target: nullable(obj({ x: num, y: num, r: num })), layout: list(tuple(num, num, num)), day: optional(isDay),
})), d => !isLesson(d.key) && (d.key === 'daily') === (d.day !== undefined));
/** @type {Is<import('../contracts').MatchState>} */
const match = where(obj(/** @satisfies {Fields<import('../contracts').MatchState>} */ ({
  game: keyOf(GAMES), turn: seat, breaker: seat, winner: nullable(seat), brk: bool, pushAvail: bool, clean: bool,
  inHand: keyOf(IN_HAND_TEXT), foul: nullable(keyOf(FOUL_TEXT)), returned: optional(list(num)), msg: str,
  choice: nullable(where(obj({ prompt: str, options: list(obj({ id: choiceId, label: str })) }), c => c.options.length > 0)),
  goal: num, race: num, run: num, drill: nullable(drill), players: tuple(player, player),
})), m => (m.game === 'drill') === !nil(m.drill));
/** The table of the day's first try is read back with it too (daily.js). The balls are each there once and on the bed, the cue ball on the table, and every potted ball is one of them. @type {Is<Snapshot>} */
export const snapshotShape = where(obj(/** @satisfies {Fields<Snapshot>} */ ({ balls: list(ball), match, pockets: keyOf(POCKETS), cloth: keyOf(CLOTHS), size: optional(keyOf(TABLE_SIZES)), potted: list(obj({ id: num, seat })), own: optional(obj({ pockets: keyOf(POCKETS), cloth: keyOf(CLOTHS), size: optional(keyOf(TABLE_SIZES)) })) })), s => {
  const ids = new Set(s.balls.map(b => b.id)), { L, W } = TABLE_SIZES[s.size ?? '9ft'];
  return s.balls.every(b => !b.on || (b.x >= 0 && b.x <= L && b.y >= 0 && b.y <= W)) && ids.size === s.balls.length && s.balls.some(b => b.id === 0 && b.on) && (s.potted ?? []).every(p => ids.has(p.id));
});
/** @type {Is<SavedGame>} */
const savedGame = obj(/** @satisfies {Fields<SavedGame>} */ ({ v: lit(GAME_VERSION), snap: snapshotShape, level: nullable(keyOf(LEVELS)), rackXp: num }));

/**
 * A saved game read back, or null when there is none or any part of it cannot be used. It is refused whole: a table put
 * back wrong would fail on every load, and a fresh rack costs less.
 * @param {string | null} text @returns {SavedGame | null}
 */
export function parseGame(text) {
  if (text == null) return null;
  /** @type {unknown} */ let d;
  try { d = JSON.parse(text); } catch { return null; }
  return savedGame(d) ? d : null;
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
