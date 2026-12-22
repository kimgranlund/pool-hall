// Probe the browser's painted clip paths, so a circular overlay over uncut
// cloth, or a liner that runs over a facing, fails even with correct physics.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve } from './serve.js';
import { openTable } from './ui.js';

test('the cut bed, liner and cushion jaws follow all six mouths at every pocket size', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1680, height: 1100 } });
    await openTable(page, srv.url);
    const presets = await page.locator('#pockets option').evaluateAll(options => options.map(o => o.value));
    assert.equal(presets.length,4);
    for (const preset of presets) {
      await page.selectOption('#pockets',preset,{force:true});
      const errors = await page.evaluate(async key => {
        const tick = () => new Promise(resolve => requestAnimationFrame(resolve));
        await tick();
        await tick();
        const m = window.__pool.model(), table = document.querySelector('#table');
        const rect = table.getBoundingClientRect(), border = parseFloat(table.style.getPropertyValue('--b'));
        const k = (rect.width - 2*border)/m.params.L;
        const errors = [];
        // The sights bisect the timber. The metal must still frame the
        // widest liner when the player changes to a tighter cut.
        const wood = document.querySelector('.cloth').getBoundingClientRect().top - rect.top;
        const sight = document.querySelector('.sight').getBoundingClientRect();
        if (Math.abs(wood/k-.0874) > .001 || Math.abs(rect.bottom-sight.top-sight.height/2-wood/2) > 1)
          errors.push('rail width or sight centring');
        for (const cap of table.querySelectorAll('.casting')) {
          const span = cap.classList.contains('side') ? .140 : .1734;
          if (Math.abs(cap.getBoundingClientRect().width/k-span) > .001) errors.push('casting span');
        }
        if (m.pockets !== key) errors.push('wrong preset');
        const at = (x,y) => document.elementsFromPoint(rect.left+border+x*k,rect.top+border+(m.params.W-y)*k);
        for (const p of m.table.pockets) {
          const layers = (u,v) => at(p.mx+p.ay*u+p.ax*v,p.my-p.ax*u+p.ay*v);
          const has = (u,v,cls) => layers(u,v).some(el => el.classList.contains(cls));
          for (const u of [0,-p.half*.55,p.half*.55]) {
            const cut = p.shelf+p.r-Math.sqrt(p.r**2-u**2);
            if (!has(u,cut-.003,'cloth') || has(u,cut+.003,'cloth') || !has(u,cut+.003,'hole-lip'))
              errors.push(p.name + ' slate edge at ' + u);
          }
          if (!has(0,p.shelf+p.r,'hole-well') || has(p.half,p.shelf+p.r,'hole-well'))
            errors.push(p.name + ' well must narrow behind the facings');
        }
        for (const f of m.table.segs.filter(s=>s.kind)) {
          const x = f.ax+f.tx*.025, y = f.ay+f.ty*.025;
          const rubber = d => at(x-f.nx*d,y-f.ny*d).filter(e=>e.classList.contains('cushion'));
          if (rubber(-.004).length || rubber(.003).length !== 1 || rubber(.009).length !== 2)
            errors.push(f.kind + ' facing at ' + x + ', ' + y);
        }
        return errors;
      },preset);
      assert.deepEqual(errors,[],preset);
    }
  } finally { await browser.close(); await srv.close(); }
});
