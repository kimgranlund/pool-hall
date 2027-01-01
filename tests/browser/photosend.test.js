// Sending a photo: the button where the page can ask Claude, the reading, what each failure says, and the match behind it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { fileOf, marksOf, nearMarks, withClaude } from './claude.js';
import { B } from '../../src/view/scene.js';
import { serve } from './serve.js';
import { openTable } from './ui.js';

const says = (page, re) => page.waitForFunction(([s, f]) => new RegExp(s, f).test(document.querySelector('#photosay').textContent), [re.source, re.flags]);
const send = async (page, file) => { await page.click('#photobtn'); await page.setInputFiles('#photofile', file); };
const match = page => page.evaluate(() => JSON.stringify([window.__pool.controller.snapshot(), window.__pool.controller.model().mode, window.__pool.controller.model().balls, localStorage.getItem('poolhall.game')]));

test('photo sending: a photo is read, placed and opened for checking, and the match behind it is the same after', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const page = await (await browser.newContext({ viewport: { width: 1300, height: 850 } })).newPage(), errors = []; page.on('pageerror', e => errors.push(e.message));
    await withClaude(page, marksOf(), { slow: 400 }); await openTable(page, srv.url);
    const file = await fileOf(page, marksOf());
    await page.evaluate(() => { const c = window.__pool.controller; c.setPower(0.9); c.fire(); });
    await page.waitForFunction(() => window.__pool.controller.model().balls.some(b => b.id && Math.hypot(b.vx, b.vy) > 0.1));
    await page.click('#photobtn'); const before = await match(page);
    await page.setInputFiles('#photofile', file);
    await says(page, /Finding the table/); assert.ok(await page.isVisible('#phototime')); assert.equal(await page.innerText('#photostop'), 'Cancel');
    await says(page, /Checking the number/);
    await page.waitForSelector('#layoutcheck[open] .ball'); assert.ok(!await page.isVisible('#photosend'));
    const { balls, doubts } = await page.evaluate(() => window.__pool.photo());
    assert.equal(await page.evaluate(() => window.__pool.steps.model().map(s => s.state).join()), [...Array(8).fill('done'), 'now', ...Array(3).fill('waiting')].join());
    assert.deepEqual(balls.map(b => b.id), [0, 1, 8, 9, 15]); assert.equal(doubts, 1); assert.equal(balls[4].doubt, 'unsure');
    // the 8 stands at three quarters along and a quarter across, or the same seen from the other end
    const e = balls[2], off = (x, y) => Math.hypot(e.x - x, e.y - y); assert.ok(Math.min(off(1.905, 0.3175), off(0.635, 0.9525)) < 0.01, `${e.x}, ${e.y}`);
    const asked = await page.evaluate(() => window.__asked);
    assert.deepEqual(asked.map(a => [a.tier, a.images]), [['complex', ['image/jpeg']], ['complex', ['image/jpeg', 'image/jpeg']]]);
    assert.equal(await match(page), before, 'the rolling balls waited'); await page.keyboard.press('Escape');
    await page.waitForFunction(() => window.__pool.controller.model().mode === 'aim' && window.__pool.replay.count() === 1);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); await srv.close(); }
});

test('photo sending: a table that measures smaller asks which size it is, and is checked at the size the player says', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const page = await browser.newPage(); await withClaude(page, marksOf(1.93)); await openTable(page, srv.url);
    await send(page, await fileOf(page, marksOf(1.93))); await says(page, /Which size is this table/);
    assert.ok(!await page.isVisible('#layoutcheck')); await page.click('#photosize [value="8ft"]'); await page.waitForSelector('#layoutcheck[open] .ball');
    const e = await page.evaluate(() => window.__pool.photo().balls[2]), off = (x, y) => Math.hypot(e.x - x*2.2352, e.y - y*2.2352); assert.ok(Math.min(off(0.75, 0.125), off(0.25, 0.375)) < 0.02, `${e.x}, ${e.y}`);
    // the size can still be changed: the table is drawn at it, the ring on the photo stays on its ball, and the plays use it
    const drawn = t => page.evaluate(q => { const s = document.querySelector(q).style; return parseFloat(s.getPropertyValue('--r'))/parseFloat(s.width); }, t), share = L => 0.028575/(L + 2*B);
    const ring = () => page.evaluate(() => { const a = document.querySelector('#layoutphoto .shotring[data-id="8"]').getBoundingClientRect(); return [a.x + a.width/2, a.y + a.height/2]; });
    assert.equal(await page.innerText('#layoutsize'), '8 ft table'); assert.ok(Math.abs(await drawn('#layouttable') - share(2.2352)) < 1e-4); const at = await ring();
    await page.click('#layoutsize'); assert.equal(await page.innerText('#layoutsize'), '7 ft table'); assert.ok(Math.abs(await drawn('#layouttable') - share(1.9304)) < 1e-4);
    const now = await ring(); assert.ok(Math.hypot(now[0] - at[0], now[1] - at[1]) < 1.5, `${at} to ${now}`);
    for (let i = 0; i < 9 && !await page.isVisible('#plays'); i++) { if (await page.isEnabled('#layoutok')) await page.click('#layoutok'); await page.click('#layoutconfirm'); }
    assert.ok(Math.abs(await drawn('#playstable') - share(1.9304)) < 1e-4, 'the plays are drawn on the same bed');
    for (const name of ['playsskill', 'playsgame', 'playsgroup']) if (await page.isVisible('#' + name) && !await page.locator(`#${name} :checked`).count()) await page.locator(`#${name} label`).first().click();
    await page.click('#playsgo'); await page.waitForFunction(() => window.__pool.steps.model().find(s => s.key === 'shots').state !== 'waiting'); assert.equal(await page.evaluate(() => window.__pool.steps.model().find(s => s.key === 'size').score), 'You said');
    assert.equal(await page.evaluate(() => window.__asked.length), 2, 'Claude is not asked again');
  } finally { await browser.close(); await srv.close(); }
});

test('photo sending: twelve steps, each with an icon and a score once it is done, and the one under way in sight in the dialog', async () => {
  const srv = await serve(), browser = await chromium.launch(), m = marksOf();
  try {
    await Promise.all([[844, 390], [1300, 850]].map(async ([width, height]) => {
      const phone = width < 900, page = await (await browser.newContext({ viewport: { width, height }, hasTouch: phone, isMobile: phone })).newPage(), at = `${width} x ${height}`;
      await withClaude(page, m, { slow: 1200 }); await openTable(page, srv.url); if (phone) await page.click('#morebtn');
      await send(page, await fileOf(page, m)); await says(page, /Checking the number/);
      const d = await page.evaluate(() => {
        const box = e => e.getBoundingClientRect(), dlg = box(document.querySelector('#photosend')), list = document.querySelector('#photosteps'), l = box(list), now = box(list.querySelector('[aria-current]')), stop = box(document.querySelector('#photostop'));
        return { rows: [...list.children].map(r => [r.querySelectorAll('svg').length, r.querySelector('.stepname').textContent, r.querySelector('.stepscore').textContent]), wide: [...list.children].every(r => r.scrollWidth <= r.clientWidth && box(r).left >= l.left && box(r).right <= l.right),
          whole: dlg.left >= 0 && dlg.top >= 0 && dlg.right <= innerWidth && dlg.bottom <= innerHeight, seen: now.top >= l.top - 1 && now.bottom <= l.bottom + 1, apart: stop.top >= l.bottom && stop.bottom <= dlg.bottom, time: document.querySelector('#phototime').textContent };
      });
      assert.equal(d.rows.length, 12, at); assert.ok(d.rows.every(r => r[0] === 1), at); assert.deepEqual(d.rows.slice(0, 5).map(r => r[2]), ['100%', '100%', '90%', 'Working', '–'], at);
      assert.ok(d.wide && d.whole && d.seen && d.apart, `${at}: ${JSON.stringify({ ...d, rows: 0 })}`); assert.match(d.time, /^\d+ seconds?$/);
      // a ring turns in place of the word, which stays for a screen reader and shows where motion is reduced
      const now = () => page.evaluate(() => { const e = document.querySelector('#photosteps [aria-current] .stepscore'); return [getComputedStyle(e, '::before').animationName, e.offsetWidth]; });
      assert.deepEqual(await now(), ['stepspin', 18], at); await page.emulateMedia({ reducedMotion: 'reduce' }); const [still, width2] = await now(); assert.equal(still, 'none'); assert.ok(width2 > 40, at);
      // a reading given up leaves no steps behind
      await page.click('#photostop'); await page.click('#photostop'); assert.equal(await page.evaluate(() => window.__pool.steps.model().length), 4, at);
    }));
  } finally { await browser.close(); await srv.close(); }
});

test('photo sending: a table partly out of the photo, or rails hard to make out, goes on after one question about balls not shown', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    await Promise.all([[nearMarks(), /not in this photo/], [{ ...marksOf(), sights: [] }, /hard to make out/]].map(async ([m, asks]) => {
      const page = await browser.newPage(); await withClaude(page, m); await openTable(page, srv.url); const file = await fileOf(page, m), count = () => page.evaluate(() => window.__pool.photo().balls.length);
      await send(page, file); await says(page, asks); assert.ok(!await page.isVisible('#photopick')); assert.ok(!await page.isVisible('#layoutcheck'));
      await page.click('#photoall'); await page.waitForSelector('#layoutcheck[open] .ball'); assert.equal(await count(), m.balls.length); await page.click('#layoutclose');
      await send(page, file); await says(page, asks); await page.click('#photosome'); await page.waitForSelector('#layoutcheck[open] .ball'); assert.equal(await count(), m.balls.length + 1, 'a ball to put in place');
    }));
  } finally { await browser.close(); await srv.close(); }
});

test('photo sending: each failure says what to do, and cancelling stops the reading', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const page = await browser.newPage(), m = marksOf(); await withClaude(page, m); await openTable(page, srv.url);
    const good = await fileOf(page, m), how = h => page.evaluate(h => { window.__how = h; }, h), retry = () => page.isVisible('#photoretry');
    await send(page, { name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('no picture') }); await says(page, /cannot be opened/); assert.ok(!await retry());
    await how({ fail: 'rate_limited' }); await page.setInputFiles('#photofile', good); await says(page, /usage limit/); assert.ok(await retry());
    await how({ fail: 'upstream_error' }); await page.click('#photoretry'); await says(page, /could not read the photo just now/);
    await how({ fail: 'not_granted' }); await page.click('#photoretry'); await says(page, /not allowed/); assert.ok(!await retry());
    await how({ pockets: 3 }); await page.setInputFiles('#photofile', good); await says(page, /Too few pockets/); assert.ok(!await retry());
    await how({ slow: 60000 }); await page.setInputFiles('#photofile', good); await says(page, /Finding the table/);
    await page.click('#photostop'); await says(page, /^Choose a photo/); assert.ok(!await page.isVisible('#phototime'));
    await page.click('#photostop'); assert.ok(!await page.isVisible('#photosend')); assert.ok(!await page.isVisible('#layoutcheck'));
  } finally { await browser.close(); await srv.close(); }
});

test('photo sending: the button is there only where the page can ask Claude, and fits the bar, the menu and a phone', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const plain = await browser.newPage(); await openTable(plain, srv.url); assert.ok(!await plain.isVisible('#photobtn'));
    await Promise.all([[320, 640], [390, 844], [667, 320], [901, 700], [1300, 850]].map(async ([width, height]) => {
      const phone = width < 900, page = await (await browser.newContext({ viewport: { width, height }, hasTouch: phone, isMobile: phone })).newPage();
      await withClaude(page, marksOf()); await openTable(page, srv.url);
      if (phone) await page.click('#morebtn');
      await page.waitForSelector('#photobtn', { state: 'visible' });
      const out = await page.evaluate(() => [...document.querySelectorAll('.toolbar button')].filter(b => b.getClientRects().length).filter(b => { const r = b.getBoundingClientRect(); return r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight || r.height < 43.5 || r.width < 43.5 || (b.closest('#moremenu:popover-open') && b.scrollWidth > b.clientWidth); }).map(b => b.id));
      assert.deepEqual(out, [], `${width} x ${height}`);
      await page.click('#photobtn'); const d = await page.locator(phone && height > width ? '#pagefoot' : '#photosend').boundingBox(); assert.ok(d.x >= 0 && d.y >= 0 && d.x + d.width <= width && d.y + d.height <= height, `the dialog at ${width} x ${height}`);
    }));
  } finally { await browser.close(); await srv.close(); }
});

test('photo beside the table: rings stand on the photo\'s balls, follow a correction, and a press enlarges the ball picked', async () => {
  const srv = await serve(), browser = await chromium.launch(), m = marksOf();
  try {
    await Promise.all([[1300, 850], [844, 390]].map(async ([width, height]) => {
      const phone = width < 900, page = await (await browser.newContext({ viewport: { width, height }, hasTouch: phone, isMobile: phone })).newPage(), at = `${width} x ${height}`;
      await withClaude(page, m); await openTable(page, srv.url); if (phone) await page.click('#morebtn');
      await send(page, await fileOf(page, m)); await page.waitForSelector('#layoutphoto .shotring');
      // where each ring stands, in the photo's own pixels
      const rings = () => page.evaluate(w => { const c = document.querySelector('#layoutphoto canvas').getBoundingClientRect(), k = c.width/w; return [...document.querySelectorAll('.shotring')].map(e => { const r = e.getBoundingClientRect(); return { x: (r.x + r.width/2 - c.x)/k, y: (r.y + r.height/2 - c.y)/k, k }; }); }, m.w);
      const first = await rings(); m.balls.forEach((b, i) => assert.ok(Math.hypot(first[i].x - b.x, first[i].y - b.y) < 0.25*b.d, `${at}: ball ${b.id}`));
      const fits = await page.evaluate(() => { const rs = ['#layoutphoto', '#layouttable', '.layoutpanel'].map(s => document.querySelector(s).getBoundingClientRect()); return rs.every((a, i) => a.left >= 0 && a.top >= 0 && a.right <= innerWidth && a.bottom <= innerHeight && rs.every((b, j) => i === j || a.right <= b.left + 1 || b.right <= a.left + 1 || a.bottom <= b.top + 1 || b.bottom <= a.top + 1)); });
      assert.ok(fits, `${at}: photo, table and panel are whole and apart`);
      // the same way round: the ring order across the photo is the ball order across the table
      const mark = i => page.locator(`.layoutmark[data-i="${i}"]`).boundingBox(), a = await mark(0), b = await mark(2);
      assert.equal(Math.sign(b.x - a.x), Math.sign(first[2].x - first[0].x), `${at}: the table lies as the photo does`);
      await page.click('#layoutconfirm'); await page.click('#layoutphoto');
      assert.equal(await page.getAttribute('#layoutphoto', 'aria-pressed'), 'true');
      const box = await page.locator('#layoutphoto').boundingBox(), ring = await page.locator('.shotring[data-picked]').boundingBox();
      assert.ok(Math.hypot(ring.x + ring.width/2 - box.x - box.width/2, ring.y + ring.height/2 - box.y - box.height/2) < 2 && ring.width > 40, `${at}: the picked ball is large and in the middle`);
      await page.click('#layoutnudge [data-arrow=ArrowRight]'); const moved = await rings(); assert.ok(moved[4].x - first[4].x > 0.5, `${at}: the ring follows the ball`);
      await page.click('#layoutphoto'); assert.ok((await rings())[0].k < moved[0].k); await page.click('#layoutclose');
      await page.waitForFunction(() => !document.querySelector('#layoutphoto canvas'));   // the photo is let go, on the close event, which comes after the click
    }));
  } finally { await browser.close(); await srv.close(); }
});
