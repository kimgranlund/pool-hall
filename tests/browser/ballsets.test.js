// The ball sets that draw more than colours: black stripe ends, ringed numbers and black cue ball dots, on the table, in
// the score line's dots, and after a reload.
import test from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve } from './serve.js';
import { openTable, settingTab } from './ui.js';

const BLACK = 'rgb(17, 17, 19)', IVORY = 'rgb(241, 234, 210)';

test('Aramith Tournament Black: black stripe ends, ringed numbers and black dots, kept after a reload', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1300, height: 850 } });
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    await openTable(page, srv.url);
    const look = () => page.evaluate(() => {
      const of = (/** @type {string} */ s) => getComputedStyle(/** @type {Element} */ (document.querySelector('#table ' + s))).backgroundColor;
      return { ends: of('.ball[data-id="9"] .hA'), band: of('.ball[data-id="9"] .eB'), dot: of('.ball[data-id="0"] .spot'),
        ringed: document.querySelectorAll('#table .num.ringed').length, numbers: document.querySelectorAll('#table .num').length };
    });
    const before = await look();
    assert.deepEqual([before.ends, before.dot, before.ringed], [IVORY, 'rgb(196, 22, 28)', 0], 'the default set is as it was');
    await page.click('#settingsbtn'); await settingTab(page, '#set'); await page.selectOption('#set', 'black'); await page.click('#closesettings');
    await page.waitForFunction(() => document.querySelector('#table .num.ringed'));
    const black = await look();
    assert.deepEqual([black.ends, black.band, black.dot], [BLACK, 'rgb(245, 174, 30)', 'rgb(22, 22, 26)']);
    assert.ok(black.numbers > 0); assert.equal(black.ringed, black.numbers, 'every number has the ring');
    const iv = await page.evaluate(async () => {
      const { renderPotted } = await import('/src/view/hud.js'), { SETS } = await import('/src/view/scene.js');
      renderPotted([[9], []], SETS.black);
      return /** @type {HTMLElement} */ (document.querySelector('#p0 .pot .stripe')).style.getPropertyValue('--iv');
    });
    assert.equal(iv, '#111113', 'the score line’s dot has the same ends');
    await page.reload(); await page.waitForFunction(() => document.querySelector('#table .num.ringed'));
    assert.equal(await page.inputValue('#set'), 'black');
    assert.deepEqual(errors, []);
  } finally { await browser.close(); await srv.close(); }
});
