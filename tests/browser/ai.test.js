// The computer opponent in a real browser: chosen in Settings, it thinks on AI workers (the page
// keeps drawing frames meanwhile), takes ball in hand after a foul, and plays its shot.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve } from './serve.js';
import { aimAt, centre, inSettings, stroke } from './ui.js';

/** A main-thread task that runs this long on the CPU blocks the page: the Long Tasks API's 50 ms. */
const BLOCKING_MS = 50;

/**
 * The page's main-thread tasks in a Chrome trace, in ms: `wall` is the task's length on the clock (what the Long Tasks
 * API reports), `cpu` the time its thread ran. On a shared runner the thread is put off the CPU mid-task, so `wall`
 * grows with the load from the other suites while `cpu` does not (tests/CONTEXT.md has the measurements).
 * @param {Buffer} trace @returns {{ wall: number, cpu: number }[]}
 */
function mainThreadTasks(trace) {
  const ev = JSON.parse(trace.toString()).traceEvents;
  const mains = ev.filter(e => e.ph === 'M' && e.name === 'thread_name' && e.args?.name === 'CrRendererMain');
  const runs = mains.map(m => ev.filter(e => e.ph === 'X' && e.name === 'RunTask' && e.pid === m.pid && e.tid === m.tid));
  // The page's renderer is the one whose main thread ran longest. Not the one with the most tasks: a search on the main
  // thread runs few long tasks, so an idle page drawing frames would outnumber it.
  const ran = (/** @type {any[]} */ r) => r.reduce((sum, t) => sum + (t.tdur ?? 0), 0);
  const tasks = runs.reduce((a, b) => ran(b) > ran(a) ? b : a, []);
  assert.ok(tasks.length > 50, `the trace holds the page's main-thread tasks (found ${tasks.length})`);
  // Chrome leaves the thread time off a task of a few microseconds; there the clock time bounds it
  const bare = tasks.filter(t => typeof t.tdur !== 'number' && t.dur > 1000);
  assert.deepEqual(bare.map(t => t.dur), [], 'every task over 1 ms carries its thread time (tdur)');
  return tasks.map(t => ({ wall: t.dur/1000, cpu: (t.tdur ?? t.dur)/1000 }));
}

/**
 * Open the page with Player 2 on `strong`, break, foul if Player 1 is still at the table, then record the main thread
 * and the frames from the moment the computer starts thinking until it strokes.
 * @param {import('playwright').Browser} browser @param {string} url @param {{ blockAiWorker?: boolean }} [opts]
 */
async function thinkOnce(browser, url, opts = {}) {
  const page = await browser.newPage({ viewport: { width: 1300, height: 900 } });
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  if (opts.blockAiWorker) await page.route('**/ai-worker.js', r => r.abort());   // the pool falls back to this thread
  await page.goto(url); await page.waitForSelector('.ball[data-id="0"]');
  await inSettings(page, async () => { await page.selectOption('#p2', 'strong'); });
  assert.equal(await page.evaluate(() => window.__pool.ai.level()), 'strong');
  // Player 1 breaks
  let { x, y } = await centre(page, '.ball[data-id="0"]');
  await aimAt(page, x + 300, y); await stroke(page, x + 300, y, -200, 0);
  await page.waitForFunction(() => window.__pool.model().mode === 'aim', null, { timeout: 30000 });
  // Player 1, if still at the table, fouls on purpose: a soft shot away from every ball
  if (await page.evaluate(() => window.__pool.model().match.turn === 0 && window.__pool.model().match.winner == null)) {
    await page.evaluate(() => { const c = window.__pool.controller; c.setAim(Math.PI); c.setPull(0.05); c.fire(); });
    await page.waitForFunction(() => window.__pool.model().mode === 'aim', null, { timeout: 30000 });
  }
  assert.equal(await page.evaluate(() => window.__pool.model().match.turn), 1, 'Player 2 to shoot');
  // frames keep coming while it thinks
  await browser.startTracing(page, { categories: ['toplevel', 'devtools.timeline', 'disabled-by-default-devtools.timeline'] });   // RunTask: DevTools' Task
  await page.evaluate(() => { window.__lt = []; new PerformanceObserver(l => l.getEntries().forEach(e => window.__lt.push(Math.round(e.duration)))).observe({ type: 'longtask' }); window.__gaps = []; let t = performance.now(); const f = n => { window.__gaps.push(n - t); t = n; if (!window.__stop) requestAnimationFrame(f); }; requestAnimationFrame(f); });
  await page.waitForFunction(() => window.__pool.ai.thinking(), null, { timeout: 5000 });
  await page.waitForSelector('#thinking', { state: 'visible', timeout: 2000 });   // the line polls every 150 ms
  await page.waitForFunction(() => window.__pool.model().mode === 'run', null, { timeout: 60000 });
  const r = await page.evaluate(() => { window.__stop = true; return { long: window.__lt, gaps: window.__gaps.slice(1), plan: window.__pool.ai.lastPlan(), workers: window.__pool.ai.workers() }; });
  const tasks = mainThreadTasks(await browser.stopTracing());
  return { page, errors, ...r, tasks };
}

test('computer player 2: picks a level, thinks off the main thread, uses ball in hand and shoots', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const r = await thinkOnce(browser, srv.url);
    const worst = Math.max(...r.gaps), p95 = r.gaps.slice().sort((a, b) => a - b)[Math.floor(0.95*r.gaps.length)];
    const cpu = Math.max(...r.tasks.map(t => t.cpu)), wall = Math.max(...r.tasks.map(t => t.wall));
    console.log(`computer: ${r.plan.kind}, value ${r.plan.value.toFixed(0)}, workers ${r.workers}, frame gap while thinking p95 ${p95.toFixed(0)} ms, worst ${worst.toFixed(0)} ms over ${r.gaps.length} frames; longest main-thread task ${cpu.toFixed(0)} ms on the CPU, ${wall.toFixed(0)} ms on the clock, over ${r.tasks.length} tasks; long tasks by the clock ${JSON.stringify(r.long)}`);
    assert.match(r.workers, /^workers:\d/);
    // The search must not block the main thread. It is judged by the time each task ran on the CPU: frame gaps and the
    // Long Tasks API's clock time are logged, not asserted, since they track CPU contention from the other suites as much
    // as this page.
    assert.deepEqual(r.tasks.filter(t => t.cpu > BLOCKING_MS).map(t => Math.round(t.cpu)), [], `no main-thread task over ${BLOCKING_MS} ms on the CPU while thinking`);
    await r.page.waitForFunction(() => window.__pool.model().mode === 'aim', null, { timeout: 30000 });
    assert.deepEqual(r.errors, []);
    await r.page.close();   // the trace covers the whole browser: leave only the control's page in it

    // The control: with the AI worker blocked the pool searches on this thread, and the same measure must catch it.
    const c = await thinkOnce(browser, srv.url, { blockAiWorker: true });
    const blocking = c.tasks.filter(t => t.cpu > BLOCKING_MS).map(t => Math.round(t.cpu));
    console.log(`control, search on the main thread: workers ${c.workers}, main-thread tasks over ${BLOCKING_MS} ms on the CPU ${JSON.stringify(blocking)}`);
    assert.equal(c.workers, 'thread:0', 'the control searched on the main thread');
    assert.ok(blocking.length > 0, 'the CPU-time measure catches a search on the main thread');
  } finally { await browser.close(); await srv.close(); }
});
