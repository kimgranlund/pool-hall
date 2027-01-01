// The coach's chat: the ways in from a match, pictures added by file, drop and paste, answers as they come, the pro's plays, and the way on to the photo reader.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { fileOf, marksOf, withClaude } from './claude.js';
import { serve } from './serve.js';
import { openTable } from './ui.js';

/** Give the page a coach: a stand-in for Claude that streams `reply`, first using the tools its question names. Photos go to the photo stand-in. */
async function withCoach(page, reply = 'I would play the safety. It keeps the table yours.') {
  await withClaude(page, marksOf());
  await page.addInitScript(reply => {
    const { use } = window.claude, photo = use('sample'); window.__turns = [];
    const sample = async (turns, opts) => {
      if (typeof turns === 'string') return (await photo)(turns, opts);
      const q = turns.at(-1).content.split('The player says:\n')[1]; window.__turns.push({ now: turns.at(-1).content, images: opts.images?.map(b => b.type) ?? [] });
      const tool = n => opts.tools.find(t => t.name === n), wait = ms => new Promise((ok, no) => { setTimeout(ok, ms); opts.signal.addEventListener('abort', () => no(Object.assign(new Error(), { code: 'cancelled' }))); });
      if (/should I play/.test(q)) await tool('ask_pro').execute({}, { signal: opts.signal });
      if (/wait/.test(q)) { opts.onText({ text: 'One moment. And' }); await wait(60000); }
      opts.onText({ text: reply.slice(0, 30) }); await wait(30); return { text: reply, truncated: false, modelApplied: opts.model };
    };
    sample.limits = async () => ({ images: { maxCount: 4 }, tools: {} });
    window.claude = { use: async n => n === 'sample' ? sample : null };
  }, reply);
}
/** The game with a coach, as a mouse window or a phone; `bleed`: with its table filling the screen, and the controls shown. */
async function open(browser, url, { width, height, bleed = false }, reply) {
  const phone = width < 900, page = await (await browser.newContext({ viewport: { width, height }, hasTouch: phone, isMobile: phone })).newPage(), errors = []; page.on('pageerror', e => errors.push(e.message));
  await withCoach(page, reply); await openTable(page, url + (bleed ? '?bleed#play' : ''));
  if (bleed) { await page.waitForSelector('.game[data-bleed]'); await page.waitForTimeout(300); await page.touchscreen.tap(width/2, Math.round(height*0.45)); await page.waitForSelector('.game[data-controls=shown]'); }
  return { page, errors, phone, at: `${width} x ${height}${bleed ? ' full bleed' : ''}` };
}
const table = page => page.evaluate(() => JSON.stringify([window.__pool.controller.snapshot(), window.__pool.controller.model().tool, window.__pool.controller.model().mode]));
const answered = (page, n) => page.waitForFunction(n => document.querySelectorAll('#agenttalk .agentsaid[data-who=claude]').length === n && document.querySelector('#agentgo').textContent === 'Ask', n);
const inside = (page, s) => page.evaluate(s => { const r = document.querySelector(s).getBoundingClientRect(); return r.width > 0 && r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight; }, s);

test('coach: opened in the middle of a match from each way in, it leaves the match and the game’s keys alone', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    await Promise.all([{ width: 1300, height: 850 }, { width: 428, height: 926, bleed: true }, { width: 375, height: 667, bleed: true }, { width: 844, height: 390 }, { width: 360, height: 640 }].map(async size => {
      const { page, errors, phone, at } = await open(browser, srv.url, size), { bleed } = size, before = await table(page);
      if (bleed) { await page.waitForSelector('#coachtop', { state: 'visible' }); assert.ok(await inside(page, '#coachtop'), at);
        const apart = await page.evaluate(() => { const r = e => document.querySelector(e).getBoundingClientRect(); return r('#scoreline').right <= r('#coachtop').left && r('#menubtn').right <= r('#scoreline').left; }); assert.ok(apart, `${at}: the score keeps clear of the button`);
        await page.click('#menubtn'); await page.click('[data-menu=coach]'); assert.ok(!await page.isVisible('#gamemenu'));
      } else { if (phone) await page.click('#morebtn'); await page.click('#coachbtn'); }
      await page.waitForSelector('#agent', { state: 'visible' }); assert.ok(await inside(page, '#agent') && await inside(page, '#agentform'), at);
      assert.equal(await page.isVisible('#agentstart [data-do="table:take"]'), phone, `${at}: a photo can be taken where there is a camera to hold`); assert.ok(await page.isVisible('#agentstart [data-do="table:choose"]'));
      await page.focus('#agentbox'); await page.keyboard.type('u r n 5 ? '); await page.keyboard.press('ArrowLeft');
      assert.equal(await table(page), before, `${at}: typing plays nothing`);
      await page.keyboard.press('Escape'); assert.ok(!await page.isVisible('#agent')); assert.equal(await table(page), before, at);
      if (bleed) { await page.click('#coachtop'); assert.ok(await page.isVisible('#agent')); }
      assert.deepEqual(errors, [], at);
    }));
    const plain = await browser.newPage(); await openTable(plain, srv.url); assert.ok(!await plain.isVisible('#coachbtn'), 'no coach where the page cannot ask Claude');
  } finally { await browser.close(); await srv.close(); }
});

test('coach: the pro’s plays come with an answer and show on the table; an answer can be stopped, and odds nobody worked out are left out', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const { page } = await open(browser, srv.url, { width: 1300, height: 850 }, 'I like the first one. You make it 85% of the time. Keep your head still.');
    const wide = await page.locator('#table').boundingBox();
    await page.click('#coachbtn'); assert.equal(await page.evaluate(() => document.activeElement.id), 'agentbox');
    await page.waitForFunction(w => document.querySelector('#table').getBoundingClientRect().right < document.querySelector('#agent').getBoundingClientRect().left && document.querySelector('#table').getBoundingClientRect().width <= w, wide.width);
    await page.click('#agentstart [data-do^="say:What"]'); await answered(page, 1);
    const said = await page.innerText('#agenttalk .agentsaid:last-child'); assert.match(said, /Keep your head still/); assert.doesNotMatch(said, /85%/); assert.match(said, /A sentence was left out/);
    assert.match(await page.evaluate(() => window.__turns[0].now), /Game: /); assert.match(await page.innerText('#agentsay'), /I like the first one/);
    await page.click('.agentplays button'); assert.equal(await page.evaluate(() => window.__pool.advice().phase), 'ready'); assert.ok(await page.isVisible('#agent'), 'a wide window shows both');
    await page.fill('#agentbox', 'wait for me'); await page.click('#agentgo'); await page.waitForFunction(() => /One moment\./.test(document.querySelector('#agenttalk').textContent));
    assert.ok(await page.evaluate(() => document.querySelector('.agentplays').inert), 'only the last reply can be pressed'); assert.ok(!await page.evaluate(() => /And/.test(document.querySelector('#agenttalk .agentsaid:last-child').textContent)));
    await page.click('#agentgo'); await page.waitForSelector('[data-who=failed] [data-do=again]');
    await page.click('#agentnew'); assert.ok(await page.isVisible('#agentstart'));
  } finally { await browser.close(); await srv.close(); }
});

test('coach: a picture of a real table becomes the run-out, drawn and listed, and its balls can be moved by hand', async () => {
  const srv = await serve(), browser = await chromium.launch(), m = marksOf();
  try {
    await Promise.all([{ width: 1300, height: 850 }, { width: 428, height: 926, bleed: true }].map(async size => {
      const { page, errors, phone, at } = await open(browser, srv.url, size), file = await fileOf(page, m), before = await table(page);
      await page.click(phone ? '#coachtop' : '#coachbtn');
      await page.setInputFiles('#agentchoose', { name: 'bad.png', mimeType: 'image/png', buffer: Buffer.from('no') }); await page.waitForFunction(() => /cannot be opened/.test(document.querySelector('#agentnote').textContent));
      await page.setInputFiles('#agentchoose', file); await page.waitForSelector('#agentpics .agentpic');
      await page.evaluate(([b64]) => {   // one more, dropped, and a file that is no picture
        const bin = Uint8Array.from(atob(b64), c => c.charCodeAt(0)), t = new DataTransfer(); t.items.add(new File([bin], 'two.png', { type: 'image/png' })); t.items.add(new File(['x'], 'x.txt', { type: 'text/plain' }));
        document.querySelector('#agent').dispatchEvent(new DragEvent('drop', { dataTransfer: t, bubbles: true, cancelable: true }));
      }, [file.buffer.toString('base64')]);
      await page.waitForFunction(() => document.querySelectorAll('#agentpics .agentpic').length === 2); await page.click('[data-do="drop:1"]'); await page.click('[data-do="drop:0"]');
      const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.click(`#agentstart [data-do="table:${phone ? 'take' : 'choose'}"]`)]); await chooser.setFiles(file);   // sent at once
      await page.click('[data-do="tell:group:solids"]'); await page.waitForFunction(() => document.querySelectorAll('#agenttalk [data-who=claude]').length === 1 && document.querySelector('#agentgo').textContent === 'Ask', null, { timeout: 90000 });
      const { now, images } = await page.evaluate(() => window.__turns[0]); assert.deepEqual(images, ['image/jpeg'], at); assert.match(now, /own table, from their picture:\nGame: 8-ball, the player has solids\. On the table: 1, 8, 9 and 15\.[^]*1\. 1 in the /);
      const shots = page.locator('.runshots button'); assert.ok(await shots.count() >= 1, at); await shots.last().click(); assert.equal(await shots.last().getAttribute('aria-pressed'), 'true');
      assert.match(await page.innerText('.runsay'), /^The \d+ in the /); assert.match(await page.getAttribute('.runfig svg', 'aria-label'), /^Shot \d/); assert.ok(await inside(page, '.runfig svg'), `${at}: the whole table is in sight`);
      assert.ok(await page.evaluate(() => { const e = document.querySelector('#agentlog'); return e.scrollWidth <= e.clientWidth; }), `${at}: nothing runs off the side`);
      await page.click('#agenttalk [data-do=fix]'); assert.ok(!await page.isVisible('#agent')); await page.waitForFunction(() => window.__pool.photo()?.balls?.length === 5);
      assert.equal(await table(page), before, `${at}: the match is as it was`); assert.deepEqual(errors, [], at);
    }));
  } finally { await browser.close(); await srv.close(); }
});

test('coach: the level on the start screen leads to its setting, and is the one the coach is told', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const { page } = await open(browser, srv.url, { width: 1300, height: 850 }); await page.click('#coachbtn'); assert.equal(await page.innerText('#agentlevel'), 'A player');
    await page.click('#agentlevel'); assert.equal(await page.evaluate(() => document.activeElement.id), 'level'); await page.selectOption('#level', 'club'); await page.click('#closesettings');
    await page.click('#coachbtn'); assert.equal(await page.innerText('#agentlevel'), 'Club player');
  } finally { await browser.close(); await srv.close(); }
});
