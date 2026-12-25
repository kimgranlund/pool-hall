// Player 1's record: the button on Settings' Play tab, the opponent picker and Back. The view draws the page.

/** @param {Pick<import('../view/index.js').View, 'renderRecord'>} view @param {() => import('../view/record.js').RecordNow | undefined} read */
export function bindRecord(view, read) {
  const page = /** @type {HTMLDialogElement | null} */ (document.querySelector('#recordpage'));
  const against = /** @type {HTMLSelectElement | null} */ (document.querySelector('#recordagainst'));
  if (!page || !against) return;
  const draw = () => { const r = read(); if (r) view.renderRecord(r, against.value); };
  document.getElementById('recordbtn')?.addEventListener('click', () => { draw(); page.showModal(); page.querySelector('.setbody')?.scrollTo(0, 0); });
  against.addEventListener('change', draw);
  page.addEventListener('click', e => { if (e.target === page || (e.target instanceof Element && e.target.closest('#recordback'))) page.close(); });
}
