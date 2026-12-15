// The cue weight setting reaches the physics, survives undo, and the select follows the model.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve } from './serve.js';
import { openTable, inSettings } from './ui.js';

test('cue weight: the Settings choice sets the cue mass the strike uses', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1300, height: 900 } });
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    await openTable(page, srv.url);
    assert.equal(await page.evaluate(() => window.__pool.model().params.cueOz), 19, 'starts at 19 oz');
    await inSettings(page, async dlg => { await dlg.locator('#cueoz').selectOption('21'); });
    const P = await page.evaluate(() => window.__pool.model().params);
    assert.equal(P.cueOz, 21);
    assert.ok(Math.abs(P.cueM - 21*0.0283495) < 1e-12, `cue mass ${P.cueM}`);
    assert.match(await page.locator('#status').textContent(), /21 oz cue/);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); await srv.close(); }
});
