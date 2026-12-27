// The game screen's chrome in a real browser: the table turned on its side on an upright phone (and
// a drag still turns the aim to its target), player mode by button, key and #play, and the Keys legend.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve } from './serve.js';
import { aimAt, centre } from './ui.js';

test('upright phone: the table turns on its side and a drag turns the aim to its target', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    await page.goto(srv.url); await page.waitForSelector('.ball[data-id="0"]');
    await page.evaluate(() => window.__pool.ai?.setLevel(null));
    assert.ok(await page.locator('#table').evaluate(e => e.hasAttribute('data-rot')), 'turned');
    const box = await page.locator('#table').boundingBox();
    assert.ok(box.height > box.width * 1.5, `drawn tall: ${box.width} x ${box.height}`);
    assert.ok(box.x >= 0 && box.x + box.width <= 390 + 0.5, 'inside the screen');
    // the trays sit under the turned table, side by side, inside the table's column
    const trays = await page.evaluate(() => [0, 1].map(s => { const r = document.querySelector(`.tray[data-seat="${s}"] .gully`).getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom }; }));
    const col = await page.locator('#tablewrap').boundingBox();
    for (const t of trays) {
      assert.ok(t.t >= box.y + box.height, `tray below the table: tray top ${t.t}, table bottom ${box.y + box.height}`);
      // within a 320 px row centred under the turned table (narrower than that here)
      const row = Math.min(col.width, Math.max(box.width, 320)), mid = box.x + box.width/2;
      assert.ok(t.l >= mid - row/2 - 0.5 && t.r <= mid + row/2 + 0.5, `tray within the score row: ${t.l}..${t.r}, row ${row}`);
      assert.ok(t.b <= col.y + col.height + 1, `tray inside the column: ${t.b} vs ${col.y + col.height}`);
    }
    assert.ok(trays[0].r <= trays[1].l, 'player 1\'s tray on the left, player 2\'s on the right');
    // the head end is at the bottom: the cue ball (behind the head string) is below the rack
    const cue = await centre(page, '.ball[data-id="0"]'), one = await centre(page, '.ball[data-id="1"]');
    assert.ok(cue.y > one.y + 100, 'cue ball below the rack');
    // aim at the 1 by pointer: the model's aim points from the cue ball to the 1 in world terms
    await aimAt(page, one.x, one.y);
    const m = await page.evaluate(() => window.__pool.model());
    const c0 = m.balls.find(b => b.id === 0), b1 = m.balls.find(b => b.id === 1);
    const want = Math.atan2(b1.y - c0.y, b1.x - c0.x);
    let d = Math.abs(m.stroke.phi - want) % (2*Math.PI); d = Math.min(d, 2*Math.PI - d);
    assert.ok(d < 0.02, `aim ${m.stroke.phi.toFixed(3)} vs ${want.toFixed(3)}`);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); await srv.close(); }
});

test('wide screen: the table stays flat', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1300, height: 800 } });
    await page.goto(srv.url); await page.waitForSelector('.ball[data-id="0"]');
    assert.equal(await page.locator('#table').evaluate(e => e.hasAttribute('data-rot')), false);
  } finally { await browser.close(); await srv.close(); }
});

test('player mode: button, backslash and #play; Keys shows the legend', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1300, height: 800 } });
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    await page.goto(srv.url); await page.waitForSelector('.ball[data-id="0"]');
    const on = () => page.evaluate(() => document.documentElement.hasAttribute('data-player'));
    assert.equal(await on(), false);
    await page.click('#fullbtn');
    assert.equal(await on(), true);
    assert.equal(await page.locator('#writeup').isVisible(), false, 'the page below is hidden');
    assert.equal(await page.locator('#fullbtn').getAttribute('aria-pressed'), 'true');
    await page.click('#fullbtn');
    assert.equal(await on(), false);
    await page.locator('#table').hover();
    await page.keyboard.down('Backslash');
    assert.equal(await on(), true, 'backslash enters');
    await page.keyboard.down('Backslash');
    await page.keyboard.up('Backslash');
    assert.equal(await on(), true, 'holding the shortcut does not toggle back');
    await page.keyboard.press('Backslash');
    assert.equal(await on(), false, 'backslash leaves');
    // the legend: hidden at rest, shown by Keys
    assert.equal(await page.locator('#legend').isVisible(), false);
    await page.click('#keysbtn');
    assert.equal(await page.locator('#legend').isVisible(), true);
    // at the top of the window, above the table and inside the table's column, clear of the side columns (Kim, 2026-12-16)
    for (const [w, h] of [[1300, 800], [900, 600]]) {
      const pg = await browser.newPage({ viewport: { width: w, height: h } });
      await pg.goto(srv.url); await pg.waitForSelector('.ball[data-id="0"]'); await pg.click('#keysbtn'); await pg.click('#spinbtn');
      const lg = await pg.evaluate(() => { const R = s => document.querySelector(s).getBoundingClientRect(), l = R('#legend'), c = R('.center');
        return { top: l.top, bottom: l.bottom, l: l.left, r: l.right, table: R('#table').top, cl: c.left, cr: c.right }; });
      assert.ok(lg.top >= 4 && lg.top <= 12 && lg.bottom < lg.table && lg.l >= lg.cl && lg.r <= lg.cr, `${w}x${h}: the legend sits at the top of the window, above the table, in its column ${JSON.stringify(lg)}`);
      await pg.close();
    }
    // A home-screen launch should use the same #play entry point under the Pages subdirectory.
    const href = await page.locator('link[rel=manifest]').getAttribute('href');
    const manifest = await (await page.request.get(new URL(href, srv.url).href)).json();
    const base = new URL(href, 'https://kimgranlund.github.io/pool-hall/');
    assert.equal(new URL(manifest.scope, base).href, 'https://kimgranlund.github.io/pool-hall/');
    assert.equal(new URL(manifest.start_url, base).href, 'https://kimgranlund.github.io/pool-hall/#play');
    assert.equal(new URL(manifest.icons[0].src, base).href, 'https://kimgranlund.github.io/pool-hall/icon.svg');
    assert.equal(manifest.display, 'standalone');
    await page.goto(new URL(manifest.start_url, new URL(href, srv.url)).href);
    await page.waitForSelector('.ball[data-id="0"]');
    assert.equal(await on(), true, '#play opens in player mode');
    assert.deepEqual(errors, []);
  } finally { await browser.close(); await srv.close(); }
});
