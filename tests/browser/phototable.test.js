// Playing a suggested shot from a photo's layout: strike it, set it up again, try another, and the match comes back as it was.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve } from './serve.js';

/** One 9 left near a pocket: the quickest comparison, with a run-out and a safety to try. */
const LAST = { size: '9ft', balls: [{ id: 0, x: 1.5, y: 0.75, sure: 1 }, { id: 9, x: 2.1, y: 0.95, sure: 1 }] };
const pool = (page, f, a) => page.evaluate(([g, x]) => new Function('p', 'x', `return (${g})(p, x)`)(window.__pool, x), [String(f), a]);
/** The match as a player would miss it, and the copy saved on the device. */
const match = page => page.evaluate(() => JSON.stringify([window.__pool.match(), localStorage.getItem('poolhall.game')]));
const rests = page => page.waitForFunction(() => window.__pool.model().mode === 'aim', null, { timeout: 30000 });
/** From the game as it stands to the plays of the layout. */
async function advise(page) {
  await page.evaluate(() => { location.hash = '#photo'; });
  if (await page.evaluate(() => document.querySelector('#photopage').open)) { await page.click('[data-do="change:skill"]'); await page.click('#pagefoot [data-do="act:try"]'); await page.waitForSelector('#photobar', { state: 'visible', timeout: 90000 }); return; }
  await page.click('#layoutconfirm'); await page.click('#playsskill label:has([value=strong])');
  await page.click('#playsgo'); await page.waitForSelector('#plays[data-phase=ready]', { timeout: 90000 });
}
async function open(browser, url, options) {
  const page = await (await browser.newContext(options)).newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/src/app/photolayout.js', async r => {
    const res = await r.fetch(); await r.fulfill({ response: res, body: (await res.text()).replace(/export const EXAMPLE_LAYOUT = [\s\S]*?\n\] \};/, `export const EXAMPLE_LAYOUT = ${JSON.stringify(LAST)};`) });
  });
  await page.goto(url); await page.waitForFunction(() => window.__pool);
  return { page, errors };
}

test('photo table: play a suggestion, reset, try another, and the match in progress survives it all', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const { page, errors } = await open(browser, srv.url, { viewport: { width: 1300, height: 850 } });
    // a match under way, one shot in
    await pool(page, p => { p.ai.setLevel(null); p.controller.setPower(0.9); p.controller.fire(); }); await rests(page); await page.waitForTimeout(100);
    const before = await match(page), counts = await pool(page, p => JSON.stringify([p.progress.profile(), p.record(), p.replay.count(), p.log.shots().length]));
    await advise(page);
    assert.equal(await page.innerText('#playsgo'), 'Play this shot');
    await page.click('#playsgo');
    assert.ok(!await page.isVisible('#plays') && !await page.isVisible('#layoutcheck') && await page.isVisible('#photobar'));
    assert.equal(await page.innerText('#photoname'), 'Run-out');
    assert.deepEqual(await pool(page, p => p.model().balls.map(b => b.id)), [0, 9]);
    for (const id of ['settingsbtn', 'restart', 'replaybtn', 'sharebtn']) assert.ok(!await page.isVisible('#' + id), id);
    const laid = await pool(page, p => JSON.stringify([p.controller.snapshot(), p.model().stroke]));
    await page.click('#photoshoot'); await rests(page);
    assert.equal(await pool(page, p => p.model().balls.find(b => b.id === 9).on), false, 'the 9 is potted, as struck exactly');
    assert.ok(!await page.isVisible('#endcard')); assert.equal(await page.innerText('#photoshoot'), 'Reset shot');
    await page.click('#photoshoot'); assert.equal(await pool(page, p => JSON.stringify([p.controller.snapshot(), p.model().stroke])), laid);
    assert.equal(await match(page), before);
    // another: the answer is still there, without comparing again
    await page.click('#photoplays'); assert.equal(await page.getAttribute('#plays', 'data-phase'), 'ready');
    assert.equal(await pool(page, p => p.photoTable.state()), null, 'the match is back while the plays are read');
    const other = await pool(page, p => p.plays().ready.comparison.strategies.find(s => s.on && s.strategy !== p.plays().ready.shown)?.strategy);
    assert.ok(other); await page.click(`[data-strategy=${other}]`); await page.click('#playsgo');
    assert.equal((await pool(page, p => p.photoTable.state())).strategy, other);
    await page.keyboard.press('Space');   // the bar's button has the focus
    await page.waitForFunction(() => window.__pool.model().mode === 'run'); await rests(page);
    await page.click('#photoleave');
    await page.waitForFunction(() => !document.querySelector('.game').hasAttribute('data-photo'));
    assert.ok(!await page.isVisible('#photobar') && await page.isVisible('#settingsbtn'));
    assert.equal(await match(page), before, 'the match and its saved copy');
    assert.equal(await pool(page, p => JSON.stringify(p.controller.snapshot())), await pool(page, p => JSON.stringify(p.match())));
    assert.equal(await pool(page, p => JSON.stringify([p.progress.profile(), p.record(), p.replay.count(), p.log.shots().length])), counts, 'no points, results, replays or log entries from the photo');
    assert.ok(await pool(page, p => p.controller.undo() && p.controller.redo()), 'its undo steps too'); assert.equal(await match(page).then(s => JSON.parse(s)[0].balls.length), JSON.parse(before)[0].balls.length);
    // balls rolling in the match wait, and closing the page in the middle of a photo shot brings the match back
    await pool(page, p => { p.controller.setPower(0.5); p.controller.fire(); }); await page.waitForTimeout(200);
    await advise(page); await page.click('#playsgo'); await page.click('#photoshoot'); await rests(page); await page.click('#photoleave');
    assert.equal(await pool(page, p => p.model().mode), 'run', 'the match shot goes on'); await rests(page); await page.waitForTimeout(100);
    const now = await match(page); await advise(page); await page.click('#playsgo'); await page.click('#photoshoot');
    await page.reload(); await page.waitForFunction(() => window.__pool?.match());
    assert.deepEqual(JSON.parse((await match(page)))[0], JSON.parse(now)[0]); assert.deepEqual(errors, []);
  } finally { await browser.close(); await srv.close(); }
});

test('photo table: on phones without the full-bleed layout the bar, the whole table and the stroke controls are on screen', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    await Promise.all([[320, 568], [428, 746], [844, 390]].map(async ([width, height]) => {
      const { page } = await open(browser, srv.url, { viewport: { width, height }, hasTouch: true, isMobile: true });
      await page.evaluate(() => { const b = document.getElementById('bleedset'); if (b.checked) b.click(); });   // on the full-bleed phone the shot is practised instead (practice.test.js)
      await advise(page); if (width > height) await page.click('#playsgo'); await page.waitForTimeout(200);
      if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${width}.png` });
      const off = await page.evaluate(() => [...document.querySelectorAll('#table, #photobar button')].filter(e => { const r = e.getBoundingClientRect(); return r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight; }).map(e => e.id));
      assert.deepEqual(off, [], `${width} x ${height}`);
      const [bar, table] = await page.evaluate(() => ['#photobar', '#table'].map(s => document.querySelector(s).getBoundingClientRect().toJSON())); assert.ok(bar.bottom <= table.top, 'the bar does not cover the table');
      assert.ok(table.width*table.height > 0.2*width*height, 'the table has the room');
      const spin = () => page.getAttribute('#spinbtn', 'aria-pressed'), upright = height > width;
      assert.equal(await spin(), String(!upright)); if (upright) { await page.tap('#spinbtn'); assert.ok(await page.isVisible('#shoot'), 'the stroke controls come when asked for'); }
      await page.tap('#photoshoot'); await rests(page); assert.equal(await page.innerText('#photoshoot'), 'Reset shot');
      await page.tap('#photoleave'); await page.waitForFunction(() => !document.querySelector('.game').dataset.photo && !document.querySelector('.game').dataset.shot);
    }));
  } finally { await browser.close(); await srv.close(); }
});
