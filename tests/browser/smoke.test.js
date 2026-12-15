// Plays the opening break of every game in a real browser: no page errors, the shot settles,
// the referee answers, and every ball on the model has a drawn element in the right place.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve } from './serve.js';
import { aimAt, centre, pickGame, stroke, openTable } from './ui.js';

test('every game: break, settle, referee, draw', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1300, height: 900 } });
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    await openTable(page, srv.url);
    await page.waitForSelector('.ball[data-id="0"]');
    for (const game of ['eight', 'nine', 'ten', 'straight', 'onepocket', 'bank']) {
      await pickGame(page, game);
      if (await page.locator('#choice button').count()) await page.locator('#choice button').first().click();
      const { x: cx, y: cy } = await centre(page, '.ball[data-id="0"]');
      // aim at the rack along the long string, then stroke hard
      await aimAt(page, cx + 300, cy);
      await stroke(page, cx + 300, cy, -200, 0);
      assert.equal(await page.evaluate(() => window.__pool.model().mode), 'run', `${game}: the break started`);
      await page.waitForFunction(() => window.__pool.model().mode === 'aim', null, { timeout: 30000 });
      const check = await page.evaluate(() => {
        const m = window.__pool.model(), tb = document.querySelector('#table').getBoundingClientRect(), bad = [];
        for (const ball of m.balls) {
          const e = document.querySelector(`.ball[data-id="${ball.id}"]`); if (!e) { bad.push(`no element for ${ball.id}`); continue; }
          if (!ball.on) continue;
          const r = e.getBoundingClientRect(), k = tb.width/(m.params.L + 2*0.186);
          const ex = (ball.x + 0.186)*k, ey = (m.params.W - ball.y + 0.186)*k;
          if (Math.hypot(r.left - tb.left + r.width/2 - ex, r.top - tb.top + r.height/2 - ey) > 1.5) bad.push(`ball ${ball.id} drawn off its position`);
        }
        return { msg: m.match.msg, status: document.querySelector('#status').textContent, bad };
      });
      assert.deepEqual(check.bad, [], game);
      assert.ok(check.msg && check.status === check.msg, `${game}: referee message shown (${check.status})`);
    }
    // undo the last break: the table returns to the rack
    await page.click('#undo');
    assert.equal(await page.evaluate(() => window.__pool.model().match.msg), 'Shot undone.');
    assert.deepEqual(errors, []);
  } finally { await browser.close(); await srv.close(); }
});
