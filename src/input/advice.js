// Ask a pro: the toolbar button and the key that ask for the pro's shot (src/app/ai/advisor.js) or hide the one showing.
// The view draws the shot and says it; the player still aims and strikes.

/** @typedef {import('../app/controller.js').Model} Model */
/** ask: false when there is nothing to ask now. @typedef {{ ask(): boolean, canAsk(m: Model): boolean }} AdvicePort */

/** @param {import('./index.js').InputView} view @param {import('./index.js').Shared} sh @param {AdvicePort} [port] */
export function bindAdvice(view, sh, port) {
  const btn = /** @type {HTMLButtonElement} */ (document.querySelector('#askbtn'));
  sh.askPro = () => {
    if (sh.replaying() || !port) return;
    if (!port.ask()) view.status('Ask a pro works on your turn in a game, once the balls stop.');
  };
  btn.addEventListener('click', () => sh.askPro());
  /** Once per frame. @param {Model} m */
  return m => {
    const off = !port || sh.replaying() || !port.canAsk(m), on = String(m.advice?.phase === 'ready');
    if (btn.disabled !== off) btn.disabled = off;
    if (btn.getAttribute('aria-pressed') !== on) btn.setAttribute('aria-pressed', on);
  };
}
