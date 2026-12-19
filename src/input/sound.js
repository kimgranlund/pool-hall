// Sound controls: the first gesture unlocks the audio (browsers start it suspended until one), the Sound switch and
// Volume in Settings, and the mute key from the bindings table. The choice is kept in `poolhall.sound`. Input reaches
// the audio layer only through the port main.js passes, so it imports no other layer.

import { BINDINGS, keyAt } from './bindings.js';

/** localStorage key: { on, volume }. */
export const SOUND_KEY = 'poolhall.sound';
/** The keys that turn sound on or off, from the bindings table. */
export const SOUND_KEYS = BINDINGS.flatMap(b => b.ctx === 'sound' ? b.keys : []);
/** The volume choices in Settings, loudest first. */
export const VOLUMES = [1, 0.5, 0.25];

/** @typedef {{ unlock(): void, setEnabled(on: boolean): void, setVolume(v: number): void }} SoundPort */
/** @typedef {{ on: boolean, volume: number }} SoundChoice */

/** The saved choice, or the default (on, full). @param {Pick<Storage, 'getItem'> | null} storage @returns {SoundChoice} */
export function readSound(storage) {
  try {
    const v = JSON.parse(storage?.getItem(SOUND_KEY) ?? 'null');
    if (v && typeof v.on === 'boolean' && VOLUMES.includes(v.volume)) return { on: v.on, volume: v.volume };
  } catch { /* unreadable: the default */ }
  return { on: true, volume: 1 };
}

/**
 * @param {SoundPort} port @param {Pick<Storage, 'getItem' | 'setItem'> | null} [storage]
 */
export function bindSound(port, storage = (() => { try { return localStorage; } catch { return null; } })()) {
  let choice = readSound(storage);
  const box = /** @type {HTMLInputElement | null} */ (document.getElementById('sound'));
  const vol = /** @type {HTMLSelectElement | null} */ (document.getElementById('volume'));
  const apply = () => {
    port.setEnabled(choice.on); port.setVolume(choice.volume);
    if (box) box.checked = choice.on;
    if (vol) { vol.value = String(choice.volume); vol.disabled = !choice.on; }
  };
  const save = () => { try { storage?.setItem(SOUND_KEY, JSON.stringify(choice)); } catch { /* storage refused: this visit only */ } };
  apply();

  // the first press or key anywhere wakes the audio; a later one is harmless
  const unlock = () => port.unlock();
  addEventListener('pointerdown', unlock, true);
  addEventListener('keydown', unlock, true);

  box?.addEventListener('change', () => { choice = { ...choice, on: box.checked }; apply(); save(); });
  vol?.addEventListener('change', () => { const v = Number(vol.value); if (VOLUMES.includes(v)) { choice = { ...choice, volume: v }; apply(); save(); } });
  addEventListener('keydown', e => {
    if (e.metaKey || e.ctrlKey || e.altKey || e.repeat || !SOUND_KEYS.includes(keyAt(e))) return;
    const t = e.target;
    if (t instanceof Element && (t.matches('input,select,textarea,[contenteditable]') || t.closest('dialog'))) return;
    e.preventDefault(); choice = { ...choice, on: !choice.on }; apply(); save();
  });
}
