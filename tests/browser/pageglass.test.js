// The photo page's glass (src/view/pageglass.js): its short bars bend a copy of the table while the table is still.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve } from './serve.js';

/** @param {import('playwright').Browser} browser @param {string} url @param {object} [more] */
async function open(browser, url, more = {}) {
  const ctx = await browser.newContext({ viewport: { width: 428, height: 746 }, isMobile: true, hasTouch: true, ...more }), page = await ctx.newPage();
  /** @type {string[]} */ const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto(url + '#photo'); await page.waitForSelector('#photopage[data-scene=check]');
  return { page, errors };
}
/** The bars that are glass now. @param {import('playwright').Page} page */
const glass = page => page.$$eval('#photopage [data-glass]', e => e.map(x => x.id));

test('page glass: the copy lies over the table, follows a ball dragged under it, and is left alone by one dragged elsewhere', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const { page, errors } = await open(browser, srv.url); await page.waitForSelector('#pageline[data-glass]');
    assert.deepEqual(await glass(page), ['pageback', 'pageline']);
    const pane = '.pageglass > div:nth-of-type(2)', ball = page.locator('#pagetable .layoutmark[aria-pressed=true]');
    const drag = async (/** @type {number} */ x, /** @type {number} */ y) => {
      const b = await ball.boundingBox(); assert.ok(b); await page.mouse.move(b.x + b.width/2, b.y + b.height/2); await page.mouse.down();
      await page.mouse.move(x, y + 40); await page.mouse.move(x, y); await page.mouse.up();
    };
    /** Marks on the table and in the pane, where they show. */
    const at = (/** @type {string} */ root) => page.$$eval(`${root} > .layoutmark`, e => e.map(x => { const r = x.getBoundingClientRect(); return [r.x, r.y, r.width].map(v => v.toFixed(1)).join(); }));
    await page.evaluate(p => { const e = /** @type {any} */ (document.querySelector(p + ' .table')); e.dataset.was = 'here'; }, pane);
    await drag(200, 500); assert.equal(await page.locator(pane + ' .table[data-was]').count(), 1, 'not copied again');
    await drag(200, 60); assert.equal(await page.locator(pane + ' .table[data-was]').count(), 0, 'copied again');
    const copied = await at(pane + ' .table'), real = await at('#pagetable'); assert.ok(copied.length >= 1 && copied.length < real.length, 'only what lies near'); for (const c of copied) assert.ok(real.includes(c), `${c} lies where the real one does`);
    assert.equal(await page.locator('.pageglass :is([id]:not(filter),[data-id],[data-i])').count(), 0, 'nothing finds the copy');
    assert.deepEqual(errors, []);
  } finally { await browser.close(); await srv.close(); }
});

test('page glass: panels of text stay dark, the plan buttons are glass, a film has none, and forced colours keep bars solid', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    await Promise.all([async () => {
      const { page, errors } = await open(browser, srv.url); await page.waitForSelector('#pageline[data-glass]');
      for (let i = 0; i < 9 && await page.isVisible('#pagepop'); i++) await page.locator('#pagepop button').first().tap();
      await page.waitForSelector('#photopage[data-scene=game]'); assert.deepEqual(await glass(page), ['pageback', 'pageline']);
      // the example's comparison ends in a close call and is played out further (about 25 s alone, 92 s beside CI's other suites); its time is not what this checks
      await page.tap('#pagefoot [data-do="act:watch"]'); await page.waitForSelector('#photopage[data-scene=watch]', { timeout: 180000 }); assert.deepEqual(await glass(page), []); assert.equal(await page.locator('.pageglass > div:visible').count(), 0);
      await page.tap('[data-do="film:end"]'); await page.waitForSelector('#pagefoot[data-kind=bar][data-glass]'); assert.deepEqual(await glass(page), ['pageback', 'pageline', 'pagefoot']);
      await page.tap('#pageline'); assert.deepEqual(await glass(page), ['pageback', 'pagefoot'], 'the chat hides the line'); assert.deepEqual(errors, []);
    }, async () => {
      const { page } = await open(browser, srv.url, { forcedColors: 'active' }); await page.waitForTimeout(600); assert.deepEqual(await glass(page), []);
    }].map(f => f()));
  } finally { await browser.close(); await srv.close(); }
});
