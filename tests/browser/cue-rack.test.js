// The cue rack: each slot's Settings picker reaches the strike, the card shows every cue's metrics, the jump cue is
// picked up by the cue angle and put back, and undo leaves the rack alone.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve } from './serve.js';
import { openTable, inSettings, settingTab } from './ui.js';

test('cue rack: the Settings pickers set the cue the strike uses, and the card shows its metrics', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1300, height: 900 } });
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    // a profile with every cue unlocked (issue #37): this test is about the pickers reaching the strike
    await page.addInitScript(() => localStorage.setItem('poolhall.profile', JSON.stringify({ v: 1, counts: { seconds: 0, racks: 400, matches: 0, breakAndRuns: 0, feats: { english: 0, kick: 0, bank: 0, combo: 0, jump: 0, masse: 0 } }, loadouts: null })));
    await openTable(page, srv.url);
    const now = () => page.evaluate(() => { const m = window.__pool.model(); return { slot: m.cueSlot, id: m.cueBuild.id, oz: m.params.cueOz, tip: m.params.tip, cue: m.params.cue }; });
    assert.deepEqual(await now(), { slot: 'break', id: 'brk-predator', oz: 19, tip: 'phenolic', cue: 'carbon' }, 'the break starts with player 1\'s break cue');
    await inSettings(page, async dlg => {
      await settingTab(page, '#cue-break');
      assert.equal(await dlg.locator('#cue-break').inputValue(), 'brk-predator');
      assert.equal(await dlg.locator('#cuecard tbody th[scope=row]').count(), 4, 'one row per slot');
      assert.match(await dlg.locator('#cuecard tbody tr').first().textContent(), /Break cue.*Predator BK Rush in hand/);
      assert.equal(await dlg.locator('#cuecard tr.hand').count(), 1, 'the cue in hand is marked');
      assert.match(await dlg.locator('#xpline').textContent(), /Every cue is unlocked/);
      for (const slot of ['break', 'jump']) {
        const rating = dlg.locator('#rating-' + slot);
        assert.match(await rating.textContent(), /^Rating \d+ \/ 100$/);
        const stable = await rating.evaluate(el => {
          const value = el.querySelector('span');
          const range = document.createRange();
          range.selectNodeContents(el.lastChild);
          const original = value.textContent;
          const positions = ['0', '11', '88', '100'].map(n => {
            value.textContent = n;
            return range.getBoundingClientRect().left;
          });
          value.textContent = original;
          return getComputedStyle(value).fontVariantNumeric === 'tabular-nums' && new Set(positions).size === 1;
        });
        assert.ok(stable, slot + ' rating keeps the denominator in place');
      }
      await dlg.locator('#cuecard summary').click();
      assert.ok(await dlg.locator('#cuecard details p').first().isVisible());
      await dlg.locator('#cue-break').selectOption('brk-hickory');
      assert.ok(await dlg.locator('#cuecard details p').first().isVisible(), 'the guide stays open while comparing cues');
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

test('cue unlocks: a fresh profile greys out locked cues with their points, a set rack survives a reload, and the dial shows the jump zone', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1300, height: 900 } });
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    await openTable(page, srv.url);
    await inSettings(page, async dlg => {
      await settingTab(page, '#cue-break');
      const hick = dlg.locator('#cue-break option[value="brk-hickory"]');
      assert.equal(await hick.getAttribute('disabled'), '', 'a locked cue is listed but cannot be picked');
      assert.match(await hick.textContent(), /Hickory break · 800\u00a0XP/);
      assert.equal(await dlg.locator('#cue-break option[value="brk-maple"]').getAttribute('disabled'), null);
      assert.match(await dlg.locator('#xpline').textContent(), /^You have 0\u00a0XP\. Earn 150\u00a0XP to unlock Leather-tip break\./);
      await dlg.locator('#cue-break').selectOption('brk-maple');
    });
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('poolhall.profile')).loadouts[0].break), 'brk-maple', 'the rack is saved');
    await page.reload(); await page.waitForSelector('.ball[data-id="0"]'); await page.evaluate(() => window.__pool.ai.setLevel(null));   // a reload brings the default computer back
    assert.equal(await page.evaluate(() => window.__pool.model().loadouts[0].break), 'brk-maple', 'and comes back on the next visit');
    // the jump zone: a band on the dial from the cue rack's range; inside it the label and readout take the accent and aria-valuetext names the jump cue
    await page.click('#spinbtn');
    const track = await page.evaluate(() => { const w = document.querySelector('#sbwrap'); return { j0: w.style.getPropertyValue('--j0'), j1: w.style.getPropertyValue('--j1'), bg: getComputedStyle(document.querySelector('#angle .track')).backgroundImage }; });
    assert.equal(track.j0, '25deg'); assert.equal(track.j1, '60deg');
    assert.match(track.bg, /conic-gradient/);
    await page.evaluate(() => { const c = window.__pool.controller; c.setAim(0); c.setPower(0.3); c.fire(); });   // the break is always the break cue
    await page.waitForFunction(() => window.__pool.model().mode === 'aim', null, { timeout: 30000 });
    await page.evaluate(() => window.__pool.controller.setElevation(35));
    await page.waitForFunction(() => document.querySelector('#shot').dataset.jump === 'true');
    assert.equal(await page.locator('#elevv').textContent(), '35°');
    assert.equal(await page.locator('#angle').getAttribute('aria-valuetext'), '35°, jump cue');
    const lit = await page.evaluate(() => getComputedStyle(document.querySelector('.jz')).color);
    const accent = await page.evaluate(() => { const p = document.createElement('i'); p.style.color = 'var(--accent)'; document.body.append(p); const c = getComputedStyle(p).color; p.remove(); return c; });
    assert.equal(lit, accent, 'inside the zone the label takes the accent (live now, docs/brand.md)');
    assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('#elevv')).color), accent, 'and so does the readout');
    await page.evaluate(() => window.__pool.controller.setElevation(65));
    await page.waitForFunction(() => document.querySelector('#shot').dataset.jump === 'false');
    assert.equal(await page.locator('#angle').getAttribute('aria-valuetext'), '65°', 'a massé angle is past the zone: the playing cue');
    assert.notEqual(await page.evaluate(() => getComputedStyle(document.querySelector('.jz')).color), lit, 'the zone label lights up only inside the zone');
    assert.equal(await page.locator('.jz').textContent(), 'jump', 'the zone is named, not shown by colour alone');
    // the computer seat earns nothing: who earns follows Player 2's setting
    await page.evaluate(() => window.__pool.ai.setLevel(null));
    assert.deepEqual(await page.evaluate(() => window.__pool.progress.earning()), [true, true]);
    await page.evaluate(() => window.__pool.ai.setLevel('club'));
    assert.deepEqual(await page.evaluate(() => window.__pool.progress.earning()), [true, false]);
    await page.evaluate(() => window.__pool.ai.setLevel(null));
    assert.deepEqual(errors, []);
  } finally { await browser.close(); await srv.close(); }
});

test('jump zone: entering it does not move the angle control on a phone, upright or on its side (review of PR 57)', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    for (const viewport of [{ width: 390, height: 844 }, { width: 844, height: 390 }]) {
      const page = await browser.newPage({ viewport, hasTouch: true, isMobile: true });
      await openTable(page, srv.url);
      await page.evaluate(() => { const c = window.__pool.controller; c.setAim(0); c.setPower(0.3); c.fire(); });
      await page.waitForFunction(() => window.__pool.model().mode === 'aim', null, { timeout: 30000 });
      const at = async deg => { await page.evaluate(d => window.__pool.controller.setElevation(d), deg); await page.waitForTimeout(100);
        return page.evaluate(() => ({ top: document.querySelector('#sbwrap').getBoundingClientRect().top, over: document.querySelector('#shot').scrollWidth - document.querySelector('#shot').clientWidth, jump: document.querySelector('#shot').dataset.jump })); };
      const out = await at(20), inn = await at(35);
      assert.equal(inn.jump, 'true', `${viewport.width}: 35° is in the zone`);
      assert.equal(inn.top, out.top, `${viewport.width}x${viewport.height}: the dial stays put entering the zone`);
      assert.ok(inn.over <= 0, `${viewport.width}x${viewport.height}: nothing overflows the shot controls (${inn.over} px)`);
      const xpShown = await page.evaluate(() => { const e = document.querySelector('#endxp'); const h = e.hidden; e.hidden = false; const d = getComputedStyle(e).display; e.hidden = h; return d !== 'none'; });
      assert.equal(xpShown, viewport.height > viewport.width, `${viewport.width}x${viewport.height}: the end card's points line is left out on a phone on its side, where the actions need the room`);
      await page.close();
    }
  } finally { await browser.close(); await srv.close(); }
});
