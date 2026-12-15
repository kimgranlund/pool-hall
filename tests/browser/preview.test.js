// Aim preview in a real browser: paths come from the preview worker and follow the aim.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve } from './serve.js';

test('preview: worker paths while aiming, following the aim, none during a shot', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1300, height: 900 } });
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    await page.goto(srv.url); await page.waitForSelector('.ball[data-id="0"]');
    await page.evaluate(() => { window.__pool.ai?.setLevel(null); window.__pool.preview.setLength('short'); });
    assert.equal(await page.evaluate(() => window.__pool.preview.kind()), 'worker');
    await page.waitForFunction(() => window.__pool.preview.paths()?.cue.length > 1, null, { timeout: 3000 });
    const a = await page.evaluate(() => window.__pool.preview.paths().cue.at(-1));
    await page.evaluate(() => window.__pool.controller.setAim(0.5));
    await page.waitForFunction(end => { const p = window.__pool.preview.paths(); return p && (p.cue.at(-1)[0] !== end[0] || p.cue.at(-1)[1] !== end[1]); }, a, { timeout: 3000 });
    await page.evaluate(() => { const c = window.__pool.controller; c.setPull(0.3); c.fire(); });
    // the preview clears on the next frame after the stroke (a fixed 50 ms wait raced a slow first frame of the shot)
    await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
    assert.equal(await page.evaluate(() => window.__pool.controller.model().mode), 'run');
    assert.equal(await page.evaluate(() => window.__pool.preview.paths()), null);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); await srv.close(); }
});
