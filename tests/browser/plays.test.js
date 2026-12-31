// The plays screen: from a confirmed layout through the questions, the wait and stopping it, to the four strategies,
// with every number on the page counted again from the play-outs behind it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { count } from '../../src/app/ai/rates.js';
import { traceFaults } from '../../src/app/ai/trace.js';
import { LAYOUTS, asked } from '../compare-layouts.js';
import { serve } from './serve.js';

const named = name => asked(LAYOUTS.find(l => l.name === name));
/** Open #photo with this layout in place of the example, and confirm it. */
async function confirm(page, url, layout) {
  await page.route('**/src/app/photolayout.js', async r => {
    const res = await r.fetch(), body = (await res.text()).replace(/export const EXAMPLE_LAYOUT = [\s\S]*?\n\] \};/, `export const EXAMPLE_LAYOUT = ${JSON.stringify({ size: '9ft', balls: layout.balls.map(b => ({ ...b, sure: 1 })) })};`);
    await r.fulfill({ response: res, body });
  });
  await page.goto(url + '#photo'); await page.waitForSelector('#layoutcheck[open] .ball');
  assert.equal(await page.evaluate(() => window.__pool.photo().balls.length), layout.balls.length, 'the test layout is in');
  await page.click('#layoutconfirm'); await page.waitForSelector('#plays[open] .ball');
}
const pick = (page, id, value) => page.click(`#${id} label:has([value=${value}])`);
const phase = (page, p) => page.waitForSelector(`#plays[data-phase=${p}]`, { timeout: 90000 });
/** What the answer on the page says: its text with every sourced value taken out, and those values. */
const said = page => page.evaluate(() => {
  const at = document.querySelector('#playsanswer').cloneNode(true), values = [...at.querySelectorAll('[data-from]')].map(e => ({ ...e.dataset, text: e.textContent }));
  for (const e of at.querySelectorAll('[data-from]')) e.remove();
  return { words: at.textContent, values };
});
/** Numbers on the page that the answer does not bear out. */
function unsourced({ words, values }, layout, { comparison: c, shots }) {
  const out = (words.match(/\d+/g) ?? []).map(n => `${n} in the words`);
  for (const v of values) {
    if (v.from === 'rate') { const n = count(c.batches[v.batch]?.trials ?? [], v.event); if (!n.of || v.text !== `${Math.round(100*n.hits/n.of)}%`) out.push(`${v.text} for ${v.batch} ${v.event}`); }
    else if (v.from === 'ball') { if (!layout.balls.some(b => String(b.id) === v.text)) out.push(`ball ${v.text}`); }
    else if (v.from === 'launch') { if (!Object.values(shots).some(s => Math.abs(s.launch*2.237 - parseFloat(v.text)) <= 0.51)) out.push(`speed ${v.text}`); }
    else if (v.from === 'tries') { const of = Object.values(c.batches).map(b => b.trials.length); for (const n of v.text.match(/\d+/g)) if (Number(n) > Math.max(...of) || Number(n) < 1) out.push(`tries ${n}`); }
    else if (v.from !== 'pocket' || /\d/.test(v.text)) out.push(`${v.from}: ${v.text}`);
  }
  return out;
}

test('plays: questions, stop, answer; every number on the page is counted from its play-outs, and the match behind is untouched', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const page = await (await browser.newContext({ viewport: { width: 1300, height: 850 } })).newPage(), errors = [];
    page.on('pageerror', e => errors.push(e.message));
    const { layout } = named('last ball');
    await confirm(page, srv.url, layout);
    const match = () => page.evaluate(() => JSON.stringify([window.__pool.controller.snapshot(), localStorage.getItem('poolhall.game')])), before = await match();
    assert.ok(!await page.isVisible('#playsgame') && !await page.isVisible('#playsgroup'), 'no 8 on the table, so it is 9-ball and has no groups');
    assert.ok(await page.isDisabled('#playsgo')); assert.match(await page.innerText('#playssay'), /Choose your level/);
    await pick(page, 'playsskill', 'strong');
    await page.click('#playsgo'); await phase(page, 'working'); await page.waitForFunction(() => window.__pool.plays().played > 0);
    await page.click('#playsgo'); await phase(page, 'asking');
    assert.equal(await page.evaluate(() => window.__pool.plays().answers.skill), 'strong', 'the answers stay');
    await page.click('#playsgo'); await phase(page, 'ready');
    assert.match(await page.innerText('#playstitle'), /Best play: run-out/);
    const { ready } = await page.evaluate(() => window.__pool.plays());
    assert.deepEqual(traceFaults(layout, ready.comparison, 1), []);
    for (const s of ready.comparison.strategies) {
      await page.click(`[data-strategy=${s.strategy}]`);
      const at = await said(page); assert.deepEqual(unsourced(at, layout, ready), [], s.strategy);
      assert.equal(await page.locator('#playstable .proline:visible').count() > 0, s.on, `${s.strategy}: drawn only when it is on`);
      if (s.on) assert.ok(at.values.some(v => v.from === 'launch') && at.values.filter(v => v.from === 'rate').length > 4);
    }
    // the plan played on this table: the 9 rolls in, and going back draws the plan again
    await page.click('[data-strategy=run-out]'); const lies = () => page.locator('#playstable .ball').evaluateAll(l => l.map(e => e.style.transform)), still = await lies();
    await page.click('#watchstart'); assert.match(await page.innerText('#watchsay'), /^Shot 1 of 1\s+Pot the 9 in the .* pocket\.$/); assert.ok(!await page.isVisible('#playsgo'));
    await page.waitForFunction(() => window.__pool.plays().watch.phase === 'run'); await page.waitForFunction(() => window.__pool.plays().watch.phase === 'done');
    assert.equal(await page.locator('#playstable .ball.sink').count(), 1); assert.notDeepEqual(await lies(), still); assert.ok(await page.isDisabled('#watchnext') && await page.isDisabled('#watchback'));
    await page.click('#watchagain'); assert.equal(await page.evaluate(() => window.__pool.plays().watch.phase), 'aim'); assert.equal(await page.locator('#playstable .ball.sink').count(), 0);
    await page.click('#playsback'); assert.equal(await page.evaluate(() => window.__pool.plays().watch), null); assert.deepEqual(await lies(), still); assert.equal(await page.evaluate(() => window.__pool.plays().phase), 'ready');
    // control: a number written into the page, a changed one and one with a made-up source are each caught
    const at = await said(page), rate = at.values.findIndex(v => v.from === 'rate');
    assert.equal(unsourced({ ...at, words: at.words + ' about 62%' }, layout, ready).length, 1);
    for (const lie of [{ text: '61.5%' }, { batch: 'made up' }]) assert.equal(unsourced({ ...at, values: at.values.map((v, i) => i === rate ? { ...v, ...lie } : v) }, layout, ready).length, 1);
    // back to the balls: a change there is a new question
    await page.click('#playsback'); assert.equal(await page.evaluate(() => window.__pool.plays().phase), 'asking');   // first to the answers
    await page.click('#playsback'); assert.ok(await page.isVisible('#layoutcheck')); assert.equal(await page.innerText('#layoutconfirm'), 'See the plays');
    await page.click('#layoutconfirm'); assert.equal(await page.evaluate(() => window.__pool.plays().phase), 'asking');
    await page.click('#playsgo'); await phase(page, 'ready'); assert.equal(await page.evaluate(() => window.__pool.plays().ready.comparison.recommended), 'run-out');
    await page.keyboard.press('Escape'); await page.keyboard.press('Escape');
    assert.ok(!await page.isVisible('#layoutcheck')); assert.equal(await match(), before); assert.deepEqual(errors, []);
  } finally { await browser.close(); await srv.close(); }
});

test('plays: on phones the title, the table and the buttons stay on screen, and the panel scrolls to its end', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    for (const [width, height] of [[320, 568], [428, 746], [844, 390]]) {
      const page = await (await browser.newContext({ viewport: { width, height }, hasTouch: true, isMobile: true })).newPage();
      const { layout } = named('last solid on the long rail');
      await confirm(page, srv.url, layout);
      const fits = sel => page.evaluate(s => [...document.querySelectorAll(s)].filter(e => e.offsetParent).every(e => { const r = e.getBoundingClientRect(); return r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight; }), sel);
      const sound = async () => { assert.ok(await fits('#playstable, #playstitle, #playsback, #playsgo'), `${width} x ${height}`); assert.ok(await page.evaluate(() => { const e = document.querySelector('.playsbody'); return e.scrollWidth <= e.clientWidth; }), `nothing runs off the side at ${width} x ${height}`); };
      await sound();
      await pick(page, 'playsgroup', 'solids'); await pick(page, 'playsskill', 'strong');
      if (width !== 428) { await page.close(); continue; }   // one answer is enough: the comparison is the slow part
      await page.click('#playsgo'); await phase(page, 'working'); await sound(); await phase(page, 'ready'); await sound();
      for (const [w, h] of [[320, 568], [844, 390], [428, 746]]) { await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(100); assert.ok(await fits('#playstable, #playstitle, #playsback, #playsgo'), `the answer at ${w} x ${h}`); }
      await page.locator('#playsplan > :last-child').scrollIntoViewIfNeeded(); assert.ok(await fits('#playsplan > :last-child'));
      assert.ok(await page.locator('#playstable .proring.end:visible').count() > 0, 'a safety shows where the balls stop');
      await page.click('#watchstart'); await page.click('#watchnext'); assert.match(await page.innerText('#watchsay'), /^Shot 2 of \d+\s+Their reply: /);
      for (const [w, h] of [[320, 568], [844, 390], [428, 746]]) { await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(100); assert.ok(await fits('#playstable, #playstitle, #watchsay, #playswatch button, #playsback') && await page.evaluate(() => document.querySelector('.playsbody').clientHeight > 40), `watching at ${w} x ${h}`); }
    }
  } finally { await browser.close(); await srv.close(); }
});
