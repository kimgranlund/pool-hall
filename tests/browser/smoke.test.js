// Plays the opening break of every game in a real browser: no page errors, the shot settles,
// the referee answers, and every ball on the model has a drawn element in the right place.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { B } from '../../src/view/scene.js';
import { serve } from './serve.js';
import { aimAt, centre, pickGame, stroke, openTable } from './ui.js';

// Measure the actual position of the mark, independently of the game's pocket numbering.
async function checkCorner(page) {
  const centreTable = await centre(page, '#table');
  const target = await centre(page, '.pmark.on');
  const name = (target.y < centreTable.y ? 'top' : 'bottom') + (target.x < centreTable.x ? '-left' : '-right') + ' corner';
  assert.ok((await page.locator('#status').textContent()).includes(name), `status names the visible ${name}`);
  assert.equal(await page.locator('.pmark.on').getAttribute('title'), name);
}

async function checkTurnedPockets(browser, url) {
  const portrait = { width:390, height:844 }, landscape = { width:844, height:390 };
  const phone = await browser.newPage({ viewport:portrait, hasTouch:true, isMobile:true });
  await openTable(phone, url + '#play');
  assert.equal(await phone.evaluate(() => matchMedia('(pointer:coarse)').matches), true);
  await phone.keyboard.press('h');
  await pickGame(phone, 'drill:stop');
  await checkCorner(phone);
  await phone.setViewportSize(landscape);
  await phone.waitForSelector('#table:not([data-rot])');
  await checkCorner(phone);
  await pickGame(phone, 'onepocket');
  const choices = phone.locator('#choice button');
  assert.deepEqual(await choices.allTextContents(), ['top-right corner', 'bottom-right corner']);
  await choices.first().focus();
  await phone.setViewportSize(portrait);
  await phone.waitForSelector('#table[data-rot]');
  assert.deepEqual(await choices.allTextContents(), ['top-left corner', 'top-right corner']);
  assert.equal(await phone.locator('#choice button:focus').textContent(), 'top-left corner');
  assert.equal(await phone.locator('.pmark.on').count(), 2);
  const mark = await centre(phone, '.pmark.on[data-pocket="1"]');
  assert.ok(mark.x > portrait.width/2 && mark.y < portrait.height/2);
  await phone.touchscreen.tap(mark.x, mark.y);
  await phone.waitForSelector('#choicecard', { state:'hidden' });
  assert.deepEqual(await phone.evaluate(() => window.__pool.model().match.players.map(p => p.pocket)), [1, 3]);
  await phone.keyboard.press('h');
  await phone.waitForSelector('#scoreline');
  assert.match(await phone.locator('#p0 .det').textContent(), /top-right corner/);
  assert.match(await phone.locator('#p1 .det').textContent(), /top-left corner/);
  await pickGame(phone, 'drill:cut');
  await checkCorner(phone);
  await pickGame(phone, 'straight');
  await phone.keyboard.press('h');
  await phone.keyboard.press('o');
  await phone.waitForSelector('.pmark.on');
  assert.equal(await phone.locator('.game[data-say]').count(), 1);
  assert.ok((await phone.locator('#status').textContent()).includes(await phone.locator('.pmark.on').getAttribute('title')));
  await phone.close();
}

test('every game: break, settle, referee, draw', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    await checkTurnedPockets(browser, srv.url);
    const page = await browser.newPage({ viewport: { width: 1300, height: 900 } });
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    await openTable(page, srv.url);
    await page.waitForSelector('.ball[data-id="0"]');
    for (const game of ['eight', 'nine', 'ten', 'straight', 'onepocket', 'bank']) {
      await pickGame(page, game);
      if (await page.locator('#choice button').count()) await page.locator('#choice button').first().click();
      // After the one-pocket choice, Chromium can scroll the viewport past the cue.
      await page.locator('.game').scrollIntoViewIfNeeded();
      const { x: cx, y: cy } = await centre(page, '.ball[data-id="0"]');
      // aim at the rack along the long string, then stroke hard
      await aimAt(page, cx + 300, cy);
      await stroke(page, cx + 300, cy, -200, 0);
      assert.equal(await page.evaluate(() => window.__pool.model().mode), 'run', `${game}: the break started`);
      await page.waitForFunction(() => window.__pool.model().mode === 'aim', null, { timeout: 30000 });
      const check = await page.evaluate(rail => {
        const m = window.__pool.model(), tb = document.querySelector('#table').getBoundingClientRect(), bad = [];
        for (const ball of m.balls) {
          const e = document.querySelector(`.ball[data-id="${ball.id}"]`); if (!e) { bad.push(`no element for ${ball.id}`); continue; }
          if (!ball.on) continue;
          const r = e.getBoundingClientRect(), k = tb.width/(m.params.L + 2*rail);
          const ex = (ball.x + rail)*k, ey = (m.params.W - ball.y + rail)*k;
          if (Math.hypot(r.left - tb.left + r.width/2 - ex, r.top - tb.top + r.height/2 - ey) > 1.5) bad.push(`ball ${ball.id} drawn off its position`);
        }
        return { msg: m.match.msg, status: document.querySelector('#status').textContent, bad };
      }, B);
      assert.deepEqual(check.bad, [], game);
      assert.ok(check.msg && check.status === check.msg, `${game}: referee message shown (${check.status})`);
    }
    // undo the last break: the table returns to the rack
    await page.click('#undo');
    assert.equal(await page.evaluate(() => window.__pool.model().match.msg), 'Shot undone.');
    assert.deepEqual(errors, []);
  } finally { await browser.close(); await srv.close(); }
});

test('ball shadows without a graphics chip (headless Chromium): one per ball, painted under the cushions, cropped to the cloth and gone with a pocketed ball', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await openTable(page, srv.url + '#play');
    const got = await page.evaluate(() => {
      const casts = document.querySelector('#table > .casts'), cushions = document.querySelector('#table > .cushions');
      if (!casts || !cushions) throw new Error('no shadow layer or no cushions');
      return { over: !!(casts.compareDocumentPosition(cushions) & Node.DOCUMENT_POSITION_FOLLOWING),
        crop: getComputedStyle(casts).overflow, z: getComputedStyle(casts).zIndex,
        shadows: casts.querySelectorAll('.bshadow').length, balls: document.querySelectorAll('#table > .ball').length };
    });
    assert.deepEqual({ ...got, balls: 0 }, { over: true, crop: 'hidden', z: 'auto', shadows: got.balls, balls: 0 });
    await page.evaluate(() => { const b = window.__pool.model().balls.find(x => x.id === 1); b.on = false; b.pocket = 0; });
    await page.waitForFunction(() => document.querySelectorAll('.bshadow:not([style*="display: none"])').length === document.querySelectorAll('.bshadow').length - 1);
  } finally { await browser.close(); await srv.close(); }
});
