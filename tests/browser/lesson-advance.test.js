// Cue angle into Call, as a player meets it: the cue raised with V and the mouse, then raised further while Done shows.
// Call must open with a level cue, and only once the cue has been let go (Kim, 23 Dec 2026: stuck in Call at 68.8°).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve } from './serve.js';

test('onboarding flow: a cue still being raised when Cue angle passes does not follow the player into Call', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1300, height: 860 } });
    await page.addInitScript(() => Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false }));
    await page.goto(srv.url); await page.waitForFunction(() => window.__pool);
    await page.click('#obwelcome [data-ob=begin]');
    await page.evaluate(() => { window.__pool.onboarding.open('lesson-angle'); window.__pool.controller.newGame('drill', undefined, { drill: 'lesson-angle' }); });
    const now = () => page.evaluate(() => ({ drill: window.__pool.model().match.drill?.key, elevation: window.__pool.controller.elevation() }));
    const box = await page.locator('#table').boundingBox(), x = box.x + box.width*0.6, y = box.y + box.height*0.7;
    await page.mouse.move(x, y); await page.keyboard.down('v');
    await page.mouse.down(); await page.mouse.move(x, y - 160, { steps: 8 }); await page.mouse.up();
    await page.waitForFunction(() => window.__pool.model().match.winner === 0);
    // the cue goes on up and is still held when Done's second is over
    await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x, y - 90, { steps: 8 });
    await page.waitForTimeout(1500);
    const held = await now();
    assert.equal(held.drill, 'lesson-angle', 'the next lesson waits for the cue to be let go');
    assert.ok(held.elevation > 60, `raised past the jump zone: ${held.elevation}`);
    await page.mouse.up(); await page.keyboard.up('v');
    await page.waitForFunction(() => window.__pool.model().match.drill?.key === 'lesson-call', null, { timeout: 4000 });
    assert.equal((await now()).elevation, 0, 'Call opens with the cue level');
  } finally { await browser.close(); await srv.close(); }
});
