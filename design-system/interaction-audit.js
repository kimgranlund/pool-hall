// Run from the repository root. Open every action and each of its starting states in both game layouts.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve } from '../tests/browser/serve.js';
import { interactions } from './interaction-review.js';
import { states } from './moments.js';

const ids = new Set(states.map(s => s.id));
assert.equal(new Set(interactions.map(item => item.id)).size, interactions.length);
assert.deepEqual(new Set(interactions.flatMap(i => i.states)), ids);
assert.equal(interactions.length, 140);
assert.equal(new Set(interactions.map(i => i.usage)).size, interactions.length);
for (const item of interactions) {
  assert.ok(Object.values(item).every(Boolean), item.id);
  assert.equal(new Set(item.states).size, item.states.length);
}

assert.equal(new Set(interactions.map(i => i.group)).size, 17);
const browser = await chromium.launch({ executablePath:process.env.CHROMIUM_PATH });
const server = await serve();
const page = await browser.newPage({ viewport:{width:1440,height:1050} });
const errors = [];
page.on('pageerror', e => { console.error(e); errors.push(e.message); });
try {
  await page.goto(server.url + 'design-system/interaction.html#interaction');
  await page.locator('#review-tables').scrollIntoViewIfNeeded();
  await page.waitForSelector('#review-tables [data-ready]', { timeout:10000 });
  assert.equal(await page.inputValue('#review-category'), '');
  assert.equal(await page.locator('#review-category option').count(), new Set(interactions.map(i => i.group)).size + 1);
  assert.equal(await page.locator('#review-action option').count(), interactions.length);
  const links = await page.locator('a[href^="#try-"]').evaluateAll(as => as.map(a => a.hash.slice(5).split('/')));
  assert.deepEqual(new Set(links.map(([id]) => id)), new Set(interactions.map(i => i.id)));
  for (const [id, state] of links) {
    if (state) assert.ok(interactions.find(i => i.id === id).states.includes(state), id + '/' + state);
  }
  assert.equal(await page.locator('#review-list a').count(), interactions.length);
  const covered = new Set();
  let pairs = 0, frames = 0;
  for (const item of interactions) {
    await page.selectOption('#review-action', item.id);
    assert.equal(await page.textContent('#review-title'), item.label);
    for (const field of ['desktop','phone','response','usage']) {
      assert.equal(await page.textContent('#review-' + field), item[field]);
    }
    assert.deepEqual(await page.locator('#review-state option').evaluateAll(os => os.map(o => o.value)), item.states);
    for (const id of item.states) {
      if (id !== item.states[0]) {
        await page.selectOption('#review-state', id);
      }
      const host = page.locator('#review-tables');
      const suffix = id === item.states[0] ? '' : '/' + id;
      assert.ok(page.url().endsWith('#try-' + item.id + suffix), item.id);
      assert.equal(await page.getAttribute('#review-inspect', 'href'), 'patterns.html#state-' + id);
      await host.scrollIntoViewIfNeeded();
      const count = 2;
      await page.waitForFunction(({id,count}) => document.querySelectorAll('#review-tables [data-ready="' + id + '"], #review-tables [data-error]').length === count, {id,count}, { timeout:15000 });
      assert.deepEqual(await page.locator('#review-tables [data-error]').allTextContents(), [], item.id);
      const sizes = await page.locator('#review-tables [data-ready] iframe').evaluateAll(fs =>
        fs.map(f => [f.contentWindow.innerWidth, f.contentWindow.innerHeight]));
      const layouts = [[1280,800],[390,844]];
      assert.deepEqual(sizes, layouts, item.id + ' / ' + id);
      frames += sizes.length;
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 1440, item.id);
      covered.add(id);
      if (++pairs % 40 === 0) console.log(pairs, 'pairs ready');
    }
  }
  assert.deepEqual(covered, ids);
  assert.equal(frames, 2 * interactions.reduce((n, item) => n + item.states.length, 0));
  assert.deepEqual(errors, []);
  console.log(interactions.length, 'actions,', covered.size, 'distinct states,', frames, 'live game frames');
} finally {
  await browser.close();
  await server.close();
}
