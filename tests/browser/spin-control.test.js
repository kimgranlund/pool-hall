// The spin control (shown by the spin button): the ball seen down the cue, with the cue-angle dial on its rim.
// Ball drags set the tip; the dial (track or knob), a trackpad scroll and a two-finger touch swipe set
// the angle; the cloth shows only on hover or while a swipe runs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve } from './serve.js';
import { openTable, showShotControls } from './ui.js';

const st = page => page.evaluate(() => { const c = window.__pool.controller, s = c.model().stroke; return { a: s.a, b: s.b, th: c.elevation() }; });
const shown = (page, sel) => page.evaluate(s => getComputedStyle(document.querySelector(s)).opacity, sel);
const settle = page => page.waitForTimeout(450);   // the cloth fades in .25 s

test('spin control: tip, dial, scroll and two-finger swipe', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1300, height: 900 } });
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    await openTable(page, srv.url); await page.waitForSelector('.ball[data-id="0"]'); await showShotControls(page);
    const ball = await page.locator('#pad').boundingBox(), cx = ball.x + ball.width/2, cy = ball.y + ball.height/2, R = ball.width/2;

    // the tip: a press on the ball puts it there
    await page.mouse.move(cx + 0.3*R, cy + 0.2*R); await page.mouse.down(); await page.mouse.up();
    let s = await st(page);
    assert.ok(Math.abs(s.a - 0.3) < 0.02 && Math.abs(s.b + 0.2) < 0.02, `press on the ball sets the tip: ${s.a} ${s.b}`);
    assert.equal(s.th, 0, 'a press on the ball leaves the angle alone');

    // the dial: the knob dragged up the rim to about 45°, then the track pressed near 9 o'clock
    const knob = await page.locator('#angknob').boundingBox();
    const ra = cx - (knob.x + knob.width/2);
    await page.mouse.move(knob.x + knob.width/2, knob.y + knob.height/2); await page.mouse.down();
    await page.mouse.move(cx - ra*Math.cos(Math.PI/4), cy - ra*Math.sin(Math.PI/4), { steps: 5 }); await page.mouse.up();
    s = await st(page);
    assert.ok(Math.abs(s.th - 45) < 1.5 && Math.abs(s.a - 0.3) < 0.02, `knob drag sets the angle and not the tip: ${s.th}`);
    await page.mouse.move(cx - ra, cy - 3); await page.mouse.down(); await page.mouse.up();
    s = await st(page);
    assert.ok(s.th < 4, `a press on the track near 9 o'clock sets a low angle: ${s.th}`);

    // hover shows the cloth; away from the control it is hidden
    await page.mouse.move(cx, cy + R*0.6); await settle(page);
    assert.equal(await shown(page, '.cloth2'), '1', 'hover shows the cloth');
    await page.mouse.move(600, 880); await settle(page);
    assert.equal(await shown(page, '.cloth2'), '0', 'cloth hidden away from the control ' + await page.evaluate(() => document.querySelector('#sbwrap').className + ' ' + document.querySelector('#sbwrap').matches(':hover')));

    // a trackpad two-finger scroll (wheel): 100 px up is 10°, a tenth of that with Shift
    const th0 = (await st(page)).th;
    await page.mouse.move(cx, cy); await page.mouse.wheel(0, -100); await page.waitForTimeout(50);
    const th1 = (await st(page)).th;
    assert.ok(Math.abs(th1 - th0 - 10) < 0.01, `scroll up raises the cue 10°: ${th0} → ${th1}`);
    await page.keyboard.down('Shift'); await page.mouse.wheel(0, -100); await page.keyboard.up('Shift'); await page.waitForTimeout(50);
    const th2 = (await st(page)).th;
    assert.ok(Math.abs(th2 - th1 - 1) < 0.01, `Shift scroll is a tenth: ${th1} → ${th2}`);

    // two fingers on a touch screen: the angle follows the swipe, the tip stays, the cloth shows while it runs
    await page.mouse.move(600, 880); await page.waitForTimeout(1000);
    const tip = await st(page), cdp = await page.context().newCDPSession(page);
    const two = y => [{ x: cx - 15, y, id: 1 }, { x: cx + 15, y, id: 2 }];
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: cx - 15, y: cy, id: 1 }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: cx - 25, y: cy + 10, id: 1 }] });   // first finger nudges the tip
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: two(cy + 10) });
    for (let k = 1; k <= 5; k++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: two(cy + 10 - k*8) });
    s = await st(page);
    assert.ok(s.th - tip.th > 6 && s.th - tip.th < 10.5, `40 px up with two fingers raises the cue about 10° (the browser may hold back the first few px of a touch): ${tip.th} → ${s.th}`);
    assert.ok(Math.abs(s.a - tip.a) < 1e-9 && Math.abs(s.b - tip.b) < 1e-9, `the tip is where it was before the swipe: ${s.a} ${s.b}`);
    await settle(page);
    assert.equal(await shown(page, '.cloth2'), '1', 'the cloth shows during a swipe');
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.waitForTimeout(1300);
    assert.equal(await shown(page, '.cloth2'), '0', 'and hides a moment after');
    assert.deepEqual(errors, []);
  } finally { await browser.close(); await srv.close(); }
});
