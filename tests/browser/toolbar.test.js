// The lean game screen: an icon toolbar under the table, a score line along the trays, the spin and power controls
// out of sight until asked for (always shown on a touch screen). Checks what the icon-only design must still give:
// a name and a big enough target for every button, readable names in the score line for both players, a turn shown
// by more than brightness, and a way to every shot control without a modifier key.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve } from './serve.js';
import { openTable } from './ui.js';

/** WCAG relative luminance contrast of two computed CSS colours (rgb() or rgba() over an opaque one). */
const contrastIn = page => page.evaluate(() => {
  const rgb = s => s.match(/[\d.]+/g).slice(0, 3).map(Number);
  const lum = c => { const [r, g, b] = c.map(v => { v /= 255; return v <= 0.03928 ? v/12.92 : ((v + 0.055)/1.055)**2.4; }); return 0.2126*r + 0.7152*g + 0.0722*b; };
  const ratio = (a, b) => { const [x, y] = [lum(rgb(a)), lum(rgb(b))].sort((p, q) => q - p); return (x + 0.05)/(y + 0.05); };
  const bg = getComputedStyle(document.body).backgroundColor;
  return [...document.querySelectorAll('#scoreline .nm, #scoreline .det:not(:empty), #scoreline .pts, #scoreline .gm, .toolbar button.ic:not(:disabled)')]
    .filter(e => e.getClientRects().length)
    .map(e => ({ who: e.id || e.className, ratio: ratio(getComputedStyle(e).color, bg) }));
});

test('toolbar: every button is named and big enough; the score line reads; shot controls hide until asked for', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    await openTable(page, srv.url);
    const buttons = await page.evaluate(() => [...document.querySelectorAll('.toolbar button')].map(b => {
      const r = b.getBoundingClientRect(); return { id: b.id, name: b.getAttribute('aria-label') ?? '', w: r.width, h: r.height };
    }));
    assert.ok(buttons.length >= 9, `nine or more toolbar buttons: ${buttons.length}`);
    for (const b of buttons) {
      assert.ok(b.name.trim().length > 2, `${b.id} has a name`);
      assert.ok(b.w >= 24 && b.h >= 24, `${b.id} is at least 24 px (WCAG 2.5.8): ${b.w}×${b.h}`);
    }
    // the tooltip prints the name on keyboard focus too, not only on mouse hover
    await page.focus('#settingsbtn'); await page.keyboard.press('Tab'); await page.waitForTimeout(250);   // reached by Tab: focus-visible
    assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('#fullbtn'), '::after').content), '"Full screen (\\\\)"');
    assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('#fullbtn'), '::after').opacity), '1', 'the tooltip shows on focus');

    // contrast: names, details, scores and enabled icons at 4.5:1 or more against the page, for both players
    for (const c of await contrastIn(page)) assert.ok(c.ratio >= 4.5, `${c.who} contrast ${c.ratio.toFixed(2)}:1`);
    // the shooter is marked by a dot and by text for a screen reader, not by brightness alone
    assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('#p0'), '::before').backgroundColor !== getComputedStyle(document.querySelector('#p1'), '::before').backgroundColor), true, 'a dot marks the shooter');
    assert.equal(await page.locator('#p0 .turnsr').textContent(), ' (to shoot), score 0');
    assert.equal(await page.locator('#p1 .turnsr').textContent(), ', score 0');

    // the shot controls: hidden; the stroke key shows the power bar; power loaded by key keeps it; the spin button pins both
    assert.equal(await page.locator('#power').isVisible(), false);
    await page.keyboard.down('Control'); await page.mouse.move(640, 300); await page.waitForTimeout(100);
    assert.equal(await page.locator('#power').isVisible(), true, 'holding the stroke key shows the power bar');
    assert.equal(await page.locator('#pad').isVisible(), false, 'but not the spin control');
    await page.keyboard.up('Control'); await page.mouse.move(640, 310); await page.waitForTimeout(100);
    assert.equal(await page.locator('#power').isVisible(), false);
    await page.locator('#table').focus(); await page.keyboard.press('r'); await page.waitForTimeout(100);
    assert.equal(await page.locator('#power').isVisible(), true, 'power loaded by key shows the bar');
    for (let i = 0; i < 20 && await page.evaluate(() => window.__pool.controller.power().fraction) > 0; i++) await page.keyboard.press('f');
    await page.waitForTimeout(100);
    assert.equal(await page.locator('#power').isVisible(), false, 'no power loaded: the bar hides again');
    const tableBox = () => page.evaluate(() => { const r = document.querySelector('#table').getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map(Math.round).join(); });
    const before = await tableBox();
    await page.click('#spinbtn');
    assert.equal(await page.locator('#spinbtn').getAttribute('aria-pressed'), 'true');
    assert.ok(await page.locator('#pad').isVisible() && await page.locator('#power').isVisible(), 'the spin button shows spin and power');
    assert.equal(await tableBox(), before, 'the table does not move or resize when they show');
    await page.click('#spinbtn');
    assert.equal(await page.locator('#pad').isVisible(), false, 'and hides them again');

    // speed: steps the playback speed in Settings and says which
    await page.click('#speedbtn');
    assert.equal(await page.locator('#speed').inputValue(), '0.5');
    assert.equal(await page.locator('#speedbtn').getAttribute('aria-label'), 'Playback speed: ½ speed');
    assert.deepEqual(errors, []);

    // a touch screen has no modifier keys: spin and power show from the start, the targets are 44 px
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    const phone = await ctx.newPage();
    await openTable(phone, srv.url);
    assert.ok(await phone.locator('#pad').isVisible() && await phone.locator('#power').isVisible(), 'touch: spin and power show');
    assert.equal(await phone.locator('#spinbtn').getAttribute('aria-pressed'), 'true');
    const sizes = await phone.evaluate(() => [...document.querySelectorAll('.toolbar button')].map(b => b.getBoundingClientRect()));
    // 44 px tall; ten buttons share 390 px, so about 36 px wide (WCAG 2.5.8 asks 24)
    for (const r of sizes) { assert.ok(r.height >= 44 && r.width >= 35, `touch target ${r.width}×${r.height}`); assert.ok(r.left >= 0 && r.right <= 390, 'inside the screen'); }
    for (const c of await contrastIn(phone)) assert.ok(c.ratio >= 4.5, `phone: ${c.who} contrast ${c.ratio.toFixed(2)}:1`);
    // the score line sits under the turned table, inside the screen, and shows both names whole
    const names = await phone.evaluate(() => [...document.querySelectorAll('#scoreline .nm')].map(e => ({ cut: e.scrollWidth > e.clientWidth, r: e.getBoundingClientRect().right })));
    for (const n of names) assert.ok(!n.cut && n.r <= 390, `phone: a name is cut or off screen: ${JSON.stringify(n)}`);
    const dets = await phone.evaluate(() => [...document.querySelectorAll('#scoreline .det')].map(e => e.scrollWidth - e.clientWidth));
    for (const d of dets) assert.equal(d, 0, 'phone: each player\'s detail (racks, group, fouls) shows whole');
    const pBox = () => phone.evaluate(() => { const r = document.querySelector('#table').getBoundingClientRect(); return [r.width, r.height].map(Math.round).join(); });
    const pb = await pBox(); await phone.click('#spinbtn'); await phone.waitForTimeout(100);
    assert.equal(await phone.locator('#pad').isVisible(), false, 'touch: the spin button hides them');
    assert.equal(await pBox(), pb, 'touch: the table keeps its size when they hide');
    await ctx.close();

    // a phone on its side: the toolbar runs down the left, the status line shows whole inside the rules text, the table keeps most of the height
    const side = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
    const land = await side.newPage();
    await openTable(land, srv.url);
    const lay = await land.evaluate(() => { const R = s => document.querySelector(s).getBoundingClientRect(); return { st: R('#status'), info: R('.info'), bar: R('.toolbar'), table: R('#table') }; });
    assert.ok(lay.st.top >= lay.info.top && lay.st.bottom <= lay.info.bottom, `landscape: status inside the rules text ${lay.st.top}..${lay.st.bottom} vs ${lay.info.top}..${lay.info.bottom}`);
    assert.ok(lay.bar.right < lay.table.left && lay.bar.height > lay.bar.width, 'landscape: the toolbar stands left of the table');
    assert.ok(lay.table.height >= 0.7*390, `landscape: the table keeps the height: ${lay.table.height}`);
    await side.close();
  } finally { await browser.close(); await srv.close(); }
});
