// The table's finish in Settings (rails, castings, ball set) and its record, `poolhall.finish`. These only change how the
// table is drawn, so they are kept apart from the saved game (src/app/savedgame.js), which holds what changes play.

/** localStorage key: { railfin, metal, set }, each the value of the select with that id. */
export const FINISH_KEY = 'poolhall.finish';

/** @typedef {Pick<import('../view/index.js').View, 'setRail' | 'setMetal' | 'setBallSet'>} FinishView */

/**
 * The saved values by select id; anything unreadable counts as nothing saved.
 * @param {Pick<Storage, 'getItem'> | null} storage @returns {Record<string, unknown>}
 */
export function readFinish(storage) {
  try {
    const v = JSON.parse(storage?.getItem(FINISH_KEY) ?? 'null');
    if (v && typeof v === 'object') return v;
  } catch { /* unreadable: the defaults */ }
  return {};
}

/** @param {FinishView} view @param {Pick<Storage, 'getItem' | 'setItem'> | null} [storage] */
export function bindFinish(view, storage = (() => { try { return localStorage; } catch { return null; } })()) {
  const saved = readFinish(storage);
  /** @type {[string, (v: string) => void][]} */
  const parts = [['railfin', view.setRail], ['metal', view.setMetal], ['set', v => view.setBallSet(/** @type {Parameters<typeof view.setBallSet>[0]} */ (v))]];
  const picks = parts.map(([id, set]) => ({ id, set, el: /** @type {HTMLSelectElement} */ (document.getElementById(id)) }));
  const save = () => { try { storage?.setItem(FINISH_KEY, JSON.stringify(Object.fromEntries(picks.map(p => [p.id, p.el.value])))); } catch { /* storage refused: this visit only */ } };
  for (const { id, set, el } of picks) {
    // the select's own options say which values still exist
    if ([...el.options].some(o => o.value === saved[id])) { el.value = String(saved[id]); set(el.value); }
    el.addEventListener('change', () => { set(el.value); save(); });
  }
}
