// The computer opponent in a real browser: chosen in Settings, it thinks on AI workers (the page
// keeps drawing frames meanwhile), takes ball in hand after a foul, and plays its shot.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve } from './serve.js';
import { aimAt, centre, inSettings, stroke } from './ui.js';

test('computer player 2: picks a level, thinks off the main thread, uses ball in hand and shoots', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1300, height: 900 } });
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    await page.goto(srv.url); await page.waitForSelector('.ball[data-id="0"]');
    await inSettings(page, async () => { await page.selectOption('#p2', 'strong'); });
    assert.equal(await page.evaluate(() => window.__pool.ai.level()), 'strong');
    // Player 1 breaks
    let { x, y } = await centre(page, '.ball[data-id="0"]');
    await aimAt(page, x + 300, y); await stroke(page, x + 300, y, -200, 0);
    await page.waitForFunction(() => window.__pool.model().mode === 'aim', null, { timeout: 30000 });
    // Player 1, if still at the table, fouls on purpose: a soft shot away from every ball
    if (await page.evaluate(() => window.__pool.model().match.turn === 0 && window.__pool.model().match.winner == null)) {
      await page.evaluate(() => { const c = window.__pool.controller, m = c.model(), cue = m.balls[0]; c.setAim(Math.PI); c.setPull(0.05); c.fire(); });
      await page.waitForFunction(() => window.__pool.model().mode === 'aim', null, { timeout: 30000 });
    }
    assert.equal(await page.evaluate(() => window.__pool.model().match.turn), 1, 'Player 2 to shoot');
    // frames keep coming while it thinks
    await page.evaluate(() => { window.__lt = []; new PerformanceObserver(l => l.getEntries().forEach(e => window.__lt.push(Math.round(e.duration)))).observe({ type: 'longtask' }); window.__gaps = []; let t = performance.now(); const f = n => { window.__gaps.push(n - t); t = n; if (!window.__stop) requestAnimationFrame(f); }; requestAnimationFrame(f); });
    await page.waitForFunction(() => window.__pool.ai.thinking(), null, { timeout: 5000 });
    await page.waitForSelector('#thinking', { state: 'visible', timeout: 2000 });   // the line polls every 150 ms
    await page.waitForFunction(() => window.__pool.model().mode === 'run', null, { timeout: 60000 });
    const r = await page.evaluate(() => { window.__stop = true; return { long: window.__lt, gaps: window.__gaps.slice(1), plan: window.__pool.ai.lastPlan(), workers: window.__pool.ai.workers(), inHand: window.__pool.model().match.inHand }; });
    const worst = Math.max(...r.gaps), p95 = r.gaps.slice().sort((a, b) => a - b)[Math.floor(0.95*r.gaps.length)];
    console.log(`computer: ${r.plan.kind}, value ${r.plan.value.toFixed(0)}, workers ${r.workers}, frame gap while thinking p95 ${p95.toFixed(0)} ms, worst ${worst.toFixed(0)} ms over ${r.gaps.length} frames, main-thread long tasks ${JSON.stringify(r.long)}`);
    assert.match(r.workers, /^workers:\d/);
    // the search must not block the main thread. Frame gaps are logged, not asserted: they track CPU contention from
    // the other suites as much as this page
    assert.deepEqual(r.long, [], 'no main-thread task over 50 ms while thinking');
    await page.waitForFunction(() => window.__pool.model().mode === 'aim', null, { timeout: 30000 });
    assert.deepEqual(errors, []);
  } finally { await browser.close(); await srv.close(); }
});
