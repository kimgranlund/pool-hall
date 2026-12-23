// Sharing a shot in a real browser: the link for the last shot, opened in a fresh page, plays that
// shot as a replay, ball for ball, and leaves the live game alone.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve } from './serve.js';
import { openTable } from './ui.js';

test('share: a shot link opens as a replay of the same shot in a new page', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1300, height: 900 } });
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    await openTable(page, srv.url);
    await page.evaluate(() => { const c = window.__pool.controller; c.setAim(0.003); c.setPower(1); c.fire(); c.setTimeScale(8); });
    await page.waitForFunction(() => window.__pool.model().mode !== 'run' && window.__pool.replay.count() === 1, null, { timeout: 60000 });
    const link = await page.evaluate(() => window.__pool.replay.link());
    assert.match(link, /^https:\/\/kimgranlund\.github\.io\/pool-hall\/#shot-[a-z2-7]+$/);
    const rest = await page.evaluate(() => window.__pool.model().balls.map(b => [b.id, b.on, Math.fround(b.x), Math.fround(b.y)]));

    const other = await browser.newPage({ viewport: { width: 1300, height: 900 } });
    other.on('pageerror', e => errors.push(e.message));
    await other.goto(srv.url + '#' + link.split('#')[1]); await other.waitForSelector('.ball[data-id="0"]');
    await other.evaluate(() => window.__pool.ai.setLevel(null));
    const opened = await other.evaluate(() => window.__pool.replay.opened());
    assert.ok(opened && opened.same, JSON.stringify(opened));
    assert.ok(await other.evaluate(() => window.__pool.replay.state().active), 'the shared shot is playing');
    // jump to its end: the balls drawn are where they stopped in the first page
    await other.evaluate(() => { window.__pool.replay.pause(); window.__pool.replay.seek(1); });
    // a potted ball stays drawn in its drop (.sink) while the replay is paused, so count the balls still on the cloth
    const want = rest.filter(b => b[1]).map(b => String(b[0]));
    await other.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
    const onCloth = await other.evaluate(() => [...document.querySelectorAll('.ball[data-id]')].filter(e => getComputedStyle(e).display !== 'none' && !e.classList.contains('sink')).map(e => e.dataset.id));
    assert.deepEqual(onCloth.sort(), want.sort(), 'the same balls on the table as the shot left');
    assert.equal(await other.evaluate(() => window.__pool.model().match.brk), true, 'the live game in the new page is untouched');
    assert.deepEqual(errors, []);
  } finally { await browser.close(); await srv.close(); }
});

test('share: Copy link puts the shot link on the clipboard, and an opened link says so', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const ctx = await browser.newContext({ viewport: { width: 1300, height: 900 } });
    await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: srv.url });
    const page = await ctx.newPage();
    await openTable(page, srv.url);
    assert.equal(await page.locator('#sharebtn').isDisabled(), true, 'nothing to share before a shot');
    await page.evaluate(() => { const c = window.__pool.controller; c.setAim(0.003); c.setPower(1); c.fire(); c.setTimeScale(8); });
    await page.waitForFunction(() => window.__pool.model().mode !== 'run' && window.__pool.replay.count() === 1, null, { timeout: 60000 });
    await page.click('#sharebtn');
    await page.waitForFunction(() => !document.querySelector('#sharenote').hidden);
    const clip = await page.evaluate(() => navigator.clipboard.readText()), link = await page.evaluate(() => window.__pool.replay.link());
    assert.equal(clip, link, 'the clipboard holds the shot link');
    assert.equal(await page.evaluate(() => window.__pool.log.shots()[0].link), clip);
    // Serve this checkout at the published address, keeping the clipboard URL intact.
    const site = 'https://kimgranlund.github.io/pool-hall/';
    assert.equal(clip, site + '#' + await page.evaluate(() => window.__pool.replay.code()));
    const other = await ctx.newPage();
    await other.route(site + '**', async route => {
      const response = await route.fetch({ url: srv.url + route.request().url().slice(site.length) });
      await route.fulfill({ response });
    });
    try {
      await other.goto(clip); await other.waitForSelector('.ball[data-id="0"]');
      await other.waitForFunction(() => !document.querySelector('#sharenote').hidden, null, { timeout: 10000 });
      assert.ok(await other.evaluate(() => window.__pool.replay.opened()?.same));
      assert.match(await other.locator('#sharenote').textContent(), /shared shot/);
      // The write-up and the workers can still be loading: closing now would fail their route.fetch after the test.
    } finally { await other.unrouteAll({ behavior: 'wait' }); }
  } finally { await browser.close(); await srv.close(); }
});
