// The phone's photo page: what each press, drag and key on it does (its parts are drawn by src/view/photopage.js). It covers
// the game, whose match waits untouched behind it (main.js runs no frame of it while this is open).

import { bindBalls } from './photoballs.js';

/** @typedef {import('../app/photoflow.js').PhotoFlow} PhotoFlow */

/** Upright phones get this page, others the photo dialogs. */
const PHONE = '(orientation:portrait) and (max-width:900px)';

/**
 * @param {PhotoFlow} flow @param {import('../view/photopage.js').PhotoPageView} view
 * @param {{ reading: import('../app/photoreading.js').PhotoReading, plays: import('../app/plays.js').Plays, chat: import('../app/playchat.js').PlayChat, can: Promise<unknown>, step: () => string,
 *   bed: import('../view/stilltable.js').Bed, opening: () => void }} ports can: whether this page can ask Claude; step: the reading step under way; bed: the table shown until a photo's own size is known; opening: before the page covers the match
 */
export function bindPhotoPage(flow, view, { reading, plays, chat, can, step, bed: start, opening }) {
  const $ = (/** @type {string} */ s) => /** @type {HTMLElement} */ (document.querySelector(s));
  const dlg = /** @type {HTMLDialogElement} */ ($('#photopage')), stage = $('#pagestage'), box = /** @type {HTMLInputElement} */ ($('#pagebox'));
  const files = { take: /** @type {HTMLInputElement} */ ($('#pagetake')), choose: /** @type {HTMLInputElement} */ ($('#pagechoose')) };
  let asks = false, bed = start;
  /** Whether the page is only put aside while a shot is tried. */ let kept = false;
  /** @type {import('../view/photoshot.js').Shot | null} */ let picture = null;
  /** The balls being checked, whose table can change size. @type {import('../app/photolayout.js').LayoutCheck | null} */ let held = null;
  const draw = () => { if (held && held.bed !== bed) view.use(bed = held.bed, picture); if (dlg.open) view.render({ flow: flow.model(), chat: chat.model(), can: asks, step: step() }); };
  void can.then(c => { asks = !!c; draw(); });
  const end = () => { kept = false; picture = held = null; flow.end(); view.forget(); };
  const { letGo } = bindBalls(stage, view, flow.balls, draw);
  stage.addEventListener('pointerup', flow.settle);   // a press on bare cloth lets the ball go
  const show = (/** @type {import('../view/photoshot.js').Shot | null} */ photo) => {
    for (const d of /** @type {NodeListOf<HTMLDialogElement>} */ (document.querySelectorAll('dialog[open]'))) if (d !== dlg) d.close();
    letGo(); view.use(bed, photo); if (!dlg.open) dlg.showModal(); draw();
  };

  /** What a button does, by the word before the colon in its `data-do`. @type {Record<string, (v: string) => void>} */
  const acts = {
    photo: v => files[/** @type {'take' | 'choose'} */ (v)].click(), cancel: () => { reading.cancel(); }, retry: reading.retry, size: v => reading.size(/** @type {import('../contracts').TableSize} */ (v)), answer: v => reading.answer(v === 'yes'),
    name: v => flow.name(Number(v)), fix: v => flow.fix(/** @type {any} */ (v)), change: v => flow.change(/** @type {any} */ (v)), act: v => flow.act(/** @type {any} */ (v)),
    show: v => { flow.show(v); }, ask: () => { chat.stop(); flow.ask(); }, open: v => flow.toggle(/** @type {any} */ (v)),
    film: v => { if (v === 'hold') plays.hold(); else if (v === 'slow') plays.slow(); else plays.unwatch(); draw(); }, cut: v => { const c = plays.model()?.watch?.film?.cuts[Number(v)]; if (c) { plays.seek(c.at); draw(); } },
    say: v => { void chat.say(v); }, leave: () => dlg.close(),
  };
  dlg.addEventListener('click', e => {
    const b = /** @type {HTMLElement} */ (e.target).closest('button'); if (!b) return;
    if (b.dataset.show) { flow.show(b.dataset.show); return; }
    if (b.id === 'pagephoto') { view.enlarge(e.detail ? [e.clientX, e.clientY] : null); draw(); return; }
    const [act, v = ''] = (b.dataset.do ?? '').split(/:(.*)/s); acts[act]?.(v);
  });
  for (const f of Object.values(files)) f.addEventListener('change', () => { const one = f.files?.[0]; f.value = ''; if (!one || !dlg.open) return; held = null; bed = start; view.use(bed, null); void reading.choose(one); });   // emptied, so that the same file can be chosen again
  // the film stands still under the finger and goes on, if it was playing, once let go
  let ran = false; const bar = (/** @type {Event} */ e) => /** @type {HTMLElement} */ (e.target).id === 'pagefilm';
  dlg.addEventListener('pointerdown', e => { const film = plays.model()?.watch?.film; ran = bar(e) && !!film && !film.paused; });
  dlg.addEventListener('input', e => { if (!bar(e)) return; if (ran) plays.hold(true); plays.seek(Number(/** @type {HTMLInputElement} */ (e.target).value)); draw(); });
  dlg.addEventListener('change', e => { if (bar(e) && ran) { ran = false; plays.hold(false); draw(); } });
  $('#pageform').addEventListener('submit', e => {
    e.preventDefault(); if (chat.model().phase !== 'idle') { chat.stop(); return; }
    if (box.value.trim()) { const q = box.value; box.value = ''; void chat.say(q); }
  });
  // Escape closes what is open over the table first, then the page
  dlg.addEventListener('cancel', e => { const { sheet } = flow.model(); if (sheet) { e.preventDefault(); flow.toggle(sheet); } });
  dlg.addEventListener('close', () => { chat.stop(); letGo(); if (!kept) end(); });
  $('#photobtn').addEventListener('click', () => { if (!matchMedia(PHONE).matches) return; opening(); end(); bed = start; flow.begin(); show(null); });
  new ResizeObserver(draw).observe(stage);

  return {
    /** Whether a photo is handled on this page, and not in the dialogs. */
    wanted: () => dlg.open || matchMedia(PHONE).matches,
    isOpen: () => dlg.open, draw,
    /** The balls to check, and the photo they were read from. @param {import('../app/photolayout.js').LayoutCheck} check @param {import('../view/photoshot.js').Shot} [photo] */
    open(check, photo) { picture = photo ?? null; held = check; bed = check.bed; show(picture); flow.open(check); },
    /** Out of the way of the game's table, to come back to. */
    aside() { kept = true; dlg.close(); },
    /** Back from a try. @param {Parameters<PhotoFlow['back']>} to */
    back(...to) { kept = false; show(picture); flow.back(...to); },
    waits: () => kept,
    /** The player went back to the match instead. */
    drop() { if (kept) end(); },
    /** A frame of the plan being watched; what is heard, or null when nothing moved. @param {number} dt */
    frame(dt) { if (!dlg.open) return null; const was = plays.model()?.watch, heard = plays.frame(dt), now = was ? plays.model() : null;
      if (was?.film && now?.watch?.film?.paused !== was.film.paused) draw();   // it came to its end
      view.frame(dt, now?.watch?.film?.t !== was?.film?.t ? now : null); return heard; },
  };
}
