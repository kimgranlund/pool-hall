// The ball sets that draw more than colours: black stripe ends, ringed numbers and black cue ball dots, on the table, in
// the score line's dots, and after a reload.
import test from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve } from './serve.js';
import { openTable, settingTab } from './ui.js';

const BLACK = 'rgb(17, 17, 19)', IVORY = 'rgb(241, 234, 210)';

test('Aramith Tournament Black: black stripe ends, ringed numbers and black dots, kept after a reload', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1300, height: 850 } });
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    await openTable(page, srv.url);
    const look = () => page.evaluate(() => {
      const of = (/** @type {string} */ s) => getComputedStyle(/** @type {Element} */ (document.querySelector('#table ' + s))).backgroundColor;
      return { ends: of('.ball[data-id="9"] .hA'), band: of('.ball[data-id="9"] .eB'), dot: of('.ball[data-id="0"] .spot'),
        ringed: document.querySelectorAll('#table .num.ringed').length, numbers: document.querySelectorAll('#table .num').length };
    });
    const before = await look();
    assert.deepEqual([before.ends, before.dot, before.ringed], [IVORY, 'rgb(196, 22, 28)', 0], 'the default set is as it was');
    await page.click('#settingsbtn'); await settingTab(page, '#set'); await page.selectOption('#set', 'black'); await page.click('#closesettings');
    await page.waitForFunction(() => document.querySelector('#table .num.ringed'));
    const black = await look();
    assert.deepEqual([black.ends, black.band, black.dot], [BLACK, 'rgb(245, 174, 30)', 'rgb(22, 22, 26)']);
    assert.ok(black.numbers > 0); assert.equal(black.ringed, black.numbers, 'every number has the ring');
    const iv = await page.evaluate(async () => {
      const { renderPotted } = await import('/src/view/hud.js'), { SETS } = await import('/src/view/scene.js');
      renderPotted([[9], []], SETS.black);
      return /** @type {HTMLElement} */ (document.querySelector('#p0 .pot .stripe')).style.getPropertyValue('--iv');
    });
    assert.equal(iv, '#111113', 'the score line’s dot has the same ends');
    await page.reload(); await page.waitForFunction(() => document.querySelector('#table .num.ringed'));
    assert.equal(await page.inputValue('#set'), 'black');
    assert.deepEqual(errors, []);
  } finally { await browser.close(); await srv.close(); }
});

test('Brunswick Centennial: a stripe’s numbers sit on its ivory ends, and turn with them', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1300, height: 850 } });
    await page.addInitScript(() => localStorage.setItem('poolhall.finish', '{"set":"centennial"}'));
    await openTable(page, srv.url);
    await page.waitForFunction(() => document.querySelector('#table .num.dart'));
    // for a turn about each axis: where each number is drawn against where the end it belongs to is
    const seen = await page.evaluate(async () => {
      const [{ SETS, Mapping, lamps }, { makeBallView, renderBall }, { DEFAULT_PARAMS: P, makeBall, buildTable }] =
        await Promise.all([import('/src/view/scene.js'), import('/src/view/balls.js'), import('/src/physics/index.js')]);
      const M = new Mapping(P, 40/P.R), T = buildTable(P), host = document.querySelector('#table'), out = [];
      for (const id of [3, 11]) for (const a of [[.9, 0], [-.9, 0], [1.4, .5], [2.2, -.4]]) {
        const v = makeBallView(id, M, SETS.centennial, null), b = makeBall(id, P.L/2, P.W/2); host.append(v.ball);
        v.ball.style.setProperty('--r', '40px');
        const [c, s] = [Math.cos(a[0]), Math.sin(a[0])], [d, t] = [Math.cos(a[1]), Math.sin(a[1])];
        b.Q = [d, -t*c, t*s, t, d*c, -d*s, 0, s, c];   // about x, then about z
        renderBall(v, b, M, T, lamps(P), 0, true);
        const box = v.ball.getBoundingClientRect(), n = id > 8 ? 1 : 2, Q = b.Q;   // the body axis the numbers sit on
        for (const e of v.ball.querySelectorAll('.num')) {
          const q = e.getBoundingClientRect(), at = [(q.x + q.width/2 - box.x - 40)/40, -(q.y + q.height/2 - box.y - 40)/40];
          const near = e.style.opacity === '' || Number(e.style.opacity) > 0;
          const sign = Q[6 + n] > 0 ? 1 : -1;
          out.push({ id, near, off: Math.hypot(at[0] - sign*Q[n], at[1] - sign*Q[3 + n]) });
        }
        v.ball.remove();
      }
      return out;
    });
    assert.equal(seen.length, 16);
    assert.equal(seen.filter(s => s.near).length, 8, 'one number of each pair faces the viewer');
    for (const s of seen.filter(s => s.near)) assert.ok(s.off < .03, `ball ${s.id}: its number is ${s.off.toFixed(2)} radii from the end it sits on`);
  } finally { await browser.close(); await srv.close(); }
});
