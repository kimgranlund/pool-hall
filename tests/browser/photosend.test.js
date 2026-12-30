// Sending a photo: the button where the page can ask Claude, the reading, what each failure says, and the match behind it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { fileOf, marksOf, withClaude } from './claude.js';
import { serve } from './serve.js';
import { openTable } from './ui.js';

const says = (page, re) => page.waitForFunction(([s, f]) => new RegExp(s, f).test(document.querySelector('#photosay').textContent), [re.source, re.flags]);
const send = async (page, file) => { await page.click('#photobtn'); await page.setInputFiles('#photofile', file); };
const match = page => page.evaluate(() => JSON.stringify([window.__pool.controller.snapshot(), window.__pool.controller.model().mode, window.__pool.controller.model().balls, localStorage.getItem('poolhall.game')]));

test('photo sending: a photo is read, placed and opened for checking, and the match behind it is the same after', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const page = await (await browser.newContext({ viewport: { width: 1300, height: 850 } })).newPage(), errors = []; page.on('pageerror', e => errors.push(e.message));
    await withClaude(page, marksOf(), { slow: 400 }); await openTable(page, srv.url);
    const file = await fileOf(page, marksOf());
    await page.evaluate(() => { const c = window.__pool.controller; c.setPower(0.9); c.fire(); });
    await page.waitForFunction(() => window.__pool.controller.model().balls.some(b => b.id && Math.hypot(b.vx, b.vy) > 0.1));
    await page.click('#photobtn'); const before = await match(page);
    await page.setInputFiles('#photofile', file);
    await says(page, /Finding the table/); assert.ok(await page.isVisible('#phototime')); assert.equal(await page.innerText('#photostop'), 'Cancel');
    await says(page, /Checking the number/);
    await page.waitForSelector('#layoutcheck[open] .ball'); assert.ok(!await page.isVisible('#photosend'));
    const { balls, doubts } = await page.evaluate(() => window.__pool.photo());
    assert.deepEqual(balls.map(b => b.id), [0, 1, 8, 9, 15]); assert.equal(doubts, 1); assert.equal(balls[4].doubt, 'unsure');
    // the 8 stands at three quarters along and a quarter across, or the same seen from the other end
    const e = balls[2], off = (x, y) => Math.hypot(e.x - x, e.y - y); assert.ok(Math.min(off(1.905, 0.3175), off(0.635, 0.9525)) < 0.01, `${e.x}, ${e.y}`);
    const asked = await page.evaluate(() => window.__asked);
    assert.deepEqual(asked.map(a => [a.tier, a.images]), [['complex', ['image/jpeg']], ['complex', ['image/jpeg', 'image/jpeg']]]);
    assert.equal(await match(page), before, 'the rolling balls waited'); await page.keyboard.press('Escape');
    await page.waitForFunction(() => window.__pool.controller.model().mode === 'aim' && window.__pool.replay.count() === 1);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); await srv.close(); }
});

test('photo sending: a smaller table is not taken for a 9 ft one until the player says so', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const page = await browser.newPage(); await withClaude(page, marksOf(1.93)); await openTable(page, srv.url);
    await send(page, await fileOf(page, marksOf(1.93))); await says(page, /smaller than 9 ft/);
    assert.ok(!await page.isVisible('#layoutcheck')); await page.click('#photonine'); await page.waitForSelector('#layoutcheck[open] .ball');
    assert.equal(await page.evaluate(() => window.__asked.length), 2, 'Claude is not asked again');
  } finally { await browser.close(); await srv.close(); }
});

test('photo sending: each failure says what to do, and cancelling stops the reading', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const page = await browser.newPage(), m = marksOf(); await withClaude(page, m); await openTable(page, srv.url);
    const good = await fileOf(page, m), how = h => page.evaluate(h => { window.__how = h; }, h), retry = () => page.isVisible('#photoretry');
    await send(page, { name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('no picture') }); await says(page, /cannot be opened/); assert.ok(!await retry());
    await how({ fail: 'rate_limited' }); await page.setInputFiles('#photofile', good); await says(page, /usage limit/); assert.ok(await retry());
    await how({ fail: 'upstream_error' }); await page.click('#photoretry'); await says(page, /could not read the photo just now/);
    await how({ fail: 'not_granted' }); await page.click('#photoretry'); await says(page, /not allowed/); assert.ok(!await retry());
    await how({ pockets: 3 }); await page.setInputFiles('#photofile', good); await says(page, /Too few pockets/); assert.ok(!await retry());
    await how({ slow: 60000 }); await page.setInputFiles('#photofile', good); await says(page, /Finding the table/);
    await page.click('#photostop'); await says(page, /^Choose a photo/); assert.ok(!await page.isVisible('#phototime'));
    await page.click('#photostop'); assert.ok(!await page.isVisible('#photosend')); assert.ok(!await page.isVisible('#layoutcheck'));
  } finally { await browser.close(); await srv.close(); }
});

test('photo sending: the button is there only where the page can ask Claude, and fits the bar, the menu and a phone', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const plain = await browser.newPage(); await openTable(plain, srv.url); assert.ok(!await plain.isVisible('#photobtn'));
    await Promise.all([[320, 640], [390, 844], [667, 320], [901, 700], [1300, 850]].map(async ([width, height]) => {
      const phone = width < 900, page = await (await browser.newContext({ viewport: { width, height }, hasTouch: phone, isMobile: phone })).newPage();
      await withClaude(page, marksOf()); await openTable(page, srv.url);
      if (phone) await page.click('#morebtn');
      await page.waitForSelector('#photobtn', { state: 'visible' });
      const out = await page.evaluate(() => [...document.querySelectorAll('.toolbar button')].filter(b => b.getClientRects().length).filter(b => { const r = b.getBoundingClientRect(); return r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight || r.height < 43.5 || r.width < 43.5 || (b.closest('#moremenu:popover-open') && b.scrollWidth > b.clientWidth); }).map(b => b.id));
      assert.deepEqual(out, [], `${width} x ${height}`);
      await page.click('#photobtn'); const d = await page.locator('#photosend').boundingBox(); assert.ok(d.x >= 0 && d.y >= 0 && d.x + d.width <= width && d.y + d.height <= height, `the dialog at ${width} x ${height}`);
    }));
  } finally { await browser.close(); await srv.close(); }
});
