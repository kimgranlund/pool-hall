// The coach on the public page: the page as https://pool-hall.xyz/ serves it and the real server code, with a stand-in for Anthropic. Nothing leaves the machine.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { worker } from '../../server/coach/worker.js';
import { serve } from './serve.js';
import { openTable } from './ui.js';

const SITE = 'https://pool-hall.xyz', AT = 'https://coach.pool-hall.xyz/v1/messages';
/** One answer as Anthropic streams it. */
const stream = (block, delta, stop) => [{ type: 'message_start', message: { usage: { input_tokens: 9, output_tokens: 1 } } }, { type: 'content_block_start', index: 0, content_block: block }, { type: 'content_block_delta', index: 0, delta }, { type: 'content_block_stop', index: 0 },
  { type: 'message_delta', delta: { stop_reason: stop }, usage: { output_tokens: 9 } }, { type: 'message_stop' }].map(e => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join('');

/** The public page, its coach's server given these settings. */
async function open(browser, local, env = {}) {
  const asked = [], answers = [stream({ type: 'tool_use', id: 't1', name: 'show_buttons' }, { type: 'input_json_delta', partial_json: '{"actions":["new:nine"]}' }, 'tool_use'), stream({ type: 'text', text: '' }, { type: 'text_delta', text: 'Play the safety.' }, 'end_turn')];
  const coach = worker({ fetch: async (_url, init) => { asked.push(JSON.parse(new TextDecoder().decode(init.body))); return new Response(answers.shift()); } });
  const count = { idFromName: () => 0, get: () => ({ fetch: async (_url, init) => Response.json({ over: 'cost' in JSON.parse(init.body) ? env.over ?? null : null }) }) };
  const settings = { ALLOWED_ORIGINS: SITE, ANTHROPIC_API_KEY: 'test-key', VISITOR_DOLLARS_A_DAY: '1', DOLLARS_A_DAY: '3', DOLLARS_A_MONTH: '50', USAGE: count, ...env.settings };
  const page = await (await browser.newContext({ viewport: { width: 1300, height: 850 } })).newPage(), errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.route('**/*', async route => {
    const q = route.request(), url = q.url();
    if (url === AT) { const r = await coach.fetch(new Request(url, { method: q.method(), headers: await q.allHeaders(), ...(q.method() === 'POST' ? { body: q.postDataBuffer() } : {}) }), settings); return route.fulfill({ status: r.status, headers: Object.fromEntries(r.headers), body: Buffer.from(await r.arrayBuffer()) }); }
    if (!url.startsWith(SITE)) return route.abort();
    const r = await fetch(local + url.slice(SITE.length + 1)), type = r.headers.get('content-type') ?? ''; let body = Buffer.from(await r.arrayBuffer());
    if (type === 'text/html') body = Buffer.from(body.toString().replace('<meta name="coach-server" content="">', `<meta name="coach-server" content="${AT}">`));
    return route.fulfill({ status: r.status, contentType: type, body });
  });
  await openTable(page, `${SITE}/`); return { page, errors, asked };
}

test('coach server: the public page shows the coach once the server is ready, and answers through it', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const { page, errors, asked } = await open(browser, srv.url); await page.waitForSelector('#coachbtn', { state: 'visible' }); await page.click('#coachbtn');
    assert.match(await page.innerText('#agentstart'), /goes to Claude, made by Anthropic/); assert.ok(await page.isVisible('#agentstart [data-do="table:choose"]'), 'photos can be read');
    await page.fill('#agentbox', 'What now?'); await page.click('#agentgo'); await page.waitForSelector('#agenttalk [data-do="new:nine"]');
    assert.match(await page.innerText('#agenttalk .agentsaid:last-child'), /Play the safety\./); assert.equal(asked.length, 2); assert.match(asked[0].messages[0].content, /Game: [^]*What now\?$/); assert.deepEqual(errors, []);
  } finally { await browser.close(); await srv.close(); }
});

test('coach server: a limit is told in plain words, and a server without its limits shows no coach', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const { page } = await open(browser, srv.url, { over: 'day' }); await page.click('#coachbtn'); await page.fill('#agentbox', 'What now?'); await page.click('#agentgo');
    await page.waitForSelector('[data-who=failed]'); assert.match(await page.innerText('[data-who=failed]'), /reached its limit for today\. It is back at midnight UTC/);
    const off = await open(browser, srv.url, { settings: { DOLLARS_A_DAY: '' } }); await off.page.waitForTimeout(300); assert.ok(!await off.page.isVisible('#coachbtn')); assert.deepEqual(off.errors, []);
  } finally { await browser.close(); await srv.close(); }
});
