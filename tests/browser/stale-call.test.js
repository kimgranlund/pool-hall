// Browser regression test for the stale called ball. With the aim guide off, the pre-module
// renderer never recomputed which ball the cue pointed at, so a stroke sent the rules the ball
// aimed at while the guide was last on. (This test failed on that build when the bug was fixed;
// the build's controls have since changed, so it now runs against the current page only.)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve } from './serve.js';
import { aimAt, centre, inSettings, pickGame, settingTab, stroke, openTable } from './ui.js';

test('aim guide off: the stroke calls the ball on the aim line now, not the last one drawn', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1300, height: 900 } });
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    await openTable(page, srv.url);
    await page.waitForSelector('.ball[data-id="0"]');
    await pickGame(page, 'straight');   // 14.1 calls a ball on every shot, the opening break included
    const apexId = await page.evaluate(() => {
      const m = window.__pool.model(), cue = m.balls[0];
      return m.balls.filter(b => b.id && b.on).sort((a, b) => Math.abs(a.y - cue.y)*10 + a.x - (Math.abs(b.y - cue.y)*10 + b.x))[0].id;
    });
    // 1. guide on, aim at the apex ball: the guide draws it as the target
    const apex = await centre(page, `.ball[data-id="${apexId}"]`);
    await aimAt(page, apex.x, apex.y);
    assert.equal(await page.evaluate(() => window.__pool.model().aim.hit), apexId);
    // 2. guide off, aim away from the rack toward the head rail
    await inSettings(page, async () => { await settingTab(page, '#guide'); await page.uncheck('#guide'); });
    const cue = await centre(page, '.ball[data-id="0"]');
    await aimAt(page, cue.x - 120, cue.y);
    // 3. stroke along that line: Ctrl-drag toward the foot rail, release
    await stroke(page, cue.x - 120, cue.y, 60, 0);
    const call = await page.evaluate(() => window.__pool.lastCall());
    assert.ok(call, 'a stroke was played');
    assert.equal(call.ball, null, `nothing is on the aim line, but the call named ball ${call.ball} (the apex was ${apexId})`);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); await srv.close(); }
});
