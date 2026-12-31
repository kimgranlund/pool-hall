// The photo layout check (#photo opens an example): correcting it by mouse, touch and keys, and the match behind it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve } from './serve.js';
import { openTable } from './ui.js';

const open = page => page.evaluate(() => { location.hash = '#photo'; }).then(() => page.waitForSelector('#layoutcheck[open] .ball'));
const model = page => page.evaluate(() => window.__pool.photo());
const at = async (page, i) => { const b = await page.locator(`.layoutmark[data-i="${i}"]`).boundingBox(); return { x: b.x + b.width/2, y: b.y + b.height/2 }; };
/** The state the next visit and the next frame would use. */
const match = page => page.evaluate(() => JSON.stringify([window.__pool.controller.snapshot(), window.__pool.controller.model().mode, window.__pool.controller.model().balls, localStorage.getItem('poolhall.game')]));

test('photo layout: every doubt is cleared by hand, then it is confirmed', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const page = await (await browser.newContext({ viewport: { width: 1300, height: 850 } })).newPage();
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    await page.goto(srv.url + '#photo'); await page.waitForSelector('#layoutcheck[open] .ball');
    assert.equal((await model(page)).doubts, 5);
    await page.click('#layoutconfirm');   // goes to the first of the two 5s instead
    assert.equal((await model(page)).confirmed, null);
    assert.match(await page.innerText('#layoutsay'), /Ball 5\. Another ball has this number/);
    assert.ok(await page.isDisabled('#layoutok'), 'a number used twice cannot be waved through');
    await page.click('#layoutnumbers [data-id="7"]');
    // drag the 14 a known distance and take it back
    const i = (await model(page)).balls.findIndex(b => b.id === 14), from = await at(page, i), was = (await model(page)).balls[i];
    await page.mouse.move(from.x + 4, from.y); await page.mouse.down(); await page.mouse.move(from.x + 64, from.y - 30, { steps: 6 }); await page.mouse.up();
    const to = await at(page, i);
    assert.ok(Math.abs(to.x - from.x - 60) < 1 && Math.abs(to.y - from.y + 30) < 1, 'the ball follows the pointer without jumping to it');
    await page.click('#layoutundo'); assert.deepEqual((await model(page)).balls[i], was, 'one undo for the whole drag');
    // keys: focus picks a ball, an arrow moves it 5 mm, Shift half a millimetre
    await page.focus(`.layoutmark[data-i="${i}"]`); await page.keyboard.press('ArrowRight'); await page.keyboard.press('Shift+ArrowUp');
    const now = (await model(page)).balls[i];
    assert.ok(Math.abs(now.x - was.x - 0.005) < 1e-9 && Math.abs(now.y - was.y - 0.0005) < 1e-9 && now.doubt === null);
    await page.click('#layoutconfirm'); await page.click('#layoutok');   // the two that overlap
    assert.equal((await model(page)).doubts, 0);
    await page.click('#layoutconfirm');
    const { confirmed } = await model(page);
    assert.deepEqual(confirmed.balls.map(b => b.id).sort((a, b) => a - b), [0, 2, 5, 7, 8, 9, 11, 12, 14]);
    assert.match(await page.innerText('#layoutsay'), /Layout confirmed: 9 balls/);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); await srv.close(); }
});

test('photo layout: on a phone on its side everything fits, and a finger near a ball drags it', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    await Promise.all([[667, 320], [844, 390]].map(async ([width, height]) => {
      const context = await browser.newContext({ viewport: { width, height }, hasTouch: true, isMobile: true }), page = await context.newPage();
      await page.goto(srv.url + '#photo'); await page.waitForSelector('#layoutcheck[open] .ball'); await page.click('#layoutconfirm');
      const fits = await page.evaluate(() => [...document.querySelectorAll('#layouttable, .layoutpanel button, #layoutsay')].filter(e => getComputedStyle(e).visibility !== 'hidden').every(e => { const r = e.getBoundingClientRect(); return r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight; }));
      assert.ok(fits, `all on screen at ${width} x ${height}`);
      const p = await at(page, 0), cdp = await context.newCDPSession(page), touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
      await touch('touchStart', p.x + 10, p.y + 10); await touch('touchMove', p.x + 20, p.y + 10); await touch('touchMove', p.x + 30, p.y + 10); await touch('touchEnd');
      await page.waitForFunction(() => window.__pool.photo().canUndo);
      const q = await at(page, 0); assert.ok(Math.abs(q.x - p.x - 20) < 1 && Math.abs(q.y - p.y) < 1, `dragged at ${width} x ${height}: ${q.x - p.x}, ${q.y - p.y}`);
    }));
  } finally { await browser.close(); await srv.close(); }
});

test('photo layout: a match is the same after opening, using and closing it, with balls rolling or the computer to shoot', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const page = await (await browser.newContext({ viewport: { width: 1300, height: 850 } })).newPage();
    await openTable(page, srv.url);
    const use = async () => {
      await page.click('#layoutadd'); await page.click('#layoutremove'); await page.waitForTimeout(500);
      const during = await match(page); await page.keyboard.press('Escape');
      assert.ok(!await page.isVisible('#layoutcheck')); return during;
    };
    // mid-shot: the balls stop where they are, then roll on to the end of the same shot
    await page.evaluate(() => { const c = window.__pool.controller; c.setPower(0.9); c.fire(); });
    await page.waitForFunction(() => window.__pool.controller.model().balls.some(b => b.id && Math.hypot(b.vx, b.vy) > 0.1));
    await open(page); const rolling = await match(page);
    assert.equal(JSON.parse(rolling)[1], 'run'); assert.equal(await use(), rolling, 'the rolling balls waited');
    await page.waitForFunction(() => window.__pool.controller.model().mode === 'aim' && window.__pool.replay.count() === 1);
    // the computer's turn: it does not play while the check is open, and does once it closes
    await page.evaluate(() => { const c = window.__pool.controller, s = c.snapshot(); Object.assign(s.match, { turn: 1, choice: null, winner: null, inHand: 'none' }); c.restore(s); });
    // it is already thinking when the check opens, so the shot it finds must be dropped too
    await page.evaluate(() => window.__pool.ai.setLevel('club')); await page.waitForFunction(() => window.__pool.ai.thinking());
    await open(page);
    const waiting = await match(page); await page.waitForTimeout(2500);
    assert.equal(await use(), waiting, 'the computer waited, and nothing was saved over the match');
    await page.waitForFunction(() => window.__pool.controller.model().mode === 'run', null, { timeout: 20000 });
  } finally { await browser.close(); await srv.close(); }
});
