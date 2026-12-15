// The aim preview predicts the shot that is then played: with the preview on Full, the end of the
// predicted cue-ball and object-ball paths is where those balls come to rest, with spin and cue
// elevation too. A preview fed a different speed, spin or table than the stroke fails this.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve } from './serve.js';
import { openTable } from './ui.js';

const CASES = [
  { name: 'centre ball', phi: 0.35, a: 0, b: 0, deg: 0, pull: 0.25 },
  { name: 'draw', phi: -0.2, a: 0, b: -0.5, deg: 0, pull: 0.3 },
  { name: 'side and elevation', phi: 2.6, a: 0.4, b: 0.1, deg: 12, pull: 0.2 },
];

test('aim preview: the full path ends where the cue ball and object ball stop', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1300, height: 900 } });
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    await openTable(page, srv.url);
    await page.evaluate(() => window.__pool.preview.setLength('full'));
    // break first, so the cases play on an open table
    await page.evaluate(() => { const c = window.__pool.controller; c.setAim(0); c.setPower(1); c.fire(); window.__pool.controller.setTimeScale(8); });
    for (const k of CASES) {
      await page.waitForFunction(() => window.__pool.model().mode === 'aim' && window.__pool.model().match.winner == null, null, { timeout: 60000 });
      await page.evaluate(() => { const m = window.__pool.model(); if (m.match.choice) window.__pool.controller.choose?.(m.match.choice.options[0].id); });
      await page.evaluate(k => { const c = window.__pool.controller; c.setAim(k.phi); c.setTip(k.a, k.b); c.setElevation(k.deg); c.setPull(k.pull * 1); }, k);
      // the preview of exactly this stroke
      const V = await page.evaluate(() => window.__pool.controller.power().V);
      // current() is judged at the last frame, so also wait for that frame to have seen this stroke's speed
      await page.waitForFunction(V => window.__pool.preview.current() && window.__pool.preview.paths()?.V === V, V, { timeout: 10000 });
      const pred = await page.evaluate(() => window.__pool.preview.paths());
      assert.ok(pred && Math.abs(pred.V - V) < 1e-9, `${k.name}: the current preview is at V ${V}`);
      await page.evaluate(() => window.__pool.controller.fire());
      await page.waitForFunction(() => window.__pool.model().mode !== 'run', null, { timeout: 60000 });
      const rest = await page.evaluate(() => window.__pool.model().balls.map(b => ({ id: b.id, on: b.on, x: b.x, y: b.y })));
      const cue = rest.find(b => b.id === 0);
      const scratched = await page.evaluate(() => window.__pool.model().match.inHand !== 'none');   // the cue ball was respotted or is in hand
      if (cue.on && !scratched) { const e = pred.cue.at(-1), d = Math.hypot(e[0] - cue.x, e[1] - cue.y); assert.ok(d < 0.002, `${k.name}: cue ball stops ${(d*1000).toFixed(1)} mm from the predicted end`); }
      if (pred.obj && pred.objId != null) {
        const o = rest.find(b => b.id === pred.objId);
        if (o.on) { const e = pred.obj.at(-1), d = Math.hypot(e[0] - o.x, e[1] - o.y); assert.ok(d < 0.002, `${k.name}: ball ${o.id} stops ${(d*1000).toFixed(1)} mm from the predicted end`); }
      }
    }
    assert.deepEqual(errors, []);
  } finally { await browser.close(); await srv.close(); }
});
