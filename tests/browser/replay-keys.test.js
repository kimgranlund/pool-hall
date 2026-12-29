// Replay from the keyboard: P plays the last shot, [ ] change the rate, Space pauses, the arrows
// scrub, other shot keys are blocked while it runs, and Esc returns to the live table.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve } from './serve.js';
import { aimAt, centre, stroke, openTable, showShotControls } from './ui.js';

test('replay keys', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1300, height: 900 } });
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    await openTable(page, srv.url); await page.waitForSelector('.ball[data-id="0"]');
    const rs = () => page.evaluate(() => window.__pool.replay.state());
    await page.keyboard.press('p');
    assert.ok(!(await rs()).active, 'P with no shot kept does nothing');
    const { x, y } = await centre(page, '.ball[data-id="0"]');
    await aimAt(page, x + 300, y); await stroke(page, x + 300, y, -200, 0);
    await page.waitForFunction(() => window.__pool.model().mode === 'aim', null, { timeout: 30000 });
    const hold = async key => {
      await page.keyboard.down(key);
      await page.keyboard.down(key);
      await page.keyboard.up(key);
    };
    await page.focus('#speedbtn');
    await page.keyboard.press('p');
    assert.ok((await rs()).active, 'inline toolbar actions allow replay shortcuts');
    await page.keyboard.press('p');
    await page.focus('#table');
    await hold('p');
    let s = await rs();
    assert.ok(s.active && s.rate === 1, `P plays the last shot: ${JSON.stringify(s)}`);
    await page.keyboard.press('['); await page.keyboard.press('[');
    assert.equal((await rs()).rate, 0.25, '[ twice: quarter speed');
    await page.keyboard.press('[');
    assert.equal((await rs()).rate, 0.25, '[ stops at quarter speed');
    await page.keyboard.press(']');
    assert.equal((await rs()).rate, 0.5, '] steps back up');
    await page.focus('#scrub:enabled');
    await hold('Space');
    s = await rs(); assert.ok(s.paused, 'holding Space on the slider pauses once');
    await page.waitForSelector('#replaybtn[aria-pressed=true]');
    const history = () => page.evaluate(() => {
      const m = window.__pool.model();
      return [m.canUndo, m.canRedo, m.stroke.phi, m.balls.map(b => [b.x,b.y,b.on])];
    });
    const live = await history();
    assert.ok(live[0]);
    await page.keyboard.press('ControlOrMeta+z');
    assert.deepEqual(await history(), live, 'undo cannot change the live rack under a replay');
    for (const id of ['undo','redo','restart','nudgel','nudger','spinbtn']) assert.ok(await page.locator('#' + id).isDisabled(), id);
    await page.setViewportSize({ width:390, height:844 });
    await page.click('#morebtn');
    await page.waitForSelector('#moremenu:popover-open');
    await page.locator('#morebtn').press('ArrowDown');
    assert.ok(await page.locator('#keysbtn:focus').count(), 'skip inert fine aim during replay');
    await page.keyboard.press('End');
    assert.ok(await page.locator('#sharebtn:focus').count(), 'skip disabled Restart during replay');
    await page.keyboard.press('ArrowUp');
    assert.ok(await page.locator('#speedbtn:focus').count());
    await page.keyboard.press('p');
    assert.ok((await rs()).active, 'the open menu keeps the key');
    await page.keyboard.down('Escape');
    await page.keyboard.down('Escape');
    await page.keyboard.up('Escape');
    assert.ok(!(await page.locator('#moremenu').isVisible()));
    assert.ok((await rs()).paused && (await rs()).active, 'one physical Escape only dismisses More');
    await page.setViewportSize({ width:1300, height:900 });
    await page.locator('#table').focus();
    await page.keyboard.press('ArrowRight');
    const s2 = await rs();
    assert.ok(Math.abs(s2.t - s.t - 0.25) < 0.02, `→ scrubs 0.25 s: ${s.t} → ${s2.t}`);
    const phi = await page.evaluate(() => window.__pool.model().stroke.phi);
    assert.equal(await page.evaluate(() => window.__pool.model().stroke.phi), phi, 'arrows do not aim during a replay');
    for (let i = 0; i < 5; i++) await page.keyboard.press('r');
    assert.equal(await page.evaluate(() => window.__pool.controller.power().fraction), 0, 'R loads no power during a replay');
    await page.keyboard.press('Space');
    assert.ok(!(await rs()).paused, 'Space resumes');
    await page.keyboard.press('Escape');
    assert.ok(!(await rs()).active, 'Esc stops the replay');
    await page.waitForSelector('#undo:enabled');
    for (const id of ['nudgel','nudger','spinbtn']) assert.ok(await page.locator('#' + id).isEnabled(), id);
    assert.deepEqual(await history(), live);
    await page.keyboard.press('ArrowLeft');
    assert.ok(Math.abs(await page.evaluate(() => window.__pool.model().stroke.phi) - phi - 0.2*Math.PI/180) < 1e-9, 'after the replay ← aims again');
    await showShotControls(page);   // the power steps come with them
    await page.click('#morepower');
    await page.click('#shoot');
    await page.waitForFunction(() => window.__pool.model().mode === 'run');
    await page.waitForSelector('#replaybtn:disabled', {timeout:2000});
    const revision = (await rs()).revision;
    await page.keyboard.press('p');
    assert.equal((await rs()).revision, revision, 'no replay during a live shot');
    await page.waitForFunction(() => window.__pool.model().mode === 'aim');
    await page.waitForSelector('#replaybtn:enabled');
    assert.deepEqual(errors, []);
  } finally { await browser.close(); await srv.close(); }
});
