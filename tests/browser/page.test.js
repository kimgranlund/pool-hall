// The page below the game, in Chromium: its buttons start games through Choose a game without losing the match on the
// table, its tips follow the device, and the write-up works as a page of its own.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve } from './serve.js';
import { openTable } from './ui.js';

const frame = page => page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
const match = page => page.evaluate(() => { const m = window.__pool.model().match; return { game: m.game, drill: m.drill?.key ?? null, shots: m.players.reduce((n, p) => n + p.stats.shots, 0) }; });
const shelf = page => page.locator('#obsetup').evaluate(d => d.open ? d.querySelector('[data-game][aria-pressed=true]')?.getAttribute('data-game') : null);
const shoot = async page => {
  await page.evaluate(() => { const c = window.__pool.controller; c.setAim(Math.PI); c.setPower(0.05); if (!c.fire()) throw new Error('refused'); });
};
const settled = page => page.waitForFunction(() => window.__pool.model().mode === 'aim');
async function run(fn, opts = { viewport: { width: 1300, height: 900 } }) {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const page = await (await browser.newContext(opts)).newPage(), errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await fn(page, srv.url);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); await srv.close(); }
}

test('page below the game: a tile opens Choose a game with it picked, and only Start gives up the match', () => run(async (page, url) => {
  await openTable(page, url);
  // every game and drill of the shelf, once, in its order and words; today's table has its own section
  const names = sel => page.locator(sel).evaluateAll(t => t.map(b => b.textContent.replace(/\s+/g, ' ').trim()));
  assert.deepEqual(await names('#writeup [data-pick]'), await names('#obsetup [data-game]:not([data-game="drill:daily"])'));
  assert.equal(await page.locator('#writeup [data-pick] .rack svg').count(), await page.locator('#obsetup [data-game] .rack svg').count(), 'with the rack pictures');

  await page.click('#writeup [data-pick=nine]'); await frame(page);
  assert.equal(await shelf(page), 'nine');
  await page.click('#obsetup [data-ob=start]'); await frame(page);
  assert.equal((await match(page)).game, 'nine');
  assert.equal(await page.evaluate(() => scrollY), 0, 'the game starts at the table');
  assert.equal(await page.evaluate(() => document.activeElement?.id), 'table');

  assert.equal(await page.evaluate(() => window.__pool.ai.level()), null, 'the opponent in play stays');
  await shoot(page);
  await page.click('#writeup [data-pick=eight]');
  assert.equal(await shelf(page), null, 'nothing opens while the balls move');
  assert.match(await page.locator('.pagenote:visible').innerText(), /Wait for the balls to stop/);
  await settled(page); await frame(page);
  assert.equal(await page.locator('.pagenote:visible').count(), 0);

  const before = await match(page); assert.equal(before.shots, 1);
  for (const [button, picked] of [['[data-pick=eight]', 'eight'], ['[data-pick="drill:stop"]', 'drill:stop'], ['#pagedaybtn', 'drill:daily']]) {
    await page.click('#writeup ' + button); await frame(page);
    assert.equal(await shelf(page), picked);
    assert.deepEqual(await match(page), before, button + ' leaves the match on the table');
    await page.keyboard.press('Escape'); await frame(page);
    assert.equal(await shelf(page), null);
    assert.deepEqual(await match(page), before, button + ', then Back: the match goes on');
    assert.ok(await page.evaluate(() => scrollY) > 0, 'and the reader stays where they were');
  }
}));

test('page below the game: Start waits for a shot the computer took behind the shelf', () => run(async (page, url) => {
  await openTable(page, url);
  await page.click('#writeup [data-pick=eight]'); await frame(page);
  await page.click('#obsetup [data-opp=pro]');
  await shoot(page);
  await page.click('#obsetup [data-ob=start]'); await frame(page);
  assert.equal(await shelf(page), 'eight', 'the shelf stays open');
  assert.ok(await page.locator('#obwait').isVisible());
  assert.equal(await page.evaluate(() => window.__pool.ai.level()), null, 'and the opponent is unchanged');
  await settled(page);
  await page.click('#obsetup [data-ob=start]'); await frame(page);
  assert.equal((await match(page)).game, 'eight');
  assert.equal(await page.evaluate(() => window.__pool.ai.level()), 'pro');
}));

test('page below the game: between the racks of a match, its score, opponent and length are kept', () => run(async (page, url) => {
  await openTable(page, url);
  await page.evaluate(() => { const c = window.__pool.controller; c.newGame('nine', undefined, { race: 7 }); });
  await shoot(page); await settled(page);
  await page.evaluate(() => { const c = window.__pool.controller, s = c.snapshot(); c.restore({ ...s, match: { ...s.match, winner: 0 } }); });
  await frame(page);
  await page.evaluate(() => { const p = document.querySelector('#p2'); p.value = 'pro'; p.dispatchEvent(new Event('change', { bubbles: true })); });
  await page.click('#pagedaybtn'); await frame(page);
  assert.equal(await shelf(page), 'drill:daily'); assert.equal((await match(page)).game, 'nine');
  await page.keyboard.press('Escape'); await frame(page);
  await page.click('#writeup [data-pick=eight]'); await frame(page);
  assert.deepEqual(await page.evaluate(() => window.__pool.onboarding.view.pick()), { game: 'eight', opponent: 'pro', length: 7, size: '9ft' });
}));

test('page below the game: a pick keeps the computer opponent after a reload, before Settings has been opened', () => run(async (page, url) => {
  await openTable(page, url);
  await frame(page);   // the save compares frames: with none drawn between, strong to person to strong reads as no change
  await page.evaluate(() => { const p = document.querySelector('#p2'); p.value = 'strong'; p.dispatchEvent(new Event('change', { bubbles: true })); });
  // choosing the opponent saves the game; no shot, or the computer would take its turn while the page is read
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('poolhall.game') ?? 'null')?.level === 'strong');
  await page.reload(); await page.waitForFunction(() => window.__pool?.ai.level() === 'strong');
  await page.click('#writeup [data-pick=eight]'); await frame(page);
  assert.equal(await page.evaluate(() => window.__pool.onboarding.view.pick().opponent), 'strong');
}));

test('page below the game: under the welcome card, a pick or the table of the day is the visitor\'s choice', () => run(async (page, url) => {
  await page.addInitScript(() => Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false }));
  const screen = () => page.evaluate(() => window.__pool.onboarding.view.screen());
  for (const button of ['[data-pick=ten]', '#pagedaybtn']) {
    await page.goto(url); await page.evaluate(() => localStorage.clear()); await page.reload(); await page.waitForSelector('#obwelcome:visible');
    assert.equal(await screen(), 'welcome');
    assert.deepEqual(await page.locator('.shoot kbd:visible').allInnerTexts(), ['Ctrl', 'Ctrl', 'Shift', 'V']);
    await page.click('#writeup ' + button);
    if (button === '#pagedaybtn') { await page.waitForFunction(() => document.activeElement?.id === 'table'); assert.equal(await screen(), null); assert.equal((await match(page)).drill, 'daily'); }
    else { await frame(page); assert.equal(await shelf(page), 'ten'); assert.equal(await page.evaluate(() => window.__pool.onboarding.view.pick().opponent), 'club', 'a first visit gets the easier start'); }
  }
}));

test("page below the game: today's table starts at once when no match is under way, then goes on", () => run(async (page, url) => {
  await openTable(page, url);
  await page.click('#pagedaybtn'); await page.waitForFunction(() => document.activeElement?.id === 'table');
  assert.equal((await match(page)).drill, 'daily');
  assert.equal(await page.evaluate(() => scrollY), 0);
  await shoot(page); await settled(page); await frame(page);
  assert.equal(await page.locator('#pagedaybtn').innerText(), 'Continue');
  assert.equal(await page.locator('#pagedayhint').textContent(), await page.locator('#dailyhint').textContent(), 'the words Settings has');
  const before = await match(page);
  await page.click('#pagedaybtn'); await frame(page);
  assert.deepEqual(await match(page), before, 'Continue keeps the try');
}));

test('page below the game on a phone: touch wording, and nothing wider than the screen', () => run(async (page, url) => {
  await openTable(page, url); await frame(page);
  await page.locator('#page-shoot').scrollIntoViewIfNeeded();
  const tips = await page.locator('.shoot p:visible').allInnerTexts();
  assert.ok(tips.some(t => /^Tap a ball/.test(t)) && !tips.some(t => /Click|Hold/.test(t)), tips.join(' '));
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
  await page.tap('#writeup [data-pick=bank]'); await frame(page);
  assert.equal(await shelf(page), 'bank');
}, { viewport: { width: 320, height: 640 }, hasTouch: true, isMobile: true }));

test('the write-up is a page of its own: old links reach it, its tabs follow the reader, and it leads back', () => run(async (page, url) => {
  for (const id of ['railgrip', 'sound']) {
    await page.goto('about:blank'); await page.goto(url + '#' + id); await page.waitForURL('**/doc.html#' + id);
    await page.waitForFunction(i => { const r = document.getElementById(i)?.getBoundingClientRect(); return r && r.top >= 0 && r.top < innerHeight; }, id);
  }
  await page.click('.toc a[href="#phys"]');
  await page.waitForFunction(() => document.querySelector('.toc a[aria-current]')?.getAttribute('href') === '#phys');
  assert.match(await page.locator('[data-ray="rev-45"] text').textContent(), /reverse, \d+\.\d°/);
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await page.click('.toc a[href="./"]'); await page.waitForSelector('.ball[data-id="0"]');
  assert.equal(new URL(page.url()).pathname, '/');
  await page.click('#fullwriteup'); await page.waitForURL('**/doc.html');
}));
