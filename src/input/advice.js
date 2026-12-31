// Ask a pro: the toolbar button and the key that ask for the pro's shot (src/app/ai/advisor.js) or hide the one showing,
// and the row that picks among the plays the pro offers. The view draws the play and says it; the player still aims and strikes.

/** @typedef {import('../app/controller.js').Model} Model */
/** ask: false when there is nothing to ask now. @typedef {{ ask(): boolean, canAsk(m: Model): boolean, show(role: import('../app/ai/choices.js').Role): void }} AdvicePort */

/** @param {import('./index.js').InputView} view @param {import('./index.js').Shared} sh @param {AdvicePort} [port] */
export function bindAdvice(view, sh, port) {
  const btn = /** @type {HTMLButtonElement} */ (document.querySelector('#askbtn'));
  sh.askPro = () => {
    if (sh.replaying() || !port) return;
    if (!port.ask()) view.status('Ask a pro works on your turn in a game, once the balls stop.');
  };
  btn.addEventListener('click', () => sh.askPro());
  const row = /** @type {HTMLElement} */ (document.querySelector('#proplays')), plays = /** @type {NodeListOf<HTMLButtonElement>} */ (row.querySelectorAll('[data-play]'));
  const role = (/** @type {HTMLButtonElement} */ b) => /** @type {import('../app/ai/choices.js').Role} */ (b.dataset.play);
  for (const b of plays) b.addEventListener('click', () => port?.show(role(b)));
  /** @type {Model['advice']} */ let drawn;
  /** Once per frame. @param {Model} m */
  return m => {
    const off = !port || sh.replaying() || !port.canAsk(m), on = String(m.advice?.phase === 'ready');
    if (btn.disabled !== off) btn.disabled = off;
    if (btn.getAttribute('aria-pressed') !== on) btn.setAttribute('aria-pressed', on);
    const s = sh.replaying() || m.mode !== 'aim' ? undefined : m.advice; if (s === drawn) return;
    drawn = s;
    row.hidden = !s?.plays || s.plays.length < 2;   // one play is no choice
    if (!row.hidden) for (const b of plays) { b.hidden = !s?.plays?.some(p => p.role === role(b)); b.setAttribute('aria-pressed', String(s?.advice?.role === role(b))); }
  };
}
