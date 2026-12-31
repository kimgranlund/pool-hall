// The ring round a tap on bare cloth (src/input/ring.js): its middle answers each sign, and the speed sign starts a pull too.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve } from './serve.js';

test('ring: speed, aim and English each answer in the middle; the speed sign pulls and shoots', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    for (const [width, height] of [[428, 926], [375, 667]]) {
      const ctx = await browser.newContext({ viewport: { width, height }, isMobile: true, hasTouch: true });
      const page = await ctx.newPage(); /** @type {string[]} */ const errors = []; page.on('pageerror', e => errors.push(e.message));
      await page.goto(srv.url + '?bleed#play'); await page.waitForSelector('.ball[data-id="0"]');
      await page.evaluate(() => window.__pool.ai.setLevel(null)); await page.waitForTimeout(300);
      const read = () => page.evaluate(async () => { for (let i = 0; i < 2; i++) await new Promise(requestAnimationFrame); const m = window.__pool.model(); return { mode: m.mode, phi: m.stroke.phi, a: m.stroke.a, b: m.stroke.b, says: document.querySelector('#pullbtn').innerText.replace(/\s+/g, ' ').trim(), steps: !!document.querySelector('#stroke-actions').getClientRects().length }; });
      const open = async () => { await page.touchscreen.tap(width/2, Math.round(height*.45)); await page.waitForSelector('.game[data-ring][data-controls=shown]'); await page.waitForTimeout(200); };
      await open(); let s = await read(); assert.equal(s.says, 'Pull to shoot'); assert.equal(s.steps, false);

      // an arrow: how far the aim turned since the first tap, and how much of the ball is hit
      const phi = s.phi;
      for (let i = 0; i < 3; i++) await page.tap('#ringleft');
      s = await read(); assert.match(s.says, /^0\.15° left \d+% of the 1$/); assert.ok(Math.abs(s.phi - phi - .15*Math.PI/180) < 1e-9);
      for (let i = 0; i < 5; i++) await page.tap('#ringright');
      assert.match((await read()).says, /^0\.10° right/);
      await page.locator('#ringleft').press('Enter'); assert.match((await read()).says, /^0\.05° right/, 'and from a keyboard');

      // the speed sign: the gauge, with the steps for a hand that cannot drag; again closes it
      await page.tap('#ringspeed'); s = await read(); assert.equal(s.says, '0 mph'); assert.ok(s.steps);
      await page.tap('#morepower'); assert.match((await read()).says, /^\d\.\d mph$/);
      await page.tap('#lesspower'); await page.tap('#ringspeed'); s = await read(); assert.equal(s.says, 'Pull to shoot'); assert.equal(s.steps, false);

      // English: a tap puts the tip there, a drag stops at the grip limit, arrows move it, and the sign again closes the face
      await page.tap('#ringspin'); const f = /** @type {{ x: number, y: number, width: number }} */ (await page.locator('#ringface').boundingBox()), w = f.width;
      assert.ok(await page.locator('#pullbtn').isHidden());
      await page.touchscreen.tap(f.x + w*.6, f.y + w*.65); s = await read();
      assert.ok(Math.abs(s.a - .2) < .02 && Math.abs(s.b + .3) < .02, JSON.stringify(s));
      const dot = /** @type {{ x: number, y: number, width: number }} */ (await page.locator('#ringdot').boundingBox());
      assert.ok(Math.hypot(dot.x + dot.width/2 - f.x - w*.6, dot.y + dot.width/2 - f.y - w*.65) < 2, 'the tip shows under the finger');
      await page.locator('#ringx').press('ArrowLeft'); assert.ok((await read()).a < s.a);
      const cdp = await ctx.newCDPSession(page), touch = (/** @type {string} */ type, x = 0, y = 0) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
      await touch('touchStart', f.x + w/2, f.y + w/2); await touch('touchMove', f.x + w*.95, f.y + w/2); await touch('touchEnd');
      s = await read(); assert.ok(s.a > .4 && Math.hypot(s.a, s.b) <= .5 + 1e-9, JSON.stringify(s));
      await page.tap('#ringspin'); assert.ok(await page.locator('#pullbtn').isVisible());

      // the speed sign pressed and pulled loads the stroke; back at the start calls it off; out again and let go shoots
      const at = async () => { const b = /** @type {{ x: number, y: number }} */ (await page.locator('#ringspeed').boundingBox()); return [b.x + 24, b.y + 24]; };
      let [x, y] = await at();
      await touch('touchStart', x, y); await touch('touchMove', x, y - 40); await touch('touchMove', x, y - 70);
      s = await read(); assert.equal(s.mode, 'pull'); assert.match(s.says, /mph$/);
      await touch('touchMove', x, y - 2); assert.equal((await read()).says, 'Cancel'); await touch('touchEnd'); assert.equal((await read()).mode, 'aim');
      await open(); assert.equal((await read()).says, 'Pull to shoot', 'opened again, it starts afresh');
      await page.tap('#ringspin'); [x, y] = await at();   // also straight from the face
      await touch('touchStart', x, y); await touch('touchMove', x, y - 40); await touch('touchMove', x, y - 70); await touch('touchEnd');
      assert.equal((await read()).mode, 'run');
      assert.deepEqual(errors, []); await ctx.close();
    }
  } finally { await browser.close(); await srv.close(); }
});
