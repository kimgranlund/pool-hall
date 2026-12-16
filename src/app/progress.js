// Experience points: what a device's players have done (time at the table, racks and matches won, advanced shots),
// the points that is worth, the cues it unlocks, and the saved profile that keeps it and the cue racks between visits.
// Issue #37. Kim (2026-12-16): "Time Played, Games Won, and use of advanced concepts like English, Kicks,
// Bank-shots, etc. accumulate experience points."
//
// The profile stores counts, never points: the points are computed from the counts with XP below, so a change of
// weights re-prices what was already done instead of leaving stale totals behind.

import { CUE_BUILDS, JUMP_ELEVATION, SLOTS, UNLOCK_ORDER, isUnlocked } from './cues.js';
import { matchOver } from '../rules/index.js';

/** @typedef {import('../contracts').Feat} Feat */
/** @typedef {import('../contracts').XpCounts} XpCounts */
/** @typedef {import('../contracts').Profile} Profile */
/** @typedef {import('../contracts').XpSummary} XpSummary */
/** @typedef {import('../contracts').ShotRecord} ShotRecord */
/** @typedef {import('../contracts').FoulKind} FoulKind */
/** @typedef {import('../contracts').MatchState} MatchState */
/** @typedef {import('../contracts').CueSlot} CueSlot */
/** @typedef {import('../contracts').CueLoadout} CueLoadout */
/** @typedef {import('../contracts').Seat} Seat */

/** @type {readonly Feat[]} */
export const FEATS = Object.freeze(['english', 'kick', 'bank', 'combo', 'jump', 'masse']);

/**
 * Points per thing done (a design choice, tuned so a rack won against the computer is worth about 50): a minute at
 * the table, a rack won, a match won on top of its last rack, a break and run on top of its rack, and each advanced shot.
 */
export const XP = Object.freeze({
  minute: 2, rack: 25, match: 50, breakAndRun: 40,
  feat: /** @type {Readonly<Record<Feat, number>>} */ (Object.freeze({ english: 5, kick: 10, bank: 10, combo: 8, jump: 12, masse: 12 })),
});
/** Longest gap between a player's strokes that counts as time at the table, seconds: a walk away earns nothing. */
export const GAP_CAP_S = 90;
/** Side spin, tip offset / R, that counts as english: well past a touch of side. */
export const ENGLISH_MIN = 0.3;
/** A massé: the cue at or above the jump cue's range with the tip at least this far off centre (/ R). */
export const MASSE_TIP = 0.2;

/** Where the profile is saved, and its shape's version (Profile.v). */
export const PROFILE_KEY = 'poolhall.profile';
export const PROFILE_VERSION = 1;

/** @returns {XpCounts} */
export const noCounts = () => ({ seconds: 0, racks: 0, matches: 0, breakAndRuns: 0, feats: { english: 0, kick: 0, bank: 0, combo: 0, jump: 0, masse: 0 } });
/** @returns {Profile} */
export const newProfile = () => ({ v: PROFILE_VERSION, counts: noCounts(), loadouts: null });

/** Experience points from counts. @param {XpCounts} c */
export const xpOf = c => Math.floor(c.seconds/60)*XP.minute + c.racks*XP.rack + c.matches*XP.match + c.breakAndRuns*XP.breakAndRun
  + FEATS.reduce((s, f) => s + c.feats[f]*XP.feat[f], 0);

/**
 * The stroke as it was played and what the referee made of it.
 * @typedef {{ record: ShotRecord, foul: FoulKind | null, a: number, b: number, elevationDeg: number, slot: CueSlot }} ShotFacts
 */

/**
 * The advanced shots in one stroke. None on a break or a foul: a feat has to be a legal shot.
 * english: |side| >= ENGLISH_MIN on a shot that pockets; kick: cue ball to a cushion first, then a ball;
 * bank: the ball hit first is pocketed after a cushion; combo: a ball pocketed that was not the one hit first;
 * jump: a stroke with the jump cue that hits a ball; masse: the cue at or above the top of the jump range
 * with the tip at least MASSE_TIP off centre, hitting a ball.
 * @param {ShotFacts} s @returns {Feat[]}
 */
export function featsOf(s) {
  const r = s.record;
  if (r.brk || s.foul != null || r.first == null) return [];
  /** @type {Feat[]} */ const out = [];
  const potted = r.pots.length > 0;
  if (potted && Math.abs(s.a) >= ENGLISH_MIN) out.push('english');
  if (r.kick) out.push('kick');
  if (r.pots.some(p => p.id === r.first && (r.hist[p.id]?.cushions ?? 0) > 0)) out.push('bank');
  if (r.pots.some(p => p.id !== r.first)) out.push('combo');
  if (s.slot === 'jump') out.push('jump');
  if (s.elevationDeg >= JUMP_ELEVATION[1] && Math.hypot(s.a, s.b) >= MASSE_TIP) out.push('masse');
  return out;
}

/**
 * What one resolved shot adds to the counts (time aside). The shooter's feats count when the shooter earns; a rack,
 * match or break and run counts for its winner when the winner earns. The computer never earns, so it unlocks nothing.
 * @param {{ facts: ShotFacts, shooter: Seat, before: MatchState, after: MatchState, earns: (s: Seat) => boolean }} o
 * @returns {XpCounts}
 */
export function shotCounts(o) {
  const d = noCounts();
  if (o.earns(o.shooter)) for (const f of featsOf({ ...o.facts, foul: o.after.foul })) d.feats[f]++;
  const w = o.after.winner;
  if (o.before.winner == null && w != null && o.after.game !== 'drill' && o.earns(w)) {
    d.racks = 1;
    if (matchOver(o.after) && o.after.race > 1) d.matches = 1;
    d.breakAndRuns = Math.max(0, o.after.players[w].stats.breakAndRuns - o.before.players[w].stats.breakAndRuns);
  }
  return d;
}

/** a + k*b, counts by counts. @param {XpCounts} a @param {XpCounts} b @param {1 | -1} k @returns {XpCounts} */
function addCounts(a, b, k) {
  const feats = /** @type {Record<Feat, number>} */ ({});
  for (const f of FEATS) feats[f] = Math.max(0, a.feats[f] + k*b.feats[f]);
  return { seconds: Math.max(0, a.seconds + k*b.seconds), racks: Math.max(0, a.racks + k*b.racks), matches: Math.max(0, a.matches + k*b.matches), breakAndRuns: Math.max(0, a.breakAndRuns + k*b.breakAndRuns), feats };
}

const isCount = (/** @type {unknown} */ v) => typeof v === 'number' && Number.isFinite(v) && v >= 0;
/** @param {unknown} l @returns {l is CueLoadout} */
const isLoadout = l => !!l && typeof l === 'object' && SLOTS.every(k => { const id = /** @type {Record<string, unknown>} */ (l)[k]; return typeof id === 'string' && !!CUE_BUILDS[id] && CUE_BUILDS[id].slots.includes(k); });

/**
 * A saved profile read back, or why it cannot be. Another version, or anything malformed, is refused whole (the
 * caller starts a fresh profile and says why); a saved rack whose cue no longer exists is dropped, the counts kept.
 * @param {string | null} text @returns {{ profile: Profile, problem: string | null }}
 */
export function parseProfile(text) {
  if (text == null) return { profile: newProfile(), problem: null };
  /** @type {any} */ let d;
  try { d = JSON.parse(text); } catch { return { profile: newProfile(), problem: 'the saved profile is not JSON' }; }
  if (!d || d.v !== PROFILE_VERSION) return { profile: newProfile(), problem: `the saved profile is version ${d?.v}, not ${PROFILE_VERSION}` };
  const c = d.counts;
  if (!c || !['seconds', 'racks', 'matches', 'breakAndRuns'].every(k => isCount(c[k])) || !c.feats || !FEATS.every(f => isCount(c.feats[f])))
    return { profile: newProfile(), problem: 'the saved profile\'s counts are malformed' };
  const counts = { seconds: c.seconds, racks: c.racks, matches: c.matches, breakAndRuns: c.breakAndRuns, feats: /** @type {Record<Feat, number>} */ (Object.fromEntries(FEATS.map(f => [f, c.feats[f]]))) };
  const l = Array.isArray(d.loadouts) && d.loadouts.length === 2 && d.loadouts.every(isLoadout) ? /** @type {[CueLoadout, CueLoadout]} */ ([{ ...d.loadouts[0] }, { ...d.loadouts[1] }]) : null;
  return { profile: { v: PROFILE_VERSION, counts, loadouts: l }, problem: d.loadouts != null && !l ? 'a saved cue rack names a cue that no longer exists' : null };
}

/** The next cue still locked at `xp`, or null. @param {number} xp */
export function nextUnlock(xp) {
  const c = UNLOCK_ORDER.find(c => !isUnlocked(c, xp));
  return c ? { id: c.id, name: c.name, at: c.unlockXp } : null;
}
/** Names of the cues that `to` points unlock and `from` did not. @param {number} from @param {number} to */
export const unlockedBetween = (from, to) => UNLOCK_ORDER.filter(c => !isUnlocked(c, from) && isUnlocked(c, to)).map(c => c.name);

/** @typedef {{ getItem(key: string): string | null, setItem(key: string, value: string): void }} Store */

/**
 * The live profile: counts shots as the controller resolves them, takes them back on undo and gives them again on
 * redo (by the shot's tag), and saves after each change. Storage that throws (a sandboxed frame, a full quota)
 * leaves the profile in memory for this visit.
 * @param {{ storage?: Store | null, earns?: (s: Seat) => boolean, now?: () => number, warn?: (msg: string) => void }} [opts]
 */
export function createProgress(opts = {}) {
  const store = opts.storage ?? null, earns = opts.earns ?? (() => true), now = opts.now ?? (() => Date.now());
  const warn = opts.warn ?? (m => console.warn(`profile: ${m}`));
  /** @type {Profile} */ let profile = newProfile();
  if (store) {
    let text = null;
    try { text = store.getItem(PROFILE_KEY); } catch (e) { warn(`cannot read: ${e}`); }
    const r = parseProfile(text); profile = r.profile; if (r.problem) warn(r.problem);
  }
  /** shot tag -> what it added, so undo takes back exactly that @type {Map<number, XpCounts>} */
  const ledger = new Map();
  /** @type {Set<number>} tags whose counts are in the profile now */ const applied = new Set();
  /** @type {number | null} */ let lastStroke = null;
  let rackBase = xpOf(profile.counts), seq = 0;
  /** @type {string[]} */ let unlocked = [];

  function save() {
    if (!store) return;
    try { store.setItem(PROFILE_KEY, JSON.stringify(profile)); } catch (e) { warn(`cannot save: ${e}`); }
  }
  /** @param {XpCounts} d @param {1 | -1} k */
  function apply(d, k) {
    const from = xpOf(profile.counts);
    profile = { ...profile, counts: addCounts(profile.counts, d, k) };
    const got = unlockedBetween(from, xpOf(profile.counts));
    if (got.length) { unlocked = got; seq++; }
    save();
  }

  return {
    xp: () => xpOf(profile.counts),
    counts: () => structuredClone(profile.counts),
    /** @returns {XpSummary} */
    summary() { const xp = xpOf(profile.counts); return { xp, next: nextUnlock(xp), rack: Math.max(0, xp - rackBase), unlocked: [...unlocked], seq }; },
    /** The saved cue racks, or null for the defaults. */
    loadouts: () => profile.loadouts && /** @type {[CueLoadout, CueLoadout]} */ ([{ ...profile.loadouts[0] }, { ...profile.loadouts[1] }]),
    /** @param {readonly [CueLoadout, CueLoadout]} l */
    saveLoadouts(l) { profile = { ...profile, loadouts: [{ ...l[0] }, { ...l[1] }] }; save(); },
    /**
     * Count a resolved shot under its tag (a tag counts once).
     * @param {number} tag @param {{ facts: ShotFacts, shooter: Seat, before: MatchState, after: MatchState }} o
     */
    shot(tag, o) {
      if (ledger.has(tag)) throw new Error(`shot ${tag} is already counted`);
      if (o.before.brk) rackBase = xpOf(profile.counts);
      const d = shotCounts({ ...o, earns });
      ledger.set(tag, d); applied.add(tag);
      if (earns(o.shooter)) {   // time at the table: not taken back by undo, the time was spent
        const t = now(); if (lastStroke != null) apply({ ...noCounts(), seconds: Math.min(GAP_CAP_S, Math.max(0, (t - lastStroke)/1000)) }, 1);
        lastStroke = t;
      }
      apply(d, 1);
    },
    /** Undo took a counted shot back. @param {number} tag */
    undo(tag) { const d = ledger.get(tag); if (d && applied.delete(tag)) apply(d, -1); },
    /** Redo played it again from the record. @param {number} tag */
    redo(tag) { const d = ledger.get(tag); if (d && !applied.has(tag)) { applied.add(tag); apply(d, 1); } },
    /** For tests and a reset: the whole profile. */
    profile: () => structuredClone(profile),
  };
}
/** @typedef {ReturnType<typeof createProgress>} Progress */
