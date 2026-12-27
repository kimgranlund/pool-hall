// The table of the day's buttons: play or go on with it from Settings, and share the day's result from there or from the
// end card. The view writes the words (src/view/daily.js); the controller keeps the result and makes the text.

/** @typedef {import('../app/controller.js').Controller} Controller */
/** @typedef {import('./index.js').InputView} InputView */

/** @param {string} sel */
const $ = sel => /** @type {HTMLElement} */ (document.querySelector(sel));

/**
 * Hand over a text: a touch screen's own share sheet, else the clipboard, else a selected field to copy by hand (a frame can refuse both).
 * @param {string} text @param {HTMLElement} button @param {HTMLElement} note @param {HTMLTextAreaElement} box
 */
async function share(text, button, note, box) {
  // the card or the dialog can close while the browser asks: its late answer is dropped
  const say = (/** @type {string} */ t) => { const here = button.getClientRects().length > 0; note.textContent = here ? t : ''; note.hidden = !here; return here; };
  note.hidden = box.hidden = true;
  if (matchMedia('(hover: none) and (pointer: coarse)').matches && typeof navigator.share === 'function') {
    try { await navigator.share({ text }); return; } catch (e) { if (e instanceof Error && e.name === 'AbortError') return; }   // closed by the player: nothing to say
  }
  try { await navigator.clipboard.writeText(text); say('Result copied. Paste it into a message.'); } catch {
    if (!say('Could not copy the result. Copy the selected text.')) return;
    box.value = text; box.hidden = false; box.focus(); box.select();
  }
}

/** @param {Controller} c @param {InputView} view */
export function bindDaily(c, view) {
  const settings = /** @type {HTMLDialogElement} */ ($('#settings')), note = $('#dailynote');
  const box = /** @type {HTMLTextAreaElement} */ ($('#dailytext')), endBox = /** @type {HTMLTextAreaElement} */ ($('#endsharetext'));
  $('#dailybtn').addEventListener('click', () => {
    const m = c.model(), d = m.daily; if (!d) return;
    box.hidden = true;
    if (m.mode === 'run') { note.textContent = 'Wait for the balls to stop.'; note.hidden = false; return; }
    if (d.table?.day !== d.today || m.match.winner != null) { c.newGame('drill', undefined, { drill: 'daily' }); view.clearTrace(); }
    settings.close();
    $('#table').focus({ preventScroll: true });
  });
  $('#dailyshare').addEventListener('click', () => { const t = c.shareDaily(); if (t) void share(t, $('#dailyshare'), note, box); });
  // the day on the table, which past midnight is no longer today
  $('#endshare').addEventListener('click', () => { const t = c.shareDaily(c.model().daily?.table?.day); if (t) void share(t, $('#endshare'), $('#endsharenote'), endBox); });
  settings.addEventListener('close', () => { note.hidden = box.hidden = true; });
}
