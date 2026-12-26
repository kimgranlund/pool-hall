// Experience points: what a device's players have done (time at the table, racks and matches won, advanced shots),
// the points that is worth, the cues it unlocks, and the saved profile that keeps it and the cue racks between visits.
// Issue #37. Kim (2026-12-16): "Time Played, Games Won, and use of advanced concepts like English, Kicks,
// Bank-shots, etc. accumulate experience points."
//
// The profile stores counts, never points: the points are computed from the counts with XP below, so a change of
// weights re-prices what was already done instead of leaving stale totals behind.

import { CUE_BUILDS, JUMP_ELEVATION, SLOTS, UNLOCK_ORDER, isUnlocked } from './cues.js';
import { matchOver } from '../rules/index.js';
import { count, obj } from './shape.js';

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
/** A massé: the cue at or above the jump cue's range with the tip at least this far to the side (/ R): side is what curves it. */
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
 * The stroke as it was played and what the referee made of it. elevationDeg is rounded as the controller rounds it to
 * pick the cue (cues.js elevationDegOf), so the slot and the feats agree at the zone's edges; aimHit is the first ball
 * on the straight aim line at the stroke (no jump, no curve), or null, and aimFull whether that line runs within R of its
 * centre (half-ball or fuller); over: the cue ball was seen off the cloth while passing within 2R of it in plan.
 * @typedef {{ record: ShotRecord, foul: FoulKind | null, a: number, b: number, elevationDeg: number, slot: CueSlot, aimHit: number | null, aimFull: boolean, over: boolean }} ShotFacts
 */

/**
 * The advanced shots in one stroke. None on a break, a push out or a foul: a feat has to be a legal shot that did
 * something the cue setting alone does not prove (review of PR 57: a jump or massé paid for the cue angle alone).
 * english: |side| >= ENGLISH_MIN on a shot that pockets; kick: cue ball to a cushion first, then a ball;
 * bank: the ball hit first is pocketed after a cushion; combo: a ball pocketed that was not hit first and that another
 * ball struck (the record cannot tell the cue ball's second contact from an object ball's, so a carom counts too);
 * jump: a jump-cue stroke whose cue ball, without a cushion, was in the air as it passed the ball on its aim line and
 * then first hit another ball (it went over the one in its way; the controller watches the flight); masse: the cue above the jump
 * zone with at least MASSE_TIP side, and the cue ball, without a cushion, first hits a ball off its straight aim line
 * when that line held no ball or held one fully (it curved round it).
 * @param {ShotFacts} s @returns {Feat[]}
 */
export function featsOf(s) {
  const r = s.record;
  if (r.brk || r.push || s.foul != null || r.first == null) return [];
  const offLine = !r.kick && r.first !== s.aimHit;
  /** @type {Feat[]} */ const out = [];
  const potted = r.pots.length > 0;
  if (potted && Math.abs(s.a) >= ENGLISH_MIN) out.push('english');
  if (r.kick) out.push('kick');
  if (r.pots.some(p => p.id === r.first && (r.hist[p.id]?.cushions ?? 0) > 0)) out.push('bank');
  if (r.pots.some(p => p.id !== r.first && r.hist[p.id]?.kissed)) out.push('combo');
  if (s.slot === 'jump' && !r.kick && s.aimHit != null && s.over && r.first !== s.aimHit) out.push('jump');
  if (s.slot !== 'jump' && s.elevationDeg >= JUMP_ELEVATION[1] && Math.abs(s.a) >= MASSE_TIP && offLine && (s.aimHit == null || s.aimFull)) out.push('masse');
  return out;
}

/**
 * What one resolved shot adds to the counts (time aside). The shooter's feats count when the shooter earns; a rack,
 * match or break and run counts for its winner when the winner earns. `earning` is who earned when the stroke was
 * played, so switching Player 2 while the balls roll changes nothing. The computer never earns, so it unlocks nothing.
 * A drill earns no feats and no wins: a missed attempt is no foul and the same layout can be set again, so it would
 * pay for repeating one stroke (review of PR 57); it earns time only.
 * @param {{ facts: ShotFacts, shooter: Seat, earning: readonly [boolean, boolean], before: MatchState, after: MatchState }} o
 * @returns {XpCounts}
 */
export function shotCounts(o) {
  const d = noCounts();
  if (o.after.game === 'drill') return d;
  // no feats on a stroke that loses the rack without a foul (8-ball's 8 down early or in an uncalled pocket)
  const lost = o.before.winner == null && o.after.winner != null && o.after.winner !== o.shooter;
  if (o.earning[o.shooter] && !lost) for (const f of featsOf({ ...o.facts, foul: o.after.foul })) d.feats[f]++;
  const w = o.after.winner;
  if (o.before.winner == null && w != null && o.earning[w]) {
    d.racks = 1;
    if (matchOver(o.after) && o.after.race > 1) d.matches = 1;
    d.breakAndRuns = Math.max(0, o.after.players[w].stats.breakAndRuns - o.before.players[w].stats.breakAndRuns);
  }
  return d;
}

/** a + k*b, counts by counts; `floor` keeps each count at 0 or more. @param {XpCounts} a @param {XpCounts} b @param {1 | -1} k @returns {XpCounts} */
function addCounts(a, b, k, floor = true) {
  const f0 = (/** @type {number} */ v) => floor ? Math.max(0, v) : v;
  const feats = /** @type {Record<Feat, number>} */ ({});
  for (const f of FEATS) feats[f] = f0(a.feats[f] + k*b.feats[f]);
  return { seconds: f0(a.seconds + k*b.seconds), racks: f0(a.racks + k*b.racks), matches: f0(a.matches + k*b.matches), breakAndRuns: f0(a.breakAndRuns + k*b.breakAndRuns), feats };
}

/** @type {import('./shape.js').Is<XpCounts>} */
const isCounts = obj(/** @satisfies {import('./shape.js').Fields<XpCounts>} */ ({ seconds: count, racks: count, matches: count, breakAndRuns: count, feats: obj({ english: count, kick: count, bank: count, combo: count, jump: count, masse: count }) }));
/** @param {unknown} l @returns {l is CueLoadout} */
const isLoadout = l => !!l && typeof l === 'object' && SLOTS.every(k => { const id = /** @type {Record<string, unknown>} */ (l)[k]; return typeof id === 'string' && Object.hasOwn(CUE_BUILDS, id) && CUE_BUILDS[id].slots.includes(k); });

/**
 * A saved profile read back, or why it cannot be. Another version, or anything malformed, is refused whole (the
 * caller starts a fresh profile and says why); a saved rack whose cue no longer exists is dropped, the counts kept.
 * countsOk: the counts were read (true for nothing saved yet too); false means the stored text is not usable here.
 * @param {string | null} text @returns {{ profile: Profile, problem: string | null, countsOk: boolean }}
 */
export function parseProfile(text) {
  if (text == null) return { profile: newProfile(), problem: null, countsOk: true };
  /** @type {any} */ let d;
  try { d = JSON.parse(text); } catch { return { profile: newProfile(), problem: 'the saved profile is not JSON', countsOk: false }; }
  if (!d || d.v !== PROFILE_VERSION) return { profile: newProfile(), problem: `the saved profile is version ${d?.v}, not ${PROFILE_VERSION}`, countsOk: false };
  const c = d.counts;
  if (!isCounts(c))
    return { profile: newProfile(), problem: 'the saved profile\'s counts are malformed', countsOk: false };
  const counts = { seconds: c.seconds, racks: c.racks, matches: c.matches, breakAndRuns: c.breakAndRuns, feats: /** @type {Record<Feat, number>} */ (Object.fromEntries(FEATS.map(f => [f, c.feats[f]]))) };
  const l = Array.isArray(d.loadouts) && d.loadouts.length === 2 && d.loadouts.every(isLoadout) ? /** @type {[CueLoadout, CueLoadout]} */ ([{ ...d.loadouts[0] }, { ...d.loadouts[1] }]) : null;
  return { profile: { v: PROFILE_VERSION, counts, loadouts: l }, problem: d.loadouts != null && !l ? 'a saved cue rack names a cue that no longer exists' : null, countsOk: true };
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
 * redo (by the shot's tag), and saves after each change. Each save first reads what is stored and adds only this
 * page's own change since its last save, so two tabs add up instead of overwriting each other. A stored profile that
 * cannot be read (another version, malformed) is copied to PROFILE_KEY.bak before it is replaced. Storage that throws
 * (a sandboxed frame, a full quota) leaves the profile in memory for this visit, and summary().saved says so.
 * @param {{ storage?: Store | null, earns?: (s: Seat) => boolean, now?: () => number, warn?: (msg: string) => void }} [opts]
 */
export function createProgress(opts = {}) {
  const store = opts.storage ?? null, earns = opts.earns ?? (() => true), now = opts.now ?? (() => Date.now());
  const warn = opts.warn ?? (m => console.warn(`profile: ${m}`));
  /** @type {Profile} */ let profile = newProfile();
  let saved = !!store;
  if (store) {
    /** @type {string | null} */ let text = null;
    try { text = store.getItem(PROFILE_KEY); } catch (e) { warn(`cannot read: ${e}`); saved = false; }
    const r = parseProfile(text); profile = r.profile;
    if (r.problem) {
      warn(r.problem);
      if (text != null && !r.countsOk) try { store.setItem(PROFILE_KEY + '.bak', text); } catch (e) { warn(`cannot back up: ${e}`); }
    }
  }
  /** the counts as last read from or written to storage: a save adds only what changed here since */
  let synced = structuredClone(profile.counts);
  /** shot tag -> what it added, so undo takes back exactly that @type {Map<number, XpCounts>} */
  const ledger = new Map();
  /** @type {Set<number>} tags whose counts are in the profile now */ const applied = new Set();
  /** @type {number | null} */ let lastStroke = null;
  let rackBase = xpOf(profile.counts), seq = 0;
  /** @type {string[]} */ let unlocked = [];
  /** @type {XpSummary | null} */ let cached = null;
  /** whether this page changed the racks since its last save: if not, another tab's saved racks are kept */
  let racksDirty = false;

  function save() {
    cached = null;
    if (!store) return;
    try {
      const text = store.getItem(PROFILE_KEY), r = parseProfile(text);
      if (r.countsOk) {
        if (JSON.stringify(r.profile.counts) !== JSON.stringify(synced)) {
          // another tab saved since: its counts plus this page's change since our last save
          const mine = addCounts(profile.counts, synced, -1, false);
          const before = xpOf(profile.counts);
          profile = { ...profile, counts: addCounts(r.profile.counts, mine, 1) };
          rackBase += xpOf(profile.counts) - before;
          synced = structuredClone(r.profile.counts);   // taken in now: a failed write below must not add it again next time
        }
        if (!racksDirty && r.profile.loadouts) profile = { ...profile, loadouts: r.profile.loadouts };
      } else if (text != null) store.setItem(PROFILE_KEY + '.bak', text);   // written since we loaded, and unreadable here (a newer version): keep it
      store.setItem(PROFILE_KEY, JSON.stringify(profile));
      racksDirty = false;   // only once written: a rack change whose save failed is still this tab's to write
      synced = structuredClone(profile.counts); saved = true;
    } catch (e) { warn(`cannot save: ${e}`); saved = false; }
  }
  /** @param {XpCounts} d @param {1 | -1} k @returns {string[]} cue names this change unlocks */
  function apply(d, k) {
    const from = xpOf(profile.counts);
    profile = { ...profile, counts: addCounts(profile.counts, d, k) };
    const names = unlockedBetween(from, xpOf(profile.counts));   // before save merges another tab's points: those are not this shot's
    save();
    return names;
  }
  /** @param {string[]} names */
  const announce = names => { if (names.length) { unlocked = names; seq++; cached = null; } };

  return {
    xp: () => xpOf(profile.counts),
    counts: () => structuredClone(profile.counts),
    /** Which seats earn now; the controller takes this at the stroke. @returns {[boolean, boolean]} */
    earning: () => [earns(0), earns(1)],
    /** Cached until the profile changes: the view reads it every frame. @returns {XpSummary} */
    summary() {
      if (!cached) { const xp = xpOf(profile.counts); cached = { xp, next: nextUnlock(xp), rack: Math.max(0, xp - rackBase), unlocked: [...unlocked], seq, saved }; }
      return cached;
    },
    /** A new rack, match or drill set starts: the end card's "this rack" counts from here. */
    rackStart() { rackBase = xpOf(profile.counts); cached = null; },
    /** Where "this rack" counts from, and setting it back (undo and redo of a new rack). */
    rackBase: () => rackBase,
    /** @param {number} b */
    setRackBase(b) { rackBase = b; cached = null; },
    /** The saved cue racks, or null for the defaults. */
    loadouts: () => profile.loadouts && /** @type {[CueLoadout, CueLoadout]} */ ([{ ...profile.loadouts[0] }, { ...profile.loadouts[1] }]),
    /** @param {readonly [CueLoadout, CueLoadout]} l */
    saveLoadouts(l) { profile = { ...profile, loadouts: [{ ...l[0] }, { ...l[1] }] }; racksDirty = true; save(); },
    /**
     * Count a resolved shot under its tag (a tag counts once). `earning`: who earned when the stroke was played.
     * @param {number} tag @param {{ facts: ShotFacts, shooter: Seat, earning: readonly [boolean, boolean], before: MatchState, after: MatchState }} o
     */
    shot(tag, o) {
      if (ledger.has(tag)) throw new Error(`shot ${tag} is already counted`);
      const d = shotCounts(o);
      ledger.set(tag, d); applied.add(tag);
      const t = noCounts();
      if (o.earning[o.shooter]) {   // time at the table: not taken back by undo, the time was spent
        const at = now(); if (lastStroke != null) t.seconds = Math.min(GAP_CAP_S, Math.max(0, (at - lastStroke)/1000));
        lastStroke = at;
      }
      const from = xpOf(profile.counts);
      profile = { ...profile, counts: addCounts(profile.counts, t, 1) };
      announce([...unlockedBetween(from, xpOf(profile.counts)), ...apply(d, 1)]);   // one notice per shot, saved once more
    },
    /** Undo took a counted shot back. @param {number} tag */
    undo(tag) { const d = ledger.get(tag); if (d && applied.delete(tag)) apply(d, -1); },
    /** Redo played it again from the record; a cue it unlocks again is not announced again. @param {number} tag */
    redo(tag) { const d = ledger.get(tag); if (d && !applied.has(tag)) { applied.add(tag); apply(d, 1); } },
    /** For tests: the whole profile. */
    profile: () => structuredClone(profile),
  };
}
/** @typedef {ReturnType<typeof createProgress>} Progress */
