// Sound controls: the first gesture unlocks the audio (browsers start it suspended until one), the Sound switch and
// Volume in Settings, and the mute key from the bindings table. The choice is kept in `poolhall.sound`. Input reaches
// the audio layer only through the port main.js passes, so it imports no other layer.

import { BINDINGS, keyAt } from './bindings.js';

/** localStorage key: { on, volume, room }. */
export const SOUND_KEY = 'poolhall.sound';
/** The keys that turn sound on or off, from the bindings table. */
export const SOUND_KEYS = BINDINGS.flatMap(b => b.ctx === 'sound' ? b.keys : []);
/** The volume choices in Settings, loudest first. */
export const VOLUMES = [1, 0.5, 0.25];

/** @typedef {{ unlock(): void, setEnabled(on: boolean): void, setVolume(v: number): void, setRoom(on: boolean): void, play(f: import('../contracts').SoundFrame): void, state(): { unlocked: boolean, running: boolean } }} SoundPort */
/** @typedef {{ on: boolean, volume: number, room: boolean }} SoundChoice */

/** The saved choice, or the default (on, full). @param {Pick<Storage, 'getItem'> | null} storage @returns {SoundChoice} */
export function readSound(storage) {
  try {
    const v = JSON.parse(storage?.getItem(SOUND_KEY) ?? 'null');
    if (v && typeof v.on === 'boolean' && VOLUMES.includes(v.volume)) return { on: v.on, volume: v.volume, room: v.room === true };
  } catch { /* unreadable: the default */ }
  return { on: true, volume: 1, room: false };
}

/**
 * @param {SoundPort} port @param {Pick<Storage, 'getItem' | 'setItem'> | null} [storage]
 */
export function bindSound(port, storage = (() => { try { return localStorage; } catch { return null; } })()) {
  let choice = readSound(storage);
  const box = /** @type {HTMLInputElement | null} */ (document.getElementById('sound'));
  const vol = /** @type {HTMLSelectElement | null} */ (document.getElementById('volume'));
  const test = /** @type {HTMLButtonElement | null} */ (document.getElementById('teststrike'));
  const note = document.getElementById('testnote');
  let pending = 0;
  function clearTest() {
    clearTimeout(pending);
    if (note) note.textContent = '';
  }
  // Reuse the game mixer, including its current master volume and gesture
  // unlock. The sample never goes through the shot or replay controller.
  test?.addEventListener('click', () => {
    if (!vol || !note || !choice.on) return;
    clearTest();
    port.unlock();
    const started = performance.now();
    const strike = () => {
      if (document.hidden || !document.querySelector('#settings[open]')) return;
      const { running, unlocked } = port.state();
      if (!running) {
        if (unlocked && performance.now() - started < 1500) pending = window.setTimeout(strike, 40);
        else note.textContent = 'Audio unavailable. Check browser permissions.';
        return;
      }
      port.play({ events: [{ kind: 'strike', speed: 4, t: 0, x: .5, y: .5, ids: [0] }], rolling: [], sliding: false, playhead: 0, timeScale: 1 });
      note.textContent = 'Test strike · ' + vol.selectedOptions[0].textContent;
      pending = window.setTimeout(clearTest, 1200);
    };
    strike();
  });
  document.getElementById('settings')?.addEventListener('close', clearTest);
  document.addEventListener('visibilitychange', clearTest);
  const switches = /** @type {NodeListOf<HTMLInputElement>} */ (document.querySelectorAll('input[data-room]'));
  // The welcome card also covers resume. Watch screen transitions only, never the shot clock.
  const screens = Array.from(document.querySelectorAll('#obwelcome, #obsetup'));
  const syncRoom = () => port.setRoom(choice.room && screens.some(screen => !screen.hasAttribute('hidden')));
  const observer = new MutationObserver(syncRoom);
  screens.forEach(screen => observer.observe(screen, { attributeFilter: ['hidden'] }));
  const apply = () => {
    port.setEnabled(choice.on); port.setVolume(choice.volume);
    switches.forEach(input => { input.checked = choice.room; });
    document.querySelectorAll('[data-room-muted]').forEach(label => label.toggleAttribute('hidden', choice.on));
    syncRoom();
    clearTest();
    if (test) test.disabled = !choice.on;
    if (box) box.checked = choice.on;
    if (vol) { vol.value = String(choice.volume); vol.disabled = !choice.on; }
  };
  const save = () => { try { storage?.setItem(SOUND_KEY, JSON.stringify(choice)); } catch { /* storage refused: this visit only */ } };
  apply();

  // the first press or key anywhere wakes the audio; a later one is harmless
  const unlock = () => port.unlock();
  addEventListener('pointerdown', unlock, true);
  addEventListener('keydown', unlock, true);

  switches.forEach(input => input.addEventListener('change', () => {
    choice = { ...choice, room: input.checked }; apply(); save();
  }));
  box?.addEventListener('change', () => { choice = { ...choice, on: box.checked }; apply(); save(); });
  vol?.addEventListener('change', () => { const v = Number(vol.value); if (VOLUMES.includes(v)) { choice = { ...choice, volume: v }; apply(); save(); } });
  addEventListener('keydown', e => {
    if (e.metaKey || e.ctrlKey || e.altKey || e.repeat || !SOUND_KEYS.includes(keyAt(e))) return;
    const t = e.target;
    if (t instanceof Element && (t.matches('input:not([data-room]),select,textarea,[contenteditable]') || t.closest('dialog:not(#obsetup)'))) return;
    e.preventDefault(); choice = { ...choice, on: !choice.on }; apply(); save();
  });
}
