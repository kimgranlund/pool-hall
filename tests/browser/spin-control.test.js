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

    // Each tip axis has an accessible native value. One Tab stop accepts both
    // pairs of arrows. A fine step remains audible below the label's precision.
    await page.locator('#angle').focus();
    await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'tipx');
    const sliders = page.locator('#pad input[type=range]');
    assert.deepEqual(await sliders.evaluateAll(els => els.map(el => el.ariaLabel)), ['Tip left or right', 'Tip up or down']);
    await page.keyboard.press('Shift+ArrowUp');
    await page.keyboard.press('ArrowRight');
    const start = await st(page);
    assert.equal(start.b, 0.05*0.1); assert.equal(start.a, 0.05);
    // wait for the render after both presses: the one after Shift+ArrowUp alone already reads "top 0.005 R"
    await page.waitForFunction(() => { const t = document.querySelector('#tipx').getAttribute('aria-valuetext') ?? ''; return t.includes('top 0.005 R') && t.includes('right'); });
    assert.match(await page.locator('#tipx').getAttribute('aria-valuetext'), /right 0.050 R, top 0.005 R/);
    assert.match(await page.locator('#tipy').getAttribute('aria-valuetext'), /right 0.050 R/);
    await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'raisecue', 'one tab leaves the two-axis pad for the first available angle step');
    for (const name of ['stop','follow','draw','left','right']) {
      await page.keyboard.press('Tab');
      assert.equal(await page.evaluate(() => document.activeElement.dataset.quick), name);
    }
    await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'power');

    // Grab below the chalk centre and drag sideways. The second coordinate
    // stays exact, even at the grip boundary. Escape restores the first too.
    const dot = await page.locator('#paddot').boundingBox();
    const x = dot.x + dot.width/2, y = dot.y + dot.height/2 + 3;
    await page.mouse.move(x, y); await page.mouse.down();
    assert.deepEqual(await st(page), start, 'grabbing the chalk preserves its position');
    await page.mouse.move(x + R, y, { steps: 4 });
    assert.equal((await st(page)).b, start.b);
    assert.ok((await st(page)).a > 0.3);
    await page.keyboard.press('Escape'); await page.mouse.up();
    assert.deepEqual(await st(page), start, 'Escape restores the original tip');
    await page.mouse.move(cx - R - 5, cy); await page.mouse.down();
    await page.mouse.move(cx - R, cy - R, { steps: 4 });
    assert.ok((await st(page)).th > 10);
    await page.keyboard.press('Escape'); await page.mouse.up();
    assert.deepEqual(await st(page), start, 'Escape restores the original angle');

    // With Follow at the grip limit, a horizontal adjustment cannot trade follow for side spin.
    await page.locator('#quick [data-quick=follow]').click();
    await page.locator('#quick [data-quick=follow]').click();
    const follow = await st(page);
    assert.equal(follow.b, 0.45);
    const table = await page.locator('#table').boundingBox();
    const tx = table.x + table.width/2, ty = table.y + table.height/2;
    await page.keyboard.down('ControlOrMeta'); await page.keyboard.down('Shift');
    await page.mouse.move(tx, ty); await page.mouse.down();
    await page.mouse.move(tx + 82, ty, { steps: 5 });
    assert.equal(await page.evaluate(() => window.__pool.model().mode), 'adjust');
    await page.mouse.up(); await page.keyboard.up('Shift'); await page.keyboard.up('ControlOrMeta');
    assert.deepEqual(await st(page), follow, 'horizontal drag preserves follow');
    for (let i = 0; i < 15; i++) await page.keyboard.press('d');
    assert.deepEqual(await st(page), follow, 'horizontal steps preserve follow');
    await page.keyboard.press('s');
    await page.keyboard.press('d');
    assert.deepEqual(await st(page), { ...follow, a:0.05, b:0.4 });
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

test('spin presets and tap steps reflect the same tip, cue angle and loaded power as a drag', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport:{width:1280,height:800} });
    await openTable(page, srv.url); await showShotControls(page);
    assert.equal(await page.locator('#shoot').count(), 1);
    assert.ok(await page.locator('#shoot').isDisabled());
    assert.ok(await page.locator('#lesspower').isDisabled());
    assert.ok(await page.locator('#lowercue').isDisabled());
    const follow = page.locator('[data-quick=follow]');
    await follow.click(); await follow.click();
    await page.waitForFunction(() => document.querySelector('#tipv').textContent.includes('Next lighter'));
    assert.equal(await follow.getAttribute('aria-pressed'), 'true');
    await page.click('[data-quick=right]');
    assert.deepEqual(await st(page), {a:0.25,b:0,th:0});
    await page.click('#raisecue');
    await page.locator('.cue-raised').waitFor();
    assert.equal((await st(page)).th, 1);
    await page.click('#lowercue');
    await page.locator('.cue-raised').waitFor({state:'hidden'});
    await page.click('#morepower'); await page.click('#morepower'); await page.click('#lesspower');
    assert.equal(await page.evaluate(() => window.__pool.controller.power().fraction), .1);
    const r = await page.locator('#power').boundingBox();
    await page.mouse.move(r.x + 10, r.y + 10); await page.mouse.down();
    await page.mouse.move(r.x + 10, r.y + 40, {steps:4});
    assert.equal(await page.locator('.powlab h2').innerText(), 'Release to shoot');
    await page.keyboard.press('Escape'); await page.mouse.up();
    assert.equal(await page.evaluate(() => window.__pool.controller.power().fraction), .1);
    await page.click('#shoot');
    await page.waitForFunction(() => window.__pool.model().mode === 'run');
  } finally { await browser.close(); await srv.close(); }
});

test('touch: spin tap clears the preview and the power bar ignores a seven-pixel wobble', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const page = await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
    await page.addInitScript(() => localStorage.setItem('pool.bleed','0'));
    await openTable(page, srv.url);
    assert.deepEqual(await page.evaluate(() => [
      matchMedia('(pointer:coarse)').matches, matchMedia('(hover:hover)').matches
    ]), [true, false]);
    // A tap can leave :hover matched after the finger lifts. The dial must
    // return to rest on touch even when Chromium retains that pseudo-class.
    await page.tap('#pad');
    await settle(page);
    assert.equal(await shown(page, '.cloth2'), '0', 'tap leaves no cloth preview');
    assert.equal(await shown(page, '#sbwrap .marks'), '0', 'tap leaves no angle marks');
    assert.equal(await shown(page, '#sbwrap .jz'), '1', 'jump zone label returns');
    const r = await page.locator('#power').boundingBox();
    const input = await page.context().newCDPSession(page);
    const touch = (type, dy) => input.send('Input.dispatchTouchEvent', {
      type, touchPoints:dy == null ? [] : [{id:1, x:r.x + r.width/2, y:r.y + r.height/2 + dy}]
    });
    await touch('touchStart', 0); await touch('touchMove', 4); await touch('touchMove', 7);
    assert.equal(await page.evaluate(() => window.__pool.controller.power().fraction), 0);
    await touch('touchEnd');
    assert.equal(await page.evaluate(() => window.__pool.model().mode), 'aim');
    // A tap to either upper limit disables only that direction and never fires.
    await page.evaluate(() => {
      const c = window.__pool.controller;
      c.setElevation(79); c.setPower(.9);
    });
    await page.tap('#raisecue'); await page.tap('#morepower');
    await page.waitForSelector('#raisecue:disabled');
    await page.waitForSelector('#morepower:disabled');
    assert.equal(await page.textContent('#elevv'), '80°');
    assert.equal(await page.textContent('#power-level'), '100%');
    assert.equal(await page.evaluate(() => window.__pool.model().mode), 'aim');
    await page.tap('#lowercue'); await page.tap('#lesspower');
    await page.waitForSelector('#raisecue:enabled');
    await page.waitForSelector('#morepower:enabled');
    assert.equal(await page.textContent('#elevv'), '79°');
    assert.equal(await page.textContent('#power-level'), '90%');
  } finally { await browser.close(); await srv.close(); }
});
