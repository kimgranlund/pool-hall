// The game screen's own chrome: full-screen player mode, the Keys legend and the replay controls.
//
// Player mode: the Full screen button or the backslash key sets data-player on the root (the game
// fills the window, the write-up is hidden) and, in the same gesture, asks the browser for full
// screen. Browsers that refuse (an iPhone, a frame that does not allow it) still get player mode.
// Esc leaves browser full screen; the button or backslash leaves player mode. #play opens in it.
//
// Replay: drives window.__pool.replay (main.js) when the page has it: Replay plays the last shot or
// stops, the scrub bar follows state() each frame and seeks, the rate buttons set 1, ½ or ¼ speed.

import { BINDINGS, capAt, replayKey } from './bindings.js';
/** The keys that toggle player mode, from the bindings table. */
const PLAYER_KEYS = BINDINGS.flatMap(b => b.ctx === 'player' ? b.keys : []);

/** @typedef {import('../app/replay.js').ReplayState} ReplayState */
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
  $('#obfull')?.setAttribute('aria-pressed', String(on));
  /** @type {HTMLInputElement} */ ($('#playerset')).checked = on;
  if (b) { b.setAttribute('aria-pressed', String(on)); b.setAttribute('aria-label', `${on ? 'Leave' : 'Enter'} player mode (${PLAYER_KEYS.join(' ')})`); }
  if (on) {
    if (!document.fullscreenElement && root.requestFullscreen) root.requestFullscreen().catch(() => { /* refused: player mode alone */ });
    scrollTo(0, 0);
  } else if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  if (location.hash === '#play' && !on) history.replaceState(null, '', location.pathname + location.search);
}

/** @param {import('../view/index.js').View} view */
export function bindPlayer(view) {
  const toggle = () => {
    const on = !isPlayer();
    setPlayer(on);
    if (on) {
      // The browser may refuse full screen or exit it without leaving player mode.
      view.status('Player mode in this window.');
      $('.game').dataset.say = '';
    } else view.status('Standard layout.');
  };
  $('#fullbtn')?.addEventListener('click', toggle);
  $('#obfull')?.addEventListener('click', toggle);   // the welcome card's button: the toolbar is inert behind it
  $('#playerset').addEventListener('change', toggle);   // Settings, opened from the phone's Menu
  document.addEventListener('fullscreenchange', () => {
    if (isPlayer()) view.status(document.fullscreenElement ? 'Player mode in full screen.' : 'Player mode in this window.');
  });
  addEventListener('keydown', e => {
    if (!PLAYER_KEYS.includes(e.key) || $('#gamebar')?.inert || e.metaKey || e.ctrlKey || e.altKey) return;
    const t = e.target;
    if (t instanceof Element && (t.matches('input,select,textarea,[contenteditable]') || t.closest('dialog'))) return;
    e.preventDefault();
    if (!e.repeat) toggle();
  });
  if (location.hash === '#play') setPlayer(true);   // no gesture here: player mode, without browser full screen
  addEventListener('hashchange', () => { if (location.hash === '#play' && !isPlayer()) setPlayer(true); });

  const keys = $('#keysbtn'), legend = $('#legend');
  keys?.addEventListener('click', () => { const open = !legend.classList.contains('open'); legend.classList.toggle('open', open); keys.setAttribute('aria-expanded', String(open)); });
  bindMore(); bindShotToggle(); bindSpeed();
}

// More is a disclosure in a navigation bar. Keep native Tab order and the
// invoker's Enter/Space toggle. Only the open panel gets row navigation.
function bindMore() {
  const bar = $('#gamebar'), trigger = $('#morebtn'), menu = $('#moremenu');
  const open = () => menu.matches(':popover-open');
  // Full bleed moves buttons and replay makes some actions unavailable.
  const rows = () => [...menu.querySelectorAll('button')].filter(b =>
    b.matches(':enabled') && !b.closest('[inert]') && b.getClientRects().length);

  bar.addEventListener('keydown', e => {
    if (e.altKey || e.metaKey || e.ctrlKey || e.shiftKey || e.defaultPrevented) return;
    const fromTrigger = e.target === trigger;
    if (fromTrigger) {
      if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
    } else {
      if (!(e.target instanceof HTMLButtonElement && menu.contains(e.target) && open())) return;
      if (!['ArrowUp','ArrowDown','Home','End'].includes(e.key)) return;
    }

    e.preventDefault();
    e.stopPropagation(); // An arrow on More must not change shot power.
    if (!open()) trigger.click();
    const items = rows();
    if (!items.length) return;
    const i = items.findIndex(b => b === e.target);
    if (e.key === 'Home') items[0].focus();
    else if (e.key === 'End') items.at(-1)?.focus();
    else if (e.key === 'ArrowUp') items.at(fromTrigger ? -1 : i - 1)?.focus();
    else items[(i + 1) % items.length].focus();
  });

  // Pointer clicks deliberately blur the button. Keep repeatable actions
  // open until focus actually moves elsewhere or the browser dismisses More.
  bar.addEventListener('focusout', e => {
    if (!(e.target instanceof HTMLElement) || !(e.target === trigger || menu.contains(e.target))) return;
    const next = e.relatedTarget;
    if (next instanceof Node) {
      if (open() && next !== trigger && !menu.contains(next)) menu.hidePopover();
    } else if (!e.target.getClientRects().length && !open()) {
      // A breakpoint can hide a focused inline action or the trigger itself.
      if (e.target === trigger) rows()[0]?.focus({ preventScroll:true });
      else if (!menu.getClientRects().length) trigger.focus({ preventScroll:true });
    }
  });

  // Wide layouts reuse the very same buttons outside the top layer.
  new ResizeObserver(([entry]) => {
    if (entry.contentRect.width || !open()) return;
    const focused = document.activeElement;
    menu.hidePopover();
    if (focused instanceof HTMLElement && menu.contains(focused)) focused.focus({ preventScroll:true });
    else if (focused === trigger) rows()[0]?.focus({ preventScroll:true });
  }).observe(trigger);
}

/** A touch screen: no modifier keys, so the spin and power controls show unless the player hides them. */
const touchQuery = typeof matchMedia === 'function' ? matchMedia('(hover: none) and (pointer: coarse)') : null;

/**
 * The spin button: shows or hides spin, cue angle and power (the right column, or the row above the toolbar on an
 * upright phone). It writes data-shot="open" or "closed" on the game; with neither the CSS default holds (hidden, shown
 * on a touch screen). Holding the stroke key, or power loaded by key, shows the power bar without it.
 */
function bindShotToggle() {
  const btn = $('#spinbtn'), game = $('.game'); if (!btn || !game) return;
  const open = () => game.dataset.shot ? game.dataset.shot === 'open' : !!touchQuery?.matches;
  // Full bleed opens only the face beside the cue ball. Keep its disclosure
  // separate from the standard panel preference when rotating the phone.
  const menu = $('#moremenu'), nudge = $('#gamebar .nudge'), bar = $('#gamebar');
  // Full bleed's toolbar is the match alone: these four, in one group. Each leaves a mark to go back to on rotation.
  const group = document.createElement('div'); group.id = 'matchbar'; group.className = 'grp ui-toolbar__group';
  const match = ['#undo', '#redo', '#replaybtn', '#askbtn'].map(id => { const tool = $(id), home = document.createComment(''); tool.before(home); return { tool, home }; });
  const sync = () => {
    const bleed = game.hasAttribute('data-bleed');
    if (bleed && game.dataset.controls !== 'shown' && menu.matches(':popover-open')) menu.hidePopover();
    // Reuse the controls across rotation: the Menu button takes the place of More, so fine aim comes out of it.
    if (bleed && !group.isConnected) {
      menu.before(nudge);
      group.append(...match.map(m => m.tool)); bar.prepend(group);
    } else if (!bleed && group.isConnected) {
      for (const { tool, home } of match) home.after(tool);
      group.remove(); menu.prepend(nudge);
    }
    btn.setAttribute('aria-label', bleed ? 'Spin and cue angle' : `${open() ? 'Hide' : 'Show'} spin, cue angle and power`);
    btn.removeAttribute(bleed ? 'aria-pressed' : 'aria-expanded');
    if (bleed) btn.setAttribute('aria-expanded', String(game.dataset.face === 'open'));
    else btn.setAttribute('aria-pressed', String(open()));
  };
  new MutationObserver(sync).observe(game, { attributes:true, attributeFilter:['data-bleed','data-face','data-controls','data-shot'] });
  btn.addEventListener('click', () => { game.dataset.shot = open() ? 'closed' : 'open'; sync(); });
  touchQuery?.addEventListener('change', sync);
  sync();
}

/** The speed button: steps the playback speed in Settings (real time, ½, ¼, 1/10) and names it. */
function bindSpeed() {
  const btn = $('#speedbtn'), sel = /** @type {HTMLSelectElement | null} */ ($('#speed')); if (!btn || !sel) return;
  const badge = btn.querySelector('.badge');
  const sync = () => {
    const fraction = ({ '0.5': '½', '0.25': '¼', '0.1': '⅒' })[sel.value];
    btn.setAttribute('aria-label', `Live speed ${fraction ?? '1'}×`);
    if (badge) badge.textContent = fraction ?? '';
  };
  btn.addEventListener('click', () => {
    sel.selectedIndex = (sel.selectedIndex + 1) % sel.options.length;
    sel.dispatchEvent(new Event('change'));
  });
  sel.addEventListener('change', sync);
  sync();
}

/**
 * The game log button in Settings: copies the recent shots from this visit (src/app/gamelog.js), or shows it to copy by hand.
 * @param {() => { text(): string, shots(): readonly unknown[] } | undefined} get
 */
export function bindLog(get) {
  const btn = $('#logbtn'), retry = $('#retrylog'), note = $('#lognote');
  const box = /** @type {HTMLTextAreaElement} */ ($('#logtext'));
  const dialog = /** @type {HTMLDialogElement} */ ($('#settings'));
  if (!btn || !box || !note || !retry || !dialog) return;
  let owner = 0;
  /** @type {{text: string, count: number} | null} */ let prepared = null;
  function clear() {
    owner++;
    prepared = null;
    box.hidden = retry.hidden = note.hidden = true;
    note.textContent = box.value = '';
  }
  async function deliver() {
    if (!prepared) return;
    const { text, count } = prepared, request = ++owner;
    const current = () => owner === request && dialog.open;
    const shots = count + (count === 1 ? ' shot' : ' shots');
    note.hidden = false;
    note.textContent = 'Copying…';
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      if (!current()) return;
      note.textContent = 'Could not copy the log. Copy the selected text or select Retry.';
      box.value = text;
      box.hidden = retry.hidden = false;
      box.focus();
      box.select();
      return;
    }
    if (!current()) return;
    if (document.activeElement === retry || document.activeElement === box) btn.focus();
    clear();
    note.hidden = false;
    note.textContent = 'Copied ' + shots + '.';
  }
  btn.addEventListener('click', () => {
    clear();
    const log = get();
    if (!log || !log.shots().length) {
      note.hidden = false;
      note.textContent = 'No shots yet.';
      return;
    }
    // The timestamp and shot count belong to the original copy, even if
    // another shot settles between a refusal and Retry.
    prepared = { text: log.text(), count: log.shots().length };
    void deliver();
  });
  retry.addEventListener('click', () => void deliver());
  dialog.addEventListener('close', clear);
}

/** @param {() => Replay | undefined} get @param {() => boolean} canStart */
export function bindReplay(get, canStart) {
  const box = $('#replay'), btn = /** @type {HTMLButtonElement} */ ($('#replaybtn')), scrub = /** @type {HTMLInputElement} */ ($('#scrub'));
  if (!box || !btn || !scrub) return;
  const pause = $('#replaypause'), clock = $('#replaytime'), rateBadge = $('#replayrate');
  const steps = /** @type {NodeListOf<HTMLButtonElement>} */ (box.querySelectorAll('button[data-skip]'));
  for (const step of steps) {
    step.addEventListener('click', () => {
      const r = get();
      if (!r) return;
      const action = replayKey(step.getAttribute('data-skip') || '', r.state(), r.count());
      if (action?.do === 'seek') r.seek(action.fraction);
    });
  }
  // Inert also blocks pointerdown, which fine aim handles before click.
  const liveControls = document.querySelectorAll('#shot,.powrow,.nudge,#endcard,#choicecard');
  const liveButtons = /** @type {NodeListOf<HTMLButtonElement>} */ (document.querySelectorAll('.nudge button,#spinbtn'));
  let playing = false;
  // Changing a match in Settings must happen on the live table.
  $('#settingsbtn')?.addEventListener('click', () => { const r = get(); if (r?.state().active) r.stop(); }, true);
  pause.addEventListener('click', () => {
    const r = get(), s = r?.state();
    if (r && s?.active) s.paused ? r.resume() : r.pause();
  });
  const share = /** @type {HTMLButtonElement | null} */ ($('#sharebtn')), note = $('#sharenote');
  const dismiss = $('#dismissshare');
  // Notices for a shared recording end with that playback. Feedback
  // about a copy belongs to the delivery and can outlive the recording.
  /** @type {number | null} */ let notice = null;
  /** @param {string} text */
  const say = text => {
    note.textContent = text;
    note.hidden = !text;
    dismiss.hidden = !text;
    notice = null;
  };
  const fallback = $('#sharefallback'), link = /** @type {HTMLInputElement} */ ($('#sharelink')), retry = $('#retryshare');
  /** @type {{ url:string, revision:number } | null} */ let copy = null;
  const clearCopy = () => {
    copy = null;
    fallback.hidden = true;
    link.value = '';
    say('');
  };
  // Retry keeps the prepared link. Each delivery owns its feedback only until
  // another attempt starts or playback moves to a different recording.
  /** @param {string} url @param {number} revision */
  async function deliver(url, revision) {
    const attempt = copy = { url, revision };
    const current = () => copy === attempt && get()?.state().revision === revision;
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      if (!current()) return;
      say('Could not copy the link. Copy the selected link or select Retry.');
      fallback.hidden = false;
      link.value = url;
      box.toggleAttribute('data-active', true);
      link.focus();
      link.select();
      return;
    }
    if (!current()) return;
    fallback.hidden = true;
    link.value = '';
    say('Replay link copied.');
  }
  dismiss.addEventListener('click', () => {
    clearCopy();
    (btn.disabled ? $('#table') : btn).focus({ preventScroll:true });
  });
  retry.addEventListener('click', () => {
    if (copy && copy.revision === get()?.state().revision) void deliver(copy.url, copy.revision);
  });
  const inReplay = /** @type {HTMLButtonElement} */ ($('#replayshare'));   // full bleed: the link goes with the replay
  inReplay.addEventListener('click', () => share?.click());
  share?.addEventListener('click', () => {
    clearCopy();
    const r = get(), s = r?.state();
    share.blur();
    if (!r || !s) return;
    const url = r.link?.(s.active ? s.index : undefined);
    if (url) void deliver(url, s.revision);
  });
  /** @type {unknown} */ let seen = null;
  btn.addEventListener('click', () => {
    const r = get(); if (!r) return;
    if (r.state().active) r.stop(); else if (canStart()) r.play();
    btn.blur();   // Space and the arrow keys go back to the table
  });
  // Keep the browser's native range handling for touch, mouse and keyboard.
  // Hold the recording still during a drag, then restore its prior play mode.
  let painted = '0';
  /** @type {{id:number, before:ReplayState} | null} */ let seek = null;
  // A native range can still emit input after Escape until the pointer lifts.
  /** @type {number | null} */ let cancelledPointer = null;
  const seekNote = $('#seeknote');
  scrub.addEventListener('pointerdown', e => {
    const r = get(), before = r?.state();
    if (!r || !before?.active || e.button !== 0 || seek) return;
    cancelledPointer = null;
    seek = { id:e.pointerId, before };
    seekNote.textContent = '';
    r.pause();
  });
  /** @param {boolean} cancelled */
  function endSeek(cancelled) {
    if (!seek) return;
    const { id, before } = seek;
    seek = null;
    const r = get();
    if (!r || r.state().revision !== before.revision) return;
    if (cancelled) {
      cancelledPointer = id;
      r.seek(before.duration ? before.t / before.duration : 0);
      seekNote.textContent = 'Seek cancelled.';
    }
    if (!before.paused) r.resume();
  }
  for (const name of /** @type {const} */ (['pointerup', 'pointercancel', 'lostpointercapture'])) {
    document.addEventListener(name, e => {
      if (seek?.id === e.pointerId) endSeek(name !== 'pointerup');
      if (name !== 'lostpointercapture' && e.pointerId === cancelledPointer) cancelledPointer = null;
    }, true);
  }
  window.addEventListener('blur', () => endSeek(true));
  document.addEventListener('visibilitychange', () => { if (document.hidden) endSeek(true); });
  window.addEventListener('keydown', e => {
    if (e.key !== 'Escape' || !seek) return;
    e.preventDefault();
    e.stopPropagation();
    endSeek(true);
  }, true);
  scrub.addEventListener('keydown', e => { if (e.key !== 'Escape') cancelledPointer = null; });
  scrub.addEventListener('input', () => {
    const r = get();
    if (cancelledPointer === null && r?.state().active) r.seek(Number(scrub.value)/1000);
  });
  for (const b of box.querySelectorAll('[data-rate]')) b.addEventListener('click', e => {
    get()?.setRate(Number(/** @type {HTMLElement} */ (b).dataset.rate));
    // Pointer users can resume with Space. Keyboard users keep their place.
    if (e instanceof MouseEvent && e.detail > 0) /** @type {HTMLElement} */ (b).blur();
  });
  // Render with the other controls, using the frame's existing model.
  return (/** @type {boolean} */ ready) => {
    const r = get();
    if (r) {
      if (box.hidden) box.hidden = false;   // every write below only on a change: a still panel costs nothing per frame
      const s = r.state(), n = r.count();
      if (s.active !== playing) {
        playing = s.active;
        if (playing) delete $('.game').dataset.face;
        for (const el of liveControls) el.toggleAttribute('inert', playing);
        for (const b of liveButtons) b.disabled = playing;
      }
      /** @param {HTMLButtonElement | HTMLInputElement} e @param {boolean} v */ const dis = (e, v) => { if (e.disabled !== v) e.disabled = v; };
      /** @param {Element} e @param {string} k @param {string} v */ const at = (e, k, v) => { if (e.getAttribute(k) !== v) e.setAttribute(k, v); };
      if (copy && copy.revision !== s.revision && (s.active || !fallback.hidden || note.hidden)) clearCopy();
      if (notice !== null && (s.revision !== notice || !s.active)) say('');
      if (seek && seek.before.revision !== s.revision) seek = null;
      if (pause.hidden === s.active) pause.hidden = !s.active;
      const label = (seek ? seek.before.paused : s.paused) ? 'Resume' : 'Pause';
      if (pause.textContent !== label) pause.textContent = label;
      dis(btn, !s.active && (!n || !ready));
      if (share) {
        dis(share, !r.link || n === 0 || (s.active && s.index < 0)); dis(inReplay, share.disabled);
        at(share, 'aria-label', s.active ? 'Copy replay link' : 'Copy last shot link');
      }
      const o = r.opened?.();   // a shared shot opened from a link: say so, and warn when this browser plays it differently
      if (o && o !== seen) {
        seen = o;
        clearCopy();
        say('error' in o ? 'This shot link cannot be read. Ask for a fresh link.' : o.same ? 'Playing a shared shot.' : o.older ? 'Playing a shared shot, recorded with an earlier physics version, so balls may stop elsewhere.' : `Playing a shared shot. This browser's physics differs slightly (up to ${(o.worst*1000).toFixed(1)} mm).`);
        if (!('error' in o)) notice = s.revision;
      }
      at(btn, 'aria-label', s.active ? `Stop the replay (${capAt('p')})` : `Replay the last shot (${capAt('p')})`);
      at(btn, 'aria-pressed', String(s.active));
      const show = s.active || !note.hidden;
      if (box.hasAttribute('data-active') !== show) box.toggleAttribute('data-active', show);
      dis(scrub, !s.active);
      for (const step of steps) {
        const back = step.dataset.skip === 'ArrowLeft';
        dis(step, !s.active || s.duration <= 0 || (back ? s.t <= 0 : s.t >= s.duration));
      }
      if (s.active) {
        const elapsed = s.t.toFixed(2), total = s.duration.toFixed(2);
        const text = `${elapsed} / ${total} s`;
        if (clock.textContent !== text) clock.textContent = text;
        at(scrub, 'aria-valuetext', `${elapsed} of ${total} seconds`);
      }
      const pos = String(s.active && s.duration > 0 ? Math.round(1000*Math.min(1, s.t/s.duration)) : 0);
      if (!seek && scrub.value !== pos) scrub.value = pos;
      // During a seek the thumb follows the pointer before the recording catches up.
      if (painted !== scrub.value) {
        painted = scrub.value;
        scrub.style.setProperty('--sp-level', Number(painted)/10 + '%');
      }
      // the replay keeps its rate between replays; the [ and ] keys change it too
      let badge = '';
      for (const b of box.querySelectorAll('[data-rate]')) {
        const chosen = Number(b.getAttribute('data-rate')) === s.rate;
        at(b, 'aria-pressed', String(chosen));
        if (chosen && !s.active && n) badge = b.textContent || '';
      }
      if (rateBadge.textContent !== badge) rateBadge.textContent = badge;
    }
  };
}
