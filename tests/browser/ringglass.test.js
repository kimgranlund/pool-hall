// The controls ring's glass (src/view/ringglass.js): it bends a copy of the table that follows the real one while the ring is open.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve } from './serve.js';

/** @param {import('playwright').Browser} browser @param {string} url @param {object} [more] */
async function open(browser, url, more = {}) {
  const ctx = await browser.newContext({ viewport: { width: 428, height: 926 }, isMobile: true, hasTouch: true, ...more });
  const page = await ctx.newPage(); /** @type {string[]} */ const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto(url + '?bleed#play'); await page.waitForSelector('.ball[data-id="0"]');
  await page.evaluate(() => window.__pool.ai.setLevel(null)); await page.waitForTimeout(500);
  return { ctx, page, errors };
}

test('ring glass: a bent copy of the table that follows it, and goes with the ring', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const { ctx, page, errors } = await open(browser, srv.url);
    /** Where the cue and each ball show, on the table and in the glass. */
    const both = () => page.evaluate(async () => {
      for (let i = 0; i < 2; i++) await new Promise(requestAnimationFrame);
      await Promise.all(document.getAnimations().map(a => a.finished.catch(() => {})));   // the ring's fade
      const at = (/** @type {string} */ root) => [...document.querySelectorAll(`${root} > .ball, ${root} > .cue`)].map(e => { const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map(Math.round).join(); });
      return { table: at('#table'), glass: at('.ringglass .table') };
    });
    assert.deepEqual((await both()).glass, [], 'no copy before the ring opens');
    await page.touchscreen.tap(190, 300); await page.waitForTimeout(400);
    const first = await both(); assert.ok(first.table.length >= 10); assert.deepEqual(first.glass, first.table, 'the copy lies exactly over the table');
    assert.equal(await page.locator('#table').count(), 1, 'the copy takes no id');
    for (let i = 0; i < 4; i++) await page.locator('#ringleft').tap();
    const turned = await both(); assert.notDeepEqual(turned.table, first.table, 'the aim turned'); assert.deepEqual(turned.glass, turned.table, 'and the glass with it');
    // the lens draws: without its filter the rim looks different, the middle the same but for the softening
    const clip = { x: 190 - 118, y: 300 - 118, width: 236, height: 236 };
    const bent = await page.screenshot({ clip }); await page.addStyleTag({ content: '.ringglass>.bent{filter:none!important}' });
    assert.notDeepEqual(await page.screenshot({ clip }), bent);
    await page.keyboard.press('h'); await page.waitForTimeout(400);
    assert.deepEqual((await both()).glass, [], 'closed, the copy is gone');
    assert.deepEqual(errors, []); await ctx.close();

    // someone who asks for less transparency keeps the solid ring
    const plain = await open(browser, srv.url, { forcedColors: 'active' });
    await plain.page.touchscreen.tap(190, 300); await plain.page.waitForTimeout(400);
    assert.equal(await plain.page.locator('.game[data-ring][data-controls=shown]').count(), 1);
    assert.equal(await plain.page.locator('.game[data-glass]').count(), 0); await plain.ctx.close();
  } finally { await browser.close(); await srv.close(); }
});
