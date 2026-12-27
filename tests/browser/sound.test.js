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

test('sound: pool hall ambience is opt-in, remembered, and confined to welcome and setup', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true });
    await page.addInitScript(() => Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false }));
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    const welcome = page.locator('#welcome-room'), setup = page.locator('#setup-room');
    await page.goto(srv.url); await welcome.waitFor();
    assert.equal(await welcome.isChecked(), false);
    // the card slides in: a tap on it before it rests can make Playwright scroll the page to reach it, which moves the card
    await page.locator('#obwelcome').evaluate(e => Promise.all(e.getAnimations({ subtree: true }).map(a => a.finished)));
    await page.tap('#obwline');
    assert.equal((await audio(page)).room, false, 'silent even after a gesture');
    await page.setViewportSize({ width: 320, height: 568 });
    await welcome.tap();
    const card = await page.locator('#obwelcome').boundingBox();
    assert.ok(card.y >= 0 && card.y + card.height <= 568, 'the card fits a short phone');
    assert.equal((await audio(page)).room, true);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.reload(); await welcome.waitFor();
    assert.equal(await welcome.isChecked(), true);
    assert.equal((await audio(page)).unlocked, false, 'the saved choice cannot bypass a gesture');
    await page.tap('#obwline');
    assert.equal((await audio(page)).room, true);
    await page.keyboard.press('m');
    assert.equal((await audio(page)).room, false);
    assert.equal(await welcome.isChecked(), true, 'mute keeps the room preference');
    await page.keyboard.press('m');
    assert.equal((await audio(page)).room, true);
    await page.tap('#obwelcome [data-ob=begin]'); await welcome.waitFor({state: 'hidden'});
    assert.equal((await audio(page)).room, false, 'quiet during lessons');
    await page.tap('#obcall [data-ob=skip]'); await setup.waitFor();
    assert.equal(await setup.isChecked(), true);
    assert.equal((await audio(page)).room, true);
    await page.keyboard.press('m');
    assert.equal((await audio(page)).room, false, 'M also mutes ambience on the modal game shelf');
    await page.keyboard.press('m');
    assert.equal((await audio(page)).room, true);
    await setup.tap();
    assert.equal((await audio(page)).room, false);
    await setup.tap();
    await page.tap('#obsetup [data-ob=start]'); await setup.waitFor({state: 'hidden'});
    assert.equal((await audio(page)).room, false, 'quiet during the game');
    await inSettings(page, async () => {
      await settingTab(page, '#room');
      assert.equal(await page.isChecked('#room'), true);
      await page.click('#room');
    });
    await page.reload(); await page.waitForFunction(() => window.__pool);
    await page.evaluate(() => window.__pool.onboarding.view.show('welcome'));
    await welcome.waitFor(); await page.tap('#obwline');
    assert.equal(await welcome.isChecked(), false, 'off persists too');
    assert.equal((await audio(page)).room, false);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); await srv.close(); }
});

test('sound: left and right are where the ball is drawn, on a flat table and an upright one', async () => {
  const srv = await serve(), browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  try {
    for (const [viewport, turned] of [[{ width: 1300, height: 900 }, false], [{ width: 390, height: 844 }, true]]) {
      const page = await browser.newPage({ viewport });
      await page.goto(srv.url); await page.waitForSelector('.ball[data-id="0"]');
      assert.equal(await page.evaluate(() => !!document.querySelector('#table[data-rot]')), turned);
      await page.evaluate(() => { const p = window.__pool; p.ai.setLevel(null); p.controller.nudgeCue(-0.2, 0.3); });
      await page.keyboard.press('ArrowUp');
      await page.waitForFunction(() => window.__pool.audio.state().running);
      // from the table's middle, -1 its left edge and 1 its right (the rails included, so a little short of the sound's)
      const drawn = await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => {
        const mid = r => r.left + r.width/2, t = document.querySelector('#table').getBoundingClientRect(), b = document.querySelector('.ball[data-id="0"]').getBoundingClientRect();
        done((mid(b) - mid(t))/(t.width/2));
      }))));
      assert.ok(drawn < -0.2, `the ball is drawn left of the middle: ${drawn}`);
      await page.keyboard.press('Space');
      const strike = await (await page.waitForFunction(() => { const s = window.__pool.audio.state().sides; return s.length ? s : null; })).evaluate(s => s[0]);
      assert.ok(Math.abs(strike - drawn) < 0.15, `${viewport.width} px: the stroke at ${strike}, the ball at ${drawn}`);
      await page.close();
    }
  } finally { await browser.close(); await srv.close(); }
});
