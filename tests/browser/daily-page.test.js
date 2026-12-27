// The table of the day on the page: the ways in, what is held while it is on, the end card, sharing, and links that do not open.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve } from './serve.js';
import { openTable, pickGame, settingTab } from './ui.js';

const TODAY = new Date(2026, 11, 27, 12);
const text = (page, sel) => page.locator(sel).textContent();
/** One ball by the corner pocket, `visits` visits behind it, and the stroke that pots it. */
async function clear(page, visits) {
  await page.evaluate(n => {
    const c = window.__pool.controller, s = c.snapshot(), { L, W } = c.model().params; s.match.drill.tries = n;
    c.restore({ ...s, balls: s.balls.map(b => b.id === 0 ? { ...b, x: L - 0.5, y: W - 0.5 } : b.id === 9 ? { ...b, x: L - 0.15, y: W - 0.15 } : { ...b, on: false, pocket: 0 }) });
    c.setAim(Math.PI/4); c.setTip(0, -0.3); c.setPower(0.5); if (!c.fire()) throw new Error('refused');
  }, visits);
  await page.locator('#endcard').waitFor();
}
/** What the page's clipboard and share sheet do: 'ok' keeps the text in window.sent, anything else throws an error of that name. */
const ports = (page, clipboard, sheet) => page.evaluate(([clipboard, sheet]) => {
  window.sent = [];
  const port = (how, name) => async v => { if (how !== 'ok') throw new DOMException('no', how); window.sent.push([name, v.text ?? v]); };
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: port(clipboard, 'clipboard') } });
  Object.defineProperty(navigator, 'share', { configurable: true, value: sheet && port(sheet, 'sheet') });
}, [clipboard, sheet]);
const sent = page => page.evaluate(() => window.sent);

test('table of the day on the page: play from Settings, clear, share, practise', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const page = await (await browser.newContext({ viewport: { width: 1300, height: 900 } })).newPage();
    await page.clock.setSystemTime(TODAY);
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    await openTable(page, srv.url);
    await page.click('#settingsbtn');
    assert.equal(await text(page, '#dailybtn'), 'Play'); assert.equal(await page.isVisible('#dailyshare'), false);
    await page.click('#dailybtn'); await page.locator('#settings').waitFor({ state: 'hidden' });
    await page.waitForFunction(() => document.querySelector('#gamerace').textContent === 'December 27');
    assert.equal(await text(page, '#p0 .det'), 'visit 1 · 9 balls left');
    assert.equal(await page.isVisible('#pts0'), false, 'no points number: the score is the visits');

    await page.click('#settingsbtn');
    assert.equal(await text(page, '#dailybtn'), 'Continue');
    await settingTab(page, '#pockets');
    for (const sel of ['#pockets', '#cloth']) assert.equal(await page.isDisabled(sel), true, `${sel} is held`);
    assert.equal(await page.isVisible('#pocketday'), true);
    await page.click('#tab-play'); await page.click('#dailybtn');

    await clear(page, 1);
    assert.equal(await text(page, '#endscore'), '2visits');
    assert.match(await text(page, '#endhow'), /your result for the day/);
    assert.equal(await page.evaluate(() => document.activeElement.id), 'endshare');
    await ports(page, 'ok');
    await page.click('#endshare'); await page.locator('#endsharenote').waitFor();
    const [[port, words]] = await sent(page);
    assert.equal(port, 'clipboard'); assert.match(words, /December 27, 2026\nCleared in 2 visits: .*\n.*#day-2026-12-27$/);

    await page.click('#endnext'); await page.waitForFunction(() => document.querySelector('#gamerace').textContent.endsWith('practice'));
    await clear(page, 0);
    assert.equal(await page.isVisible('#endsharenote'), false, 'the last result\'s message is gone');
    assert.equal(await text(page, '#endscore'), '1visit');
    assert.match(await text(page, '#endhow'), /^Practice\. .*still 2 visits/);
    await ports(page, 'NotAllowedError');
    await page.click('#endshare'); await page.locator('#endsharetext').waitFor();
    assert.equal(await page.inputValue('#endsharetext'), words, 'a refused copy leaves the first result to copy by hand');

    await page.click('#settingsbtn');
    assert.match(await text(page, '#dailyhint'), /in 2 visits\. Playing it again is practice/);
    await ports(page, 'ok'); await page.click('#dailyshare'); await page.locator('#dailynote').waitFor();
    assert.deepEqual(await sent(page), [['clipboard', words]]);
    await page.click('#closesettings');
    await pickGame(page, 'nine'); await page.click('#settingsbtn'); await settingTab(page, '#cloth');
    assert.equal(await page.isDisabled('#cloth'), false); await page.click('#closesettings');
    assert.equal(await page.isVisible('#pts0'), true);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); await srv.close(); }
});

test('table of the day: picked in Choose a game on a phone, shared through its share sheet', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })).newPage();
    await page.clock.setSystemTime(TODAY); await openTable(page, srv.url);
    await page.evaluate(() => window.__pool.onboarding.view.show('setup'));
    await page.tap('[data-game="drill:daily"]'); await page.tap('[data-ob=start]');
    await page.waitForFunction(() => window.__pool.model().match.drill?.day === '2026-12-27');
    await clear(page, 3);
    for (const sel of ['#endshare', '#endnext', '#endundo', '#endchange']) await page.locator(sel).tap({ trial: true });
    await ports(page, 'ok', 'AbortError'); await page.tap('#endshare'); await page.waitForTimeout(100);
    assert.deepEqual([await sent(page), await page.isVisible('#endsharenote')], [[], false], 'closing the sheet says and copies nothing');
    await ports(page, 'ok', 'NotAllowedError'); await page.tap('#endshare'); await page.locator('#endsharenote').waitFor();
    assert.equal((await sent(page))[0][0], 'clipboard', 'a refused sheet falls back to the clipboard');
    await ports(page, 'ok', 'ok'); await page.tap('#endshare'); await page.waitForFunction(() => window.sent.length);
    assert.equal((await sent(page))[0][0], 'sheet');
  } finally { await browser.close(); await srv.close(); }
});

test('table of the day: a link that does not open says why', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const page = await (await browser.newContext()).newPage(); await page.clock.setSystemTime(TODAY);
    const says = words => page.waitForFunction(w => document.querySelector('#status').textContent === w, words);
    await page.goto(srv.url + '#day-2027-01-05'); await says('The table for January 5 is not open yet.');
    await page.evaluate(() => { location.hash = '#day-tomorrow'; }); await says('This link to a table of the day cannot be read. Ask for a fresh link.');
    assert.equal(await page.evaluate(() => window.__pool.model().match.game), 'nine');
  } finally { await browser.close(); await srv.close(); }
});
