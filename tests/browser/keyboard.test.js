// Keyboard-only play (issue #8): call a ball and a pocket, load power and shoot, then place the cue ball with
// ball in hand, all without a pointer event; and the help list and legend are the generated ones.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve } from './serve.js';
import { openTable, pickGame } from './ui.js';

test('keyboard only: call, shoot and place the cue ball with keys alone', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1300, height: 900 } });
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    await openTable(page, srv.url);
    await pickGame(page, 'straight');
    // reach the table with Tab alone, as a keyboard player would: at most one full lap of the page. The write-up sits in
    // the tab ring after the table (index.html loads it below the game), so from the toolbar the lap runs through every
    // write-up link and note before it wraps; a fixed count of 60 failed once the write-up had more stops than that
    const lap = await page.evaluate(() => document.querySelectorAll('a[href], button, input, select, textarea, summary, [tabindex], .scroll').length + 2);
    for (let k = 0; k < lap && await page.evaluate(() => document.activeElement?.id !== 'table'); k++) await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(() => document.activeElement?.id), 'table', 'Tab reaches the table');
    await page.keyboard.press('b'); await page.keyboard.press('b'); await page.keyboard.press('o');
    const picks = await page.evaluate(() => window.__pool.model().picks);
    assert.ok(picks.ball != null && picks.pocket != null, `a ball and a pocket are called: ${JSON.stringify(picks)}`);
    for (let k = 0; k < 20; k++) await page.keyboard.press('r');
    await page.keyboard.press('Space');
    assert.equal(await page.evaluate(() => window.__pool.model().mode), 'run', 'Space shoots');
    const call = await page.evaluate(() => window.__pool.lastCall());
    assert.deepEqual([call.ball, call.pocket], [picks.ball, picks.pocket], 'the stroke carries the keyboard call');
    await page.waitForFunction(() => window.__pool.model().mode === 'aim', null, { timeout: 30000 });
    // ball in hand: I moves the cue ball 1 cm up the screen (+y on a flat table), Shift+L 1 mm right
    await page.evaluate(() => { const c = window.__pool.controller, s = c.snapshot(); c.restore({ ...s, balls: s.balls.map(b => b.id === 0 ? { ...b, on: true, x: 0.5, y: 0.6 } : b), match: { ...s.match, inHand: 'anywhere', winner: null, choice: null } }); });
    const before = await page.evaluate(() => window.__pool.model().balls[0]);
    await page.keyboard.press('i'); await page.keyboard.press('Shift+l');
    const after = await page.evaluate(() => window.__pool.model().balls[0]);
    assert.ok(Math.abs(after.y - before.y - 0.01) < 1e-9 && Math.abs(after.x - before.x - 0.001) < 1e-9, `moved ${after.x - before.x}, ${after.y - before.y}`);
    // the help and the legend come from the bindings table
    const n = await page.evaluate(() => ({ dt: document.querySelectorAll('#keyhelp dt').length, legend: document.querySelectorAll('#legend span[data-k]').length, b: [...document.querySelectorAll('#keyhelp dt')].some(e => e.textContent === 'B') }));
    assert.ok(n.dt > 20 && n.legend === 6 && n.b, JSON.stringify(n));
    assert.deepEqual(errors, []);
  } finally { await browser.close(); await srv.close(); }
});

// issue #20: on a layout that moves letters (AZERTY's Q sits where a US A is), the keys act by position, and once the
// page knows the layout the help prints the layout's letters
test('keyboard layouts: letter keys act by position and the help shows the layout', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1300, height: 900 } });
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    await openTable(page, srv.url);
    await page.evaluate(() => document.getElementById('table')?.focus());
    const press = (/** @type {string} */ key, /** @type {string} */ code) => page.evaluate(([key, code]) => {
      for (const type of ['keydown', 'keyup']) document.getElementById('table')?.dispatchEvent(new KeyboardEvent(type, { key, code, bubbles: true }));
    }, [key, code]);
    const tip = () => page.evaluate(() => window.__pool.model().stroke);
    const a0 = (await tip()).a;
    await press('q', 'KeyA');                 // AZERTY: the key printed Q, where a US keyboard has A: tip left
    const a1 = (await tip()).a;
    assert.ok(a1 < a0, `tip moved left: ${a0} -> ${a1}`);
    const th0 = (await tip()).theta;
    await press('a', 'KeyQ');                 // the key printed A, at US Q: lower the cue (already level), not tip left
    await press('e', 'KeyE');                 // raise the cue
    const s2 = await tip();
    assert.ok(s2.a === a1 && s2.theta > th0, `A at KeyQ and E at KeyE work the cue angle: a ${s2.a}, theta ${th0} -> ${s2.theta}`);
    await press('z', 'KeyW');                 // with the two presses above, teaches the page AZERTY's W A S D and Q E places
    // a shifted press (the fine modifier) prints another character and must not teach the layout
    await page.evaluate(() => document.getElementById('table')?.dispatchEvent(new KeyboardEvent('keydown', { key: '<', code: 'KeyW', shiftKey: true, bubbles: true })));
    // the legend keeps the current tool lit through a re-write of the help
    await page.evaluate(() => document.getElementById('table')?.dispatchEvent(new KeyboardEvent('keyup', { key: 'Shift', code: 'ShiftLeft', bubbles: true })));
    const dts = await page.evaluate(() => [...document.querySelectorAll('#keyhelp dt')].map(d => d.textContent));
    assert.ok(dts.some(t => t === 'Z Q S D') && dts.some(t => t === 'A E'), `the help shows the layout's letters: ${dts.slice(0, 14).join(' | ')}`);
    const lit = await page.evaluate(() => [...document.querySelectorAll('#legend [data-k].on')].map(e => e.getAttribute('data-k')));
    assert.deepEqual(lit, ['aim'], 'the aim tool stays lit after the help is re-written');
    await press('c', 'KeyI');                 // Dvorak prints C where a US keyboard has I
    const hint = await page.evaluate(() => { const c = window.__pool.controller, s = c.snapshot(); c.restore({ ...s, match: { ...s.match, inHand: 'anywhere', winner: null, choice: null } }); return new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => r(document.body.innerText)))); });
    assert.ok(/move it with C J K L/.test(hint), `the hint prints the layout: ${hint.match(/move it with[^.]*/)?.[0]}`);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); await srv.close(); }
});
