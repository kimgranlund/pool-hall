// Sending a photo: choose one, wait while Claude reads it, and go on to the check, or hear what to do instead. The dialog
// covers the game, whose match waits untouched behind it (main.js runs no frame of it while this is open). The reading
// itself is src/app/photoreading.js.

/** @typedef {import('../app/photoreading.js').PhotoReading} PhotoReading */

/** @param {PhotoReading} reading @param {{ claude: Promise<unknown>, opening: () => void, elsewhere: () => boolean }} ports elsewhere: whether the phone's photo page takes the photo instead; claude: whether this page can ask; opening: before the dialog covers the match */
export function bindPhotoSend(reading, { claude, opening, elsewhere }) {
  const $ = (/** @type {string} */ s) => /** @type {HTMLElement} */ (document.querySelector(s));
  const dlg = /** @type {HTMLDialogElement} */ ($('#photosend')), file = /** @type {HTMLInputElement} */ ($('#photofile')), btn = $('#photobtn'), time = $('#phototime');
  /** @type {ReturnType<typeof setInterval> | undefined} */ let clock;

  const draw = () => {
    if (!dlg.open) return;
    const m = reading.model(), busy = m.state === 'busy', size = m.state === 'size', more = m.state === 'more';
    $('#photosay').textContent = m.text; dlg.toggleAttribute('data-busy', busy);
    $('#photopick').hidden = busy || more; $('#photopick').textContent = m.chosen ? 'Choose another photo' : 'Choose a photo'; $('#photopick').dataset.variant = size ? 'secondary' : 'primary';
    const asks = more && $('#photoall').hidden; $('#photoall').hidden = $('#photosome').hidden = !more; if (asks) $('#photoall').focus();
    $('#photoretry').hidden = !m.retry; const sizes = $('#photosize'); if (size && sizes.hidden) { sizes.hidden = false; /** @type {HTMLElement} */ (sizes.firstElementChild).focus(); } sizes.hidden = !size; $('#photostop').textContent = busy ? 'Cancel' : 'Close';
    if (busy === time.hidden) {
      time.hidden = !busy; clearInterval(clock);
      const tick = () => { const s = Math.round((performance.now() - m.since)/1000); time.textContent = `${s} second${s === 1 ? '' : 's'}`; };
      if (busy) { tick(); clock = setInterval(tick, 1000); $('#photostop').focus(); }
    }
  };

  btn.addEventListener('click', () => { if (elsewhere()) return; opening(); dlg.showModal(); reading.begin(); });
  $('#photopick').addEventListener('click', () => file.click());
  file.addEventListener('change', () => { const f = file.files?.[0]; file.value = ''; if (f && dlg.open) void reading.choose(f); });   // emptied, so that the same file can be chosen again
  $('#photoretry').addEventListener('click', reading.retry);
  $('#photosize').addEventListener('click', e => { const b = /** @type {HTMLElement} */ (e.target).closest('button'); if (b) reading.size(/** @type {import('../contracts').TableSize} */ (b.value)); });
  for (const [id, more] of /** @type {const} */ ([['#photoall', false], ['#photosome', true]])) $(id).addEventListener('click', () => reading.answer(more));
  $('#photostop').addEventListener('click', () => { if (reading.cancel()) $('#photopick').focus(); else dlg.close(); });
  dlg.addEventListener('close', () => { reading.end(); dlg.removeAttribute('data-busy'); time.hidden = true; clearInterval(clock); });
  void claude.then(c => { btn.hidden = !c; });

  return { isOpen: () => dlg.open, draw };
}
