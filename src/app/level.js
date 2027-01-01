// The player's own level, kept on this device: how the coach talks to them, and whose stroke the compared plays are struck with.
// It reuses the computer's levels (SkillKey), so one scale runs through the game.

/** @typedef {import('../contracts').SkillKey} SkillKey */

export const LEVEL_KEY = 'poolhall.level';
/** The lowest first. */
export const LEVELS = /** @type {readonly SkillKey[]} */ (Object.freeze(['beginner', 'club', 'strong', 'pro']));
/** Before the player has said: one who runs tables (Kim, 2026-12-31). */
export const FIRST_LEVEL = 'strong';

/** @param {{ storage?: Pick<Storage, 'getItem' | 'setItem'> | null, changed?: (l: SkillKey) => void }} [ports] */
export function createLevel({ storage, changed = () => {} } = {}) {
  /** @type {SkillKey} */ let now = FIRST_LEVEL;
  try { now = LEVELS.find(l => l === storage?.getItem(LEVEL_KEY)) ?? now; } catch { /* unreadable: as the first time */ }
  return {
    get: () => now,
    /** @param {SkillKey} l */
    set(l) {
      if (!LEVELS.includes(l) || l === now) return;
      now = l; try { storage?.setItem(LEVEL_KEY, l); } catch { /* storage refused: for this visit only */ }
      changed(l);
    },
  };
}
/** @typedef {ReturnType<typeof createLevel>} Level */
