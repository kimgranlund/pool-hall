// The full-bleed layout (docs/mobile-full-bleed.md, step 1): in player mode on an upright touch phone, on by default (Settings turns it off), the
// turned table fills the screen, cut at the back of the side cushions, or at the back of the end cushions on a short screen.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve } from './serve.js';
import { aimAt, centre } from './ui.js';

/** @param {import('playwright').Browser} browser @param {string} url @param {number} w @param {number} h @param {boolean} [touch] */
async function open(browser, url, w, h, touch = true) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: touch, hasTouch: touch });
  const page = await ctx.newPage(); const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto(url); await page.waitForSelector('.ball[data-id="0"]');
  await page.evaluate(() => window.__pool.ai.setLevel(null));
  await page.waitForTimeout(200);
  return { ctx, page, errors };
}
/** @param {import('playwright').Page} page */
const state = page => page.evaluate(() => {
  const g = document.querySelector('.game'), c = document.querySelector('.cloth').getBoundingClientRect();
  return { bleed: g.hasAttribute('data-bleed'), cloth: { l: c.left, r: c.right, t: c.top, b: c.bottom },
    noseTop: parseFloat(g.style.getPropertyValue('--nose-top')), noseBottom: parseFloat(g.style.getPropertyValue('--nose-bottom')) };
});

test('full bleed: the screen cuts the table at the cushions on six phone sizes', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    for (const [w, h] of [[440, 956], [393, 852], [375, 812], [375, 667], [440, 780], [360, 640]]) {
      const { ctx, page, errors } = await open(browser, srv.url + '?bleed#play', w, h);
      const s = await state(page);
      assert.ok(s.bleed, `${w}x${h}: full bleed`);
      const byWidth = h/w >= 2.64/1.37;
      if (byWidth) {   // the side cushions' backs at the screen's sides, the whole length on screen
        assert.ok(Math.abs(s.cloth.l) <= 1 && Math.abs(s.cloth.r - w) <= 1, `${w}x${h}: cloth ${s.cloth.l}..${s.cloth.r} spans the width`);
        assert.ok(s.cloth.t > 0 && s.cloth.b < h, `${w}x${h}: the end cushions on screen`);
      } else {         // too short: the end cushions' backs at the top and bottom, side wood showing evenly
        assert.ok(Math.abs(s.cloth.t) <= 1 && Math.abs(s.cloth.b - h) <= 1, `${w}x${h}: cloth ${s.cloth.t}..${s.cloth.b} spans the height`);
        assert.ok(s.cloth.l > 0 && Math.abs(s.cloth.l - (w - s.cloth.r)) <= 1, `${w}x${h}: side wood even, ${s.cloth.l} and ${w - s.cloth.r}`);
      }
      assert.ok(s.noseTop > 0 && s.noseBottom < h && s.noseBottom > s.noseTop, `${w}x${h}: noses on screen, ${s.noseTop}..${s.noseBottom}`);
      // every pocket mark keeps at least 28 px on screen to press, across and down (MARK_SHOW; WCAG 2.5.8 asks for 24)
      const marks = await page.evaluate(() => [...document.querySelectorAll('.pmark')].map(e => { e.style.display = 'block'; const r = e.getBoundingClientRect(); e.style.display = 'none'; return { l: r.left, r: r.right, t: r.top, b: r.bottom }; }));
      for (const m of marks) {
        const across = Math.min(m.r, w) - Math.max(m.l, 0), downward = Math.min(m.b, h) - Math.max(m.t, 0);
        assert.ok(across >= 27.5 && downward >= 27.5, `${w}x${h}: a pocket mark shows ${across.toFixed(1)} x ${downward.toFixed(1)} px`);
      }
      // the rules text is still a live region for screen readers
      assert.equal(await page.locator('#status[role=status]').count(), 1);
      // the chrome is hidden, and nothing below the game shows
      for (const sel of ['.toolbar', '.right', '#trays']) assert.equal(await page.locator(sel).isVisible(), false, `${w}x${h}: ${sel} hidden`);
      assert.deepEqual(errors, []);
      await ctx.close();
    }
  } finally { await browser.close(); await srv.close(); }
});

test('full bleed: a drag turns the aim to the target', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const { ctx, page } = await open(browser, srv.url + '?bleed#play', 440, 956);
    const one = await centre(page, '.ball[data-id="1"]');
    await aimAt(page, one.x, one.y);
    const m = await page.evaluate(() => window.__pool.model());
    const c0 = m.balls.find(b => b.id === 0), b1 = m.balls.find(b => b.id === 1);
    let d = Math.abs(m.stroke.phi - Math.atan2(b1.y - c0.y, b1.x - c0.x)) % (2*Math.PI); d = Math.min(d, 2*Math.PI - d);
    assert.ok(d < 0.02, `aim off by ${d.toFixed(3)} rad`);
    await ctx.close();
  } finally { await browser.close(); await srv.close(); }
});

test('full bleed: only in player mode, on an upright touch phone', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    for (const [name, url, w, h, touch] of /** @type {[string, string, number, number, boolean][]} */ ([
      ['not player mode', '?bleed', 440, 956, true],
      ['no touch', '?bleed#play', 440, 956, false], ['on its side', '?bleed#play', 956, 440, true], ['a tablet', '?bleed#play', 768, 1024, true],
      ['wider than a phone, tall', '?bleed#play', 500, 1000, true], ['a phone, too squat', '?bleed#play', 440, 660, true]])) {
      const { ctx, page } = await open(browser, srv.url + url, w, h, touch);
      assert.equal((await state(page)).bleed, false, name);
      await ctx.close();
    }
    // leaving player mode leaves full bleed
    const { ctx, page } = await open(browser, srv.url + '?bleed#play', 440, 956);
    assert.ok((await state(page)).bleed);
    await page.keyboard.press('Backslash'); await page.waitForTimeout(200);
    assert.equal((await state(page)).bleed, false, 'player mode off');
    await ctx.close();
  } finally { await browser.close(); await srv.close(); }
});

test('full bleed: on by default on a phone; the Settings choice turns it off, and this device remembers it', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const { ctx, page } = await open(browser, srv.url + '#play', 440, 956);
    assert.ok((await state(page)).bleed, 'on by default');
    assert.ok(await page.isChecked('#bleedset'));
    const pick = async (/** @type {boolean} */ on) => {
      if ((await state(page)).bleed) await page.keyboard.press('h');   // in full bleed the toolbar shows after a tap or H
      await page.click('#settingsbtn'); await page.setChecked('#bleedset', on); await page.click('#closesettings'); await page.waitForTimeout(200);
    };
    await pick(false);
    assert.equal((await state(page)).bleed, false, 'off from Settings');
    await page.reload(); await page.waitForSelector('.ball[data-id="0"]'); await page.waitForTimeout(200);
    assert.equal((await state(page)).bleed, false, 'off remembered after a reload');
    assert.equal(await page.isChecked('#bleedset'), false);
    await pick(true);
    assert.ok((await state(page)).bleed, 'on again from Settings');
    await page.reload(); await page.waitForSelector('.ball[data-id="0"]'); await page.waitForTimeout(200);
    assert.ok((await state(page)).bleed, 'on remembered');
    await ctx.close();
  } finally { await browser.close(); await srv.close(); }
});

test('full bleed: the controls bring spin and power, and the power bar shoots', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const { ctx, page, errors } = await open(browser, srv.url + '#play', 440, 956);
    assert.ok((await state(page)).bleed);
    assert.equal(await page.locator('#power').isVisible(), false, 'hidden with the controls');
    await page.keyboard.press('h'); await page.waitForTimeout(300);
    assert.ok(await page.locator('#power').isVisible() && await page.locator('#pad').isVisible(), 'spin and power show with the controls');
    const bar = await page.locator('#power').boundingBox(), tb = await page.locator('.toolbar').boundingBox();
    assert.ok(bar.y + bar.height <= tb.y, 'the shot controls sit above the toolbar');
    await page.evaluate(() => window.__pool.controller.setTip(0.3, 0));
    await page.mouse.move(bar.x + bar.width/2, bar.y + 4); await page.mouse.down();
    await page.mouse.move(bar.x + bar.width/2, bar.y + bar.height*0.4, { steps: 4 });
    await page.mouse.up();
    assert.equal(await page.evaluate(() => window.__pool.model().mode), 'run', 'the release shoots');
    assert.deepEqual(errors, []);
    await ctx.close();
  } finally { await browser.close(); await srv.close(); }
});

test('full bleed: a size change waits until the pointer lifts', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const { ctx, page } = await open(browser, srv.url + '?bleed#play', 440, 956);
    const tag = () => page.evaluate(() => document.querySelector('.cloth').dataset.t ??= String(Math.random()));
    const before = await tag();
    await page.mouse.move(220, 400); await page.mouse.down();
    await page.setViewportSize({ width: 440, height: 900 }); await page.waitForTimeout(300);
    assert.equal(await page.evaluate(() => document.querySelector('.cloth').dataset.t), before, 'not rebuilt under the finger');
    await page.mouse.up(); await page.waitForTimeout(300);
    assert.equal(await page.evaluate(() => document.querySelector('.cloth').dataset.t), undefined, 'rebuilt once the pointer lifted');
    const s = await state(page);
    assert.ok(Math.abs(s.cloth.l) <= 1 && Math.abs(s.cloth.r - 440) <= 1 && s.cloth.b < 900, 'fitted to the new size');
    // a pointerup that never comes (a context menu, a system gesture) holds nothing once the window loses focus
    await tag();
    await page.evaluate(() => { dispatchEvent(new PointerEvent('pointerdown', { pointerId: 77 })); });
    await page.setViewportSize({ width: 440, height: 956 }); await page.waitForTimeout(300);
    assert.ok(await page.evaluate(() => document.querySelector('.cloth').dataset.t), 'held while the stray pointer is down');
    await page.evaluate(() => dispatchEvent(new Event('blur'))); await page.waitForTimeout(300);
    assert.equal(await page.evaluate(() => document.querySelector('.cloth').dataset.t), undefined, 'rebuilt after blur');
    // viewport-fit=cover only while in full bleed
    assert.match(await page.locator('meta[name=viewport]').getAttribute('content'), /viewport-fit=cover/);
    await page.keyboard.press('Backslash'); await page.waitForTimeout(200);
    assert.doesNotMatch(await page.locator('meta[name=viewport]').getAttribute('content'), /viewport-fit/);
    await ctx.close();
  } finally { await browser.close(); await srv.close(); }
});

/** Two fingers down and up together, by the DevTools touch events. @param {import('playwright').Page} page */
async function twoFingers(page, x, y) {
  const cdp = await page.context().newCDPSession(page);
  // the first finger, then a second beside it, then each lifts in turn: a pointerdown and a pointerup for each
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 1 }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 1 }, { x: x + 60, y, id: 2 }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [{ x, y, id: 1 }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}
/** A finger drag, by the DevTools touch events. @param {import('playwright').Page} page */
async function fingerDrag(page, x, y, dx, dy) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  for (let i = 1; i <= 4; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + dx*i/4, y: y + dy*i/4 }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

test('full bleed: a tap shows and hides the controls; aiming, two fingers and pocket marks do not', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const { ctx, page, errors } = await open(browser, srv.url + '?bleed#play', 440, 956);
    await page.evaluate(() => localStorage.removeItem('pool.tapHint')); await page.reload(); await page.waitForSelector('.ball[data-id="0"]');
    await page.evaluate(() => window.__pool.ai.setLevel(null)); await page.waitForTimeout(500);   // past the controls' 160 ms fade-out on entering full bleed
    const controls = () => page.evaluate(() => document.querySelector('.game').dataset.controls ?? 'hidden');
    const bar = () => page.locator('.toolbar').isVisible();
    assert.equal(await controls(), 'hidden'); assert.equal(await bar(), false);
    assert.ok(await page.locator('#taphint').isVisible(), 'the first-run hint shows');
    // the opening rack has ball in hand: a tap on the cue ball opens the spin face, not the controls, and leaves the hint up;
    // a tap on the cloth then closes the face and does nothing else
    const cue = await centre(page, '.ball[data-id="0"]');
    await page.touchscreen.tap(cue.x, cue.y); await page.waitForTimeout(250);
    assert.equal(await controls(), 'hidden', 'a tap on the cue ball does not toggle the controls');
    assert.equal(await page.evaluate(() => document.querySelector('.game').dataset.face), 'open', 'it opens the spin face');
    assert.ok(await page.locator('#taphint').isVisible(), 'and the hint stays until a tap');
    { const f = await page.locator('.right').boundingBox(); await page.touchscreen.tap(220, f.y > 478 ? 150 : 850); await page.waitForTimeout(250); }
    assert.equal(await page.evaluate(() => document.querySelector('.game').dataset.face ?? 'closed'), 'closed', 'a tap elsewhere closes the face');
    assert.equal(await controls(), 'hidden', 'and only closes it');
    await page.touchscreen.tap(220, 600); await page.waitForTimeout(250);
    assert.equal(await controls(), 'shown', 'a tap shows them');
    assert.ok(await bar() && await page.locator('#scoreline').isVisible(), 'toolbar and score line visible');
    assert.equal(await page.locator('#taphint').isVisible(), false, 'the hint is gone after the first tap');
    assert.equal(await page.locator('#ctrlbtn').getAttribute('aria-expanded'), 'true');
    await page.touchscreen.tap(220, 600); await page.waitForTimeout(250);
    assert.equal(await controls(), 'hidden', 'a second tap hides them');
    // a finger drag of 12 px aims and does not toggle; with the controls shown, it hides them
    await page.touchscreen.tap(220, 600); await page.waitForTimeout(250);
    const phi = await page.evaluate(() => window.__pool.model().stroke.phi);
    await fingerDrag(page, 120, 400, 12, 0); await page.waitForTimeout(250);
    assert.notEqual(await page.evaluate(() => window.__pool.model().stroke.phi), phi, 'the drag aimed');
    assert.equal(await controls(), 'hidden', 'aiming hides the controls');
    // a finger wobbling 6 px is still a tap and leaves the aim alone (a mouse would aim at 4 px)
    const phi2 = await page.evaluate(() => window.__pool.model().stroke.phi);
    await fingerDrag(page, 120, 400, 6, 0); await page.waitForTimeout(250);
    assert.equal(await page.evaluate(() => window.__pool.model().stroke.phi), phi2, 'a 6 px wobble does not aim');
    assert.equal(await controls(), 'shown', 'and it counts as a tap');
    // two fingers are a gesture, not a tap: counted by every change of the attribute, from shown
    assert.equal(await controls(), 'shown');
    await page.evaluate(() => { window.__flips = 0; new MutationObserver(() => window.__flips++).observe(document.querySelector('.game'), { attributes: true, attributeFilter: ['data-controls'] }); });
    await twoFingers(page, 150, 500); await page.waitForTimeout(250);
    assert.equal(await page.evaluate(() => window.__flips), 0, 'two fingers do not toggle');
    // a finger on the toolbar (another pointer on the page) and then a tap on the table: not a tap while the first is down
    const cdp = await page.context().newCDPSession(page);
    const undo = await centre(page, '#undo');
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: undo.x, y: undo.y, id: 1 }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: undo.x, y: undo.y, id: 1 }, { x: 200, y: 500, id: 2 }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [{ x: undo.x, y: undo.y, id: 1 }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.waitForTimeout(250);
    assert.equal(await page.evaluate(() => window.__flips), 0, 'a tap with another finger down elsewhere does not toggle');
    await page.touchscreen.tap(220, 600); await page.waitForTimeout(250);
    assert.equal(await controls(), 'hidden');
    // a finger on a side pocket's mark calls the pocket and does not toggle, even where the screen cuts the mark (14.1 shows the marks)
    await page.evaluate(() => window.__pool.controller.newGame('straight')); await page.waitForTimeout(300);
    const mark = await page.evaluate(() => { const r = document.querySelector('.pmark[data-pocket="4"]').getBoundingClientRect(); return { x: Math.min(r.right, innerWidth) - 6, y: r.top + r.height/2 }; });   // near the edge, where emulated touch retargets to the cushion
    await page.touchscreen.tap(mark.x, mark.y); await page.waitForTimeout(250);
    assert.equal(await page.evaluate(() => window.__pool.model().picks.pocket), 4, 'the pocket is called');
    assert.equal(await controls(), 'hidden', 'a pocket mark does not toggle');
    // a touch that the browser retargets to the cushion beside the mark still calls the pocket (found by position)
    await page.evaluate(() => window.__pool.controller.callPocket(4));   // the same pocket again clears the call
    assert.equal(await page.evaluate(() => window.__pool.model().picks.pocket), null);
    await page.evaluate(() => {
      const r = document.querySelector('.pmark[data-pocket="4"]').getBoundingClientRect(), x = r.left + r.width/2 - 4, y = r.top + r.height/2;
      const cushion = document.querySelector('.cushion'), o = { pointerId: 9, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y, button: 0, bubbles: true };
      cushion.dispatchEvent(new PointerEvent('pointerdown', o)); cushion.dispatchEvent(new PointerEvent('pointerup', o));
    });
    await page.waitForTimeout(150);
    assert.equal(await page.evaluate(() => window.__pool.model().picks.pocket), 4, 'a retargeted touch calls the pocket');
    assert.equal(await controls(), 'hidden', 'and does not toggle');
    // H and the Game controls button do the same as a tap
    await page.keyboard.press('h'); await page.waitForTimeout(100);
    assert.equal(await controls(), 'shown', 'H shows them');
    await page.keyboard.press('h'); await page.waitForTimeout(100);
    assert.equal(await controls(), 'hidden', 'H hides them');
    await page.locator('#ctrlbtn').focus();
    const btn = await page.locator('#ctrlbtn').boundingBox();
    assert.ok(btn && btn.width > 40, 'the button shows when it has focus');
    await page.keyboard.press('Enter'); await page.waitForTimeout(100);
    assert.equal(await controls(), 'shown', 'the button shows them');
    assert.deepEqual(errors, []);
    await ctx.close();
  } finally { await browser.close(); await srv.close(); }
});

test('full bleed: a finger pulls back on the cue stick to shoot; back to the start calls it off', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const { ctx, page, errors } = await open(browser, srv.url + '#play', 440, 956);
    // screen point d px behind the cue ball along the drawn cue, and the screen direction of "back"
    const behind = (/** @type {number} */ d) => page.evaluate(d => {
      const p = /** @type {any} */ (window).__pool, c = p.controller, cue = c.cuePos(), [dx, dy] = c.aimDir();
      const b = document.querySelector('.ball[data-id="0"]').getBoundingClientRect(), sx = b.x + b.width/2, sy = b.y + b.height/2;
      const w0 = p.toWorld(sx, sy), wx = p.toWorld(sx + 1, sy), wy = p.toWorld(sx, sy + 1);
      const a = wx[0] - w0[0], bb = wy[0] - w0[0], cc = wx[1] - w0[1], dd = wy[1] - w0[1], det = a*dd - bb*cc;
      let ux = (dd*-dx - bb*-dy)/det, uy = (-cc*-dx + a*-dy)/det; const n = Math.hypot(ux, uy); ux /= n; uy /= n;
      return { x: sx + ux*d, y: sy + uy*d, ux, uy, cue };
    }, d);
    const cdp = await page.context().newCDPSession(page);
    const touch = async (/** @type {string} */ type, /** @type {number} */ x, /** @type {number} */ y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
    const mode = () => page.evaluate(() => window.__pool.model().mode);
    const phi0 = await page.evaluate(() => window.__pool.model().stroke.phi);
    // pulled back 60 px and returned to the start: no shot
    { const s = await behind(60);
      await touch('touchStart', s.x, s.y);
      for (let i = 1; i <= 4; i++) await touch('touchMove', s.x + s.ux*15*i, s.y + s.uy*15*i);
      assert.equal(await mode(), 'pull', 'pulling back loads a stroke');
      assert.ok(await page.evaluate(() => window.__pool.model().stroke.pull) > 0.05, 'power loads with the pull');
      for (let i = 3; i >= 0; i--) await touch('touchMove', s.x + s.ux*15*i, s.y + s.uy*15*i);
      await touch('touchEnd', 0, 0);
      assert.equal(await mode(), 'aim', 'back to the start calls it off'); }
    // a finger beside the cue, off it, turns the aim instead
    { const s = await behind(60), x = s.x - s.uy*40, y = s.y + s.ux*40;
      await fingerDrag(page, x, y, s.ux*60, s.uy*60);
      assert.equal(await mode(), 'aim', 'a drag off the cue does not stroke');
      await page.evaluate(p => window.__pool.controller.setAim(p), phi0); }
    // pulled back and let go: the shot runs along the aim it had
    { const s = await behind(60);
      await fingerDrag(page, s.x, s.y, s.ux*80, s.uy*80);
      const m = await page.evaluate(() => { const m = window.__pool.model(); return { mode: m.mode, phi: m.stroke.phi }; });
      assert.ok(m.mode === 'run' && Math.abs(m.phi - phi0) < 1e-9, `release shoots along the aim: ${m.mode}, ${m.phi} vs ${phi0}`); }
    assert.deepEqual(errors, []);
    await ctx.close();
  } finally { await browser.close(); await srv.close(); }
});

test('full bleed: hidden controls take no presses and no focus', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const { ctx, page } = await open(browser, srv.url + '?bleed#play', 440, 956);
    // a tap where the hidden toolbar sits reaches the table (it toggles) instead of a button
    const r = await page.evaluate(() => { const b = document.querySelector('#undo').getBoundingClientRect(); return { x: b.left + b.width/2, y: b.top + b.height/2 }; });
    const hit = await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.closest('.toolbar') ? 'toolbar' : 'table', r);
    assert.equal(hit, 'table', 'the hidden toolbar is not hit');
    await page.locator('#undo').focus();
    assert.notEqual(await page.evaluate(() => document.activeElement?.id), 'undo', 'a hidden button takes no focus');
    // outside full bleed, H does nothing and the button does not show
    await page.keyboard.press('Backslash'); await page.waitForTimeout(200);
    await page.keyboard.press('h');
    assert.equal(await page.evaluate(() => document.querySelector('.game').dataset.controls ?? 'none'), 'none');
    assert.equal(await page.locator('#ctrlbtn').isVisible(), false);
    await ctx.close();
  } finally { await browser.close(); await srv.close(); }
});

test('full bleed: a tap on the cue ball opens the spin face beside it; named spins set the tip; a tap outside closes it', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const { ctx, page, errors } = await open(browser, srv.url + '#play', 440, 956);
    const face = () => page.evaluate(() => document.querySelector('.game').dataset.face ?? 'closed');
    const tip = () => page.evaluate(() => { const s = window.__pool.model().stroke; return [s.a, s.b]; });
    /** The face and the cue ball on screen, and whether they overlap. */
    const boxes = () => page.evaluate(() => {
      const R = (/** @type {Element} */ e) => { const r = e.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom }; };
      const f = R(document.querySelector('.right')), b = R(document.querySelector('.ball[data-id="0"]'));
      return { f, b, over: f.l < b.r && b.l < f.r && f.t < b.b && b.t < f.b, inside: f.l >= 0 && f.t >= 0 && f.r <= innerWidth && f.b <= innerHeight };
    });
    const openFace = async () => { const c = await centre(page, '.ball[data-id="0"]'); await page.touchscreen.tap(c.x, c.y); await page.waitForTimeout(250); };

    await openFace();
    assert.equal(await face(), 'open', 'a tap on the cue ball opens the face');
    assert.ok(await page.locator('#pad').isVisible() && await page.locator('#quick').isVisible(), 'the spin control and the named spins show');
    assert.equal(await page.locator('#power').isVisible(), false, 'the power bar stays with the controls');
    { const b = await boxes(); assert.ok(!b.over && b.inside, `the face is on screen and clear of the ball: ${JSON.stringify(b)}`); }
    // the jump cue's zone shows on the cue-angle dial
    assert.match(await page.evaluate(() => getComputedStyle(document.querySelector('#angle .jz')).backgroundImage), /conic-gradient/);
    assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('#sbwrap')).getPropertyValue('--j0').trim()), '25deg');

    // named spins: one tap sets the first step, a second tap goes stronger, Stop is the centre
    const quick = async (/** @type {string} */ q) => { const c = await centre(page, `#quick [data-quick="${q}"]`); await page.touchscreen.tap(c.x, c.y); await page.waitForTimeout(80); };
    await quick('follow'); assert.deepEqual(await tip(), [0, 0.25], 'Follow');
    await quick('follow'); assert.deepEqual(await tip(), [0, 0.45], 'Follow again: stronger');
    await quick('draw'); assert.deepEqual(await tip(), [0, -0.25], 'Draw');
    await quick('right'); assert.deepEqual(await tip(), [0.25, 0], 'Right');
    await quick('stop'); assert.deepEqual(await tip(), [0, 0], 'Stop');
    assert.equal(await face(), 'open', 'the named spins leave the face open');
    // a finger on the face's ball puts the tip there
    { const p = await page.locator('#pad').boundingBox(); await page.touchscreen.tap(p.x + p.width*0.75, p.y + p.height/2); await page.waitForTimeout(80); }
    { const [a, b] = await tip(); assert.ok(a > 0.2 && Math.abs(b) < 0.05, `a tap right of centre on the face sets right english: ${a}, ${b}`); }

    // a tap on the cloth away from the face closes it, and does not show the controls
    const set = await tip();
    { const b = await boxes(), y = b.f.t > 478 ? 150 : 850; await page.touchscreen.tap(220, y); await page.waitForTimeout(250); }
    assert.equal(await face(), 'closed', 'a tap outside closes the face');
    assert.equal(await page.evaluate(() => document.querySelector('.game').dataset.controls ?? 'hidden'), 'hidden');
    assert.deepEqual(await tip(), set, 'the tip set on the face stays');
    // Escape closes it too
    await openFace(); await page.keyboard.press('Escape'); await page.waitForTimeout(80);
    assert.equal(await face(), 'closed', 'Escape closes the face');

    // the cue ball by either end of the table: the face opens on the side with room and never covers the ball
    for (const end of ['near', 'far']) {
      await page.evaluate(end => {
        const c = window.__pool.controller, s = c.snapshot(), L = window.__pool.model().params.L;
        c.restore({ ...s, balls: s.balls.map(b => b.id === 0 ? { ...b, on: true, x: end === 'near' ? 0.12 : L - 0.12, y: 0.4 } : b), match: { ...s.match, inHand: null, winner: null, choice: null } });
      }, end);
      await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
      await openFace();
      assert.equal(await face(), 'open', `${end} end: the face opens`);
      const b = await boxes(); assert.ok(!b.over && b.inside, `${end} end: on screen and clear of the ball: ${JSON.stringify(b)}`);
      await page.keyboard.press('Escape');
    }

    // an aim drag that starts on the cue ball turns the aim and opens nothing
    { const c = await centre(page, '.ball[data-id="0"]'), phi = await page.evaluate(() => window.__pool.model().stroke.phi);
      await fingerDrag(page, c.x + 40, c.y, 0, 60);
      assert.equal(await face(), 'closed', 'a drag is no tap');
      assert.notEqual(await page.evaluate(() => window.__pool.model().stroke.phi), phi, 'it aims'); }
    assert.deepEqual(errors, []);
    await ctx.close();
  } finally { await browser.close(); await srv.close(); }
});

test('full bleed: with ball in hand a drag on the cue ball moves it, and a tap leaves it where it is', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const { ctx, page, errors } = await open(browser, srv.url + '#play', 440, 956);
    const pos = () => page.evaluate(() => window.__pool.controller.cuePos());
    assert.ok(await page.evaluate(() => window.__pool.controller.grabs(...window.__pool.controller.cuePos())), 'the break has ball in hand');
    const p0 = await pos(), c = await centre(page, '.ball[data-id="0"]');
    await page.touchscreen.tap(c.x + 3, c.y + 3); await page.waitForTimeout(250);
    assert.deepEqual(await pos(), p0, 'a tap does not move the ball toward the finger');
    await page.keyboard.press('Escape');
    await fingerDrag(page, c.x, c.y, 30, 0);
    const p1 = await pos();
    assert.ok(Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) > 0.02, `a drag places it: ${p0} to ${p1}`);
    assert.equal(await page.evaluate(() => document.querySelector('.game').dataset.face ?? 'closed'), 'closed', 'and opens no face');
    assert.deepEqual(errors, []);
    await ctx.close();
  } finally { await browser.close(); await srv.close(); }
});
