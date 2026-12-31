// Table sizes on the page: chosen in Choose a game and in Settings, drawn at once, kept over a reload, and left alone by
// the table of the day.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve } from './serve.js';
import { openTable } from './ui.js';
import { B } from '../../src/view/scene.js';
import { DEFAULT_PARAMS, TABLE_SIZES } from '../../src/physics/index.js';

const frames = page => page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
/** The model's table, and the bed the drawn balls belong to: a ball's radius over the table's length on screen. */
async function on(page, size, what) {
  await frames(page);
  const got = await page.evaluate(() => { const s = document.querySelector('.ball[data-id="0"]').parentElement.style, m = window.__pool.model(); return { size: m.params.size, r: parseFloat(s.getPropertyValue('--r'))/parseFloat(s.width), brk: m.match.brk, game: m.match.game, race: m.match.race }; });
  assert.equal(got.size, size, what); assert.ok(Math.abs(got.r - DEFAULT_PARAMS.R/(TABLE_SIZES[size].L + 2*B)) < 1e-4, `${what}: drawn on another bed`);
  return got;
}

test('table size: picked in Choose a game and in Settings, drawn at once and back after a reload; the table of the day is 9 ft', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1000, height: 1100 } }), errors = []; page.on('pageerror', e => errors.push(e.message));
    await openTable(page, srv.url); await page.evaluate(() => window.__pool.ai.setLevel(null)); await on(page, '9ft', 'at first');

    // Settings: the match starts again on the other table, and Undo goes back
    await page.click('#settingsbtn'); await frames(page); assert.equal(await page.inputValue('#tablesize'), '9ft'); await page.selectOption('#race', '7');
    await page.selectOption('#tablesize', '7ft'); await frames(page); assert.match(await page.innerText('#tablesizenote'), /Bar table/); await page.click('#closesettings');
    const seven = await on(page, '7ft', 'from Settings'); assert.equal(seven.race, 7, 'the same match'); assert.match(await page.innerText('#status'), /New match on a 7 ft table/);
    await page.click('#undo'); await on(page, '9ft', 'after Undo'); await page.click('#redo'); await on(page, '7ft', 'after Redo');

    // a stroke, then the page again
    await page.evaluate(() => { const c = window.__pool.controller; c.setPower(1); c.fire(); c.setTimeScale(8); });
    assert.ok(await page.evaluate(() => { document.querySelector('#settingsbtn').click(); return new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => r(document.querySelector('#tablesize').disabled)))); }), 'held while the balls move');
    await page.waitForFunction(() => window.__pool.model().mode !== 'run', null, { timeout: 60000 }); await frames(page); await page.click('#closesettings');
    await page.reload(); await page.waitForSelector('.ball[data-id="0"]', { state: 'attached' }); assert.equal((await on(page, '7ft', 'after a reload')).brk, false);

    // the table of the day: 9 ft and held, and the player's own after it
    await page.evaluate(() => window.__pool.controller.newGame('drill', undefined, { drill: 'daily' })); await on(page, '9ft', 'the table of the day');
    await page.click('#settingsbtn'); await frames(page); assert.ok(await page.isDisabled('#tablesize')); assert.match(await page.innerText('#tablesizenote'), /Everyone plays/); await page.click('#closesettings');
    await page.evaluate(() => window.__pool.controller.newGame('eight')); await on(page, '7ft', 'the player\'s own again');
    assert.deepEqual(errors, []);
  } finally { await browser.close(); await srv.close(); }
});

test('table size: Choose a game on a phone opens on the size in play, and Start puts the picked one out', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    for (const [width, height] of [[375, 667], [428, 926]]) {
      const page = await (await browser.newContext({ viewport: { width, height }, isMobile: true, hasTouch: true })).newPage(), errors = []; page.on('pageerror', e => errors.push(e.message));
      await page.goto(srv.url + '?bleed#play'); await page.waitForSelector('.game[data-bleed] .ball[data-id="0"]'); await page.evaluate(() => { window.__pool.ai.setLevel(null); window.__pool.controller.newGame('nine', undefined, { size: '8ft' }); });
      await on(page, '8ft', 'set up'); const shelf = async () => { if (!await page.locator('#menubtn').isVisible()) await page.touchscreen.tap(width/2, Math.round(height*.45)); await page.tap('#menubtn'); await page.tap('[data-menu=new]'); await frames(page); };
      await shelf(); assert.ok(await page.isChecked('input[name=tablesize][value="8ft"]'), 'the size in play');
      const seg = page.locator('#obsize label', { hasText: '7 ft' }); await seg.scrollIntoViewIfNeeded(); assert.ok((await seg.boundingBox()).height >= 40); await seg.tap(); await frames(page);
      assert.match(await page.innerText('#obsizenote'), /Bar table/); await page.tap('#obsetup [data-ob=back]'); await on(page, '8ft', 'Back keeps the table');
      await shelf(); assert.ok(await page.isChecked('input[name=tablesize][value="8ft"]')); await page.tap('#obsetup [data-game="drill:daily"]'); await frames(page); assert.ok(await page.isHidden('#obsize'), 'no choice for the table of the day');
      await page.tap('#obsetup [data-game="ten"]'); await seg.scrollIntoViewIfNeeded(); await seg.tap(); await page.tap('#obsetup [data-ob=start]'); assert.equal((await on(page, '7ft', 'after Start')).game, 'ten');
      assert.deepEqual(errors, []); await page.context().close();
    }
  } finally { await browser.close(); await srv.close(); }
});
