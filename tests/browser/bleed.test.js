// The full-bleed layout (docs/mobile-full-bleed.md, step 1): in player mode on an upright touch phone, on by default (Settings turns it off), the
// turned table fills the screen, cut at the back of the side cushions, or at the back of the end cushions on a short screen.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve } from './serve.js';
import { aimAt, cancelTouch, centre, settingTab, showShotControls } from './ui.js';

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

// Use an off-line aim and a non-centre tip. A reset to the rack defaults would
// otherwise look like a successful cancellation.
async function checkInterruptedDrags(page, touch) {
  assert.equal(await page.evaluate(() => matchMedia('(pointer: coarse)').matches), touch);
  await page.evaluate(() => {
    const c = window.__pool.controller;
    c.setAim(.123); c.setTip(.08, -.11); c.setElevation(13);
  });
  const read = () => page.evaluate(() => {
    const c = window.__pool.controller, m = c.model();
    return { mode:m.mode, cue:c.cuePos(), ...m.stroke };
  });
  const start = await read(), cue = await centre(page, '.ball[data-id="0"]'), cloth = await centre(page, '#table');
  const cdp = touch && await page.context().newCDPSession(page);
  const cases = [
    ['Aim', 'phi', cloth, []],
    ['Placement', 'cue', cue, []],
    ['Spin', 'a', cloth, ['ControlOrMeta', 'Shift']],
    ['Cue angle', 'theta', cloth, ['v']]
  ];
  for (const [name, field, { x, y }, keys] of cases) {
    if (cdp && keys.length) continue;
    for (const key of keys) await page.keyboard.down(key);
    if (cdp) {
      await cdp.send('Input.dispatchTouchEvent', { type:'touchStart', touchPoints:[{ x, y }] });
      for (const dx of [17, 32, 47]) await cdp.send('Input.dispatchTouchEvent', { type:'touchMove', touchPoints:[{ x:x + dx, y }] });
    } else {
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x - 35, y - 41, { steps:4 });
    }
    const during = await read();
    assert.notDeepEqual(during[field], start[field], name + ' must actually change');
    if (cdp) {
      await cancelTouch(page, cdp);
    } else {
      await page.keyboard.press('Escape');
      await page.mouse.move(x + 10, y + 12);
      await page.mouse.up();
      for (const key of keys.reverse()) await page.keyboard.up(key);
    }
    assert.deepEqual(await read(), start, name + ' restores the exact position and stroke');
    assert.equal(await page.textContent('#status'), name + ' cancelled.');
  }
  if (cdp) await cdp.detach();
}

test('full bleed: a drag turns the aim to the target and interrupted table drags roll back', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const { ctx, page, errors } = await open(browser, srv.url + '?bleed#play', 440, 956);
    const one = await centre(page, '.ball[data-id="1"]');
    await aimAt(page, one.x, one.y);
    const m = await page.evaluate(() => window.__pool.model());
    const c0 = m.balls.find(b => b.id === 0), b1 = m.balls.find(b => b.id === 1);
    let d = Math.abs(m.stroke.phi - Math.atan2(b1.y - c0.y, b1.x - c0.x)) % (2*Math.PI); d = Math.min(d, 2*Math.PI - d);
    assert.ok(d < 0.02, `aim off by ${d.toFixed(3)} rad`);
    await checkInterruptedDrags(page, true);
    assert.deepEqual(errors, []);
    await ctx.close();
    const desktop = await open(browser, srv.url + '#play', 1280, 800, false);
    await checkInterruptedDrags(desktop.page, false);
    assert.deepEqual(desktop.errors, []);
    await desktop.ctx.close();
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
      if ((await state(page)).bleed) { await page.keyboard.press('h'); await page.click('#menubtn'); await page.click('[data-menu=settings]'); }   // in full bleed the Menu shows after a tap or H
      else await page.click('#settingsbtn'); await settingTab(page, '#bleedset'); await page.setChecked('#bleedset', on); await page.click('#closesettings'); await page.waitForTimeout(200);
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

/** Wait until the controls' fades have ended, to measure where things come to rest: on a loaded machine one can outlast any fixed wait. @param {import('playwright').Page} page */
const settled = page => page.evaluate(async () => {
  for (let i = 0; i < 2; i++) await new Promise(requestAnimationFrame);
  await Promise.all(document.getAnimations().filter(a => a instanceof CSSTransition).map(a => a.finished.catch(() => {})));
});

// Check the painted layout in one frame, including the panel border in the inset.
async function checkPhoneLayout(page, selectors, panelContent) {
  if (panelContent) await page.waitForFunction(() => getComputedStyle(document.querySelector('.right')).opacity === '1', null, { timeout: 2000 });
  await settled(page);
  const rects = await page.evaluate(names => Object.fromEntries(names.map(name => {
    const el = document.querySelector(name);
    return [name, el?.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) && el.getBoundingClientRect().toJSON()];
  })), panelContent ? [...selectors, panelContent] : selectors);
  const { width, height } = page.viewportSize();
  for (const [i, name] of selectors.entries()) {
    const r = rects[name];
    assert.ok(r && r.width > 1 && r.height > 1 && r.left >= 0 && r.top >= 0 && r.right <= width && r.bottom <= height,
      `${width}×${height}: ${name} visible on screen`);
    for (const other of selectors.slice(0, i)) {
      const s = rects[other];
      assert.ok(r.left >= s.right || r.right <= s.left || r.top >= s.bottom || r.bottom <= s.top,
        `${width}×${height}: ${name} clears ${other}`);
    }
  }
  if (panelContent) {
    const p = rects['.right'], c = rects[panelContent];
    const insets = [c.left - p.left, c.top - p.top, p.right - c.right, p.bottom - c.bottom];
    assert.ok(insets.every(px => Math.abs(px - 12) < .01), `${panelContent} inset 12 px from the outside of the panel: ${insets}`);
  }
}

test('full bleed: the spin face opens independently and clears the cue ball, cue angle and referee', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const { ctx, page, errors } = await open(browser, srv.url + '#play', 440, 956);
    assert.ok((await state(page)).bleed);
    await page.keyboard.press('h'); await page.waitForTimeout(300);
    assert.ok(await page.locator('.toolbar').isVisible(), 'the toolbar shows');
    assert.ok(!(await page.locator('#power').isVisible()) && !(await page.locator('#pad').isVisible()) && !(await page.locator('.right').isVisible()),
      'spin and power no longer come with the controls (step 4d)');
    // the rules text sits just above the toolbar now that no panel is between them
    const info = await page.evaluate(() => getComputedStyle(document.querySelector('.info')).bottom), nb = await page.evaluate(() => parseFloat(document.querySelector('.game').style.getPropertyValue('--nose-bottom')));
    assert.ok(Math.abs(parseFloat(info) - (956 - nb + 72)) < 0.05, `the rules text clears the toolbar only: ${info}`);
    // the spin button opens the spin face (and the controls make way), and closes it again
    const sb = await centre(page, '#spinbtn'); await page.touchscreen.tap(sb.x, sb.y); await page.waitForTimeout(300);
    assert.equal(await page.evaluate(() => document.querySelector('.game').dataset.face), 'open', 'the spin button opens the face');
    // Child visibility alone passes even when the entire face is transparent.
    await page.waitForFunction(() => getComputedStyle(document.querySelector('.right')).opacity === '1', null, { timeout:2000 });
    assert.ok(await page.locator('#pad').isVisible() && !(await page.locator('#power').isVisible()), 'spin shows, the power bar does not');
    await page.keyboard.press('Escape'); await page.waitForTimeout(100);
    assert.equal(await page.locator('.right').isVisible(), false, 'closed again: nothing of the shot controls shows');
    assert.deepEqual(errors, []);
    await ctx.close();

    // The stop drill gives a wrapping message. On the turned table, x moves the ball up and down.
    for (const [w, h, fraction] of [
      [320, 568, .18], [320, 568, .988], [320, 640, .43], [320, 640, .57],
      [390, 844, .49], [390, 844, .57], [390, 844, .90]
    ]) {
      const { ctx, page, errors } = await open(browser, srv.url + '#play', w, h);
      await page.evaluate(async fraction => {
        const { createController } = await import('/src/app/controller.js');
        const drill = createController({ seed: 2 }), c = window.__pool.controller;
        drill.newGame('drill', 0, { drill: 'stop' });
        const s = drill.snapshot();
        s.balls.find(b => b.id === 0).x = fraction * c.model().params.L;
        c.restore(s); c.setElevation(35);
      }, fraction);
      await page.waitForSelector('.cue-raised');
      const cue = await centre(page, '.ball[data-id="0"]');
      await page.touchscreen.tap(cue.x, cue.y);
      await checkPhoneLayout(page, ['.right', '.ball[data-id="0"]', '.cue-raised', '#status', '#taphint'], '#shot');
      await page.tap('#raisecue');
      await page.waitForFunction(() => document.querySelector('#elevv').textContent === '36°');
      await page.tap('#quick [data-quick=follow]');
      assert.ok(await page.evaluate(() => window.__pool.model().stroke.b > 0), 'Follow sets the tip');
      await page.keyboard.press('Escape');
      await page.waitForSelector('.right', { state:'hidden', timeout:2000 });
      await checkPhoneLayout(page, ['.ball[data-id="0"]', '.cue-raised', '#status', '#taphint']);
      assert.deepEqual(errors, []);
      await ctx.close();
    }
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
async function fingerDrag(page, x, y, dx, dy, modifiers = 0) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { modifiers, type: 'touchStart', touchPoints: [{ x, y }] });
  for (let i = 1; i <= 4; i++) await cdp.send('Input.dispatchTouchEvent', { modifiers, type: 'touchMove', touchPoints: [{ x: x + dx*i/4, y: y + dy*i/4 }] });
  await cdp.send('Input.dispatchTouchEvent', { modifiers, type: 'touchEnd', touchPoints: [] });
}

/** A finger drag at a set speed, points a second: the touches carry their own times, so a loaded machine cannot change it. */
async function pacedDrag(page, x, y, dx, dy, speed) {
  const cdp = await page.context().newCDPSession(page), t0 = Date.now()/1000, n = 8, step = Math.hypot(dx, dy)/n/speed;
  const send = (type, i, at) => cdp.send('Input.dispatchTouchEvent', { type, timestamp: t0 + i*step, touchPoints: at ? [{ x: x + dx*i/n, y: y + dy*i/n }] : [] });
  await send('touchStart', 0, true);
  for (let i = 1; i <= n; i++) { await send('touchMove', i, true); await page.evaluate(() => new Promise(requestAnimationFrame)); }
  await send('touchEnd', n, false);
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
    assert.equal(await page.evaluate(() => matchMedia('(pointer: coarse)').matches), true);
    { const s = await behind(60);
      await page.keyboard.press('r');
      const pull = () => page.evaluate(() => window.__pool.model().stroke.pull);
      const loaded = await pull();
      assert.ok(loaded > 0);
      for (const drift of [0, 12]) {
        await touch('touchStart', s.x, s.y);
        for (const d of [3, 7]) await touch('touchMove', s.x + s.ux*d - s.uy*drift, s.y + s.uy*d + s.ux*drift);
        const held = await pull();
        await touch('touchEnd', 0, 0);
        assert.equal(await mode(), 'aim', '7 px along the cue never shoots, even with sideways drift');
        assert.equal(await page.locator('#table').getAttribute('data-tool'), 'aim');
        assert.equal(held, loaded);
        assert.equal(await pull(), loaded);
      }
      await page.keyboard.press('f'); }
    // pulled back 60 px and returned to the start: no shot
    { const s = await behind(60);
      await touch('touchStart', s.x, s.y);
      for (let i = 1; i <= 4; i++) await touch('touchMove', s.x + s.ux*15*i, s.y + s.uy*15*i);
      assert.equal(await mode(), 'pull', 'pulling back loads a stroke');
      await page.waitForSelector('#table[data-tool=power]', {timeout:2000});
      assert.ok(!(await page.locator('#legend').isVisible()), 'a phone pull keeps the desktop shortcut legend hidden');
      assert.ok(await page.evaluate(() => window.__pool.model().stroke.pull) > 0.05, 'power loads with the pull');
      for (let i = 3; i >= 0; i--) await touch('touchMove', s.x + s.ux*15*i, s.y + s.uy*15*i);
      await touch('touchEnd', 0, 0);
      assert.equal(await mode(), 'aim', 'back to the start calls it off');
      assert.equal(await page.locator('#table').getAttribute('data-tool'), 'aim'); }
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

test('full bleed: hidden controls take no presses and no focus, leaving Push out clear until replay', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const { ctx, page } = await open(browser, srv.url + '?bleed#play', 440, 956);
    // a tap where the hidden toolbar sits reaches the table (it toggles) instead of a button
    const r = await page.evaluate(() => { const b = document.querySelector('#undo').getBoundingClientRect(); return { x: b.left + b.width/2, y: b.top + b.height/2 }; });
    const hit = await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.closest('.toolbar') ? 'toolbar' : 'table', r);
    assert.equal(hit, 'table', 'the hidden toolbar is not hit');
    await page.locator('#undo').focus();
    assert.notEqual(await page.evaluate(() => document.activeElement?.id), 'undo', 'a hidden button takes no focus');
    // nor while they fade out: read in the same turn as the hide, before any frame, so no fade can have ended
    await page.keyboard.press('h'); await page.waitForTimeout(250);
    const fading = await page.evaluate(() => {
      const under = () => { const b = document.querySelector('#undo').getBoundingClientRect(); return document.elementFromPoint(b.left + b.width/2, b.top + b.height/2)?.closest('.toolbar') ? 'toolbar' : 'table'; };
      const before = under();
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'h', code: 'KeyH', bubbles: true }));
      return { before, controls: document.querySelector('.game').dataset.controls, after: under(), seen: getComputedStyle(document.querySelector('.toolbar')).visibility };
    });
    assert.deepEqual(fading, { before: 'toolbar', controls: 'hidden', after: 'table', seen: 'visible' }, 'the toolbar takes no press while it fades out');
    // outside full bleed, H reaches the toolbar without showing a separate handle
    await page.keyboard.press('Backslash'); await page.waitForTimeout(200);
    await page.keyboard.press('h');
    assert.equal(await page.evaluate(() => document.querySelector('.game').dataset.controls ?? 'none'), 'none');
    assert.equal(await page.locator('#ctrlbtn').isVisible(), false);
    await ctx.close();

    // A legal 9-ball break offers Push out, which comes with the controls ring.
    const phone = await open(browser, srv.url + '#play', 320, 640);
    await phone.page.evaluate(async () => {
      const { createController } = await import('/src/app/controller.js');
      const c = window.__pool.controller;
      c.restore(createController({ game: 'nine', seed: 9 }).snapshot());
      c.setAim(.015); c.setPower(.68); c.fire();
      while (c.model().mode === 'run') {
        await new Promise(requestAnimationFrame);
        for (let i = 0; i < 64 && c.model().mode === 'run'; i++) c.tick(.1);
      }
    });
    await phone.page.waitForSelector('#push:not([hidden])', { state: 'attached' });
    assert.equal(await phone.page.locator('#push').isVisible(), false, 'nothing over the table until a tap');
    await phone.page.keyboard.press('h'); await phone.page.waitForTimeout(250);
    await checkPhoneLayout(phone.page, ['#push', '#gamebar']);
    await phone.page.keyboard.press('h'); await phone.page.waitForTimeout(250);
    // low on the screen, on cloth no ball stopped on
    const cloth = await phone.page.evaluate(() => {
      const balls = [...document.querySelectorAll('#table .ball')].map(b => b.getBoundingClientRect());
      for (let y = 560; y > 200; y -= 10) for (let x = 60; x < 260; x += 10) if (balls.every(b => Math.hypot(b.x + b.width/2 - x, b.y + b.height/2 - y) > 45)) return { x, y };
    });
    await phone.page.touchscreen.tap(cloth.x, cloth.y);
    await phone.page.waitForSelector('.game[data-ring][data-controls=shown]'); await phone.page.waitForTimeout(250);
    for (const pressed of ['false', 'true']) {
      await phone.page.waitForSelector(`#push[aria-pressed="${pressed}"]`);
      await checkPhoneLayout(phone.page, ['#push', '#gamebar', '#shotring']);
      await phone.page.tap('#push');
    }
    await phone.page.evaluate(() => { const r = window.__pool.replay; r.play(undefined, .5); r.pause(); });
    await phone.page.waitForSelector('#replay[data-active]');
    await checkPhoneLayout(phone.page, ['.right'], '#replay');
    assert.deepEqual(phone.errors, []);
    await phone.ctx.close();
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
    // Child visibility alone passes even when the entire face is transparent.
    await page.waitForFunction(() => getComputedStyle(document.querySelector('.right')).opacity === '1', null, { timeout:2000 });
    assert.ok(await page.locator('#pad').isVisible() && await page.locator('#quick').isVisible(), 'the spin control and the named spins show');
    assert.equal(await page.locator('#power').isVisible(), false, 'the power bar stays with the controls');
    { const b = await boxes(); assert.ok(!b.over && b.inside, `the face is on screen and clear of the ball: ${JSON.stringify(b)}`); }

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

    // A placement can end low on the screen, where the controls sit when shown. Use the same
    // point for the next tap, without Playwright moving the target into view.
    for (const [w, h] of [[320,640],[390,844]]) {
      const phone = await open(browser, srv.url + '#play', w, h);
      const start = await centre(phone.page, '.ball[data-id="0"]'), end = { x: w - 60, y: h - 90 };
      await fingerDrag(phone.page, start.x, start.y, end.x - start.x, end.y - start.y);
      await phone.page.waitForFunction(({x,y}) => {
        const r = document.querySelector('.ball[data-id="0"]').getBoundingClientRect();
        return Math.hypot(r.x + r.width/2 - x, r.y + r.height/2 - y) < 2;
      }, end, { timeout:2000 });
      // The drag preview already shows the endpoint. Wait for the committed position to render.
      await phone.page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      await phone.page.touchscreen.tap(end.x, end.y);
      await phone.page.waitForSelector('.game[data-face=open] #pad', { timeout:2000 });
      // A straight pool break can show both Place and Call under First contact.
      await phone.page.keyboard.press('Escape');
      await phone.page.evaluate(async () => {
        const { createController } = await import('/src/app/controller.js');
        const c = window.__pool.controller;
        c.restore(createController({game:'straight', seed:1}).snapshot());
        const {L,W} = c.model().params;
        c.beginPlace(...c.cuePos());
        c.dragCue(.205*L, .8*W);
        c.endPlace();
        c.setAim(Math.atan2(-.3*W, .545*L));
      });
      await phone.page.waitForSelector('#callball:not([hidden])', { state:'attached', timeout:2000 });
      for (const open of ['ring', 'bar']) {
        assert.deepEqual(await phone.page.locator('#placecue, #callball').evaluateAll(bs => bs.map(b => b.getClientRects().length)), [0, 0], 'clear until asked');
        if (open === 'ring') await phone.page.touchscreen.tap(w/2, Math.round(h*.55)); else await phone.page.keyboard.press('h');
        await phone.page.waitForTimeout(250);
        await checkPhoneLayout(phone.page, ['#gamebar', open === 'ring' ? '#shotring' : '#stroke-actions', '#placecue', '#callball']);
        if (open === 'ring') { await phone.page.keyboard.press('h'); await phone.page.waitForTimeout(250); }
      }
      // Place cue ball clears the table for the next tap, and leaves its own Cancel
      await phone.page.tap('#placecue'); await phone.page.waitForSelector('#gamebar', { state: 'hidden', timeout: 2000 });
      assert.equal(await phone.page.textContent('#placecue'), 'Cancel placement'); assert.ok(await phone.page.locator('#placecue').isVisible());
      assert.deepEqual(phone.errors, []);
      await phone.ctx.close();
    }
  } finally { await browser.close(); await srv.close(); }
});

test('full bleed: tap a ball to aim at it full, then a pocket to cut it in; the lever and the nudge buttons fine-tune', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const { ctx, page, errors } = await open(browser, srv.url + '#play', 440, 956);
    // an open shot: the cue ball and the 1 ball alone, no ball in hand
    await page.evaluate(() => {
      const c = window.__pool.controller, s = c.snapshot();
      c.restore({ ...s, balls: s.balls.map(b => b.id === 0 ? { ...b, on: true, x: 0.7, y: 0.45 } : b.id === 1 ? { ...b, on: true, x: 1.7, y: 0.75 } : { ...b, on: false }),
        match: { ...s.match, inHand: null, winner: null, choice: null, brk: false } });
    });
    await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
    /** A table point on screen: the inverse of the page's screen-to-table map (it is affine). */
    const screen = (/** @type {[number, number]} */ w) => page.evaluate(w => {
      const t = window.__pool.toWorld, o = t(0, 0), ex = t(1, 0), ey = t(0, 1);
      const a = ex[0] - o[0], b = ey[0] - o[0], c = ex[1] - o[1], d = ey[1] - o[1], det = a*d - b*c, dx = w[0] - o[0], dy = w[1] - o[1];
      return { x: (d*dx - b*dy)/det, y: (a*dy - c*dx)/det };
    }, w);
    const phi = () => page.evaluate(() => window.__pool.model().stroke.phi);
    const near = (/** @type {number} */ a, /** @type {number} */ b) => { let d = Math.abs(a - b) % (2*Math.PI); return Math.min(d, 2*Math.PI - d); };
    const controls = () => page.evaluate(() => document.querySelector('.game').dataset.controls ?? 'hidden');
    const m0 = await page.evaluate(() => { const m = window.__pool.model(); return { R: m.params.R, pockets: m.table.pockets.map(k => ({ mx: k.mx, my: k.my, name: k.name })) }; });

    // tap the 1 ball: the aim goes to it full ball, and the controls stay hidden
    const one = await centre(page, '.ball[data-id="1"]');
    await page.touchscreen.tap(one.x, one.y); await page.waitForTimeout(150);
    const full = Math.atan2(0.75 - 0.45, 1.7 - 0.7);
    assert.ok(near(await phi(), full) < 1e-9, `full ball on the 1: ${await phi()} vs ${full}`);
    assert.equal(await controls(), 'hidden', 'a tap on a ball aims, it does not show the controls');
    // then a pocket: the aim goes to the ghost ball that pots it there
    const k = m0.pockets.find(k => k.name === 'top-right corner') ?? m0.pockets[3];
    const ks = await screen([k.mx, k.my]);
    await page.touchscreen.tap(Math.min(Math.max(ks.x, 4), 436), Math.min(Math.max(ks.y, 4), 952)); await page.waitForTimeout(150);
    const dx = k.mx - 1.7, dy = k.my - 0.75, n = Math.hypot(dx, dy), g = [1.7 - 2*m0.R*dx/n, 0.75 - 2*m0.R*dy/n];
    const cut = Math.atan2(g[1] - 0.45, g[0] - 0.7);
    assert.ok(near(await phi(), cut) < 1e-9, `cut to the ${k.name}: ${await phi()} vs ${cut}`);
    assert.equal(await controls(), 'hidden', 'nor does a tap on the pocket');

    // the nudge buttons (with the controls shown) turn 0.05° a tap: six taps bring a 0.3° miss back onto the potting line
    await page.keyboard.press('h'); await page.waitForTimeout(250);
    await page.evaluate(a => window.__pool.controller.setAim(a), cut + 0.3*Math.PI/180);
    const nr = await centre(page, '#nudger');
    for (let i = 0; i < 6; i++) { await page.touchscreen.tap(nr.x, nr.y); await page.waitForTimeout(30); }
    assert.ok(near(await phi(), cut) < 0.05*Math.PI/180 + 1e-9, `nudged back within 0.05° of the line: off ${(near(await phi(), cut)*180/Math.PI).toFixed(3)}°`);
    await page.keyboard.press('h'); await page.waitForTimeout(250);

    // the lever: the same sideways drag turns several times finer 200 points from the cue ball than beside it
    const cueS = await centre(page, '.ball[data-id="0"]');
    // the aim's direction on screen, so the finger starts off to the side of the cue and moves along the aim (across the turn)
    const ahead = await screen(await page.evaluate(() => { const c = window.__pool.controller, p = c.cuePos(), d = c.aimDir(); return [p[0] + d[0]*0.1, p[1] + d[1]*0.1]; }));
    const ux = ahead.x - cueS.x, uy = ahead.y - cueS.y, un = Math.hypot(ux, uy), u = [ux/un, uy/un];
    const turnBy = async (/** @type {number} */ dist, speed = 100) => {
      const a0 = await phi(), sg = cueS.x - u[1]*dist >= 10 && cueS.x - u[1]*dist <= 430 && cueS.y + u[0]*dist >= 10 && cueS.y + u[0]*dist <= 946 ? 1 : -1;
      const x = cueS.x - sg*u[1]*dist, y = cueS.y + sg*u[0]*dist;
      await pacedDrag(page, x, y, u[0]*40, u[1]*40, speed);
      const d = near(await phi(), a0);
      await page.evaluate(a => window.__pool.controller.setAim(a), a0);
      return d*180/Math.PI;
    };
    const close = await turnBy(30), far = await turnBy(200);
    assert.ok(close > 3*far, `finer far from the ball: ${close.toFixed(3)}° beside it, ${far.toFixed(3)}° far away`);
    assert.ok(far > 0.8 && far < 1.6, `200 points out, 0.03° a point along the drag: ${far.toFixed(3)}° for 40 points`);
    // the same drag as a quick swipe turns the cue much farther (Kim, 27 Dec 2026)
    const swipe = await turnBy(200, 1500);
    assert.ok(swipe > 8*far && swipe < 21, `a swipe turns ${swipe.toFixed(1)}° against ${far.toFixed(2)}°`);

    // a tap on bare cloth still shows the controls, and forgets the tapped ball
    assert.equal(await page.evaluate(() => window.__pool.model().mode), 'aim', 'no drag shot');
    await page.touchscreen.tap(220, cueS.y > 478 ? 150 : 850); await page.waitForTimeout(250);
    assert.equal(await controls(), 'shown');
    assert.deepEqual(errors, []);
    await ctx.close();
  } finally { await browser.close(); await srv.close(); }
});

test('full bleed: each player\'s potted balls show as dots under the name, and a shade sits behind the score line and toolbar', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const { ctx, page, errors } = await open(browser, srv.url + '#play', 440, 956);
    assert.ok((await state(page)).bleed);
    // player 1 has potted the 7 and the 4, player 2 the 9 (a stripe)
    await page.evaluate(() => {
      const c = window.__pool.controller, s0 = c.snapshot();
      const balls = s0.balls.map(b => [7, 4, 9].includes(b.id) ? { ...b, on: false, pocket: 2 } : b);
      c.restore({ ...s0, balls, match: { ...s0.match, brk: false }, potted: [{ id: 7, seat: 0 }, { id: 4, seat: 0 }, { id: 9, seat: 1 }] });
    });
    const shade = () => page.evaluate(() => +getComputedStyle(document.querySelector('.center'), '::after').opacity);
    await page.waitForTimeout(200);
    assert.equal(await shade(), 0, 'no shade while the table is bare');
    await page.keyboard.press('h'); await page.waitForTimeout(300);
    const dots = await page.evaluate(() => [0, 1].map(i => {
      const nm = document.querySelector(`#p${i} .nm`).getBoundingClientRect();
      return { nm: { l: nm.left, r: nm.right, b: nm.bottom }, sr: document.querySelector(`#p${i} .pot .vh`)?.textContent,
        d: [...document.querySelectorAll(`#p${i} .pot .dot`)].map(e => { const r = e.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, w: r.width, stripe: e.classList.contains('stripe'), c: e.style.getPropertyValue('--dot') }; }) };
    }));
    assert.equal(dots[0].d.length, 2, JSON.stringify(dots)); assert.equal(dots[1].d.length, 1, JSON.stringify(dots));
    assert.ok(!dots[0].d[0].stripe && dots[1].d[0].stripe, 'the 9 is drawn as a stripe');
    assert.notEqual(dots[0].d[0].c, dots[0].d[1].c, 'each dot takes its ball\'s colour');
    assert.equal(dots[0].sr, ', potted 7, 4'); assert.equal(dots[1].sr, ', potted 9');
    for (const p of dots) for (const d of p.d) assert.ok(d.t >= p.nm.b && d.w >= 10, `dots sit under the name, at least 10 px: ${JSON.stringify(d)}`);
    assert.ok(Math.abs(dots[0].d[0].l - dots[0].nm.l) < 2, `player 1's dots start under the name: ${dots[0].d[0].l} vs ${dots[0].nm.l}`);
    assert.ok(Math.abs(dots[1].d[0].r - dots[1].nm.r) < 2, `player 2's dots end under the name: ${dots[1].d[0].r} vs ${dots[1].nm.r}`);
    assert.equal(await shade(), 1, 'the shade shows with the controls');
    // undo takes a dot back off
    await page.evaluate(() => { const c = window.__pool.controller, s = c.snapshot(); c.restore({ ...s, potted: s.potted.filter(p => p.id !== 9) }); });
    await page.waitForTimeout(100);
    assert.equal(await page.locator('#p1 .pot .dot').count(), 0, 'a ball back on the table leaves the score line');
    assert.deepEqual(errors, []);
    await ctx.close();
    // outside full bleed the trays show the potted balls, and the score line has no dots
    const desk = await browser.newPage({ viewport: { width: 1300, height: 900 } });
    await desk.goto(srv.url); await desk.waitForSelector('.ball[data-id="0"]');
    await desk.evaluate(() => { const c = window.__pool.controller, s0 = c.snapshot(); c.restore({ ...s0, balls: s0.balls.map(b => b.id === 7 ? { ...b, on: false, pocket: 2 } : b), potted: [{ id: 7, seat: 0 }] }); });
    await desk.waitForTimeout(150);
    assert.ok(await desk.locator('.tray .ball[data-tray="7"]').count() === 1, 'the tray has the 7');
    assert.doesNotMatch(await desk.locator('#p0').innerText(), /potted/, 'no dots beside the trays, and a screen reader hears the pot once, from the tray');
  } finally { await browser.close(); await srv.close(); }
});

test('full bleed: the referee\'s message shows as a pill under the score line, alone after a new message until a tap or the next stroke', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const { ctx, page, errors } = await open(browser, srv.url + '#play', 440, 956);
    assert.ok((await state(page)).bleed);
    const pill = () => page.evaluate(() => {
      const s = document.querySelector('#status'), r = s.getBoundingClientRect(), sl = document.querySelector('#scoreline').getBoundingClientRect();
      return { text: s.textContent, w: r.width, h: r.height, l: r.left, r: r.right, t: r.top, slb: sl.bottom, controls: document.querySelector('.game').dataset.controls ?? 'hidden' };
    });
    const seen = p => p.w > 40 && p.h > 16;
    let p = await pill();
    assert.ok(p.text && seen(p), `the opening message shows with the controls hidden: ${JSON.stringify(p)}`);
    assert.ok(p.l >= 0 && p.r <= 440, 'inside the screen');
    // a tap on the cloth shows the controls: the pill stays, under the score line
    const cl = await page.evaluate(() => { const r = document.querySelector('.cloth').getBoundingClientRect(); return { x: r.left + r.width/2, y: r.top + r.height*0.3 }; });
    await page.touchscreen.tap(cl.x, cl.y); await page.waitForTimeout(300);
    p = await pill();
    assert.equal(p.controls, 'shown'); assert.ok(seen(p) && p.t >= p.slb, `under the score line: ${JSON.stringify(p)}`);
    // a tap again hides the controls, and the message has been seen: the table is bare
    await page.touchscreen.tap(cl.x, cl.y); await page.waitForTimeout(300);
    p = await pill();
    assert.ok(!seen(p), `a tap dismisses it: ${JSON.stringify(p)}`);
    // a stroke: nothing shows while the balls run; the new message after it shows alone
    await page.evaluate(() => { const c = window.__pool.controller; c.setPull(0.9); c.fire(); });
    await page.waitForFunction(() => window.__pool.model().mode === 'run');
    assert.ok(!seen(await pill()), 'bare while the balls run');
    await page.waitForFunction(() => window.__pool.model().mode !== 'run', null, { timeout: 60000 }); await page.waitForTimeout(200);
    p = await pill();
    assert.equal(p.controls, 'hidden');
    assert.ok(seen(p) && p.text === await page.evaluate(() => window.__pool.model().match.msg), `the referee's word on the break shows: ${JSON.stringify(p)}`);
    // the next stroke, with no tap: the pill leaves as the balls run
    await page.evaluate(() => window.__pool.ai.setLevel(null));
    await page.waitForFunction(() => window.__pool.model().mode === 'aim', null, { timeout: 20000 });
    await page.evaluate(() => { const c = window.__pool.controller; c.setPull(0.3); c.fire(); });
    await page.waitForFunction(() => window.__pool.model().mode === 'run'); await page.waitForTimeout(100);   // a frame to draw it
    assert.ok(!seen(await pill()), 'a stroke takes the pill away');
    assert.deepEqual(errors, []);
    await ctx.close();
  } finally { await browser.close(); await srv.close(); }
});

test('Call placement: drag the cue, explain other drags and leave placement on either pick', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    for (const [w,h] of [[320,568],[390,844],[1440,900]]) {
      const phone = w < 600;
      const {ctx,page,errors} = await open(browser, srv.url + (phone ? '#play' : ''), w,h,phone);
      const cueBall = () => centre(page, '.ball[data-id="0"]');
      const shot = () => page.evaluate(() => {
        const c = window.__pool.controller;
        return { pos:c.cuePos(), aim:c.aimDir(), power:c.pull(), mode:c.model().mode };
      });
      const mac = await page.evaluate(() => /Mac/.test(navigator.platform));
      const drag = async (x, y, dx, modifier = false) => {
        if (phone) return fingerDrag(page, x, y, dx, 0, modifier ? (mac ? 4 : 2) : 0);
        const key = mac ? 'Meta' : 'Control';
        if (modifier) await page.keyboard.down(key);
        await page.mouse.move(x, y);
        await page.mouse.down();
        await page.mouse.move(x + dx, y, { steps:4 });
        await page.mouse.up();
        if (modifier) await page.keyboard.up(key);
      };
      // During a break the same drag stops at the cushion, even beyond the table.
      if (phone) { await page.keyboard.press('h'); await page.tap('#placecue'); } else { await showShotControls(page); await page.click('#placecue'); }
      const start = await cueBall();
      await drag(start.x, start.y, 1 - start.x);
      const { R, W } = await page.evaluate(() => window.__pool.model().params);
      assert.ok(Math.abs((await shot()).pos[phone ? 1 : 0] - (phone ? W - R : R)) < 1e-6);
      assert.equal(await page.getAttribute('#placecue', 'aria-pressed'), 'false');
      await page.evaluate(() => {
        const { onboarding, controller } = window.__pool;
        onboarding.open('lesson-call');
        controller.newGame('drill', 0, { drill:'lesson-call' });
        onboarding.view.show('lesson');
      });
      await page.waitForSelector('.game[data-lesson=lesson-call]' + (phone ? '[data-bleed]' : ''));
      const button = name => page.locator('#obcall [data-ob=' + name + ']');
      const hit = name => phone ? button(name).tap() : button(name).click();
      const armed = () => page.locator('#table').getAttribute('data-placing');
      const arm = async () => {
        await hit('place');
        assert.equal(await armed(), 'anywhere');
        await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
      };
      for (const name of ['ball','pocket']) {
        await arm();
        await hit(name);
        assert.equal(await armed(), null, name + ' ends placement');
      }
      await page.waitForFunction(() => document.querySelector('#status').textContent.includes('Check your aim'));
      await arm();
      assert.equal(await button('place').innerText(), 'Cancel placement');
      const layout = await button('place').evaluate(b => {
        const r = b.getBoundingClientRect(), text = document.createRange();
        text.selectNodeContents(b);
        const t = text.getBoundingClientRect();
        return r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight &&
          t.left > r.left && t.right < r.right && t.top >= r.top && t.bottom <= r.bottom &&
          (r.right < b.nextElementSibling.getBoundingClientRect().left ||
           r.bottom < b.nextElementSibling.getBoundingClientRect().top);
      });
      assert.ok(layout, 'Cancel placement fits at ' + w);
      const cue = await cueBall();
      for (const modifier of [false,true]) {
        const before = await shot();
        await drag(cue.x - 32, cue.y - 62, 48, modifier);
        assert.deepEqual(await shot(), before);
        assert.match(await page.innerText('#status'), /Drag the cue ball or tap a spot/);
        assert.equal(await armed(), 'anywhere');
        await hit('place');
        await arm();
      }
      if (!phone) {
        const before = await shot();
        await page.mouse.move(cue.x, cue.y);
        await page.mouse.down();
        await page.mouse.move(cue.x + 32, cue.y);
        assert.notDeepEqual((await shot()).pos, before.pos);
        await page.keyboard.press('Escape');
        await page.mouse.up();
        assert.deepEqual(await shot(), before);
        assert.equal(await armed(), null);
        await arm();
      }
      const expected = await page.evaluate(({x,y}) => window.__pool.toWorld(x+48,y), cue);
      await drag(cue.x, cue.y, 48);
      const {pos, mode} = await shot();
      assert.ok(Math.hypot(pos[0]-expected[0], pos[1]-expected[1]) < .003, 'placed under the pointer');
      assert.equal(mode, 'aim');
      assert.equal(await armed(), null);
      assert.equal(await button('place').getAttribute('aria-pressed'), 'false');
      assert.deepEqual(errors, []);
      await ctx.close();
    }
  } finally { await browser.close(); await srv.close(); }
});

test('two presses aim, call and place on desktop and phone without a drag', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    for (const [w, h] of [[1280, 800], [390, 844], [320, 640]]) {
      const phone = w < 600;
      const {ctx, page, errors} = await open(browser, srv.url + '#play', w, h, phone);
      const tap = (x,y) => phone ? page.touchscreen.tap(x,y) : page.mouse.click(x,y);
      const hit = async sel => { const r = await centre(page,sel); await tap(r.x,r.y); };
      const pos = () => page.evaluate(() => window.__pool.controller.cuePos());
      // these buttons come with the controls: a tap or H on the phone, the spin button on desktop
      if (!phone) await showShotControls(page);
      const show = async () => { if (phone && await page.evaluate(() => document.querySelector('.game').dataset.controls !== 'shown')) await page.keyboard.press('h'); await page.waitForTimeout(200); };
      const before = await pos();
      await show(); await hit('#placecue');
      await page.keyboard.press('Escape');
      assert.equal(await page.locator('#placecue').getAttribute('aria-pressed'), 'false');
      await show(); await hit('#placecue');
      const cue = await centre(page, '.ball[data-id="0"]');
      const spot = d => tap(cue.x + (phone ? 0 : d), cue.y + (phone ? -d : 0));
      await spot(48);
      assert.deepEqual(await pos(), before);
      assert.match(await page.locator('#status').innerText(), /behind the head string/);
      await spot(-42);
      assert.ok((await pos())[0] < before[0]);
      assert.equal(await page.locator('#placecue').getAttribute('aria-pressed'), 'false');
      const legal = await pos();
      // The controller commits on release. Wait for that position to be drawn
      // before using the ball's centre as the next drag origin.
      await page.waitForFunction(({ cue, phone }) => {
        const r = document.querySelector('.ball[data-id="0"]').getBoundingClientRect();
        const shift = phone ? r.y + r.height/2 - cue.y : cue.x - r.x - r.width/2;
        return Math.abs(shift - 42) < 2;
      }, { cue, phone });
      const start = await centre(page, '.ball[data-id="0"]');
      if (phone) await fingerDrag(page, start.x, start.y, 0, -100);
      else {
        await page.mouse.move(start.x,start.y);
        await page.mouse.down();
        await page.mouse.move(start.x+100,start.y,{steps:4});
        await page.mouse.up();
      }
      // A drag released past the head string keeps the nearest legal spot (on the string), not the start.
      const nearest = await pos();
      assert.notDeepEqual(nearest, before, 'the ball did not snap back to the start');
      assert.ok(nearest[0] > legal[0] && nearest[0] <= before[0] + 1e-6, 'it stopped at the head string');
      assert.match(await page.locator('#status').innerText(), /placed behind the head string/);
      await page.evaluate(() => window.__pool.controller.setAim(0.4));
      await page.waitForFunction(() => document.querySelector('#firstcontact').textContent.includes('Cushion'));
      await hit('.ball[data-id="1"]');
      await page.waitForSelector('.ball.aim-target[data-id="1"]', {timeout:2500});
      await page.waitForFunction(() => document.querySelector('#firstcontact').textContent.includes('First contact'));
      const full = await page.evaluate(() => window.__pool.model().stroke.phi);
      const corner = phone ? 'top-left corner' : 'top-right corner';
      const mark = '.pmark[data-pocket="3"]';
      assert.equal(await page.getAttribute(mark, 'title'), corner);
      await hit(mark);
      assert.equal(await page.textContent('#status'), 'Aiming the 1 at the ' + corner + '.');
      assert.notEqual(await page.evaluate(() => window.__pool.model().stroke.phi),full);
      await page.evaluate(() => window.__pool.controller.newGame('straight'));
      await page.waitForSelector('#callball:not([hidden])', {state:'attached', timeout:3000});
      await hit(mark);
      assert.equal(await page.textContent('#status'), 'Called the ' + corner + '.');
      await hit(mark);
      assert.equal(await page.textContent('#status'), 'Released the ' + corner + '. Pocket follows your aim.');
      await hit('.ball[data-id="1"]');
      await show();
      await page.getByRole('button',{name:'Call 1', exact:true}).waitFor({timeout:2000});
      await hit('#callball');
      await page.keyboard.press('ArrowLeft');
      assert.equal(await page.evaluate(() => window.__pool.model().picks.ball),1);
      await page.getByRole('button',{name:'Release 1', exact:true}).waitFor();
      await hit('#callball');
      assert.equal(await page.evaluate(() => window.__pool.model().picks.ball),null);

      // Just inside a 44 px target. On the phone the left pocket is cut
      // by the viewport, so all 44 px have to be reachable from that edge.
      const ring = await page.locator('.pmark[data-pocket="5"]').boundingBox();
      const x = phone ? 43 : ring.x + ring.width/2, y = phone ? ring.y + ring.height/2 : (await page.locator('#table').boundingBox()).y + 43;
      assert.ok(x > ring.x + ring.width || y > ring.y + ring.height, 'press is beyond the drawn mark');
      await tap(x, y);
      assert.equal(await page.evaluate(() => window.__pool.model().picks.pocket), 5, 'reach the edge of the call target');
      // Put the 1 just inside the cloth so its edge covers the same point.
      await page.evaluate(([sx, sy]) => {
        const p = window.__pool, s = p.controller.snapshot();
        const [x, y] = p.toWorld(sx, sy);
        Object.assign(s.balls.find(b => b.id === 1), {x, y});
        p.controller.restore(s);
      }, [x + (phone ? 4 : 0), y + (phone ? 0 : 4)]);
      await page.waitForFunction(([x, y]) => {
        const r = document.querySelector('.ball[data-id="1"]').getBoundingClientRect();
        return Math.hypot(r.x + r.width/2 - x, r.y + r.height/2 - y) < r.width/2;
      }, [x, y]);
      await tap(x, y);
      assert.equal(await page.evaluate(() => window.__pool.model().picks.pocket), null, 'the nearby ball wins the extra area');
      await page.waitForSelector('.ball.aim-target[data-id="1"]', {timeout:2000});

      await page.evaluate(() => {
        const p = window.__pool;
        p.onboarding.open('lesson-aim');
        p.controller.newGame('drill', 0, {drill:'lesson-aim'});
        p.onboarding.view.show('lesson');
      });
      await page.waitForSelector('.pmark.on', {timeout:2000});
      await hit('.ball[data-id="1"]');
      await page.waitForSelector('.ball.aim-target[data-id="1"]', {timeout:2000});
      await hit('.pmark.on');
      assert.equal(await page.evaluate(() => window.__pool.model().picks.pocket), null, 'a target ring is not a call');
      await page.waitForFunction(() => window.__pool.onboarding.state().step !== 'lesson-aim', null, {timeout:2000});
      assert.deepEqual(errors,[]);
      await ctx.close();
    }
  } finally { await browser.close(); await srv.close(); }
});

test('ball in hand anywhere: Cancel leaves the far end open for a placement tap', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    for (const [w,h,y] of [[320,640,63],[390,844,100]]) {
      for (const full of [true,false]) {
        const {ctx,page} = await open(browser, srv.url + (full ? '#play' : ''), w, h);
        await page.evaluate(() => {
          const c = window.__pool.controller, s = c.snapshot();
          Object.assign(s.match,{brk:false,inHand:'anywhere',msg:'Scratch.'});
          c.restore(s);
        });
        assert.equal((await state(page)).bleed,full);
        const button = page.locator('#placecue');
        const begin = async () => {
          if (full) await page.keyboard.press('h');
          await button.tap();
          await page.waitForSelector('#table[data-placing=anywhere]');
          await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
        };
        const pos = () => page.evaluate(() => window.__pool.controller.cuePos());
        const original = await pos();
        await begin();
        await button.tap();
        assert.deepEqual(await pos(),original);
        await begin();
        const point = [w/2,full ? y : 48];
        const expected = await page.evaluate(([x,y]) => window.__pool.toWorld(x,y),point);
        await page.touchscreen.tap(...point);
        const actual = await pos();
        assert.ok(Math.hypot(actual[0]-expected[0],actual[1]-expected[1]) < .003,
          'tap places the ball at ' + point + ' in ' + (full ? 'full bleed' : 'standard layout'));
        assert.equal(await button.getAttribute('aria-pressed'),'false');
        await ctx.close();
      }
    }
  } finally { await browser.close(); await srv.close(); }
});

test('full bleed: with the cue ball on a cushion, Pull to shoot loads power in any direction; back at the button or Escape cancels', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    for (const [w, h] of [[428, 926], [360, 640]]) {
      const { ctx, page, errors } = await open(browser, srv.url + '?bleed#play', w, h);
      const cdp = await ctx.newCDPSession(page);
      const touch = (/** @type {string} */ type, x = 0, y = 0) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
      // a touch move is delivered with the next frame, so read after two
      const read = () => page.evaluate(async () => { for (let i = 0; i < 2; i++) await new Promise(requestAnimationFrame); const c = window.__pool.controller, m = c.model(); return { mode: m.mode, phi: m.stroke.phi, f: c.power().fraction, tool: document.querySelector('#table').dataset.tool }; });
      // frozen to the side cushion at the right edge of the screen, aimed across the table: the cue points off screen
      await page.evaluate(() => { const c = window.__pool.controller, b = c.model().balls.find(b => b.id === 0); b.x = .9; b.y = .0287; c.setAim(1.2); c.setPower(.3); });
      await page.waitForTimeout(100);
      // nothing over the table while aiming (Kim, 27 Dec 2026): no button takes a press or paints, and the label is only spoken
      const over = () => page.evaluate(() => [...document.querySelectorAll('.game button, #firstcontact')].filter(b => { const r = b.getBoundingClientRect(); return r.width > 1 && getComputedStyle(b).visibility === 'visible'; }).map(b => b.id));
      assert.deepEqual(await over(), [], `${w}: the table is clear`);
      // a tap on bare cloth brings Pull to shoot
      const ring = async () => { await page.touchscreen.tap(w/2, Math.round(h*.5)); await page.waitForSelector('.game[data-ring][data-controls=shown]'); await page.waitForTimeout(200); return centre(page, '#pullbtn'); };
      let p = await ring();
      // a tap, or a wobble under the arming distance, neither shoots nor touches the loaded power
      await touch('touchStart', p.x, p.y); await touch('touchMove', p.x + 6, p.y); await touch('touchEnd');
      assert.deepEqual(await read(), { mode: 'aim', phi: 1.2, f: .3, tool: 'aim' });
      // out and back to the button: cancelled, the earlier power back
      p = await ring();
      await touch('touchStart', p.x, p.y); await touch('touchMove', p.x, p.y - 70);
      assert.equal((await read()).mode, 'pull');
      await touch('touchMove', p.x, p.y - 4); assert.equal((await read()).f, 0); await touch('touchEnd');
      let s = await read(); assert.equal(s.mode, 'aim'); assert.ok(Math.abs(s.f - .3) < 1e-9); assert.equal(s.tool, 'aim');
      assert.deepEqual(await over(), [], 'and the table is clear again');
      // Escape and a cancelled touch call it off too, and the finger's release afterwards does not shoot
      p = await ring();
      await touch('touchStart', p.x, p.y); await touch('touchMove', p.x, p.y - 70); await page.keyboard.press('Escape'); await touch('touchEnd');
      s = await read(); assert.equal(s.mode, 'aim'); assert.ok(Math.abs(s.f - .3) < 1e-9);
      p = await ring();
      await touch('touchStart', p.x, p.y); await touch('touchMove', p.x, p.y - 70); await cancelTouch(page, cdp);
      s = await read(); assert.equal(s.mode, 'aim'); assert.ok(Math.abs(s.f - .3) < 1e-9);
      // the same distance loads the same power whichever way the finger goes
      for (const [dx, dy] of [[-65, 0], [65, 0], [0, -65], [39, -52]]) {
        p = await ring();
        await touch('touchStart', p.x, p.y); await touch('touchMove', p.x + dx, p.y + dy);
        assert.ok(Math.abs((await read()).f - .5) < .01, `${dx},${dy}: half power at 65 points`);
        await touch('touchMove', p.x, p.y); await touch('touchEnd');
      }
      // 120 points is full power, and letting go shoots along the aim
      p = await ring();
      await touch('touchStart', p.x, p.y); await touch('touchMove', p.x, p.y - 60); await touch('touchMove', p.x, p.y - 121);
      assert.ok((await read()).f > .999); await touch('touchEnd');
      s = await read(); assert.equal(s.mode, 'run'); assert.equal(s.phi, 1.2);
      await page.waitForTimeout(50); assert.equal(await page.locator('#pullbtn').isVisible(), false, 'hidden while the balls run');
      assert.deepEqual(errors, []);
      await ctx.close();
    }
    const desk = await open(browser, srv.url + '#play', 1280, 800, false);
    assert.equal(await desk.page.locator('#pullbtn').isVisible(), false, 'only in the full-bleed phone layout');
    await desk.ctx.close();
  } finally { await browser.close(); await srv.close(); }
});

test('full bleed: a tap on bare cloth opens the controls around it, with Pull to shoot in the middle; a drag only aims, two fingers finely', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    for (const [w, h] of [[428, 926], [360, 640]]) {
      const { ctx, page, errors } = await open(browser, srv.url + '?bleed#play', w, h);
      const cdp = await ctx.newCDPSession(page);
      const touch = (/** @type {string} */ type, /** @type {{ x: number, y: number, id: number }[]} */ touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
      const look = () => page.evaluate(async () => {
        for (let i = 0; i < 2; i++) await new Promise(requestAnimationFrame);
        const g = document.querySelector('.game'), m = window.__pool.model();
        return { shown: g.dataset.controls === 'shown', ring: g.dataset.ring ?? null, mode: m.mode, phi: m.stroke.phi };
      });
      const tap = async (/** @type {number} */ x, /** @type {number} */ y) => { await page.touchscreen.tap(x, y); await page.waitForTimeout(250); await settled(page); };
      for (const [x, y] of [[w/2, Math.round(h*.52)], [16, Math.round(h*.6)], [w - 20, Math.round(h*.4)]]) {
        await tap(x, y);
        const s = await look(); assert.ok(s.shown && s.ring, `${w}: the ring opens at ${x},${y}`);
        // every button is whole, on screen, reachable, apart from the others, and round the middle
        const seen = await page.evaluate(() => {
          const all = [...document.querySelectorAll('#gamebar .ic, #shotring .ic, #pullbtn, #stroke-actions button')].filter(b => b.getClientRects().length);
          return all.map(b => { const r = b.getBoundingClientRect(), hit = document.elementFromPoint(r.x + r.width/2, r.y + r.height/2); return { id: b.id, l: r.left, t: r.top, r: r.right, b: r.bottom, hit: hit?.closest('button')?.id }; });
        });
        assert.equal(seen.length, 9, 'four round the ring, the pull, and the match\'s four in the bar: ' + seen.map(b => b.id));
        for (const b of seen) {
          assert.ok(b.l >= 0 && b.t >= 0 && b.r <= w && b.b <= h && b.b - b.t >= 44, `${w}: ${b.id} on screen`);
          assert.equal(b.hit, b.id, `${w}: nothing covers ${b.id}`);
          for (const o of seen) if (o !== b) assert.ok(b.r <= o.l + 1 || o.r <= b.l + 1 || b.b <= o.t + 1 || o.b <= b.t + 1, `${w}: ${b.id} clear of ${o.id}`);
        }
        assert.equal(await page.evaluate(() => document.querySelector('.game').dataset.face ?? 'closed'), 'closed', 'the opening tap presses nothing in the ring');
        const pull = await centre(page, '#pullbtn');
        assert.ok(Math.abs(pull.x - Math.max(122, Math.min(w - 122, x))) < 1, `${w}: centred on the tap across`);
        // the same spot again closes it: that tap lands on Pull to shoot
        await tap(pull.x, pull.y);
        assert.equal((await look()).shown, false, 'a second tap closes it'); assert.equal((await look()).mode, 'aim', 'and does not shoot');
      }
      // The ring is pushed in from the edges, so its buttons can open under the finger. The browser's own click after the tap must
      // not press one: tap where English and then an aim arrow land, with the layout already up to date when that click is aimed.
      await page.evaluate(() => { window.__clicks = []; document.addEventListener('pointerup', () => document.querySelector('#ringspin').getBoundingClientRect()); document.addEventListener('click', e => window.__clicks.push(e.target.closest('button')?.id ?? 'table'), true); });
      for (const id of ['#ringspin', '#ringleft']) {
        await tap(8, 200);   // as far into the corner as the ring goes
        const b = await centre(page, id);
        await page.keyboard.press('h'); await settled(page);
        await page.evaluate(() => { window.__clicks.length = 0; });
        await tap(b.x, b.y);
        const s = await look(); assert.ok(s.shown && s.ring, `${w}: a tap where ${id} lands opens the ring and leaves it open`);
        assert.deepEqual(await page.evaluate(() => window.__clicks), [], 'and clicks nothing');
        await page.keyboard.press('h'); await settled(page);
      }
      // H opens the bar at the bottom, not a ring
      await page.keyboard.press('h'); await settled(page);
      { const s = await look(); assert.ok(s.shown && !s.ring); const bar = await page.locator('#gamebar').boundingBox(); assert.ok(bar.height < 80 && bar.y > h/2); }
      await page.keyboard.press('h'); await settled(page);

      // one finger dragged aims and opens nothing
      const before = await look(), y = Math.round(h*.45);
      await fingerDrag(page, 60, y, 0, 60);
      const one = await look(); assert.ok(!one.shown && one.phi !== before.phi);
      // two fingers dragged the same way turn the same way, less: 0.01° for each point along the turn
      await touch('touchStart', [{ x: 40, y, id: 1 }]); await touch('touchStart', [{ x: 40, y, id: 1 }, { x: 80, y, id: 2 }]);
      for (let i = 1; i <= 6; i++) await touch('touchMove', [{ x: 40, y: y + 10*i, id: 1 }, { x: 80, y: y + 10*i, id: 2 }]);
      const two = await look(), fine = two.phi - one.phi, coarse = one.phi - before.phi;
      assert.ok(fine*coarse > 0 && Math.abs(fine) < Math.abs(coarse)/2, `${w}: finer, ${fine} against ${coarse}`);
      assert.ok(Math.abs(fine) > .1*Math.PI/180 && Math.abs(fine) <= .61*Math.PI/180, `${w}: ${fine*180/Math.PI} degrees for 60 points`);
      assert.equal(two.shown, false, 'and it opens nothing');
      // one lifted: the finger left does nothing more
      await touch('touchEnd', [{ x: 80, y: y + 60, id: 2 }]);
      await touch('touchMove', [{ x: 80, y: y - 40, id: 2 }]); await touch('touchEnd', []);
      { const s = await look(); assert.equal(s.phi, two.phi); assert.equal(s.shown, false); }
      // a second finger during a pull changes nothing
      await tap(w/2, Math.round(h*.52));
      const p = await centre(page, '#pullbtn');
      await touch('touchStart', [{ ...p, id: 1 }]); await touch('touchMove', [{ x: p.x, y: p.y - 60, id: 1 }]);
      await touch('touchStart', [{ x: p.x, y: p.y - 60, id: 1 }, { x: 60, y: 300, id: 2 }]);
      await touch('touchMove', [{ x: p.x, y: p.y - 60, id: 1 }, { x: 60, y: 360, id: 2 }]);
      { const s = await look(); assert.equal(s.mode, 'pull'); assert.equal(s.phi, two.phi); }
      await cancelTouch(page, cdp); assert.equal((await look()).mode, 'aim');

      // pulled from the ring: the ring closes, the button stays under the hand, and letting go shoots
      await tap(w/2, Math.round(h*.52));
      const q = await centre(page, '#pullbtn');
      await touch('touchStart', [{ ...q, id: 1 }]); await touch('touchMove', [{ x: q.x + 40, y: q.y - 50, id: 1 }]);
      { const s = await look(), now = await centre(page, '#pullbtn'); assert.equal(s.mode, 'pull'); assert.equal(s.shown, false); assert.ok(Math.hypot(now.x - q.x, now.y - q.y) < 1, 'the button stays put'); }
      await touch('touchEnd', []);
      assert.equal((await look()).mode, 'run');
      assert.deepEqual(errors, []);
      await ctx.close();
    }
  } finally { await browser.close(); await srv.close(); }
});
