// The phone's photo page: a photo read on the table itself, the ball in doubt named by its picture, an action asked for
// early, the plans, the talk about them, a try on the table and back; nothing runs off a phone or covers what is asked about.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { count } from '../../src/app/ai/rates.js';
import { DEFAULT_PARAMS, TABLE_SIZES } from '../../src/physics/index.js';
import { B } from '../../src/view/scene.js';
import { fileOf, marksOf, withClaude } from './claude.js';
import { serve } from './serve.js';

const phone = (width, height) => ({ viewport: { width, height }, hasTouch: true, isMobile: true });
const scene = (page, s) => page.waitForSelector(`#photopage[data-scene=${s}]`, { timeout: 90000 });
const does = act => `:is(#pagefoot, #pagepop) [data-do="${act}"]:visible`;
const marks = page => page.evaluate(() => [...document.querySelectorAll('#pagetable .layoutmark')].map(e => { const r = e.getBoundingClientRect(); return [Math.round(r.x), Math.round(r.y)]; }));
/** One 9 left near a pocket: the quickest comparison, with a run-out and a safety to try. */
const LAST = { size: '9ft', balls: [{ id: 0, x: 1.5, y: 0.75, sure: 1 }, { id: 9, x: 2.1, y: 0.95, sure: 1 }] };
async function open(browser, url, size, layout) {
  const page = await (await browser.newContext(phone(...size))).newPage(), errors = []; page.on('pageerror', e => errors.push(e.message));
  if (layout) await page.route('**/src/app/photolayout.js', async r => {
    const res = await r.fetch(); await r.fulfill({ response: res, body: (await res.text()).replace(/export const EXAMPLE_LAYOUT = [\s\S]*?\n\] \};/, `export const EXAMPLE_LAYOUT = ${JSON.stringify(layout)};`) });
  });
  return { page, errors };
}
/** What is wrong with the page as it stands: a control off the screen, cut short or under another one, or the ball asked about under the choices. */
const faults = page => page.evaluate(() => {
  const seen = e => e.checkVisibility({ visibilityProperty: true }) && !e.closest('#pagetable, .pageglass'), box = e => e.getBoundingClientRect(), out = [];
  const bs = [...document.querySelectorAll('#photopage button, #photopage input')].filter(seen), hit = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
  const parts = [...document.querySelectorAll('#pageback, #pageline, #pagechat, #pagepop, #pagefoot')].filter(seen);
  for (const e of [...parts, ...bs.filter(b => !b.closest('#pagelog'))]) { const r = box(e); if (r.left < 0 || r.right > innerWidth || r.top < 0 || r.bottom > innerHeight && !e.closest('#pagefoot')) out.push(`${e.id || e.textContent} off screen`); }
  for (const b of bs) { if (!b.closest('.pageplan') && b.scrollWidth > b.clientWidth + 1) out.push(`${b.textContent} cut short`); if (box(b).height < 43.5 || box(b).width < 43.5) out.push(`${b.id || b.textContent} small`); }
  bs.forEach((a, i) => { for (const b of bs.slice(i + 1)) if (a.closest('#pagelog') === b.closest('#pagelog') && hit(box(a), box(b))) out.push(`${a.id || a.textContent} on ${b.id || b.textContent}`); });
  parts.forEach((a, i) => { for (const b of parts.slice(i + 1)) if (hit(box(a), box(b))) out.push(`${a.id} on ${b.id}`); });
  const ball = document.querySelector('#pagetable .layoutmark[aria-pressed=true]'), pop = document.querySelector('#pagepop'); if (ball && seen(pop) && hit(box(ball), box(pop))) out.push('the choices cover their ball');
  const foot = document.querySelector('#pagefoot'); if (foot.scrollWidth > foot.clientWidth) out.push('the panel runs off the side');
  return out;
});

test('photo page: the table fills itself in, the ball in doubt is named by its picture and none of them moves', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const { page, errors } = await open(browser, srv.url, [428, 746]); await withClaude(page, marksOf(), { slow: 3000 });
    await page.goto(srv.url); await page.waitForFunction(() => window.__pool); const file = await fileOf(page, marksOf());
    const match = () => page.evaluate(() => JSON.stringify([window.__pool.match(), localStorage.getItem('poolhall.game')])), before = await match();
    await page.tap('#morebtn'); await page.tap('#photobtn'); await scene(page, 'pick'); assert.ok(!await page.isVisible('#photosend'));
    const send = () => page.setInputFiles('#pagechoose', file);
    await send(); await scene(page, 'read'); await page.tap(does('cancel')); await scene(page, 'pick');
    await send(); await page.waitForSelector('#photopage[data-scene=read] #pagetable .ball', { timeout: 20000 });   // before the numbers are known
    assert.match(await page.innerText('#pagenow'), /numbers/i);
    await scene(page, 'check'); assert.match(await page.innerText('#pagenow'), /Which ball is this\?\s+1 of 5/);
    const names = await page.$$eval('#pagepop button', b => b.map(e => e.getAttribute('aria-label'))); assert.deepEqual(names.slice(0, 1), ['The 15']); assert.equal(names.at(-1), 'More about this ball');
    const at = await marks(page); await page.tap(does('open:balls')); assert.equal(await page.locator('.pageballs button').count(), 16); await page.tap(does('name:13'));
    await scene(page, 'game'); assert.deepEqual(await marks(page), at, 'no ball moved'); assert.deepEqual(await page.evaluate(() => window.__pool.photo().balls.map(b => b.id)), [0, 1, 8, 9, 13]);
    await page.tap(does('open:photo')); assert.equal(await page.locator('#pagephoto .shotring').count(), 5); await page.tap(does('open:photo'));
    // the same steps stand in the chat, the answer as a picture with a name
    await page.tap('#pageline'); assert.equal(await page.getAttribute('.pagemine', 'aria-label'), 'You said: The 13'); assert.equal(await page.locator('#pagesaid .pagethree button').count(), 3); assert.equal(await page.locator('#pagehow li').count(), 12);
    await page.keyboard.press('Escape'); assert.ok(!await page.isVisible('#pagechat') && await page.isVisible('#photopage'), 'Escape closes the chat first');
    await page.tap('#pageback'); assert.ok(!await page.isVisible('#photopage')); assert.equal(await match(), before); assert.deepEqual(errors, []);
  } finally { await browser.close(); await srv.close(); }
});

test('photo page: nothing runs off a phone, and nothing covers a control or the ball asked about', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    await Promise.all([[320, 568], [375, 667], [428, 746], [428, 926]].map(async size => {
      const { page, errors } = await open(browser, srv.url, size), sound = async what => assert.deepEqual(await faults(page), [], `${what} at ${size.join(' x ')}`); await withClaude(page, marksOf());
      await page.goto(srv.url + '#photo'); await scene(page, 'check'); await page.waitForTimeout(100);
      for (let i = 0; i < 9 && await page.isVisible('#pagepop'); i++) { await sound(`doubt ${i}`); if (!i) { await page.tap(does('open:balls')); await sound('all the balls'); await page.tap(does('open:balls')); } await page.locator('#pagepop button').first().tap(); }
      await scene(page, 'game'); await sound('the game'); await page.tap('#pageline'); await sound('the chat'); await page.tap('#pagechat header button');
      assert.deepEqual(errors, []);
    }));
  } finally { await browser.close(); await srv.close(); }
});

test('photo page: Plans pressed early opens by itself, every figure is counted, and a try comes back to the plans', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const { page, errors } = await open(browser, srv.url, [320, 568], LAST), sound = async what => assert.deepEqual(await faults(page), [], what);
    await page.addInitScript(() => { const sample = async () => ({ text: JSON.stringify({ say: 'It finishes the rack {run-out.out} of the time.' }) }); sample.limits = async () => ({}); window.claude = { use: async n => n === 'sample' ? sample : null }; });
    await page.goto(srv.url + '#photo'); await scene(page, 'game'); await page.tap(does('change:skill')); assert.equal(await page.innerText(does('change:skill')), 'Strong player');
    await page.tap(does('act:plans')); await scene(page, 'work'); await sound('working'); await scene(page, 'plan'); assert.equal(await page.getAttribute('#photopage', 'data-sheet'), 'plans'); await sound('the plans');
    const { comparison: c } = await page.evaluate(() => window.__pool.plays().ready);
    const figures = () => page.$$eval('#photopage [data-from=rate]', l => l.map(e => [e.dataset.batch, e.dataset.event, e.textContent]));
    const plain = async () => { const f = await figures(); assert.ok(f.length); for (const [batch, event, text] of f) { const n = count(c.batches[batch].trials, event); assert.equal(text, `${Math.round(100*n.hits/n.of)}%`, `${batch} ${event}`); } };
    await plain(); const plans = page.locator('.pageplan'); assert.ok(await plans.count() > 1); assert.match(await plans.first().innerText(), /Best/); await plans.nth(1).tap(); assert.ok(!await page.isVisible('.pageplan')); await sound('a plan');
    const other = await page.evaluate(() => window.__pool.plays().ready.shown); assert.notEqual(other, c.recommended);
    await page.tap('#pageline'); await sound('the talk'); await page.fill('#pagebox', 'Why?'); await page.tap('#pagego'); await page.waitForSelector('#pagetalk .playsaid:has([data-from=rate])'); await plain(); await page.tap('#pagechat header button');
    await page.tap(does('act:watch')); await scene(page, 'watch'); await sound('watching');
    const film = () => page.evaluate(() => { const w = window.__pool.plays().watch; return { ...w.film, cuts: w.film.cuts.length, step: w.step, bar: Number(document.querySelector('#pagefilm').value) }; }), plan = () => page.evaluate(() => window.__pool.plays().ready.shown);
    await page.waitForFunction(() => window.__pool.plays().watch.phase === 'run'); assert.ok(await film().then(f => Math.abs(f.bar - f.t) < 0.2), 'the bar follows the film');
    // a finger drags the bar: the film stands still under it and goes on once let go
    const bar = await page.locator('#pagefilm').boundingBox(), cdp = await page.context().newCDPSession(page), touch = (type, f) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: f == null ? [] : [{ x: bar.x + 10 + f*(bar.width - 20), y: bar.y + bar.height/2 }] });
    await touch('touchStart', 0.1); await touch('touchMove', 0.4); await touch('touchMove', 0.6); const held = await film(); assert.ok(held.paused && Math.abs(held.t/held.long - 0.6) < 0.05, `${held.t} of ${held.long}`);
    await page.waitForTimeout(200); assert.equal((await film()).t, held.t); await touch('touchEnd'); await page.waitForFunction(t => window.__pool.plays().watch.film.t > t, held.t);
    await page.waitForFunction(() => window.__pool.plays().watch.film.paused); const end = await film(); assert.ok(Math.abs(end.t - end.long) < 1e-6, 'it stops on the last frame'); assert.equal(await page.innerText(does('film:hold')), 'Play');
    await page.tap(does('film:slow')); assert.equal((await film()).half, true); await sound('the end');
    // the other plan starts from its first shot, and back
    const switchTo = async k => { await page.tap(does(`show:${k}`)); const f = await film(); assert.ok(f.t < 0.8 && f.step === 0 && !f.paused); assert.equal(await plan(), k); }; await switchTo(c.recommended); await switchTo(other); await plain();
    const [table, foot, line] = await page.evaluate(() => ['#pagetable', '#pagefoot', '#pageline'].map(s => document.querySelector(s).getBoundingClientRect().toJSON())); assert.ok(table.top >= line.bottom && table.bottom <= foot.top, 'the whole table is in sight while a shot is played'); await page.tap(does('film:end')); await scene(page, 'plan');
    await page.tap(does('act:try')); assert.ok(!await page.isVisible('#photopage') && await page.isVisible('#practice'));
    await page.tap('#practicefoot [data-to=plans]'); await scene(page, 'plan'); assert.equal(await page.evaluate(() => window.__pool.plays().ready.shown), other, 'the same plan, not worked out again'); assert.equal(await page.getAttribute('#photopage', 'data-sheet'), 'plans');
    await page.tap(does('act:try')); await page.tap('#practiceback'); assert.equal(await page.evaluate(() => window.__pool.plays().ready), null, 'let go with the photo'); assert.deepEqual(errors, []);
  } finally { await browser.close(); await srv.close(); }
});

/** The size of the bed a table is drawn as: its balls' radius against its length on screen. */
const drawn = (page, table) => page.evaluate(t => { const s = document.querySelector(t).style; return parseFloat(s.getPropertyValue('--r'))/parseFloat(s.width); }, table);
const share = size => DEFAULT_PARAMS.R/(TABLE_SIZES[size].L + 2*B);

test('photo page: a smaller table asks its size, is drawn at it, and its shot is tried on the same bed while the match keeps its own', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const marks = marksOf(TABLE_SIZES['8ft'].L), one = async () => {
      const { page, errors } = await open(browser, srv.url, [320, 568]); await withClaude(page, marks);
      await page.goto(srv.url); await page.waitForFunction(() => window.__pool); await page.tap('#morebtn'); await page.tap('#photobtn'); await scene(page, 'pick');
      await page.setInputFiles('#pagechoose', await fileOf(page, marks)); await scene(page, 'ask'); assert.match(await page.innerText('#pagefoot'), /Which size is this table/); assert.deepEqual(await faults(page), []);
      assert.deepEqual(await page.locator('#pagefoot [data-do^="size:"]').allInnerTexts(), ['7 ft', '8 ft', '9 ft']);
      await page.tap(does('size:8ft')); await scene(page, 'check'); assert.ok(Math.abs(await drawn(page, '#pagetable') - share('8ft')) < 1e-4, 'drawn on an 8 ft bed'); assert.equal(await page.evaluate(() => window.__asked.length), 2, 'Claude is not asked again');
      assert.deepEqual(errors, []);
    }, two = async () => {
      const { page, errors } = await open(browser, srv.url, [428, 746], { size: '7ft', balls: [{ id: 0, x: 1.1, y: 0.55, sure: 1 }, { id: 9, x: 1.6, y: 0.7, sure: 1 }] });
      await page.goto(srv.url + '#photo'); await scene(page, 'game'); assert.ok(Math.abs(await drawn(page, '#pagetable') - share('7ft')) < 1e-4);
      const size = page.locator(does('change:size')); for (const [says, next] of [['7 ft table', '9ft'], ['9 ft table', '8ft'], ['8 ft table', '7ft']]) { assert.equal(await size.innerText(), says); await size.tap(); assert.ok(Math.abs(await drawn(page, '#pagetable') - share(next)) < 1e-4, `pressed on to ${next}`); }
      await page.tap(does('act:try')); await page.waitForFunction(() => window.__pool.model().practice, null, { timeout: 90000 }); await page.waitForTimeout(100);
      assert.equal(await page.evaluate(() => window.__pool.model().params.size), '7ft'); assert.ok(Math.abs(await drawn(page, '#table') - share('7ft')) < 1e-4, 'the try is drawn on a 7 ft bed');
      await page.tap('#practiceback'); await page.waitForTimeout(100); assert.equal(await page.evaluate(() => window.__pool.model().params.size), '9ft'); assert.ok(Math.abs(await drawn(page, '#table') - share('9ft')) < 1e-4);
      assert.deepEqual(errors, []);
    };
    await Promise.all([one(), two()]);
  } finally { await browser.close(); await srv.close(); }
});
