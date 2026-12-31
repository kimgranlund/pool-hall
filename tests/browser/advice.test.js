// Ask a pro on the page: the button and the key show the pro's shot, in words and lines, without moving the player's
// cue, and it goes away when it is hidden, when the player shoots, and is not offered on the computer's turn.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve } from './serve.js';
import { openTable } from './ui.js';

/** Five balls mid-rack in 9-ball. @param {import('playwright').Page} page @param {object} [match] */
const layOut = (page, match = {}) => page.evaluate(match => {
  const c = window.__pool.controller, s = c.snapshot(), at = { 0: [.7, .45], 1: [1.6, .8], 3: [1.1, 1], 5: [2, .3], 9: [2.3, .9] };
  c.restore({ ...s, balls: s.balls.map(b => at[b.id] ? { ...b, x: at[b.id][0], y: at[b.id][1], on: true, pocket: null } : { ...b, on: false, pocket: 0 }),
    match: { ...s.match, brk: false, inHand: 'none', turn: 0, ...match } });
}, match);
const lines = page => page.locator('.proline:visible').count();
const ready = page => page.waitForFunction(() => window.__pool.advice().phase === 'ready' && [...document.querySelectorAll('.proline')].some(e => e.style.display !== 'none'), null, { timeout: 60000 });

test('ask a pro: the button shows a pot in words and lines, hides it, and a stroke clears it', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    await openTable(page, srv.url); await layOut(page);
    await page.evaluate(() => window.__pool.controller.setAim(1));
    await page.click('#askbtn'); await ready(page);
    assert.match(await page.textContent('#status'), /^Best play: pot the 1 in the .* pocket\. \d+% power, .* It works /);
    // the run after it: words, and a mark where the cue ball is to lie for each pot
    assert.match(await page.textContent('#status'), / Then the 3 .*, the 5 .*, the 9 .*\.$/);
    assert.deepEqual(await page.locator('.pronum:visible').allTextContents(), ['2nd', '3rd', '4th']);
    assert.equal(await page.getAttribute('#askbtn', 'aria-pressed'), 'true');
    assert.equal(await page.evaluate(() => window.__pool.model().stroke.phi), 1, 'the aim stays the player\'s');
    // the ring sits where the pro's aim line meets the 1: two radii from its centre
    const gap = await page.evaluate(() => { const c = e => { const r = e.getBoundingClientRect(); return [r.left + r.width/2, r.top + r.height/2, r.width/2]; };
      const [x, y, r] = c(document.querySelector('.proring')), [u, v] = c(document.querySelector('.ball[data-id="1"]')); return Math.hypot(x - u, y - v)/r; });
    assert.ok(Math.abs(gap - 2) < 0.15, `ring ${gap} radii from the 1`);

    // the other plays: a safety draws and says itself, and the choice shows which is on
    const cue = () => page.locator('.proline:not(.obj)').first().getAttribute('style'), was = await cue();
    await page.click('#proplays [data-play=safe]');
    await page.waitForFunction(() => /^Safety /.test(document.querySelector('#status').textContent)); assert.notEqual(await cue(), was);
    assert.equal(await page.getAttribute('[data-play=safe]', 'aria-pressed'), 'true'); assert.equal(await page.getAttribute('[data-play=best]', 'aria-pressed'), 'false');
    await page.click('#proplays [data-play=best]'); await page.waitForFunction(() => /^Best play/.test(document.querySelector('#status').textContent));

    await page.keyboard.press('g'); await page.waitForFunction(() => window.__pool.advice().phase === 'idle');
    await page.waitForSelector('#proplays', { state: 'hidden' });
    // the state turns idle on the key press, the lines go with the next render, which a loaded runner can hold past any fixed wait
    await page.waitForFunction(() => [...document.querySelectorAll('.proline')].every(e => e.style.display === 'none')); assert.equal(await lines(page), 0); assert.equal(await page.locator('.pronum:visible').count(), 0); assert.doesNotMatch(await page.textContent('#status'), /Best play/);
    await page.keyboard.press('g'); await ready(page);
    await page.evaluate(() => { window.__pool.controller.setPower(0.3); window.__pool.controller.fire(); });
    await page.waitForFunction(() => window.__pool.advice().phase === 'idle' && document.querySelector('#askbtn').disabled);
    assert.equal(await lines(page), 0);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); await srv.close(); }
});

test('ask a pro: on a phone it is a row in More, names the pocket as the table is turned, and full bleed says it too', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })).newPage();
    await openTable(page, srv.url); await layOut(page);
    await page.tap('#morebtn'); await page.tap('#askbtn'); await ready(page);
    assert.equal(await page.locator('#moremenu:popover-open').count(), 0, 'the menu gets out of the way');
    const { pocket, name } = await page.evaluate(() => { const p = window.__pool.advice().advice.pocket; return { pocket: p, name: window.__pool.model().table.pockets[p].name }; });
    const turned = { 'bottom-left corner': 'bottom-right corner', 'bottom-right corner': 'top-right corner', 'top-left corner': 'bottom-left corner', 'top-right corner': 'top-left corner', 'bottom side': 'right side', 'top side': 'left side' }[name];
    assert.ok((await page.textContent('#status')).includes(turned), `pocket ${pocket}: ${turned}`);
    // full bleed: the words show as a pill over the table
    await page.goto(srv.url + '?bleed#play'); await page.reload(); await page.waitForSelector('.game[data-bleed]');
    await page.evaluate(() => window.__pool.ai.setLevel(null)); await layOut(page);
    await page.keyboard.press('g'); await ready(page);
    assert.ok(await page.evaluate(() => document.querySelector('.game').hasAttribute('data-say')));
    assert.match(await page.textContent('#status'), /^Best play: /);
    // the choice hangs under the words, on screen, and a tap on it does not reach the table
    const box = async q => { const b = await page.locator(q).boundingBox(); assert.ok(b, q); return b; };
    const words = await box('#status'), row = await box('#proplays');
    assert.ok(row.y >= words.y + words.height && row.y < words.y + words.height + 12 && row.x >= 0 && row.x + row.width <= 390, JSON.stringify([words, row]));
    const phi = await page.evaluate(() => window.__pool.model().stroke.phi);
    await page.tap('#proplays [data-play=safe]'); await page.waitForFunction(() => /^Safety /.test(document.querySelector('#status').textContent));
    assert.equal(await page.evaluate(() => window.__pool.model().stroke.phi), phi);
  } finally { await browser.close(); await srv.close(); }
});

test('ask a pro: not offered on the computer\'s turn or in a drill', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    await openTable(page, srv.url); await layOut(page);
    await page.waitForSelector('#askbtn:enabled');
    await page.evaluate(() => window.__pool.controller.newGame('drill', undefined, { drill: 'stop' }));
    await page.waitForSelector('#askbtn:disabled');
    await page.keyboard.press('g');
    await page.waitForFunction(() => /works on your turn/.test(document.querySelector('#status').textContent));
    await page.evaluate(() => { window.__pool.ai.setLevel('club'); window.__pool.controller.newGame('nine'); });
    await layOut(page, { turn: 1 });
    await page.waitForSelector('#askbtn:disabled');
  } finally { await browser.close(); await srv.close(); }
});
