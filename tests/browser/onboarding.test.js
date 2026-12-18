// The first-run onboarding's screens, driven through the view's API (input wires them later): the welcome, a lesson's
// spotlight, callout and lit key strip, Show me after three misses, and the setup shelf with Start in view on a phone.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve } from './serve.js';
import { HINTS } from './onboarding-fixture.js';

const frame = page => page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
/** Open the page and give the view the fixture hints for a device. */
async function open(page, url, device) {
  await page.goto(url); await page.waitForFunction(() => window.__pool); await frame(page);
  await page.evaluate(([h, d]) => { const v = window.__pool.onboarding.view; v.setDevice(d); v.setHints(x => h[x]); }, [HINTS, device]);
}
/** Play a lesson: the record opens it and the controller sets it up, as input will. */
const lesson = (page, key) => page.evaluate(k => { window.__pool.onboarding.open(k); window.__pool.controller.newGame('drill', 0, { drill: k }); window.__pool.onboarding.view.show('lesson'); }, key);

test('onboarding: welcome, a lesson with its rows, lit caps and veil, Show me after three misses, then nothing shows', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1300, height: 860 } });
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    await open(page, srv.url, 'desk');
    for (const id of ['#obwelcome', '#obcall', '#obstrip', '#obsetup']) assert.ok(!(await page.locator(id).isVisible()), `${id} hidden until the flow opens`);

    await page.evaluate(() => window.__pool.onboarding.view.show('welcome')); await frame(page); await frame(page);
    assert.ok(await page.locator('#obwelcome').isVisible());
    assert.equal(await page.locator('#obwline').innerText(), 'Six short shots, then a game.');
    assert.equal(await page.evaluate(() => document.activeElement?.getAttribute('data-ob')), 'begin', 'focus on Show me (story 1)');
    assert.match(await page.locator('#obwdev').innerText(), /mouse and keyboard/);
    const h = await page.locator('#obwelcome [data-ob=begin]').boundingBox();
    assert.ok(h && h.height >= 48, `Show me is a 48 px Thumb control: ${h?.height}`);

    await lesson(page, 'lesson-aim'); await frame(page);
    assert.ok(!(await page.locator('#obwelcome').isVisible()) && await page.locator('#obcall').isVisible());
    assert.equal(await page.locator('#obcall .obname').innerText(), 'Aim');
    assert.equal(await page.locator('#obcall .obstep').innerText(), '1 of 6');
    assert.equal(await page.locator('#obcall .obrows li').count(), HINTS.desk.rows['lesson-aim'].length, 'every way to aim is listed');
    assert.ok(await page.locator('.obveil').isVisible(), 'the table dims round the lit circle');
    assert.match(await page.locator('.obspot').evaluate(e => e.style.transform), /^translate\(.+\) scale\(/, 'the circle moves by transform');
    assert.ok(!(await page.locator('#scoreline').isVisible()), 'the strip stands in for the score line');
    assert.deepEqual(await page.locator('#obstrip .cap.lit').evaluateAll(es => es.map(e => e.dataset.cap)), ['←', '→', 'Shift']);
    await page.evaluate(() => window.__pool.onboarding.view.key('←', true)); 
    assert.equal(await page.locator('#obstrip .cap.hit').count(), 1, 'a pressed key presses its cap');
    assert.equal(await page.locator('#obcall kbd.hit').count(), 1, 'and its cap in the callout');
    await page.evaluate(() => window.__pool.onboarding.view.key('←', false));
    assert.equal(await page.locator('.hit').count(), 0);
    // the callout sits inside the table
    const [cb, tb] = [await page.locator('#obcall').boundingBox(), await page.locator('#table').boundingBox()];
    assert.ok(cb.x >= tb.x && cb.y >= tb.y && cb.x + cb.width <= tb.x + tb.width && cb.y + cb.height <= tb.y + tb.height, 'the callout stays on the table');

    await lesson(page, 'lesson-draw'); await frame(page);
    assert.equal(await page.locator('#obcall .obname').innerText(), 'Spin');
    assert.equal(await page.evaluate(() => document.querySelector('.game').dataset.light), 'pad', 'the spin control is lit');
    assert.ok(!(await page.locator('#obcall [data-ob=showme]').isVisible()), 'no Show me before three misses');
    await page.evaluate(() => { for (let i = 0; i < 3; i++) window.__pool.onboarding.missed('lesson-draw'); }); await frame(page);
    assert.ok(await page.locator('#obcall [data-ob=showme]').isVisible(), 'Show me after three misses (story 3)');

    await page.evaluate(() => window.__pool.onboarding.view.show(null)); await frame(page);
    for (const id of ['#obwelcome', '#obcall', '#obstrip', '#obsetup', '.obveil']) assert.ok(!(await page.locator(id).isVisible()), `${id} hidden once the flow closes`);
    assert.ok(await page.locator('#scoreline').isVisible());
    assert.equal(await page.evaluate(() => document.querySelector('.game').dataset.light), undefined);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); await srv.close(); }
});

test('onboarding: the setup shelf on a phone: 9-ball against the club computer, race to 3, Start in view and focused; a drill hides the opponent', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 375, height: 667 }, hasTouch: true, isMobile: true });
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    await open(page, srv.url, 'touch');
    await page.evaluate(() => window.__pool.onboarding.view.show('setup')); await frame(page); await frame(page);
    assert.equal(await page.locator('#obsetup [aria-pressed=true][data-game]').getAttribute('data-game'), 'nine');
    assert.equal(await page.locator('#obsetup [aria-pressed=true][data-opp]').getAttribute('data-opp'), 'club');
    assert.equal(await page.locator('#oblenv').innerText(), 'Race to 3');
    assert.equal(await page.evaluate(() => document.activeElement?.getAttribute('data-ob')), 'start', 'Start has focus (story 7)');
    const s = await page.locator('#obsetup [data-ob=start]').boundingBox();
    assert.ok(s && s.y >= 0 && s.y + s.height <= 667 && s.height >= 48, `Start is in view on a phone: ${JSON.stringify(s)}`);
    assert.ok(await page.locator('.obscroll').evaluate(e => e.scrollHeight > e.clientHeight), 'the shelf scrolls under a pinned Start');
    await page.evaluate(() => window.__pool.onboarding.view.setPick({ game: 'drill:stop', opponent: 'club', length: 3 })); await frame(page);
    assert.ok(!(await page.locator('#obopp').isVisible()) && !(await page.locator('#oblen').isVisible()), 'a drill has no opponent or length');
    await page.evaluate(() => window.__pool.onboarding.view.setPick({ game: 'straight', opponent: 'pro', length: 50 })); await frame(page);
    assert.equal(await page.locator('#oblenv').innerText(), '50 points');
    assert.deepEqual(errors, []);
  } finally { await browser.close(); await srv.close(); }
});
