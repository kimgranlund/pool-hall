// The settings dialog's tabs in a real browser: Play first, one panel at a time, arrow keys and Home and End move
// between tabs (and never turn the aim), the last tab comes back next visit, Change game on the end card opens Play,
// and Controls lists the touch gestures on a phone but not with a mouse.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve } from './serve.js';
import { openTable } from './ui.js';

test('settings tabs: Play, Equipment, Aim & view, Controls', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1300, height: 900 } });
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    await openTable(page, srv.url);
    const shown = () => page.evaluate(() => ({
      tab: document.querySelector('#settings [role=tab][aria-selected=true]')?.getAttribute('data-tab'),
      panels: [...document.querySelectorAll('#settings [role=tabpanel]')].filter(p => !p.hidden).map(p => p.id),
      focus: document.activeElement?.getAttribute('data-tab') ?? document.activeElement?.id,
    }));
    await page.click('#settingsbtn');
    assert.deepEqual((await shown()).panels, ['set-play'], 'Play opens first, alone');
    assert.ok(await page.locator('#game').isVisible() && await page.locator('#logbtn').isVisible(), 'Play holds the game and the game log');
    assert.ok(!(await page.locator('#pockets').isVisible()), 'equipment is on its own tab');

    await page.click('#tab-gear');
    assert.deepEqual(await shown(), { tab: 'gear', panels: ['set-gear'], focus: 'gear' });
    assert.ok(await page.locator('#pockets').isVisible() && await page.locator('#cue-break').isVisible() && await page.locator('#set').isVisible(), 'Equipment holds the table, the cues and the balls');

    // the arrow keys move between tabs and wrap; they turn no aim while the dialog is open
    const aim = await page.evaluate(() => window.__pool.model().aim.phi);
    await page.keyboard.press('ArrowRight');
    assert.deepEqual(await shown(), { tab: 'view', panels: ['set-view'], focus: 'view' }, 'ArrowRight goes to Aim & view');
    assert.ok(await page.locator('#spots').isVisible() && await page.locator('#bleedset').isVisible(), 'the dotted cue ball and the phone layout are under Aim & view');
    await page.keyboard.press('End');
    assert.equal((await shown()).tab, 'ctl');
    await page.keyboard.press('ArrowRight');
    assert.equal((await shown()).tab, 'play', 'ArrowRight wraps to Play');
    await page.keyboard.press('ArrowLeft');
    assert.equal((await shown()).tab, 'ctl', 'ArrowLeft wraps to Controls');
    assert.equal(await page.evaluate(() => window.__pool.model().aim.phi), aim, 'arrow keys in the tabs turn no aim');
    assert.ok(await page.locator('#keyhelp dt').first().isVisible(), 'Controls lists the keys');
    assert.ok(!(await page.locator('#touchhelp').isVisible()), 'with a mouse, no touch gestures');
    await page.click('#tab-gear');
    await page.keyboard.press('Escape');
    assert.ok(!(await page.locator('#settings').isVisible()), 'Escape closes the dialog');

    // the last tab comes back next visit
    await page.reload(); await page.waitForSelector('.ball[data-id="0"]');
    await page.click('#settingsbtn');
    assert.equal((await shown()).tab, 'gear', 'the tab last shown comes back');
    await page.click('#closesettings');
    // Change game on the end card opens Play, with the game picker focused
    await page.evaluate(() => /** @type {HTMLElement} */ (document.querySelector('#endchange')).click());
    assert.deepEqual(await shown(), { tab: 'play', panels: ['set-play'], focus: 'game' }, 'Change game opens Play');
    assert.deepEqual(errors, []);

    // on a phone, Controls lists the touch gestures
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const phone = await ctx.newPage(); await openTable(phone, srv.url);
    await phone.evaluate(() => /** @type {HTMLDialogElement} */ (document.querySelector('#settings')).showModal());
    await phone.tap('#tab-ctl');
    assert.ok(await phone.locator('#touchhelp').isVisible(), 'a phone shows the touch gestures');
    assert.match(await phone.locator('#touchhelp').textContent(), /Pull back on the cue/);
    const box = await phone.locator('#settings [role=tablist]').boundingBox();
    assert.ok(box && box.width <= 390, `the four tabs fit a phone: ${box?.width}`);
    for (const t of await phone.locator('#settings [role=tab]').all()) {
      const b = await t.boundingBox(), w = await t.evaluate(e => e.scrollWidth <= e.clientWidth);
      assert.ok(b && b.height >= 44 && w, `${await t.textContent()} is a 44 px target and its label fits`);
    }
    await ctx.close();
  } finally { await browser.close(); await srv.close(); }
});
