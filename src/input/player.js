// The game screen's own chrome: full-screen player mode, the Keys legend and the replay controls.
//
// Player mode: the Full screen button or the backslash key sets data-player on the root (the game
// fills the window, the write-up is hidden) and, in the same gesture, asks the browser for full
// screen. Browsers that refuse (an iPhone, a frame that does not allow it) still get player mode.
// Esc leaves browser full screen; the button or backslash leaves player mode. #play opens in it.
//
// Replay: drives window.__pool.replay (main.js) when the page has it: Replay plays the last shot or
// stops, the scrub bar follows state() each frame and seeks, the rate buttons set 1, ½ or ¼ speed.

import { BINDINGS } from './bindings.js';
/** The keys that toggle player mode, from the bindings table. */
const PLAYER_KEYS = BINDINGS.flatMap(b => b.ctx === 'player' ? b.keys : []);

/** @typedef {{ active: boolean, index: number, count: number, t: number, duration: number, rate: number, paused: boolean }} ReplayState */
/** @typedef {{ count(): number, play(i?: number, rate?: number): boolean, stop(): void, seek(f: number): void, setRate(r: number): void, pause(): void, resume(): void, state(): ReplayState,
 *   link?(i?: number): string | null, opened?(): { same: boolean, worst: number, older?: boolean } | { error: string } | null }} Replay */

/** @param {string} sel */
const $ = sel => /** @type {HTMLElement} */ (document.querySelector(sel));
const root = document.documentElement;

export const isPlayer = () => root.hasAttribute('data-player');

/** Enter or leave player mode. Call from a click or key handler, so the full-screen request counts as a gesture. @param {boolean} on */
export function setPlayer(on) {
  root.toggleAttribute('data-player', on);
  const b = $('#fullbtn');
  if (b) { b.setAttribute('aria-pressed', String(on)); b.setAttribute('aria-label', on ? 'Leave full screen' : 'Full screen'); b.title = on ? 'Leave full screen (\\)' : 'Full screen (\\)'; }
  if (on) {
    if (!document.fullscreenElement && root.requestFullscreen) root.requestFullscreen().catch(() => { /* refused: player mode alone */ });
    scrollTo(0, 0);
  } else if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  if (location.hash === '#play' && !on) history.replaceState(null, '', location.pathname + location.search);
}

export function bindPlayer() {
  $('#fullbtn')?.addEventListener('click', () => setPlayer(!isPlayer()));
  addEventListener('keydown', e => {
    if (!PLAYER_KEYS.includes(e.key) || e.metaKey || e.ctrlKey || e.altKey) return;
    const t = e.target;
    if (t instanceof Element && (t.matches('input,select,textarea,[contenteditable]') || t.closest('dialog'))) return;
    e.preventDefault(); setPlayer(!isPlayer());
  });
  if (location.hash === '#play') setPlayer(true);   // no gesture here: player mode, without browser full screen
  addEventListener('hashchange', () => { if (location.hash === '#play' && !isPlayer()) setPlayer(true); });

  const keys = $('#keysbtn'), legend = $('#legend');
  keys?.addEventListener('click', () => { const open = !legend.classList.contains('open'); legend.classList.toggle('open', open); keys.setAttribute('aria-expanded', String(open)); });
}

/** @param {() => Replay | undefined} get */
export function bindReplay(get) {
  const box = $('#replay'), btn = /** @type {HTMLButtonElement} */ ($('#replaybtn')), scrub = /** @type {HTMLInputElement} */ ($('#scrub'));
  if (!box || !btn || !scrub) return;
  let dragging = false;
  const share = /** @type {HTMLButtonElement | null} */ ($('#sharebtn')), note = $('#sharenote');
  /** @param {string} text */ const say = text => { if (note) { note.textContent = text; note.hidden = !text; } };
  share?.addEventListener('click', async () => {
    const r = get(), url = r?.link?.(r.state().active ? r.state().index : undefined);
    share.blur();
    if (!url) return;
    try { await navigator.clipboard.writeText(url); say('Link copied: it replays this shot.'); }
    catch { say(url); }   // the clipboard was refused: show the link to copy by hand
  });
  /** @type {unknown} */ let seen = null;
  btn.addEventListener('click', () => {
    const r = get(); if (!r) return;
    if (r.state().active) r.stop(); else r.play();
    btn.blur();   // Space and the arrow keys go back to the table
  });
  scrub.addEventListener('pointerdown', () => { dragging = true; });
  addEventListener('pointerup', () => { dragging = false; });
  scrub.addEventListener('input', () => { const r = get(); if (r && r.state().active) r.seek(Number(scrub.value)/1000); });
  for (const b of box.querySelectorAll('[data-rate]')) b.addEventListener('click', () => {
    get()?.setRate(Number(/** @type {HTMLElement} */ (b).dataset.rate));
    /** @type {HTMLElement} */ (b).blur();
  });
  const tick = () => {
    const r = get();
    if (r) {
      if (box.hidden) box.hidden = false;   // every write below only on a change: a still panel costs nothing per frame
      const s = r.state(), n = r.count();
      /** @param {HTMLButtonElement | HTMLInputElement} e @param {boolean} v */ const dis = (e, v) => { if (e.disabled !== v) e.disabled = v; };
      /** @param {Element} e @param {string} k @param {string} v */ const at = (e, k, v) => { if (e.getAttribute(k) !== v) e.setAttribute(k, v); };
      dis(btn, n === 0 && !s.active);
      if (share) dis(share, !r.link || n === 0);
      const o = r.opened?.();   // a shared shot opened from a link: say so, and warn when this browser plays it differently
      if (o && o !== seen) { seen = o; say('error' in o ? `That shot link could not be read: ${o.error}` : o.same ? 'Playing a shared shot.' : o.older ? 'Playing a shared shot, recorded with an earlier physics version, so balls may stop elsewhere.' : `Playing a shared shot. This browser's physics differs slightly (up to ${(o.worst*1000).toFixed(1)} mm).`); }
      const label = s.active ? 'Stop replay' : 'Replay'; if (btn.textContent !== label) btn.textContent = label;
      at(btn, 'aria-pressed', String(s.active));
      dis(scrub, !s.active);
      const pos = String(s.active && s.duration > 0 ? Math.round(1000*Math.min(1, s.t/s.duration)) : 0);
      if (!dragging && scrub.value !== pos) scrub.value = pos;
      // the replay keeps its rate between replays; the [ and ] keys change it too
      for (const b of box.querySelectorAll('[data-rate]')) at(b, 'aria-pressed', String(Math.abs(Number(/** @type {HTMLElement} */ (b).dataset.rate) - s.rate) < 1e-6));
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
