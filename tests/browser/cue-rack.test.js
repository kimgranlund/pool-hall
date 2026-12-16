// The cue rack: each slot's Settings picker reaches the strike, the card shows every cue's metrics, the jump cue is
// picked up by the cue angle and put back, and undo leaves the rack alone.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve } from './serve.js';
import { openTable, inSettings } from './ui.js';

test('cue rack: the Settings pickers set the cue the strike uses, and the card shows its metrics', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1300, height: 900 } });
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    await openTable(page, srv.url);
    const now = () => page.evaluate(() => { const m = window.__pool.model(); return { slot: m.cueSlot, id: m.cueBuild.id, oz: m.params.cueOz, tip: m.params.tip, cue: m.params.cue }; });
    assert.deepEqual(await now(), { slot: 'break', id: 'brk-predator', oz: 19, tip: 'phenolic', cue: 'carbon' }, 'the break starts with player 1\'s break cue');
    await inSettings(page, async dlg => {
      assert.equal(await dlg.locator('#cue-break').inputValue(), 'brk-predator');
      assert.equal(await dlg.locator('#cuecard tbody th[scope=row]').count(), 4, 'one row per slot');
      assert.match(await dlg.locator('#cuecard tbody tr').first().textContent(), /Break cue.*Predator BK Rush in hand/);
      assert.equal(await dlg.locator('#cuecard tr.hand').count(), 1, 'the cue in hand is marked');
      await dlg.locator('#cue-break').selectOption('brk-hickory');
      assert.match(await dlg.locator('#cuecard tbody tr').first().textContent(), /Hickory break/);
      assert.match(await dlg.locator('#cuecard tbody tr').first().textContent(), /accuracy score \d+ of 100/, 'scores are labelled for a screen reader');
      assert.ok((await dlg.locator('#cue-jump option').count()) >= 2 && (await dlg.locator('#cue-straight option').count()) >= 10, 'the pickers list the cues each slot may hold');
      await dlg.locator('#cueseat').selectOption('1');
      assert.equal(await dlg.locator('#cue-break').inputValue(), 'brk-maple', 'player 2 has a rack of their own');
    });
    assert.deepEqual(await now(), { slot: 'break', id: 'brk-hickory', oz: 21, tip: 'phenolic', cue: 'hickory' });
    assert.match(await page.locator('#status').textContent(), /Hickory break/);
    // past the break, a jump-steep cue angle picks up the jump cue and says so; lowering it puts it back
    await page.evaluate(() => { const c = window.__pool.controller; c.setAim(0); c.setPower(0.3); c.fire(); });
    await page.waitForFunction(() => window.__pool.model().mode === 'aim', null, { timeout: 30000 });
    await page.evaluate(() => window.__pool.controller.setElevation(35));
    await page.waitForFunction(() => /in hand/.test(document.querySelector('#status').textContent));
    const j = await now(); assert.equal(j.slot, 'jump'); assert.ok(j.oz <= 10, `jump cue ${j.oz} oz`);
    await page.evaluate(() => window.__pool.controller.setElevation(0));
    assert.equal((await now()).slot, 'game');
    await page.evaluate(() => window.__pool.controller.undo());
    assert.equal(await page.evaluate(() => window.__pool.model().loadouts[0].break), 'brk-hickory', 'undo leaves the rack as set');
    assert.deepEqual(errors, []);
  } finally { await browser.close(); await srv.close(); }
});

test('cue rack: a break played at a jump-steep cue angle keeps the referee message in the status line', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1300, height: 900 } });
    await openTable(page, srv.url);
    await page.evaluate(() => { const c = window.__pool.controller; c.setElevation(30); c.setAim(0); c.setPower(0.2); c.fire(); });
    await page.waitForFunction(() => window.__pool.model().mode === 'aim', null, { timeout: 30000 });
    await page.waitForTimeout(200);
    const { msg, slot } = await page.evaluate(() => ({ msg: window.__pool.model().match.msg, slot: window.__pool.model().cueSlot }));
    assert.equal(slot, 'jump', 'the next shooter holds the jump cue');
    assert.equal(await page.locator('#status').textContent(), msg);
  } finally { await browser.close(); await srv.close(); }
});
