// Drills: pick one in Settings, play attempts with real strokes, move on with Space, finish the set.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve } from './serve.js';
import { pickGame, openTable } from './ui.js';

const frame = page => page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
const match = page => page.evaluate(() => { const st = window.__pool.model().match; return { game: st.game, drill: st.drill, choice: st.choice?.options.map(o => o.id).join() ?? null, winner: st.winner, msg: st.msg }; });
/** Aim straight at the 1 with a little draw and shoot through the controller, then wait for the balls to stop. */
const shootAtOne = page => page.evaluate(async () => {
  const c = window.__pool.controller, m = c.model(), cue = m.balls.find(b => b.id === 0), one = m.balls.find(b => b.id === 1);
  c.setAim(Math.atan2(one.y - cue.y, one.x - cue.x)); c.setTip(0, -0.25); c.setPower(0.45);
  if (!c.fire()) throw new Error('the stroke did not fire');
  while (c.model().mode === 'run') await new Promise(r => setTimeout(r, 50));
});

test('drills: stop shot with a ring and a marked pocket, Space for the next shot, a full set ends on the result card; the computer never plays', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1300, height: 900 } });
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    await openTable(page, srv.url, 'club');
    await pickGame(page, 'drill:stop'); await frame(page);
    let m = await match(page);
    assert.ok(m.game === 'drill' && m.drill.key === 'stop' && m.drill.tries === 0, JSON.stringify(m));
    assert.equal(await page.locator('#gamename').innerText(), 'Stop shot');
    assert.ok(await page.locator('#p0').isVisible() && !(await page.locator('#p1').isVisible()), 'one player card');
    assert.ok(await page.locator('.drillring').isVisible(), 'the ring shows where to stop');
    assert.equal(await page.locator('.pmark.on').count(), 1, 'the target pocket is marked');
    assert.ok(!(await page.locator('#racewrap').isVisible()), 'no race in a drill');

    await shootAtOne(page); await frame(page);
    m = await match(page);
    assert.ok(m.drill.tries === 1 && m.choice === 'next,again' && /^You potted the 1\. The cue ball stopped (inside|outside) the ring/.test(m.msg), JSON.stringify(m));
    assert.match(await page.locator('#choice').innerText(), /New layout[\s\S]*Repeat layout/);
    assert.equal(await page.locator('#attempt').innerText(), 'Either choice uses shot 2 of 10.');
    assert.equal(await page.locator('#choice button[aria-describedby="attempt"]').count(), 2);
    await page.locator('#table').focus(); await page.keyboard.press('Space'); await frame(page);
    m = await match(page);
    assert.ok(m.choice === null && m.drill.tries === 1 && /^Shot 2 of 10/.test(m.msg), `Space sets up the next shot: ${JSON.stringify(m)}`);
    assert.equal(await page.evaluate(() => window.__pool.ai.thinking()), false, 'the computer sits out a drill');

    // the last attempt of the set: the result card
    await page.evaluate(() => { const c = window.__pool.controller, s = c.snapshot(); s.match.drill.tries = 9; s.match.drill.score = 6; s.match.drill.best = 4; s.match.players[0].score = 6; c.restore(s); });
    await shootAtOne(page); await frame(page);
    m = await match(page);
    assert.ok(m.winner === 0 && m.drill.tries === 10, JSON.stringify(m));
    assert.ok(await page.locator('#endcard').isVisible());
    assert.equal(await page.locator('#endkick').innerText(), 'DRILL · STOP SHOT');
    assert.equal(await page.locator('#endtitle').innerText(), 'Drill complete');
    assert.match(await page.locator('#endscore').innerText(), /^(6|7)\s+of 10 shots successful$/);
    assert.doesNotMatch(await page.locator('#endhow').innerText(), /of 10/);
    assert.equal(await page.locator('#endcap').innerText(), 'Best streak · 4 shots');
    assert.ok(!(await page.locator('#endstats').isVisible()), 'no match stats for a drill');
    assert.equal(await page.locator('#endnext').innerText(), 'Repeat drill');
    await page.click('#endnext'); await frame(page);
    m = await match(page);
    assert.ok(m.drill.key === 'stop' && m.drill.tries === 0 && m.winner === null, 'Repeat drill starts the set over');

    // Line-up gives ball in hand. The return button names the game played before practice.
    await pickGame(page, 'drill:lineup'); await frame(page);
    m = await match(page);
    assert.ok(m.drill.key === 'lineup' && await page.evaluate(() => window.__pool.model().match.inHand) === 'anywhere', JSON.stringify(m));
    assert.ok(!(await page.locator('.drillring').isVisible()), 'no ring in line-up');
    await page.evaluate(() => { const c = window.__pool.controller, s = c.snapshot(); s.match.winner = 0; c.restore(s); }); await frame(page);
    assert.equal(await page.locator('#endcap').innerText(), 'Best run · 0 balls');
    assert.equal(await page.locator('#endnew').innerText(), 'Play 9-ball');
    await page.click('#endnew'); await frame(page);
    m = await match(page);
    assert.ok(m.game === 'nine' && m.drill === null, `back to 9-ball: ${JSON.stringify(m)}`);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); await srv.close(); }
});
