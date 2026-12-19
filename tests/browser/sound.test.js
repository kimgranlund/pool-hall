// Sound in a real browser: nothing before the first gesture, the break schedules sounds, M and the Settings switch
// turn them off and the choice is kept. Headless Chromium has no sound device, so it runs with the autoplay policy
// lifted and the check is on what the audio layer scheduled (window.__pool.audio), not on anything heard.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve } from './serve.js';
import { inSettings, settingTab } from './ui.js';

const breakShot = async page => {
  for (let i = 0; i < 20; i++) await page.keyboard.press('ArrowUp');
  await page.keyboard.press('Space');
  await page.waitForFunction(() => window.__pool.model().mode === 'aim', null, { timeout: 30000 });
};
const audio = page => page.evaluate(() => window.__pool.audio.state());

test('sound: the first gesture unlocks it, the break schedules sounds, and M mutes and is kept', async () => {
  const srv = await serve(), browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  try {
    const page = await browser.newPage({ viewport: { width: 1300, height: 900 } });
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    await page.goto(srv.url); await page.waitForSelector('.ball[data-id="0"]');
    await page.evaluate(() => window.__pool.ai.setLevel(null));
    assert.equal((await audio(page)).unlocked, false, 'no context before a gesture');
    await breakShot(page);
    const on = await audio(page);
    assert.ok(on.unlocked && on.running, `unlocked by the keys: ${JSON.stringify(on)}`);
    assert.ok(on.scheduled > 10, `${on.scheduled} voices scheduled on the break`);

    await page.keyboard.press('m');
    assert.equal((await audio(page)).enabled, false, 'M turns sound off');
    const before = (await audio(page)).scheduled;
    await page.keyboard.press('ArrowDown'); await page.keyboard.press('Space');
    await page.waitForFunction(() => window.__pool.model().mode === 'aim', null, { timeout: 30000 });
    assert.equal((await audio(page)).scheduled, before, 'a shot with sound off schedules nothing');

    await page.reload(); await page.waitForSelector('.ball[data-id="0"]');
    await inSettings(page, async () => {
      await settingTab(page, '#sound');
      assert.equal(await page.isChecked('#sound'), false, 'off is kept across a reload');
      assert.ok(await page.isDisabled('#volume'), 'volume waits while sound is off');
      await page.click('#sound');
      await page.selectOption('#volume', '0.5');
    });
    const st = await audio(page);
    assert.ok(st.enabled && st.volume === 0.5, JSON.stringify(st));
    assert.deepEqual(errors, []);
  } finally { await browser.close(); await srv.close(); }
});
