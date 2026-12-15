// The game screen's chrome in a real browser: the table turned on its side on an upright phone (and
// aiming still lands where the pointer is), player mode by button, key and #play, and the Keys legend.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve } from './serve.js';
import { aimAt, centre } from './ui.js';

test('upright phone: the table turns on its side and aiming follows the pointer', async () => {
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
    assert.equal(await page.locator('#writeup').isVisible(), false, 'write-up hidden');
    assert.equal(await page.locator('#fullbtn').getAttribute('aria-pressed'), 'true');
    await page.click('#fullbtn');
    assert.equal(await on(), false);
    await page.locator('#table').hover();
    await page.keyboard.press('Backslash');
    assert.equal(await on(), true, 'backslash enters');
    await page.keyboard.press('Backslash');
    assert.equal(await on(), false, 'backslash leaves');
    // the legend: hidden at rest, shown by Keys
    assert.equal(await page.locator('#legend').isVisible(), false);
    await page.click('#keysbtn');
    assert.equal(await page.locator('#legend').isVisible(), true);
    await page.goto(srv.url + '#play'); await page.waitForSelector('.ball[data-id="0"]');
    assert.equal(await on(), true, '#play opens in player mode');
    assert.deepEqual(errors, []);
  } finally { await browser.close(); await srv.close(); }
});
