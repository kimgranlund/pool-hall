// The table of the day from its link: it opens that day, leaves the saved game alone until it is played, and the try and
// its result survive a reload.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve } from './serve.js';
import { openTable } from './ui.js';

const DAY = '2026-12-20';
test('table of the day: a link opens its day, a try and its result come back after a reload, a later day does nothing', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const page = await (await browser.newContext({ viewport: { width: 1300, height: 900 } })).newPage();
    await page.clock.setSystemTime(new Date(2026, 11, 27, 12));
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    const ready = () => page.waitForFunction(() => window.__pool);
    const on = () => page.evaluate(() => { const m = window.__pool.model(); return { game: m.match.game, day: m.match.drill?.day, tries: m.match.drill?.tries, pockets: m.pockets, undo: m.canUndo }; });
    const saved = () => page.evaluate(() => localStorage.getItem('poolhall.game'));
    const shoot = (aim, power, tip = 0) => page.evaluate(([aim, power, tip]) => { const c = window.__pool.controller; c.setAim(aim); c.setTip(0, tip); c.setPower(power); if (!c.fire()) throw new Error('refused'); }, [aim, power, tip]);
    const settled = () => page.waitForFunction(() => window.__pool.model().mode === 'aim');
    const visit = async hash => { await page.goto('about:blank'); await page.goto(srv.url + hash); await ready(); await page.waitForTimeout(150); };

    await openTable(page, srv.url);
    await page.evaluate(() => { const c = window.__pool.controller; c.setPockets('tv'); c.newGame('eight'); }); await page.waitForTimeout(100);
    const eight = await saved(); assert.ok(eight);
    await visit(`#day-${DAY}`);
    assert.deepEqual(await on(), { game: 'drill', day: DAY, tries: 0, pockets: 'regulation', undo: true });
    assert.equal(await page.evaluate(() => location.hash), '', 'the link is dropped from the address');
    assert.equal(await saved(), eight, 'only looked at, it leaves the saved game alone');

    await shoot(Math.PI, 0.05); await settled(); await page.waitForTimeout(100);
    await page.reload(); await ready(); await page.waitForTimeout(150);
    assert.deepEqual(await on(), { game: 'drill', day: DAY, tries: 1, pockets: 'regulation', undo: false }, 'the try goes on after a reload');
    await page.evaluate(() => { const c = window.__pool.controller, s = c.snapshot(), { L, W } = c.model().params;
      c.restore({ ...s, balls: s.balls.map(b => b.id === 0 ? { ...b, x: L - 0.5, y: W - 0.5 } : b.id === 9 ? { ...b, x: L - 0.15, y: W - 0.15 } : { ...b, on: false, pocket: 0 }) }); });
    await shoot(Math.PI/4, 0.5, -0.3); await page.waitForFunction(() => window.__pool.model().match.winner === 0, null, { timeout: 10000 }); await page.waitForTimeout(100);
    await page.reload(); await ready(); await page.waitForTimeout(150);
    assert.deepEqual(await page.evaluate(() => window.__pool.model().daily.table), { day: DAY, counted: true, result: { visits: 2, shots: 2, best: 1 } });
    assert.match(await page.evaluate(d => window.__pool.controller.shareDaily(d), DAY), /Cleared in 2 visits: .*\nhttps:\/\/.*#day-2026-12-20$/);

    // on an open page: today's link plays, one for a later day does not
    await page.evaluate(() => { location.hash = '#day-2027-01-05'; }); await page.waitForTimeout(150);
    assert.equal((await on()).day, DAY);
    await page.evaluate(() => { location.hash = '#day-2026-12-27'; }); await page.waitForFunction(() => window.__pool.model().match.drill?.day === '2026-12-27');
    await page.evaluate(() => window.__pool.controller.newGame('nine'));
    assert.equal((await on()).pockets, 'tv', 'the player\'s own pockets are back');
    assert.deepEqual(errors, []);
  } finally { await browser.close(); await srv.close(); }
});
