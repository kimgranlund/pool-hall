// The write-up's page (doc.html) and the diagrams under the game (index.html): draws the angles its checked figures give
// and marks the section tab being read. Runs on load; imports nothing.

/**
 * Diagrams drawn from the checked figures: a [data-ray] group points its line (and moves its label) to the angle
 * the page's span[data-fig] holds, measured from straight out of the rail; [data-fig-text] repeats the number.
 * @param {ParentNode} root
 */
function drawFromFigures(root) {
  const fig = (/** @type {string | undefined} */ k) => {
    const v = parseFloat(root.querySelector(`span[data-fig="${k}"]`)?.textContent ?? '');
    if (!Number.isFinite(v)) throw new Error(`figure ${k} missing from the page`);
    return v;
  };
  for (const t of /** @type {NodeListOf<SVGElement>} */ (root.querySelectorAll('[data-fig-text]'))) t.textContent = fig(t.dataset.figText).toFixed(1);
  for (const g of /** @type {NodeListOf<SVGElement>} */ (root.querySelectorAll('[data-ray]'))) {
    const a = fig(g.dataset.ray)*Math.PI/180, len = Number(g.dataset.len), l = g.querySelector('line'), tx = g.querySelector('text');
    if (!l || !tx) throw new Error(`ray ${g.dataset.ray} has no line or label`);
    const x = Number(l.getAttribute('x1')) + len*Math.sin(a), y = Number(l.getAttribute('y1')) + len*Math.cos(a);
    l.setAttribute('x2', x.toFixed(1)); l.setAttribute('y2', y.toFixed(1)); tx.setAttribute('x', (x + 8).toFixed(1)); tx.setAttribute('y', (y + 6).toFixed(1));
  }
}

/** Mark the tab of the section being read: the last section whose heading has passed under the sticky tabs. @param {HTMLElement} nav */
function spyTabs(nav) {
  const links = /** @type {HTMLAnchorElement[]} */ ([...nav.querySelectorAll('a[href^="#"]')]), heads = links.map(a => document.querySelector(a.hash));
  let cur = -1;
  const update = () => {
    const line = nav.getBoundingClientRect().bottom + 40;   // below the scroll-margin a tab click lands a heading at
    let i = 0; heads.forEach((h, j) => { if (h && h.getBoundingClientRect().top <= line) i = j; });
    if (i === cur) return; cur = i;
    links.forEach((a, j) => j === i ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current'));
    const a = links[i];
    // the first section keeps the way back to the game in view beside its own tab
    nav.scrollTo({ left: i ? a.offsetLeft - nav.clientWidth/2 + a.offsetWidth/2 : 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  };
  addEventListener('scroll', update, { passive: true }); addEventListener('resize', update); update();
}

drawFromFigures(document);
const tabs = /** @type {HTMLElement | null} */ (document.querySelector('.toc'));
if (tabs) spyTabs(tabs);
