// Guided practice of a suggested shot on a phone (src/input/practice.js, src/view/practice.js): the ring opens for each try, what is set stays set,
// a shot is judged and leads on, the plan and the talk are a tap away and come back to the same step, and the match returns as it was.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve } from './serve.js';

/** Three open balls: a first shot with english and a place for the cue ball. */
const OPEN = { size: '9ft', balls: [[0, 1.7, 0.45], [7, 2.2, 0.25], [8, 2.1, 1.0], [9, 0.5, 1.0]].map(([id, x, y]) => ({ id, x, y, sure: 1 })) };
const now = page => page.evaluate(() => { const m = window.__pool.model(); return m.practice && { ...m.practice, stroke: { ...m.stroke }, mode: m.mode, line: document.querySelector('#practiceline').innerText.replace(/\n/g, '. '), ring: !!document.querySelector('.game[data-ring][data-controls=shown]') }; });
const settled = page => page.evaluate(async () => { for (let i = 0; i < 2; i++) await new Promise(requestAnimationFrame); await Promise.all(document.getAnimations().filter(a => a.effect.getTiming().iterations === 1).map(a => a.finished.catch(() => {}))); });
/** A control off the screen, cut short, too small, or two that overlap; the ring must clear the line and the buttons. */
const faults = page => page.evaluate(() => {
  const out = [], box = e => e.getBoundingClientRect(), seen = e => e.checkVisibility({ visibilityProperty: true, opacityProperty: true });
  const parts = [...document.querySelectorAll('#practiceback, #practiceline, #practicefoot, #shotring')].filter(seen);
  for (const e of parts) { const r = box(e); if (r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight) out.push(`${e.id} off screen`); }
  parts.forEach((a, i) => { for (const b of parts.slice(i + 1)) { const p = box(a), q = box(b); if (p.left < q.right - 1 && q.left < p.right - 1 && p.top < q.bottom - 1 && q.top < p.bottom - 1) out.push(`${a.id} on ${b.id}`); } });
  for (const b of [...document.querySelectorAll('#practice button')].filter(seen)) { if (b.scrollWidth > b.clientWidth + 1 || b.scrollHeight > b.clientHeight + 1) out.push(`${b.innerText} cut short`); if (box(b).height < 43.5) out.push(`${b.innerText} small`); }
  for (const id of ['gamebar', 'scoreline', 'photobar', 'taphint', 'ctrlbtn']) if (seen(document.getElementById(id)) && id !== 'ctrlbtn') out.push(`${id} shows`);
  return out;
});

async function open(browser, url, [width, height], hash = '#photo') {
  const ctx = await browser.newContext({ viewport: { width, height }, isMobile: true, hasTouch: true }), page = await ctx.newPage(), errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.route('**/src/app/photolayout.js', async r => {
    const res = await r.fetch(); await r.fulfill({ response: res, body: (await res.text()).replace(/export const EXAMPLE_LAYOUT = [\s\S]*?\n\] \};/, `export const EXAMPLE_LAYOUT = ${JSON.stringify(OPEN)};`) });
  });
  await page.goto(url); await page.waitForFunction(() => window.__pool); await page.evaluate(() => window.__pool.ai.setLevel(null));
  const match = await page.evaluate(() => JSON.stringify(window.__pool.match())), player = await page.evaluate(() => document.documentElement.hasAttribute('data-player'));
  await page.evaluate(h => { location.hash = h; }, hash);
  await page.waitForSelector('#photopage[data-scene=game]'); await page.tap('#pagefoot [data-do="act:try"]');
  await page.waitForFunction(() => window.__pool.model().practice, null, { timeout: 90000 }); await settled(page);
  const cdp = await ctx.newCDPSession(page), touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  /** Pull from the ring's middle to a share of the plan's power and let go. */
  const pull = async (share, held) => {
    const f = (await now(page)).want.fraction*share, b = await page.locator('#pullbtn').boundingBox(), x = b.x + 67, y = b.y + 67;
    await touch('touchStart', x, y); await touch('touchMove', x, y + 30); await touch('touchMove', x, y + 10 + 110*f); await settled(page); await held?.();
    await touch('touchEnd'); await page.waitForFunction(() => window.__pool.model().practice.result, null, { timeout: 30000 }); await settled(page);
  };
  return { page, errors, pull, match, player };
}
const middle = page => page.evaluate(() => document.querySelector('#pullbtn').innerText.replace(/\s+/g, ' ').trim());

test('practice: speed, then english, then aim, each on the real ring', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const { page, errors, pull, match, player } = await open(browser, srv.url, [428, 926]), sound = async what => assert.deepEqual(await faults(page), [], what);
    let p = await now(page); assert.equal(p.step, 'speed'); assert.ok(p.ring, 'the ring is open'); assert.equal(p.line, 'Find the speed. Aim and english are set'); await sound('the start');
    // the signs that are set say so and change nothing
    for (const [id, says] of [['#ringspin', /English is set/], ['#ringleft', /Aim is set/]]) { assert.equal(await page.getAttribute(id, 'aria-disabled'), 'true'); await page.tap(id, { force: true }); await settled(page); const q = await now(page); assert.match(q.line, says); assert.deepEqual(q.stroke, p.stroke); }
    // a soft shot: the gauge has the plan's mark, the note says which way, and the result says by how much
    await pull(0.6, async () => { assert.match(await middle(page), /^\d\.\d a bit more$/); assert.ok(await page.locator('#pullbtn .want').getAttribute('stroke-dashoffset')); assert.ok(!await page.isVisible('#practicefoot')); });
    p = await now(page); assert.ok(!p.result.passed); assert.match(p.line, /\d\.\d mph too soft$/); assert.ok(!p.ring && !await page.isVisible('#practicenext')); await sound('a miss');
    // a tap on the table sets it up again; struck at the mark it is good and leads on
    await page.touchscreen.tap(214, 520); await settled(page); p = await now(page); assert.ok(!p.result && p.ring && p.step === 'speed');
    await pull(1, async () => assert.match(await middle(page), /let go$/)); p = await now(page); assert.ok(p.result.passed); assert.equal(p.line, 'The 7 is down, cue ball in the ring. Speed, english and aim all right');
    assert.equal(await page.innerText('#practicenext'), 'Next: add english'); await sound('a good shot'); await page.tap('#practicenext'); await settled(page);
    // english: the plan's tip is a ring on the cue ball
    p = await now(page); assert.equal(p.step, 'english'); assert.deepEqual([p.stroke.a, p.stroke.b], [0, 0]); await page.tap('#ringspin'); await settled(page);
    const mark = await page.locator('#ringwant').boundingBox(), face = await page.locator('#ringface').boundingBox();
    await page.touchscreen.tap(face.x + face.width*0.3, face.y + face.height*0.7); await settled(page); assert.match((await now(page)).line, /^You have .*Move the tip to the ring$/);
    await page.touchscreen.tap(mark.x + mark.width/2, mark.y + mark.height/2); await settled(page); p = await now(page); assert.equal(p.line, 'That’s the english. Now find the speed'); assert.ok(Math.hypot(p.stroke.a - p.want.a, p.stroke.b - p.want.b) < 0.03);
    // to the talk and back: the coach's words stand in it, and closing it is the same step again
    await page.tap('#practiceline'); assert.equal(await page.getAttribute('#photopage', 'data-sheet'), 'chat'); assert.match(await page.innerText('#pagesaid'), /Your try: That’s the english/); assert.equal(await now(page), undefined);
    await page.tap('#pagechat header button'); await settled(page); assert.equal((await now(page)).step, 'english');
    // the film and back
    await page.tap('#practicefoot [data-to=watch]'); await page.waitForSelector('#photopage[data-scene=watch]'); await page.tap('#pagefoot [data-do="act:try"]'); await settled(page); p = await now(page); assert.equal(p.step, 'english'); assert.ok(p.ring);
    // out to the match, which is as it was
    await page.tap('#practiceback'); await page.waitForFunction(() => !document.querySelector('.game').hasAttribute('data-photo')); assert.ok(!await page.isVisible('#practice'));
    assert.equal(await page.evaluate(() => JSON.stringify(window.__pool.match())), match); assert.equal(await page.evaluate(() => document.documentElement.hasAttribute('data-player')), player); assert.deepEqual(errors, []);
  } finally { await browser.close(); await srv.close(); }
});

test('practice: fits small phones, and a phone turned on its side hands the shot over', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    // one page through all the sizes: comparing the plans anew for each takes a busy machine too long
    const sizes = [[320, 568], [375, 667], [428, 746]], { page, errors, pull } = await open(browser, srv.url + '#play', sizes[0]);
    const again = async () => { await page.tap('#practicefoot [data-to=again]'); await settled(page); }, turn = size => page.setViewportSize({ width: size[0], height: size[1] });
    /** The same moment at every size. */
    const each = async (what, then) => { for (const size of sizes) { await turn(size); await settled(page); await then?.(size); assert.deepEqual(await faults(page), [], `${what} at ${size.join(' x ')}`); } };
    await each('the start', async size => { await again(); assert.ok((await now(page)).ring); if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/practice-${size[0]}.png` }); });
    await pull(0.5); await each('a miss'); await again(); await pull(1); await each('a good shot', async () => assert.ok(await page.isVisible('#practicenext')));
    await page.tap('#practicenext'); await settled(page); await each('the next step', async () => { await again(); assert.ok((await now(page)).ring); });
    await each('back upright', async size => {
      await turn([size[1], size[0]]); await page.waitForSelector('#photobar:not([hidden])'); assert.equal(await now(page), undefined); assert.ok(!await page.isVisible('#practice'));
      await turn(size); await page.waitForFunction(() => window.__pool.model().practice); await settled(page); assert.equal((await now(page)).step, 'english');
    });
    await page.tap('#practicefoot [data-to=plans]'); assert.equal(await page.getAttribute('#photopage', 'data-sheet'), 'plans'); assert.deepEqual(errors, []);
  } finally { await browser.close(); await srv.close(); }
});
