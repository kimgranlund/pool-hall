// The plays screen's input: the answers, compare, stop, and which strategy is shown. It opens over the photo layout
// check, so closing it (Back, or Escape) returns to the balls, and stops a comparison still running.

/** @typedef {import('../app/plays.js').Plays} Plays */

/** @param {import('../view/plays.js').PlaysView} view @param {Plays} plays @param {import('../view/stilltable.js').Bed} bed the table the layout lies on
 * @param {{ play: () => void, shoot: () => void, others: () => void, leave: () => void }} on play: put the plan shown on the photo's table; then the bar there: shoot (or set the shot up again), the other plays, back to the match */
export function bindPlays(view, plays, bed, on) {
  const dlg = /** @type {HTMLDialogElement} */ (document.querySelector('#plays')), body = /** @type {HTMLElement} */ (dlg.querySelector('.playsbody'));
  const draw = () => { const m = plays.model(); if (m && dlg.open) view.render(m); };
  /** What each question's choice says. @type {Record<string, (v: any) => Parameters<Plays['answer']>[0]>} */
  const said = {
    playsgame: game => ({ game }), playsgroup: group => ({ group }), playsskill: skill => ({ skill }), playshand: v => ({ inHand: v === 'yes' }),
    playsmine: v => ({ fouls: [Number(v), plays.model()?.answers.fouls[1] ?? 0] }), playstheirs: v => ({ fouls: [plays.model()?.answers.fouls[0] ?? 0, Number(v)] }),
  };
  dlg.addEventListener('change', e => { const r = /** @type {HTMLInputElement} */ (e.target); if (said[r.name]) { plays.answer(said[r.name](r.value)); draw(); } });
  document.querySelector('#playsgo')?.addEventListener('click', () => {
    const phase = plays.model()?.phase;
    if (phase === 'ready') { on.play(); return; }
    if (phase === 'asking') void plays.compare().then(() => { body.scrollTop = 0; draw(); }); else plays.ask();
    body.scrollTop = 0; draw();
  });
  document.querySelector('#playsstrategies')?.addEventListener('click', e => {
    const k = /** @type {HTMLElement} */ (e.target).closest('button')?.dataset.strategy;
    if (k) { plays.show(/** @type {import('../contracts').StrategyKey} */ (k)); draw(); }
  });
  document.querySelector('#playsback')?.addEventListener('click', () => { if (plays.model()?.phase !== 'ready') { dlg.close(); return; } plays.ask(); body.scrollTop = 0; draw(); });
  for (const [id, act] of Object.entries({ photoshoot: on.shoot, photoplays: on.others, photoleave: on.leave })) document.getElementById(id)?.addEventListener('click', act);
  dlg.addEventListener('close', () => plays.ask());
  new ResizeObserver(draw).observe(/** @type {HTMLElement} */ (document.querySelector('#playsstage')));
  return { draw, /** Down to the table: this screen and the layout check under it. */ close() { for (const d of [dlg, dlg.ownerDocument.querySelector('#layoutcheck')]) /** @type {HTMLDialogElement} */ (d).close(); }, open() { view.use(bed); if (!dlg.open) dlg.showModal(); body.scrollTop = 0; draw(); } };
}
