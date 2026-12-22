// The Player 2 control: Person only until the page has a computer opponent (window.__pool.ai), then it
// passes the chosen level through, and the "Thinking…" line follows ai.thinking().
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve } from './serve.js';

test('player 2: a strong computer by default; human without an opponent; levels and thinking pass through when there is one', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1300, height: 900 } });
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    await page.goto(srv.url); await page.waitForSelector('.ball[data-id="0"]');
    // a fresh load: Player 2 is a strong computer, and Settings says so
    assert.equal(await page.evaluate(() => window.__pool.ai.level()), 'strong', 'default Player 2 is a strong computer');
    await page.click('#settingsbtn');
    assert.equal(await page.locator('#p2').inputValue(), 'strong', 'the select shows it');
    await page.click('#closesettings');
    await page.evaluate(() => { delete window.__pool.ai; });
    await page.click('#settingsbtn');
    assert.ok(await page.locator('#p2').isDisabled(), 'no opponent: the select is disabled');
    assert.equal(await page.locator('#p2').inputValue(), '', 'and reads Person');
    await page.click('#closesettings');
    // a stand-in opponent
    await page.evaluate(() => { window.__levels = []; window.__think = false; window.__pool.ai = { setLevel: l => window.__levels.push(l), thinking: () => window.__think }; });
    await page.click('#settingsbtn');
    await page.selectOption('#p2', 'strong'); await page.selectOption('#p2', '');
    assert.deepEqual(await page.evaluate(() => window.__levels), ['strong', null], 'levels pass through, Person as null');
    await page.click('#closesettings');
    assert.ok(await page.locator('#thinking').isHidden(), 'not thinking: hidden');
    await page.evaluate(() => { window.__think = true; });
    await page.waitForSelector('#thinking', { state: 'visible', timeout: 1000 });
    await page.evaluate(() => { window.__think = false; });
    await page.waitForSelector('#thinking', { state: 'hidden', timeout: 1000 });
    assert.deepEqual(errors, []);
  } finally { await browser.close(); await srv.close(); }
});
