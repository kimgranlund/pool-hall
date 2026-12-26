// Option C in a real browser: the shot runs in a module worker, and the main thread's frame work
// during a break stays small because no physics steps there. Without workers the page falls back to this thread.
// That a shot ends the same through either port is held exactly, without a browser, by tests/shot.test.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve } from './serve.js';
import { aimAt, centre, stroke, openTable } from './ui.js';

/** Break 9-ball, timing every controller tick and the stroke itself. @param {import('playwright').Page} page */
async function timedBreak(page) {
  await page.evaluate(() => {
    const c = window.__pool.controller, t0 = c.tick, s0 = c.shoot; window.__ticks = []; window.__shoot = 0;
    c.tick = dt => { const a = performance.now(); t0(dt); window.__ticks.push(performance.now() - a); };
    c.shoot = () => { const a = performance.now(), r = s0(); window.__shoot = performance.now() - a; return r; };
  });
  const { x, y } = await centre(page, '.ball[data-id="0"]');
  await aimAt(page, x + 300, y); await stroke(page, x + 300, y, -200, 0);
  await page.waitForFunction(() => window.__pool.model().mode === 'aim', null, { timeout: 30000 });
  return page.evaluate(() => ({ worst: Math.max(...window.__ticks), p95: window.__ticks.slice().sort((a, b) => a - b)[Math.floor(0.95*window.__ticks.length)], frames: window.__ticks.length, shoot: window.__shoot }));
}

test('worker: the break runs off the main thread, and a page without workers falls back to it', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1300, height: 900 } });
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    await openTable(page, srv.url); await page.waitForSelector('.ball[data-id="0"]');
    await page.waitForTimeout(300);
    assert.equal(await page.evaluate(() => window.__pool.sim()), 'worker', 'the worker started');
    const w = await timedBreak(page);

    const fb = await browser.newPage({ viewport: { width: 1300, height: 900 } });
    fb.on('pageerror', e => errors.push(e.message));
    await fb.addInitScript(() => { delete window.Worker; });
    await openTable(fb, srv.url); await fb.waitForSelector('.ball[data-id="0"]');
    assert.equal(await fb.evaluate(() => window.__pool.sim()), 'thread');
    console.log(`worker: p95 tick ${w.p95.toFixed(2)} ms, worst ${w.worst.toFixed(2)} ms over ${w.frames} frames, stroke ${w.shoot.toFixed(1)} ms`);
    // a percentile, not the worst tick: a single frame can stall on CPU contention when the suites run together
    assert.ok(w.p95 < 3, `worker: 95th-percentile main-thread tick ${w.p95.toFixed(2)} ms`);
    assert.ok(w.shoot < 10, `worker: stroke took ${w.shoot.toFixed(1)} ms on the main thread`);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); await srv.close(); }
});
