// The aim preview on the table: dashed segments follow window.__pool.preview.paths(), under the guide,
// and disappear when the preview is off.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve } from './serve.js';
import { aimAt, centre, openTable, settingTab } from './ui.js';

test('aim preview is drawn from its paths', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1300, height: 900 } });
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    await openTable(page, srv.url); await page.waitForSelector('.ball[data-id="0"]');
    const cue = await centre(page, '.ball[data-id="0"]');
    await aimAt(page, cue.x + 300, cue.y);
    await page.waitForFunction(() => window.__pool.preview.paths()?.cue?.length > 1, null, { timeout: 5000 });
    await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
    const seen = await page.evaluate(() => {
      const shown = [...document.querySelectorAll('.ppath')].filter(e => e.style.display !== 'none');
      const guide = document.querySelector('.guide:not(.obj):not(.ppath)');
      const under = shown.every(e => e.compareDocumentPosition(guide) & Node.DOCUMENT_POSITION_FOLLOWING);
      // the drawn cue path starts at the cue ball (first segment origin = the first sample on screen)
      const p = window.__pool.preview.paths(); return { n: shown.length, under, first: shown[0]?.style.transform, start: p.cue[0], hasObj: !!p.obj };
    });
    assert.ok(seen.n > 0 && seen.under, `segments drawn under the guide: ${JSON.stringify(seen)}`);
    const m = /translate3d\(([-\d.]+)px, ?([-\d.]+)px/.exec(seen.first ?? '');
    const cueBox = await page.locator('.ball[data-id="0"]').boundingBox(), tbl = await page.locator('.overlay').boundingBox();
    assert.ok(m && Math.hypot(+m[1] + tbl.x - (cueBox.x + cueBox.width/2), +m[2] + tbl.y - (cueBox.y + cueBox.height/2)) < 3, `the cue path starts at the cue ball: ${seen.first}`);
    // Settings: the select shows the current length, and Off switches the preview off
    await page.click('#settingsbtn'); await settingTab(page, '#previewlen');
    assert.equal(await page.locator('#previewlen').inputValue(), 'short', 'Settings shows Short');
    await page.selectOption('#previewlen', 'off');
    assert.equal(await page.evaluate(() => window.__pool.preview.length()), 'off', 'the select sets the length');
    await page.keyboard.press('Escape');
    await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
    assert.equal(await page.evaluate(() => [...document.querySelectorAll('.ppath')].filter(e => e.style.display !== 'none').length), 0, 'off hides it');
    assert.deepEqual(errors, []);
  } finally { await browser.close(); await srv.close(); }
});
