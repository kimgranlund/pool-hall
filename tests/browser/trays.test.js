// Potted-ball trays: a ball a player pots rolls into that player's tray and comes to rest at the far end, or
// against the ball before it; undo takes it back out.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve } from './serve.js';
import { openTable } from './ui.js';

test('trays: a pot rolls into the shooter\'s tray and rests in its slot; undo takes it out', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1300, height: 900 } });
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    await openTable(page, srv.url);
    // player 2 to shoot the 1 straight into a corner; player 1 has already potted the 7 and the 4
    await page.evaluate(() => {
      const c = window.__pool.controller, s0 = c.snapshot(), m = c.model(), P = m.params, pk = m.table.pockets[0];
      const ux = pk.ax, uy = pk.ay, at = k => [pk.mx - ux*k, pk.my - uy*k];   // along the pocket axis: the old centre line met the jaw first
      const balls = s0.balls.map(b => b.id === 0 ? { ...b, x: at(0.45)[0], y: at(0.45)[1] } : b.id === 1 ? { ...b, x: at(0.2)[0], y: at(0.2)[1] } : b.id === 7 || b.id === 4 ? { ...b, on: false, pocket: 2 } : b);
      c.restore({ ...s0, balls, match: { ...s0.match, turn: 1, brk: false }, potted: [{ id: 7, seat: 0 }, { id: 4, seat: 0 }] });
      c.setAim(Math.atan2(uy, ux)); c.beginPull(); c.setPull(0.15); c.endPull();
    });
    await page.waitForFunction(() => window.__pool.model().mode === 'aim', null, { timeout: 20000 });
    // the roll down the gully: wait until the 1 has sat at the far end for 30 frames, whatever the frame rate
    await page.waitForFunction(() => { const g = document.querySelector('.tray[data-seat="1"] .gully')?.getBoundingClientRect(), o = document.querySelector('.tray .ball[data-tray="1"]')?.getBoundingClientRect();
      const ok = g && o && Math.abs(g.right - 2 - o.right) < 1.5; window.__still = ok ? (window.__still ?? 0) + 1 : 0; return window.__still > 30; }, null, { timeout: 15000 }).catch(() => {});
    const at = await page.evaluate(() => {
      const box = s => s?.getBoundingClientRect(), g0 = box(document.querySelector('.tray[data-seat="0"] .gully')), g1 = box(document.querySelector('.tray[data-seat="1"] .gully'));
      const b = id => box(document.querySelector(`.tray .ball[data-tray="${id}"]`));
      const one = b(1), seven = b(7), four = b(4);
      return { trays: window.__pool.model().trays, r: one && one.width/2, oneRight: one && g1.right - 2 - one.right, sevenLeft: seven && seven.left - 2 - g0.left, fourLeft: four && four.left - 2 - g0.left,
        inTray1: !!document.querySelector('.tray[data-seat="1"] .ball[data-tray="1"]'), label: document.querySelector('.tray[data-seat="1"]').getAttribute('aria-label') };
    });
    await page.screenshot({ path: '.look/trays.png' });
    assert.deepEqual(at.trays, [[7, 4], [1]]);
    assert.ok(at.inTray1, 'the 1 is drawn in player 2\'s tray');
    assert.ok(Math.abs(at.oneRight) < 1.5, `the 1 rests at the far (right) end of player 2's tray: ${at.oneRight}px from it`);
    assert.ok(Math.abs(at.sevenLeft) < 1.5 && Math.abs(at.fourLeft - 2*at.r) < 1.5, `player 1's 7 at the far end, the 4 against it: ${at.sevenLeft}, ${at.fourLeft} (r ${at.r})`);
    assert.match(at.label, /potted: 1$/);
    await page.click('#undo'); await page.waitForTimeout(100);
    assert.equal(await page.locator('.tray .ball[data-tray="1"]').count(), 0, 'undo takes the 1 back out of the tray');
    assert.deepEqual(errors, []);
  } finally { await browser.close(); await srv.close(); }
});
