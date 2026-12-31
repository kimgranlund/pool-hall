// Replay in a real browser: after a shot, the last shot plays again on the table at quarter speed
// with the balls drawn from the recording, then the table returns to the live state.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve } from './serve.js';
import { aimAt, centre, stroke } from './ui.js';

test('replay: the last shot plays back on the table and returns to live', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1300, height: 900 } });
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    await page.goto(srv.url); await page.waitForSelector('.ball[data-id="0"]');
    await page.evaluate(() => window.__pool.ai?.setLevel(null));
    assert.equal(await page.evaluate(() => window.__pool.replay.count()), 0);
    const replay = page.locator('#replaybtn');
    const visibleDrawing = () => replay.locator('svg > :visible').evaluateAll(es => es.map(e => e.getAttribute('class')));
    assert.deepEqual(await visibleDrawing(), ['play']);
    const { x, y } = await centre(page, '.ball[data-id="0"]');
    const start = await centre(page, '.ball[data-id="0"]');
    await aimAt(page, x + 300, y); await stroke(page, x + 300, y, -200, 0);
    await page.waitForFunction(() => window.__pool.model().mode === 'aim', null, { timeout: 30000 });
    const rest = await centre(page, '.ball[data-id="0"]');
    assert.equal(await page.evaluate(() => window.__pool.replay.count()), 1);
    assert.ok(await page.evaluate(() => window.__pool.replay.play(undefined, 0.25)));
    // paused at the start, then two animation frames so the paused frame is surely drawn (slow rasterisers run at ~20 fps)
    await page.evaluate(() => { window.__pool.replay.pause(); window.__pool.replay.seek(0); });
    await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
    assert.deepEqual(await visibleDrawing(), ['stop']);
    assert.equal(await replay.getAttribute('aria-pressed'), 'true');
    assert.equal(await page.getAttribute('#sharebtn', 'aria-label'), 'Copy replay link');
    const early = await centre(page, '.ball[data-id="0"]');
    assert.ok(Math.hypot(early.x - start.x, early.y - start.y) < 1, `the cue ball is drawn back at the start of the shot: ${JSON.stringify({ start, rest, early })}`);
    // Traverse the speed buttons in both directions without restarting playback.
    const rates = page.locator('.rates');
    const focusedRate = () => rates.locator('button:focus').getAttribute('data-rate');
    await rates.locator('[data-rate="1"]').press('Tab');
    assert.equal(await focusedRate(),'0.5');
    assert.equal(await rates.evaluate(row => getComputedStyle(row).outlineStyle),'solid');
    await page.keyboard.press('Enter');
    await page.waitForSelector('[data-rate="0.5"][aria-pressed=true]');
    assert.equal(await focusedRate(),'0.5');
    await page.keyboard.press('Tab');
    assert.equal(await focusedRate(),'0.25');
    await page.keyboard.press('Space');
    await page.waitForSelector('[data-rate="0.25"][aria-pressed=true]');
    assert.equal(await focusedRate(),'0.25');
    await page.keyboard.press('Shift+Tab');
    assert.equal(await focusedRate(),'0.5');
    assert.ok(await page.evaluate(() => window.__pool.replay.state().paused));
    const slider = page.locator('#scrub');
    const backward = page.getByRole('button', {name:'Back a quarter second'});
    const forward = page.getByRole('button', {name:'Forward a quarter second'});
    assert.ok(await backward.isDisabled() && await forward.isEnabled());
    await slider.press('ArrowRight');
    assert.ok(Math.abs(await page.evaluate(() => window.__pool.replay.state().t) - .25) < 1e-9);
    await page.waitForFunction(() => document.querySelector('#replaytime').textContent.startsWith('0.25 /'));
    assert.match(await slider.getAttribute('aria-valuetext'), /^0.25 of .* seconds$/);
    assert.ok(await slider.evaluate(el => el.matches('.ui-slider:focus-visible') &&
      Number(el.value) > 0 && getComputedStyle(el).getPropertyValue('--sp-level') === Number(el.value)/10 + '%'));
    await backward.click();
    assert.equal(await page.evaluate(() => window.__pool.replay.state().t), 0);
    const bar = await slider.boundingBox();
    const move = f => page.mouse.move(bar.x + bar.width*f, bar.y + bar.height/2, { steps:3 });
    await move(.1);
    await page.mouse.down();
    await move(.4);
    assert.ok(await page.evaluate(() => window.__pool.replay.state().t > 0));
    await page.keyboard.press('Escape');
    await move(.8);
    await page.mouse.up();
    assert.equal(await page.evaluate(() => window.__pool.replay.state().t), 0, 'Escape rolls back even if the mouse keeps moving');
    assert.equal(await page.textContent('#seeknote'), 'Seek cancelled.');
    await page.evaluate(() => window.__pool.replay.seek(1));
    await page.waitForSelector('[data-skip=ArrowRight]:disabled');
    assert.ok(await backward.isEnabled());
    await backward.press('Enter');
    await page.waitForSelector('[data-skip=ArrowRight]:enabled');
    const stepped = await page.evaluate(() => window.__pool.replay.state());
    assert.ok(stepped.paused && Math.abs(stepped.duration - stepped.t - .25) < 1e-9);
    await page.evaluate(() => { window.__pool.replay.seek(0); window.__pool.replay.resume(); });
    const st = await page.evaluate(() => window.__pool.replay.state());
    assert.ok(st.active && st.rate === 0.25 && st.duration > 1, JSON.stringify(st));
    await page.evaluate(() => window.__pool.replay.seek(1));
    await page.waitForFunction(() => !window.__pool.replay.state().active, null, { timeout: 5000 });
    await page.waitForSelector('#replaybtn[aria-pressed=false]');
    assert.deepEqual(await visibleDrawing(), ['play']);
    assert.equal(await page.textContent('#replayrate'), '¼×');
    const back = await centre(page, '.ball[data-id="0"]');
    assert.ok(Math.hypot(back.x - rest.x, back.y - rest.y) < 1, 'live table again');
    // A late failure must never replace a newer confirmation or survive a change of shot.
    await page.evaluate(() => {
      Object.defineProperty(navigator, 'clipboard', {value: {
        writeText() { return new Promise((resolve, reject) => { window.finishCopy = { resolve, reject }; }); }
      }});
    });
    assert.equal(await page.getAttribute('#sharebtn', 'aria-label'), 'Copy last shot link');
    await page.click('#sharebtn');
    await page.evaluate(() => { window.oldCopy = window.finishCopy; });
    await page.click('#sharebtn');
    await page.evaluate(() => { window.finishCopy.resolve(); window.oldCopy.reject(); });
    await page.waitForFunction(() => document.querySelector('#sharenote').textContent.startsWith('Replay link copied'), null, { timeout:2000 });
    await page.click('#spinbtn');
    assert.ok(await page.locator('#pad').isVisible(), 'copy feedback leaves Spin available');
    await page.click('[data-quick="follow"]');
    assert.ok(await page.locator('#sharenote').isVisible());
    await page.click('#dismissshare');
    assert.ok(await page.locator('#sharenote').isHidden());
    assert.ok(await replay.evaluate(el => el === document.activeElement));
    await page.click('#sharebtn');
    await page.click('#replaybtn');
    await page.evaluate(() => window.finishCopy.reject());
    assert.equal(await page.locator('#sharenote').isVisible(), false);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); await srv.close(); }
});

test('replay speeds: a Thumb segmented control whose segments take a finger, 44 px each way, on an upright phone', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const page = await ctx.newPage(); const errors = []; page.on('pageerror', e => errors.push(e.message));
    assert.ok(await page.evaluate(() => matchMedia('(pointer: coarse)').matches));
    await page.goto(srv.url); await page.waitForSelector('.ball[data-id="0"]');
    await page.evaluate(() => window.__pool.ai.setLevel(null));
    for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowUp');
    await page.keyboard.press('Space');
    await page.waitForFunction(() => window.__pool.replay.count() > 0 && window.__pool.model().mode === 'aim', null, { timeout: 30000 });
    await page.evaluate(() => { const r = window.__pool.replay; r.play(undefined, 0.5); r.pause(); });
    await page.waitForSelector('#replay[data-active]');
    for (const id of ['nudgel','nudger','spinbtn']) assert.ok(await page.locator('#' + id).isDisabled(), id);
    // Probe the first and last pixel of a 44 px span around each rate and step.
    const misses = await page.evaluate(() => [...document.querySelectorAll('#replay .rates button, #replay [data-skip]')].flatMap(b => {
      const r = b.getBoundingClientRect(), x0 = Math.round(r.left + r.width/2 - 22), y0 = Math.round(r.top + r.height/2 - 22), cy = r.top + r.height/2, cx = r.left + r.width/2;
      return [[x0, cy], [x0 + 43, cy], [cx, y0], [cx, y0 + 43]].filter(([x, y]) => document.elementFromPoint(x, y) !== b)
        .map(([x, y]) => `${b.dataset.rate ?? b.dataset.skip} misses at (${x}, ${y}), target ${r.left},${r.top} ${r.width}x${r.height}`);
    }));
    assert.deepEqual(misses, []);
    // a tap in the track's padding above a segment picks it
    const half = await page.locator('#replay .rates button[data-rate="0.5"]').boundingBox();
    await page.touchscreen.tap(half.x + half.width/2, half.y - 2);
    assert.equal(await page.getAttribute('#replay .rates button[data-rate="0.5"]', 'aria-pressed'), 'true');
    const scrub = await page.locator('#scrub').boundingBox();
    assert.ok(scrub.height >= 44, `the scrub bar takes a finger: ${scrub.height}`);
    const state = () => page.evaluate(() => window.__pool.replay.state());
    await page.getByRole('button', {name:'Forward a quarter second'}).tap();
    assert.ok(Math.abs((await state()).t - .25) < 1e-9);
    await page.getByRole('button', {name:'Back a quarter second'}).tap();
    assert.equal((await state()).t, 0);
    await page.waitForSelector('[data-skip=ArrowLeft]:disabled');
    const session = await ctx.newCDPSession(page);
    const send = (type, f) => session.send('Input.dispatchTouchEvent', { type,
      touchPoints:f == null ? [] : [{ x:scrub.x + scrub.width*f, y:scrub.y + scrub.height/2 }] });
    await send('touchStart', .2);
    await send('touchMove', .45);
    await send('touchMove', .7);
    assert.ok((await state()).t > 0, 'touch moved the replay');
    await send('touchCancel');
    await page.waitForFunction(() => window.__pool.replay.state().t === 0 && document.querySelector('#scrub').value === '0', null, { timeout:2000 });
    assert.equal(await page.locator('#scrub').evaluate(el => getComputedStyle(el).getPropertyValue('--sp-level')), '0%');
    assert.ok((await state()).paused, 'cancel restores the original pause');
    await page.getByRole('button', { name:'Resume', exact:true }).tap();
    await page.waitForFunction(() => Number(document.querySelector('#scrub').value) > 0);
    await page.getByRole('button', { name:'Pause', exact:true }).tap();
    assert.ok((await state()).paused);
    await page.evaluate(() => {
      window.attempts = [];
      Object.defineProperty(navigator, 'clipboard', {value: {
        async writeText(url) { if (window.attempts.push(url) === 1) throw Error('Refused'); }
      }});
    });
    await page.tap('#morebtn');
    await page.tap('#sharebtn');
    const field = page.locator('#sharelink');
    await field.waitFor();
    assert.match(await page.textContent('#sharenote'), /could not copy/i);
    assert.ok(await field.evaluate(el => el.selectionStart === 0 && el.selectionEnd === el.value.length && el.value.includes('#shot-')));
    assert.ok(await page.locator('#replay').evaluate(el => el.scrollWidth <= el.clientWidth));
    await page.evaluate(() => { window.__pool.replay.link = () => { throw Error('Do not regenerate on retry'); }; });
    await page.tap('#retryshare');
    await field.waitFor({state:'hidden'});
    const attempts = await page.evaluate(() => window.attempts);
    assert.deepEqual(attempts, [attempts[0], attempts[0]]);
    assert.match(await page.textContent('#sharenote'), /Replay link copied/);
    assert.deepEqual(errors, []);
    await ctx.close();
  } finally { await browser.close(); await srv.close(); }
});

test('copy refused after a legal break: Push out clears the entire manual-copy panel', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    for (const [width,height] of [[320,640],[390,844]]) {
      const page = await browser.newPage({ viewport:{width,height}, hasTouch:true, isMobile:true, reducedMotion:'reduce' });
      await page.goto(srv.url + '#play');
      await page.waitForSelector('.game[data-bleed]');
      await page.evaluate(async () => {
        const { createController } = await import('/src/app/controller.js');
        const { controller:c, ai } = window.__pool;
        ai.setLevel(null);
        Object.defineProperty(navigator,'clipboard',{value:{async writeText() { throw Error('Refused'); }}});
        c.restore(createController({game:'nine',seed:9}).snapshot());
        c.setAim(.015);
        c.setPower(.68);
        c.fire();
        while (c.model().mode === 'run') {
          await new Promise(requestAnimationFrame);
          for (let i=0; i<64 && c.model().mode === 'run'; i++) c.tick(.1);
        }
      });
      await page.waitForSelector('#push:not([hidden])', { state: 'attached' });
      await page.keyboard.press('h');
      // The replay panel is this layout's way to the link, and Push out waits while it plays. Press the hidden
      // toolbar button for the case where both show.
      await page.$eval('#sharebtn', button => button.click());
      await page.waitForSelector('#sharelink');
      const button = page.locator('#push');
      const check = async () => {
        await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
        const push = await button.boundingBox(), panel = await page.locator('.right').boundingBox();
        assert.ok(push.height >= 48 && push.y + push.height + 9 <= panel.y + .1, 'full Push out target and gap');
      };
      await check();
      await button.tap();
      await page.waitForSelector('#push[aria-pressed=true]', {timeout:2000});
      await page.tap('#retryshare');
      await check();
      await page.close();
    }
  } finally { await browser.close(); await srv.close(); }
});
