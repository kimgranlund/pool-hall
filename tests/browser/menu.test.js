// The full-bleed phone's Menu (the game as a whole) and its toolbar (this match): what each holds, and where each row leads.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve } from './serve.js';

const SIZES = [[375, 667], [428, 746], [428, 926]];
const model = (/** @type {import('playwright').Page} */ page) => page.evaluate(() => { const m = window.__pool.model(); return { game: m.match.game, drill: m.match.drill?.key ?? null, race: m.match.race, mode: m.mode, shots: m.match.players[0].stats.shots }; });
/** @param {import('playwright').Browser} browser @param {string} url @param {number} width @param {number} height */
async function open(browser, url, width, height) {
  const page = await (await browser.newContext({ viewport: { width, height }, isMobile: true, hasTouch: true })).newPage(); /** @type {string[]} */ const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto(url + '?bleed#play'); await page.waitForSelector('.game[data-bleed] .ball[data-id="0"]');
  await page.evaluate(() => window.__pool.ai.setLevel(null)); await page.waitForTimeout(300);
  await page.touchscreen.tap(width/2, Math.round(height*.45)); await page.waitForSelector('.game[data-ring][data-controls=shown]'); await page.waitForTimeout(200);
  return { page, errors };
}
/** Play a shot to rest. @param {import('playwright').Page} page */
const shoot = async page => { await page.evaluate(() => { const c = window.__pool.controller; c.setPower(.5); c.fire(); }); await page.waitForFunction(() => window.__pool.model().mode === 'aim', null, { timeout: 40000 }); };

test('menu: it opens over the table with Settings last, every part on screen, and the toolbar holds the match alone', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    for (const [w, h] of SIZES) {
      const { page, errors } = await open(browser, srv.url, w, h), at = `${w}x${h}`;
      const bar = await page.$$eval('#gamebar button', bs => bs.filter(b => b.checkVisibility({ visibilityProperty: true })).map(b => ({ word: /** @type {HTMLElement} */ (b).innerText.trim(), h: b.getBoundingClientRect().height })));
      assert.deepEqual(bar.map(b => b.word), ['Undo', 'Redo', 'Replay', 'Ask a pro'], at); assert.ok(bar.every(b => b.h >= 44));
      const box = (/** @type {string} */ s) => page.locator(s).boundingBox().then(b => /** @type {{ x: number, y: number, width: number, height: number }} */ (b));
      const btn = await box('#menubtn'), score = await box('#scoreline'); assert.ok(btn.x >= 0 && btn.width >= 44 && btn.x + btn.width <= score.x, `${at}: the score clears the Menu button`);

      await page.evaluate(() => { for (const id of ['#photobtn', '#coachbtn']) document.querySelector(id).hidden = false; });   // as where the page can ask Claude
      await page.tap('#menubtn');
      const rows = await page.$$eval('#gamemenu button', bs => bs.map(b => { const r = b.getBoundingClientRect(); return { name: b.querySelector('span').firstChild.textContent, h: r.height, in: r.top >= 0 && r.bottom <= innerHeight && r.right <= innerWidth }; }));
      assert.deepEqual(rows.map(r => r.name), ['New game', 'Ask the coach', 'Table of the day', 'Practice and lessons', 'Read a table photo', 'Your record', 'Settings'], at);
      assert.ok(rows.every(r => r.in && r.h >= 48), `${at}: ${JSON.stringify(rows)}`);
      const phi = () => page.evaluate(() => window.__pool.model().stroke.phi), before = await phi();
      await page.keyboard.press('ArrowLeft'); assert.equal(await phi(), before, 'no shot key reaches the table');
      await page.keyboard.press('Escape'); assert.ok(await page.locator('#gamemenu').isHidden()); assert.ok(await page.locator('#menubtn:focus').count(), 'focus goes back');
      await page.tap('#menubtn'); await page.touchscreen.tap(w - 20, h - 120); assert.ok(await page.locator('#gamemenu').isHidden(), 'a tap beside it closes it');
      assert.deepEqual(errors, []); await page.context().close();
    }
  } finally { await browser.close(); await srv.close(); }
});

test('menu: each row leads where it says, and a match under way is given up only at Start', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const { page, errors } = await open(browser, srv.url, 428, 926);
    const go = async (/** @type {string} */ row) => { if (!await page.locator('#menubtn').isVisible()) { await page.keyboard.press('h'); await page.waitForTimeout(200); } await page.tap('#menubtn'); await page.tap(`[data-menu=${row}]`); };
    await page.evaluate(() => window.__pool.controller.newGame('ten', undefined, { race: 3 })); await shoot(page);

    // New game: the match in play stands ready to restart, and Back keeps it
    await go('new'); await page.waitForSelector('#obsetup[open]');
    assert.equal(await page.getAttribute('#obsetup [data-game=ten]', 'aria-pressed'), 'true'); assert.equal((await page.evaluate(() => window.__pool.onboarding.view.pick())).length, 3);
    await page.tap('#obsetup [data-ob=back]'); assert.equal((await model(page)).shots, 1);
    // the table of the day, over a match with shots in it, asks the same way
    await go('daily'); await page.waitForSelector('#obsetup[open]'); assert.equal((await model(page)).game, 'ten'); await page.tap('#obsetup [data-ob=back]');

    await go('record'); await page.waitForSelector('#recordpage[open]'); await page.tap('#recordback'); assert.equal(await page.locator('dialog[open]').count(), 0);
    await go('practice'); await page.waitForSelector('#lessonlist[open]'); await page.tap('#drillsbtn'); await page.waitForSelector('#obsetup[open]');
    assert.equal(await page.locator('#lessonlist').isVisible(), false); await page.tap('#obsetup [data-ob=start]'); await page.waitForFunction(() => window.__pool.model().match.drill?.key === 'stop');
    // nothing shot yet: today's table opens at once
    await go('daily'); await page.waitForFunction(() => window.__pool.model().match.drill?.key === 'daily'); assert.equal(await page.locator('dialog[open]').count(), 0);

    // Settings from here leaves out what the menu holds, and leaves full screen
    await page.evaluate(() => window.__pool.controller.newGame('nine'));   // a drill has no Player 2 to choose
    await go('settings'); await page.tap('#tab-play');
    for (const [id, on] of /** @type {const} */ ([['#game', false], ['#race', false], ['#lessonsbtn', false], ['#recordbtn', false], ['#dailybtn', false], ['#p2', true], ['#logbtn', true]])) assert.equal(await page.locator(id).isVisible(), on, id);
    await page.tap('#tab-view'); assert.ok(await page.isChecked('#playerset')); await page.locator('#settings label:has(#playerset)').last().tap();
    await page.waitForSelector('.game:not([data-bleed])', { state: 'attached' }); await page.tap('#closesettings');
    assert.equal(await page.locator('#menubtn').isVisible(), false); await page.tap('#settingsbtn'); await page.tap('#tab-play'); assert.ok(await page.locator('#game').isVisible(), 'the standard layout keeps the whole Play tab');
    await page.tap('#closesettings'); await page.tap('#morebtn'); assert.ok(await page.locator('#askbtn').isVisible() && await page.locator('#undo').isVisible(), 'each tool is back in its place');
    assert.deepEqual(errors, []);
  } finally { await browser.close(); await srv.close(); }
});

test('menu: while the balls move the table of the day waits; the replay panel has the shot link', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const { page, errors } = await open(browser, srv.url, 375, 667);
    await page.evaluate(() => { document.querySelector('#menubtn').click(); const c = window.__pool.controller; c.setPower(.9); c.fire(); });
    await page.tap('[data-menu=daily]'); assert.ok(await page.locator('#menuwait').isVisible()); assert.equal((await model(page)).drill, null);
    await page.keyboard.press('Escape'); await page.waitForFunction(() => window.__pool.model().mode === 'aim', null, { timeout: 40000 });
    await page.evaluate(() => { Object.defineProperty(navigator, 'clipboard', { value: { writeText: async t => { window.__copied = t; } } }); });
    if (!await page.locator('#replaybtn').isVisible()) await page.keyboard.press('h');
    await page.tap('#replaybtn'); await page.waitForSelector('#replayshare');
    assert.equal((await page.innerText('#replaybtn')).trim(), 'Stop'); await page.evaluate(() => window.__pool.replay.pause()); await page.tap('#replayshare');
    await page.waitForFunction(() => /#shot-/.test(window.__copied ?? ''));
    await page.setViewportSize({ width: 1300, height: 900 }); await page.waitForSelector('.game:not([data-bleed])');
    assert.equal((await page.innerText('#replaybtn')).trim(), '', 'the words belong to the match toolbar alone'); assert.deepEqual(errors, []);
  } finally { await browser.close(); await srv.close(); }
});
