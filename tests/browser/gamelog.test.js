// The game log in a real browser: a human shot and a computer shot are both logged, each with its replay link, and
// Settings copies the log (or shows it, selected, where the clipboard is refused).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve } from './serve.js';

test('game log: every shot, with who shot, the computer\'s plan and a link that replays it; Settings copies it', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1300, height: 900 } });
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    await page.goto(srv.url); await page.waitForSelector('.ball[data-id="0"]');
    await page.evaluate(() => window.__pool.ai.setLevel(null));
    const idle = () => page.waitForFunction(() => window.__pool.model().mode === 'aim' && !window.__pool.ai.thinking(), null, { timeout: 60000 });
    await page.click('#settingsbtn');
    await page.click('#logbtn');
    assert.equal(await page.textContent('#lognote'), 'No shots yet.');
    assert.ok(await page.locator('#logtext').isHidden());
    await page.keyboard.press('Escape');
    // the break, by Player 1
    await page.evaluate(() => { const c = window.__pool.controller; c.setPull(0.9); c.fire(); });
    await idle();
    // then the computer takes over the second seat; play until it has shot once (or the human seat shoots again)
    await page.evaluate(() => window.__pool.ai.setLevel('club'));
    for (let i = 0; i < 6 && !(await page.evaluate(() => window.__pool.log.shots().some(s => s.seat === 1))); i++) {
      if (await page.evaluate(() => window.__pool.model().match.turn === 0)) await page.evaluate(() => { const c = window.__pool.controller; c.setPull(0.4); c.fire(); });
      await page.waitForTimeout(500); await idle();
    }
    const shots = await page.evaluate(() => window.__pool.log.shots());
    assert.ok(shots.length >= 2, `shots logged: ${shots.length}`);
    assert.equal(shots[0].n, 1); assert.equal(shots[0].brk, true, 'the first shot is the break');
    assert.equal(shots[0].by, 'Player 1');
    for (const s of shots) assert.match(String(s.link), /#shot-/, `shot ${s.n} has a replay link`);
    const cpu = shots.find(s => s.seat === 1);
    assert.ok(cpu && cpu.by === 'computer (club)' && typeof cpu.plan?.shot === 'string', `the computer's shot carries its plan: ${JSON.stringify(cpu)}`);
    // a shot's link replays that shot
    const code = String(shots[0].link).split('#')[1];
    const opened = await page.evaluate(k => { const r = window.__pool.replay.open('#' + k, 1); window.__pool.replay.stop(); return r; }, code);
    assert.ok(opened.same, `the break's link replays it: ${JSON.stringify(opened)}`);

    // Settings: Copy puts the log on the clipboard, or shows it selected to copy by hand
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
    await page.click('#settingsbtn'); await page.click('#logbtn'); await page.waitForTimeout(200);
    const note = await page.locator('#lognote').textContent();
    const text = await page.locator('#logtext').isVisible() ? await page.locator('#logtext').inputValue() : await page.evaluate(() => navigator.clipboard.readText());
    assert.equal(note, await page.locator('#logtext').isVisible()
      ? 'Could not copy the log. Copy the selected text or select Retry.'
      : `Copied ${shots.length} shots.`);
    const [head, ...rest] = text.split('\n');
    assert.match(head, /^Pool Hall game log · .* · Player 1 v computer \(club\) · \d+ shots/);
    assert.equal(JSON.parse(rest.join('\n')).shots.length, shots.length, 'the copied log parses back to the shots');
    assert.deepEqual(errors, []);
  } finally { await browser.close(); await srv.close(); }
});
