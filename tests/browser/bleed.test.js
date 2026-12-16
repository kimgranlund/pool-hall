// The full-bleed layout (docs/mobile-full-bleed.md, step 1): in player mode on an upright touch phone, behind ?bleed, the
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

test('full bleed: aiming lands where the pointer is', async () => {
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

test('full bleed: only with the flag, in player mode, on an upright touch phone', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    for (const [name, url, w, h, touch] of /** @type {[string, string, number, number, boolean][]} */ ([
      ['no flag', '#play', 440, 956, true], ['not player mode', '?bleed', 440, 956, true],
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
