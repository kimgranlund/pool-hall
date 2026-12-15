// Which elements repaint during a break, from the trace's Paint events. usage: node tools/perf-paints.js ['extra css']
import { chromium } from 'playwright';
import { serve } from '../tests/browser/serve.js';
const css = process.argv[2] || '';
const srv = await serve();
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 664 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
const page = await ctx.newPage();
await page.goto(srv.url); await page.waitForSelector('.ball[data-id="0"]');
await page.evaluate(() => window.__pool.ai.setLevel(null));
if (css) await page.addStyleTag({ content: css });
await page.waitForTimeout(800);
const cdp = await ctx.newCDPSession(page);
await cdp.send('DOM.enable'); await cdp.send('DOM.getDocument', { depth: -1 });
await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
const events = []; cdp.on('Tracing.dataCollected', e => events.push(...e.value));
const done = new Promise(r => cdp.once('Tracing.tracingComplete', r));
await cdp.send('Tracing.start', { categories: 'devtools.timeline,disabled-by-default-devtools.timeline', transferMode: 'ReportEvents' });
await page.evaluate(() => { const c = window.__pool.controller; c.setAim(0); c.setPower(1); c.fire(); });
await page.waitForTimeout(3000);
await cdp.send('Tracing.end'); await done;
const by = {};
for (const e of events) if (e.name === 'Paint' && e.ph === 'X') { const id = e.args?.data?.nodeId; (by[id] ??= { n: 0, us: 0 }); by[id].n++; by[id].us += e.dur; }
const g = {};
for (const [id, v] of Object.entries(by)) {
  let lab = '?';
  try { const { node } = await cdp.send('DOM.describeNode', { backendNodeId: +id }); const a = node.attributes || []; lab = node.nodeName.toLowerCase() + (a.includes('class') ? '.' + a[a.indexOf('class') + 1].replace(/ /g, '.') : '') + (a.includes('id') ? '#' + a[a.indexOf('id') + 1] : ''); } catch { }
  lab = lab.replace(/#[\w-]+/, m => m); (g[lab] ??= { nodes: 0, n: 0, us: 0 }); g[lab].nodes++; g[lab].n += v.n; g[lab].us += v.us;
}
for (const [k, v] of Object.entries(g).sort((a, b) => b[1].us - a[1].us).slice(0, 25)) console.log(String(Math.round(v.us / 1000)).padStart(6), 'ms', String(v.n).padStart(5), 'paints', String(v.nodes).padStart(3), 'nodes ', k);
await browser.close(); await srv.close();
