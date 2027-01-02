// Sharing a shot in a real browser: the link for the last shot, opened in a fresh page, plays that
// shot as a replay, ball for ball, and leaves the live game alone.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve } from './serve.js';
import { openTable } from './ui.js';
import * as PP from '../../src/physics/index.js';
import { runShot } from '../../src/physics/shot.js';
import { newGame } from '../../src/rules/index.js';
import { seeded } from '../../src/rng.js';
import { encodeShot } from '../../src/app/shotcode.js';
import { B } from '../../src/view/scene.js';

test('share: a shot link opens as a replay of the same shot in a new page', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1300, height: 900 } });
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    await openTable(page, srv.url);
    await page.evaluate(() => { const c = window.__pool.controller; c.setAim(0.003); c.setPower(1); c.fire(); c.setTimeScale(8); });
    await page.waitForFunction(() => window.__pool.model().mode !== 'run' && window.__pool.replay.count() === 1, null, { timeout: 60000 });
    const link = await page.evaluate(() => window.__pool.replay.link());
    assert.match(link, /^https:\/\/pool-hall\.xyz\/#shot-[a-z2-7]+$/);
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
    const site = 'https://pool-hall.xyz/';
    assert.equal(clip, site + '#' + await page.evaluate(() => window.__pool.replay.code()));
    const other = await ctx.newPage();
    await other.route('https://coach.pool-hall.xyz/**', r => r.abort());   // never the live server
    await other.route(site + '**', async route => {
      const response = await route.fetch({ url: srv.url + route.request().url().slice(site.length) });
      await route.fulfill({ response });
    });
    try {
      await other.goto(clip); await other.waitForSelector('.ball[data-id="0"]');
      await other.waitForFunction(() => !document.querySelector('#sharenote').hidden, null, { timeout: 10000 });
      assert.ok(await other.evaluate(() => window.__pool.replay.opened()?.same));
      assert.match(await other.locator('#sharenote').textContent(), /shared shot/);
      // The workers can still be loading: closing now would fail their route.fetch after the test.
    } finally { await other.unrouteAll({ behavior: 'wait' }); }
  } finally { await browser.close(); await srv.close(); }
});

test('share: a shot from a 7 ft table is drawn on a 7 ft table, and the live game comes back on its own', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1000, height: 1100 } });
    await openTable(page, srv.url); await page.evaluate(() => { window.__pool.ai.setLevel(null); window.__pool.controller.newGame('eight'); });
    // a break of the live game's own balls and pockets, in a column as wide as the table: only the bed tells the two apart
    const ids = await page.evaluate(() => window.__pool.model().balls.map(b => b.id)), P = PP.withTableSize(PP.DEFAULT_PARAMS, '7ft'), table = PP.buildTable(P);
    const rack = newGame('eight', { params: P, rng: seeded(5) }, table).balls, w = PP.createWorld({ params: P, table, balls: ids.map(id => rack.find(b => b.id === id)) });
    PP.strike(P, w.balls.find(b => b.id === 0), { phi: 0.003, theta: 0, a: 0, b: 0, V: 8 });
    const balls = w.balls.map(PP.cloneBall), chunks = []; runShot(w, c => chunks.push(c));
    const code = encodeShot({ params: P, table, balls, chunks, end: chunks.at(-1).end }, 'regulation');
    // the drawn ball's radius over the drawn table's length tells which bed is out
    const drawn = () => page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => {
      const s = document.querySelector('.ball[data-id="0"]').parentElement.style, w = parseFloat(s.width); done({ w, r: parseFloat(s.getPropertyValue('--r'))/w }); }))));
    const is = (at, size) => Math.abs(at.r - PP.DEFAULT_PARAMS.R/(PP.TABLE_SIZES[size].L + 2*B)) < 1e-4;
    const live = await drawn(); assert.ok(is(live, '9ft'), 'the live 9 ft table');
    assert.ok(await page.evaluate(c => { const r = window.__pool.replay.open(c); window.__pool.replay.pause(); return r?.same ?? r; }, code), 'the shot plays the same');
    const shared = await drawn(); assert.equal(shared.w, live.w, 'control: as wide as the live table, so its size on screen cannot tell them apart');
    assert.ok(is(shared, '7ft'), 'the shared 7 ft table');
    await page.evaluate(() => window.__pool.replay.stop()); assert.ok(is(await drawn(), '9ft'), 'the live table again');
  } finally { await browser.close(); await srv.close(); }
});
