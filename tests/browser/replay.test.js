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
    const early = await centre(page, '.ball[data-id="0"]');
    assert.ok(Math.hypot(early.x - start.x, early.y - start.y) < 1, `the cue ball is drawn back at the start of the shot: ${JSON.stringify({ start, rest, early })}`);
    await page.evaluate(() => window.__pool.replay.resume());
    const st = await page.evaluate(() => window.__pool.replay.state());
    assert.ok(st.active && st.rate === 0.25 && st.duration > 1, JSON.stringify(st));
    await page.evaluate(() => window.__pool.replay.seek(1));
    await page.waitForFunction(() => !window.__pool.replay.state().active, null, { timeout: 5000 });
    const back = await centre(page, '.ball[data-id="0"]');
    assert.ok(Math.hypot(back.x - rest.x, back.y - rest.y) < 1, 'live table again');
    assert.deepEqual(errors, []);
  } finally { await browser.close(); await srv.close(); }
});
