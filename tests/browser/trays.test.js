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

// Layout: at every screen the trays sit just under the table (flat or turned), within its width (or a 320 px row under a narrow turned table) and inside the table's
// column, and a full tray of fifteen fits inside its gully.
test('trays: under the table at phone, tablet and desktop sizes, flat or turned as expected; fifteen fit in either tray', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    // [width, height, turned]: upright phones turn, a Pro Max inside the Claude app's viewer (about 440 x 815 below its top bar, 780 with a margin) and 390 to 430 px iPhones there too; a 608 px wide window is no phone and stays flat; desktops (a near-square one too), tablets and a phone on its side stay flat
    const sizes = /** @type {const} */ ([[1300, 800, false], [1280, 1024, false], [360, 640, false], [390, 844, true], [390, 703, true], [393, 711, true], [402, 733, true], [430, 791, true], [375, 667, false], [414, 896, true], [440, 780, true], [440, 815, true], [608, 900, false], [768, 1024, false], [844, 390, false]]);
    for (const [i, [w, h, turned]] of sizes.entries()) {
      const seat = i % 2;   // fill each player's tray in turn: seat 1's balls are placed from the far end
      // reduced motion: tray balls take their slots at once instead of rolling in
      const page = await browser.newPage({ viewport: { width: w, height: h }, reducedMotion: 'reduce' });
      await openTable(page, srv.url);
      // fifteen balls in one player's tray: the cue ball stays, every object ball is off and potted by that seat
      await page.evaluate(seat => {
        const c = window.__pool.controller, s0 = c.snapshot(), ids = Array.from({ length: 15 }, (_, i) => i + 1);
        const balls = ids.map(id => s0.balls.find(b => b.id === id) ?? { ...s0.balls[1], id }).map(b => ({ ...b, on: false, pocket: 2 }));
        // two fouls each, so the score line's details hold text for the fit check below (9-ball shows none at 0)
        c.restore({ ...s0, balls: [s0.balls.find(b => b.id === 0), ...balls], potted: ids.map(id => ({ id, seat })), match: { ...s0.match, players: s0.match.players.map(p => ({ ...p, fouls: 2 })) } });
      }, seat);
      await page.waitForFunction(seat => document.querySelectorAll(`.tray[data-seat="${seat}"] .ball`).length === 15, seat);
      const g = await page.evaluate(seat => {
        const R = e => { const r = e.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom }; };
        const t = document.querySelector('#table'), g0 = document.querySelector('.tray[data-seat="0"] .gully'), full = document.querySelector(`.tray[data-seat="${seat}"] .gully`);
        const cs = getComputedStyle(full);
        return { table: R(t), rot: t.hasAttribute('data-rot'), col: R(document.querySelector('#tablewrap')), g0: R(g0), g1: R(document.querySelector('.tray[data-seat="1"] .gully')),
          full: R(full), balls: [...full.querySelectorAll('.ball')].map(R), look: { bg: cs.backgroundImage, shadow: cs.boxShadow },
          cut: [...document.querySelectorAll('#scoreline .det')].filter(e => e.scrollWidth > e.clientWidth + 0.5).map(e => e.textContent),
          dets: [...document.querySelectorAll('#scoreline .det')].map(e => e.textContent) };
      }, seat);
      const at = `${w}x${h}${g.rot ? ' turned' : ''}`;
      assert.equal(g.rot, turned, `${w}x${h}: the table is ${turned ? 'turned' : 'flat'}`);
      assert.deepEqual(g.dets, ['2 fouls', '2 fouls'], `${at}: both details hold text to check`);
      assert.deepEqual(g.cut, [], `${at}: the players' details on the score line are not cut short`);
      // no tray drawn at all: no fill and no rail lines, just the balls in a row (Kim, 2026-12-15: "remove the ball trays lines")
      assert.equal(g.look.bg, 'none', `${at}: the gully has no fill`);
      assert.equal(g.look.shadow, 'none', `${at}: the gully has no rail lines`);
      for (const k of /** @type {const} */ (['g0', 'g1'])) {
        const gap = g[k].t - g.table.b;
        // 24 px above the score line, 16 px in the upright layout (6 px on a touch phone on its side, see toolbar.test.js),
        // then the score line's row (--score-h: 28 px, 17 px on a phone or a short window on its side)
        const want = (h > w && w <= 900 ? 16 : 24) + (w <= 600 || (w > h && h <= 520) ? 17 : 28), [lo, hi] = [want - 5, want + 3];
        assert.ok(gap >= lo && gap <= hi, `${at}: ${k} sits under the table, clear of it (gap ${gap.toFixed(1)} px)`);
        // within the table's width, or a 320 px row centred under a narrower (turned) table, never past the column
        const row = Math.min(g.col.r - g.col.l, Math.max(g.table.r - g.table.l, 320)), mid = (g.table.l + g.table.r)/2;
        assert.ok(g[k].l >= mid - row/2 - 0.5 && g[k].r <= mid + row/2 + 0.5, `${at}: ${k} within the score row (${row} px)`);
        assert.ok(g[k].b <= g.col.b + 1 && g.table.t >= g.col.t - 1, `${at}: table and ${k} inside the column`);
      }
      for (const b of g.balls) assert.ok(b.l >= g.full.l - 0.5 && b.r <= g.full.r + 0.5 && b.t >= g.full.t - 0.5 && b.b <= g.full.b + 0.5,
        `${at}: every one of fifteen balls inside seat ${seat}'s gully`);
      await page.close();
    }
  } finally { await browser.close(); await srv.close(); }
});

// The replay controls are shorter than the shot controls, so the table's column grows during a replay. The table must
// not turn for it: 393 x 694 lies flat and 393 x 711 stands upright, before, during and after.
test('trays: a replay on an upright phone keeps the table the way it lay', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    await Promise.all([[694, false], [711, true]].map(async ([height, turned]) => {
      const page = await browser.newPage({ viewport: { width: 393, height: Number(height) }, isMobile: true, hasTouch: true });
      await openTable(page, srv.url);
      await page.evaluate(() => {
        const t = document.querySelector('#table'); window.__turns = 0;
        new MutationObserver(() => { window.__turns++; }).observe(t, { attributes: true, attributeFilter: ['data-rot'] });
      });
      const look = () => page.evaluate(() => ({ rot: document.querySelector('#table').hasAttribute('data-rot'), h: document.querySelector('#tablewrap').clientHeight, turns: window.__turns }));
      const before = await look();
      assert.equal(before.rot, turned, `393x${height}`);
      for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowUp');
      await page.keyboard.press('Space');
      await page.waitForFunction(() => window.__pool.replay.count() > 0 && window.__pool.model().mode === 'aim', null, { timeout: 30000 });
      await page.evaluate(() => { const r = window.__pool.replay; r.play(undefined, 0.5); r.pause(); });
      await page.waitForFunction(h => document.querySelector('#tablewrap').clientHeight > h + 40, before.h);
      await page.waitForTimeout(150);
      assert.equal((await look()).turns, 0, `393x${height}: the table did not turn for the replay`);
      await page.evaluate(() => window.__pool.replay.stop());
      await page.waitForFunction(h => document.querySelector('#tablewrap').clientHeight === h, before.h);
      await page.waitForTimeout(150);
      const after = await look();
      assert.equal(after.turns, 0, `393x${height}: nor when it ended`);
      assert.equal(after.rot, turned);
    }));
  } finally { await browser.close(); await srv.close(); }
});
