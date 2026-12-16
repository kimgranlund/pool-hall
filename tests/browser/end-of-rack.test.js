// The end of a rack or a match: the result card over the table and its next steps.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve } from './serve.js';
import { pickGame, openTable } from './ui.js';

/** Put the controller in a finished rack: `who` won it with this message. */
const finish = (page, who, msg) => page.evaluate(([who, msg]) => {
  const c = window.__pool.controller, s = c.snapshot();
  s.match.winner = who; s.match.players[who].racks++; s.match.msg = msg; c.restore(s);
}, [who, msg]);
const match = page => page.evaluate(() => { const st = window.__pool.model().match; return { winner: st.winner, breaker: st.breaker, racks: st.players.map(p => p.racks) }; });
const frame = page => page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));

test('end of a rack: result card, hide and show, next rack, new match; a match to a goal offers a rematch', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1300, height: 900 } });
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    await openTable(page, srv.url); await page.waitForSelector('.ball[data-id="0"]');
    assert.equal(await page.locator('#endcard').isVisible(), false, 'no card during a rack');

    await finish(page, 1, 'Player 2 pockets the 9.'); await frame(page);
    assert.ok(await page.locator('#endcard').isVisible(), 'the card shows when the rack is won');
    assert.equal(await page.locator('#endtitle').innerText(), 'Player 2 wins the rack');
    assert.equal(await page.locator('#endhow').innerText(), 'Player 2 pockets the 9.');
    assert.equal(await page.locator('#endnext').innerText(), 'Next rack');
    assert.equal(await page.evaluate(() => document.activeElement?.id), 'endnext', 'focus goes to the next step');
    assert.match(await page.locator('#endscore').innerText(), /0[\s\S]*Player 1[\s\S]*1[\s\S]*Player 2/);
    assert.match(await page.locator('#endcap').innerText(), /Player 2 breaks the next rack/);

    // hide to look at the table, then bring it back; Escape hides too
    await page.click('#endhide');
    assert.ok(!(await page.locator('#endcard').isVisible()) && await page.locator('#endshow').isVisible(), 'hidden card leaves a pill');
    await page.click('#endshow');
    assert.ok(await page.locator('#endcard').isVisible(), 'the pill brings the card back');
    await page.keyboard.press('Escape');
    assert.ok(!(await page.locator('#endcard').isVisible()), 'Escape hides the card');
    await page.click('#endshow');

    // next rack: the card goes, the rack count stays, the other player breaks
    await page.keyboard.press('Enter'); await frame(page);
    let m = await match(page);
    assert.ok(m.winner === null && m.racks[1] === 1 && m.breaker === 1, `next rack keeps the count: ${JSON.stringify(m)}`);
    assert.ok(!(await page.locator('#endcard').isVisible()) && !(await page.locator('#endshow').isVisible()), 'no card in the new rack');

    // new match: counts go back to zero
    await finish(page, 0, 'Player 1 pockets the 9.'); await frame(page);
    await page.click('#endnew'); await frame(page);
    m = await match(page);
    assert.ok(m.winner === null && m.racks[0] === 0 && m.racks[1] === 0, `new match resets the count: ${JSON.stringify(m)}`);

    // change game opens settings
    await finish(page, 0, 'Player 1 pockets the 9.'); await frame(page);
    await page.click('#endchange');
    assert.ok(await page.locator('#settings').isVisible(), 'Change game opens settings');
    await page.keyboard.press('Escape');

    // a game played to a goal: the match is over and the next step is to play again
    await pickGame(page, 'straight');
    await finish(page, 0, 'Player 1 reaches 50.'); await frame(page);
    assert.match(await page.locator('#endkick').innerText(), /match over/i);
    assert.equal(await page.locator('#endtitle').innerText(), 'Player 1 wins');
    assert.equal(await page.locator('#endnext').innerText(), 'Rematch');
    assert.deepEqual(errors, []);
  } finally { await browser.close(); await srv.close(); }
});

test('race to N: the card counts the race and shows the match stats; winning the race ends the match and Rematch starts from 0–0', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1300, height: 900 } });
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    await openTable(page, srv.url); await page.waitForSelector('.ball[data-id="0"]');
    assert.ok(await page.locator('#gamerace .rv').isVisible() && await page.locator('#gamerace .rv').innerText() === '(5)', 'the score line shows the race as (5) between the scores');
    assert.equal(await page.locator('#gamerace .vh').textContent(), 'race to 5', 'screen readers hear the race');
    assert.ok(!(await page.locator('#gamename').isVisible()) || (await page.locator('#gamename').boundingBox()).width <= 1, 'no game name in the score line');
    await page.click('#settingsbtn');
    assert.equal(await page.locator('#race').inputValue(), '5', 'the settings show the race');
    await page.selectOption('#race', '3'); await page.click('#closesettings'); await frame(page);
    let m = await page.evaluate(() => window.__pool.model().match.race);
    assert.equal(m, 3, 'picking a race starts a match to it');

    // a rack won 1–0 in a race to 3: not over, the stats table is there
    await page.evaluate(() => { const c = window.__pool.controller, s = c.snapshot(); s.match.players[0].stats = { shots: 9, pots: 7, made: 6, fouls: 1, bestRun: 5, breakAndRuns: 1 }; c.restore(s); });
    await finish(page, 0, 'Player 1 pockets the 9.'); await frame(page);
    assert.match(await page.locator('#endkick').innerText(), /race to 3/i);
    assert.equal(await page.locator('#endtitle').innerText(), 'Player 1 wins the rack');
    assert.equal(await page.locator('#endnext').innerText(), 'Next rack');
    assert.match(await page.locator('#endcap').innerText(), /First to 3\./);
    const stats = await page.locator('#endstats').innerText();
    assert.match(stats, /Balls pocketed\s+7\s+0/); assert.match(stats, /Shots that pocketed\s+6 of 9\s+0 of 0/); assert.match(stats, /Break and runs\s+1\s+0/);

    // the third rack: the match is over
    await page.click('#endnext'); await frame(page);
    await page.evaluate(() => { const c = window.__pool.controller, s = c.snapshot(); s.match.players[0].racks = 2; c.restore(s); });
    await finish(page, 0, 'Player 1 pockets the 9.'); await frame(page);
    assert.match(await page.locator('#endkick').innerText(), /match over/i);
    assert.equal(await page.locator('#endtitle').innerText(), 'Player 1 wins the match');
    assert.match(await page.locator('#endscore').innerText(), /3[\s\S]*Player 1[\s\S]*0[\s\S]*Player 2/);
    assert.equal(await page.locator('#endnext').innerText(), 'Rematch');
    assert.equal(await page.locator('#restart').getAttribute('aria-label'), 'Rematch');
    await page.keyboard.press('Enter'); await frame(page);
    m = await page.evaluate(() => { const st = window.__pool.model().match; return { race: st.race, racks: st.players.map(p => p.racks), pots: st.players[0].stats.pots, winner: st.winner }; });
    assert.deepEqual(m, { race: 3, racks: [0, 0], pots: 0, winner: null }, 'a rematch is the same race from 0–0');
    assert.deepEqual(errors, []);
  } finally { await browser.close(); await srv.close(); }
});
