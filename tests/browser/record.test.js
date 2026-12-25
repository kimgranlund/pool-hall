// Player 1's record page: empty, after a rack won in the page, per opponent, and on a small phone.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve } from './serve.js';
import { openTable } from './ui.js';

const line = (won, lost, bestRun, breakAndRuns = 0) => ({ won, lost, matchesWon: 0, matchesLost: 0, bestRun, breakAndRuns });

test('record: a won rack shows on the page and survives a reload, the opponent picker narrows it, and it fits a 320 px phone', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const page = await (await browser.newContext({ viewport: { width: 320, height: 568 } })).newPage();
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    const open = async () => { await page.evaluate(() => document.querySelector('#settings').showModal()); await page.click('#recordbtn'); };
    const rows = id => page.$$eval(`#${id} tbody tr`, trs => trs.map(tr => [...tr.children].map(c => c.textContent)));
    await openTable(page, srv.url);
    await open();
    assert.match(await page.innerText('#recordsum'), /No racks yet/);
    assert.ok(!await page.isVisible('#recordgames') && !await page.isVisible('#recorddrillset'), 'no empty tables');
    await page.click('#recordback');
    assert.ok(await page.isVisible('#settings[open]'), 'Back returns to Settings');
    await page.click('#closesettings');
    // only the 9 is left, straight into a corner
    await page.evaluate(() => {
      const c = window.__pool.controller, snap = c.snapshot(), { L, W } = c.model().params;
      Object.assign(snap.match, { brk: false, inHand: 'none', pushAvail: false });
      for (const b of snap.balls) {
        b.on = b.id === 0 || b.id === 9;
        if (!b.on) b.pocket = 0;
        const back = b.id ? 0.3 : 0.7;
        if (b.on) { b.x = L - back; b.y = W - back; }
      }
      c.restore(snap); c.setTip(0, -0.35); c.setPower(0.45); c.fire();
    });
    await page.waitForFunction(() => window.__pool.record().games.person?.nine?.won === 1);
    await page.reload(); await page.waitForSelector('.ball[data-id="0"]');
    await open();
    assert.equal((await rows('recordgames'))[0].slice(0, 3).join(), '9-ball,1,0');
    assert.match(await page.innerText('#recordnote'), /Kept on this device since/);
    // several opponents and a drill, from storage
    const book = { v: 1, since: '2026-12-25', games: { strong: { nine: line(2, 3, 5, 1) }, pro: { nine: line(1, 4, 7) } }, drills: { stop: { sets: 2, score: 8, best: 6 } } };
    await page.evaluate(b => localStorage.setItem('poolhall.record', b), JSON.stringify(book));
    await page.reload(); await page.waitForSelector('.ball[data-id="0"]');
    await open();
    assert.deepEqual(await rows('recordgames'), [['9-ball', '3', '7', '7', '1']], 'wins add up, the best run is the highest');
    assert.deepEqual(await rows('recorddrills'), [['Stop shot', '2', '8', '6']]);
    await page.selectOption('#recordagainst', 'pro');
    assert.deepEqual(await rows('recordgames'), [['9-ball', '1', '4', '7', '0']]);
    await page.selectOption('#recordagainst', 'club');
    assert.match(await page.innerText('#recordsum'), /No racks against this opponent/);
    await page.selectOption('#recordagainst', 'all');
    assert.ok(await page.locator('#recordpage .setbody').evaluate(el => el.scrollWidth <= el.clientWidth), 'nothing runs off the side');
    assert.deepEqual(errors, []);
  } finally { await browser.close(); await srv.close(); }
});
