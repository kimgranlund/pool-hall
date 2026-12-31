// The chat under the plays: with a stand-in for Claude it explains the best play, has another play simulated and shown,
// and keeps a made-up number off the page. Without Claude there is no chat and the plays work as before.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { count } from '../../src/app/ai/rates.js';
import { whatIfFaults } from '../../src/app/ai/trace.js';
import { LAYOUTS, asked } from '../compare-layouts.js';
import { serve } from './serve.js';

const { layout } = asked(LAYOUTS.find(l => l.name === 'last ball'));
/** Open the plays for this layout and compare them. claude: replies to give in turn, or null for a page that cannot ask. */
async function answered(browser, url, size, claude) {
  const page = await (await browser.newContext(size)).newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  if (claude) await page.addInitScript(replies => {
    window.__asked = [];
    const sample = async (turns, opts) => {
      window.__asked.push({ turns, tier: opts.modelTier, cache: opts.cache });
      const next = replies.shift();
      if (next === 'wait') await new Promise((_, no) => { opts.signal.addEventListener('abort', () => no(Object.assign(new Error('stopped'), { code: 'cancelled' }))); });
      return { text: next };
    };
    sample.limits = async () => ({});
    window.claude = { use: async name => name === 'sample' ? sample : null };
  }, claude);
  await page.route('**/src/app/photolayout.js', async r => {
    const res = await r.fetch(), body = (await res.text()).replace(/export const EXAMPLE_LAYOUT = [\s\S]*?\n\] \};/, `export const EXAMPLE_LAYOUT = ${JSON.stringify({ size: '9ft', balls: layout.balls.map(b => ({ ...b, sure: 1 })) })};`);
    await r.fulfill({ response: res, body });
  });
  await page.goto(url + '#photo'); await page.waitForSelector('#layoutcheck[open] .ball'); await page.click('#layoutconfirm'); await page.waitForSelector('#plays[open] .ball');
  await page.click('#playsskill label:has([value=strong])'); await page.click('#playsgo'); await page.waitForSelector('#plays[data-phase=ready]', { timeout: 90000 });
  return { page, errors };
}
const say = s => JSON.stringify({ say: s });
const idle = (page, n) => page.waitForFunction(k => document.querySelectorAll('#playschatlog .playsaid:not([data-who=wait])').length === k && document.querySelector('#playschatgo').textContent === 'Ask', n, { timeout: 60000 });

test('play chat: explains, simulates a what-if and shows it; every number is counted from its play-outs and a made-up one never appears', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const { page, errors } = await answered(browser, srv.url, { viewport: { width: 1300, height: 850 } }, [
      say('Pot the {ball-9}: it finishes the rack {run-out.out} of the time.'),
      JSON.stringify({ try: [{ ball: 9, kind: 'safety' }] }), say('It is worse. A safety leaves no shot {what-if-1.closed} of the time.'),
      say('You make it 97% of the time.'), say('You make it 98% of the time.'), 'wait']);
    await page.click('#playschatstart button >> nth=0'); await idle(page, 2);
    assert.equal(await page.evaluate(() => window.__asked[0].tier), 'complex');
    assert.match(await page.evaluate(() => window.__asked[0].turns[0].content), /RECOMMENDED: run-out/);
    await page.fill('#playschatbox', 'What if I play safe on the 9?'); await page.keyboard.press('Enter');
    await page.waitForSelector('[data-who=wait]:has-text("Playing that shot out")'); await idle(page, 4);
    const { ready } = await page.evaluate(() => window.__pool.plays()), w = ready.tried[0].result;
    assert.deepEqual(whatIfFaults(layout, ready.comparison, w, 2), []);
    /** Every value Claude's replies show, counted again. */
    const values = await page.$$eval('#playschatlog [data-who=claude] [data-from=rate]', es => es.map(e => ({ ...e.dataset, text: e.textContent })));
    assert.equal(values.length, 4, 'one in each sentence and one in each list under it');
    for (const v of values) { const n = count({ ...ready.comparison.batches, ...w.batches }[v.batch].trials, v.event); assert.equal(v.text, `${Math.round(100*n.hits/n.of)}%`); }
    assert.match(await page.innerText('#playschatlog [data-who=claude] >> nth=1'), /what-if on the 9, safety: the opponent is left no shot/);
    await page.click('[data-show=what-if-1]');
    assert.match(await page.innerText('#playsplan'), /^Play safe off the 9\.\s+Worse than the best play/); assert.ok(await page.locator('#playstable .proring.end:visible').count() > 0);
    assert.equal(await page.locator('.playstile[aria-pressed=true]').count(), 0); assert.ok(await page.isEnabled('#playsgo'));
    // control: a made-up number, twice
    await page.fill('#playschatbox', 'How sure is it?'); await page.keyboard.press('Enter'); await idle(page, 6);
    const all = await page.innerText('#playschatlog'); assert.match(all, /did not match the simulations/); assert.doesNotMatch(all.split('How sure')[1], /\d/);
    await page.fill('#playschatbox', 'And?'); await page.keyboard.press('Enter'); await page.waitForSelector('[data-who=wait]'); await page.click('#playschatgo'); await idle(page, 8); assert.match(await page.innerText('#playschatlog'), /Stopped\./);
    // the what-if is playable, and the talk is still there on the way back
    await page.click('#playsgo'); await page.waitForSelector('#photobar:not([hidden])'); assert.equal(await page.innerText('#photoname'), 'Safety');
    await page.click('#photoplays'); await page.waitForSelector('#plays[data-phase=ready]'); assert.equal(await page.locator('.playsaid').count(), 8);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); await srv.close(); }
});

test('play chat: fits a phone turned while it is open, and is not there when the page cannot ask Claude', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const phone = { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true };
    const { page } = await answered(browser, srv.url, phone, [say('Pot the {ball-9} in the {pocket-5}. It finishes the rack {run-out.out} of the time, and you lose {run-out.loss} of racks by your next visit.')]);
    await page.click('#playschatstart button >> nth=0'); await idle(page, 2);
    for (const width of [428, 320]) {
      await page.setViewportSize({ width, height: 746 });
      assert.ok(await page.evaluate(() => { const e = document.querySelector('.playsbody'); return e.scrollWidth <= e.clientWidth; }), `nothing runs off the side at ${width}`);
      await page.locator('#playschatnote').scrollIntoViewIfNeeded(); assert.ok(await page.isVisible('#playschatform'));
    }
    const { page: without } = await answered(browser, srv.url, phone, null);
    assert.ok(!await without.isVisible('#playschat')); assert.ok(await without.isVisible('#playsplan .lead'));
  } finally { await browser.close(); await srv.close(); }
});
