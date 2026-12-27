// The game in progress survives a reload: the table, the match, Player 2 and the table setup, and Settings shows them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve } from './serve.js';
import { openTable, settingTab } from './ui.js';

test('saved game: a match comes back after a reload with its opponent and table, a shot link leaves it alone, and a broken save starts fresh', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const context = await browser.newContext({ viewport: { width: 1300, height: 900 } }), page = await context.newPage();
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    const table = () => page.evaluate(() => JSON.stringify(window.__pool.controller.snapshot()));
    const saved = () => page.evaluate(() => localStorage.getItem('poolhall.game'));
    const settled = () => page.waitForFunction(() => window.__pool.controller.model().mode === 'aim');
    // The game saves on its next drawn frame, which a busy machine can hold back well past any fixed wait.
    const written = () => page.waitForFunction(() => {
      const kept = JSON.parse(localStorage.getItem('poolhall.game') ?? 'null'), p = window.__pool;
      return kept?.level === p.ai.level() && JSON.stringify(kept.snap) === JSON.stringify(p.controller.snapshot());
    });
    const reload = async () => { await page.reload(); await page.waitForFunction(() => window.__pool); await page.waitForSelector('.ball[data-id="0"]'); };
    await openTable(page, srv.url);
    await page.click('#settingsbtn');
    await page.selectOption('#game', 'eight');
    for (const [id, v] of [['pockets', 'tv'], ['cloth', 'worn']]) { await settingTab(page, '#' + id); await page.selectOption('#' + id, v); }
    await page.click('#closesettings');
    await page.evaluate(() => { const c = window.__pool.controller; c.setPower(0.9); c.fire(); });
    await page.waitForFunction(() => window.__pool.replay.count() === 1); await settled(); await written();
    const before = await table(), link = await page.evaluate(() => window.__pool.replay.code());
    assert.equal(JSON.parse(before).match.brk, false, 'the break was played');
    await reload();
    assert.equal(await table(), before, 'the same balls, match, pockets and cloth');
    assert.equal(await page.evaluate(() => window.__pool.ai.level()), null, 'Player 2 is still a person');
    await page.click('#settingsbtn');
    assert.deepEqual(await page.evaluate(() => ['game', 'pockets', 'cloth', 'p2'].map(id => document.getElementById(id).value)), ['eight', 'tv', 'worn', ''], 'Settings shows what came back');
    await page.click('#closesettings');
    // a computer comes back too (saved on the shooter's turn or not, the level is the same)
    await page.evaluate(() => { window.__pool.controller.restart(); window.__pool.ai.setLevel('club'); }); await written();
    await reload();
    assert.equal(await page.evaluate(() => window.__pool.ai.level()), 'club', 'the computer keeps its level');
    // a shot link plays over the saved game without replacing it
    const kept = await saved();
    const other = await context.newPage(); other.on('pageerror', e => errors.push(e.message));
    await other.goto(`${srv.url}#${link}`); await other.waitForFunction(() => window.__pool?.replay.state().active); await other.waitForTimeout(200);
    assert.equal(await saved(), kept, 'watching a shared shot saves nothing'); await other.close();
    // a save that cannot be used
    await page.evaluate(() => localStorage.setItem('poolhall.game', '{"v":1,"snap":{}}'));
    await reload();
    assert.deepEqual(await page.evaluate(() => { const m = window.__pool.controller.model().match; return [m.game, m.brk, window.__pool.ai.level()]; }), ['nine', true, 'strong'], 'a fresh rack');
    assert.deepEqual(errors, []);
  } finally { await browser.close(); await srv.close(); }
});

test('saved finish: the rails, castings and ball set come back after a reload, and a value that no longer exists is skipped', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const page = await (await browser.newContext({ viewport: { width: 1300, height: 900 } })).newPage();
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    const shown = () => page.evaluate(() => [...['railfin', 'metal', 'set'].map(id => document.getElementById(id).value), ...['rail', 'metal'].map(k => document.querySelector(`[data-${k}]`).dataset[k])]);
    await openTable(page, srv.url);
    await page.click('#settingsbtn');
    for (const [id, v] of [['railfin', 'black'], ['metal', 'nickel'], ['set', 'traditional']]) { await settingTab(page, '#' + id); await page.selectOption('#' + id, v); }
    const picked = ['black', 'nickel', 'traditional', 'black', 'nickel'];
    assert.deepEqual(await shown(), picked);
    await page.reload(); await page.waitForSelector('.ball[data-id="0"]');
    assert.deepEqual(await shown(), picked, 'kept, in Settings and on the table');
    await page.evaluate(() => localStorage.setItem('poolhall.finish', '{"railfin":"oak","metal":"nickel","set":7}'));
    await page.reload(); await page.waitForSelector('.ball[data-id="0"]');
    assert.deepEqual(await shown(), ['walnut', 'nickel', 'aramith', 'walnut', 'nickel'], 'only the value that still exists');
    assert.deepEqual(errors, []);
  } finally { await browser.close(); await srv.close(); }
});
