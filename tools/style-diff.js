// Compare how two checkouts of the page render: every element's computed style and a screenshot, in a set of
// views (desktop, settings open, keys legend, end card, write-up, phone upright and on its side).
//   node tools/style-diff.js <before-root> <after-root> [out-dir]
// Exit 1 when any computed style differs; differing pixels are reported but do not fail the run. Screenshots go to out-dir (default /tmp/style-diff) as
// <view>.before.png, <view>.after.png and, when they differ, <view>.diff.png. Use it for a change meant to leave
// the look alone, such as moving values onto tokens.json tokens. The computed styles are the decisive check: text
// can rasterize differently from run to run (hundreds to a few thousand pixels of glyphs) even between two copies of
// the same checkout, so look at the diff images rather than trusting a pixel count.
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { serve } from '../tests/browser/serve.js';

const [beforeRoot, afterRoot, out = '/tmp/style-diff'] = process.argv.slice(2);
if (!beforeRoot || !afterRoot) { console.error('usage: node tools/style-diff.js <before-root> <after-root> [out-dir]'); process.exit(2); }
mkdirSync(out, { recursive: true });

/** @typedef {{ name: string, viewport: { width: number, height: number }, mobile?: boolean, prep?: (page: import('playwright').Page) => Promise<void> }} View */
const frame = (/** @type {import('playwright').Page} */ page) => page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
/** @type {View[]} */
const VIEWS = [
  { name: 'desktop', viewport: { width: 1440, height: 900 } },
  { name: 'settings', viewport: { width: 1440, height: 900 }, prep: async p => { await p.click('#settingsbtn'); } },
  { name: 'keys', viewport: { width: 1440, height: 900 }, prep: async p => { await p.click('#keysbtn'); } },
  { name: 'endcard', viewport: { width: 1440, height: 900 }, prep: async p => {
    await p.evaluate(() => { const c = /** @type {any} */ (window).__pool.controller, s = c.snapshot(); s.match.winner = 1; s.match.players[1].racks++; s.match.msg = 'Player 2 pockets the 9.'; c.restore(s); });
    await p.waitForTimeout(1200);
  } },
  { name: 'writeup', viewport: { width: 1440, height: 900 }, prep: async p => {
    await p.goto(new URL('doc.html', p.url()).href); await p.waitForSelector('.toc', { timeout: 10000 });
  } },
  { name: 'below', viewport: { width: 1440, height: 900 }, prep: async p => { await p.evaluate(() => document.querySelector('#writeup')?.scrollIntoView()); await p.waitForTimeout(300); } },
  { name: 'phone', viewport: { width: 390, height: 844 }, mobile: true },
  { name: 'phone-landscape', viewport: { width: 844, height: 390 }, mobile: true },
];

/** The properties a colour, font, radius or shadow change can reach, plus the box they produce. */
const PROPS = ['color', 'background-color', 'background-image', 'border-top-color', 'border-right-color', 'border-bottom-color', 'border-left-color',
  'border-top-left-radius', 'border-top-right-radius', 'border-bottom-right-radius', 'border-bottom-left-radius', 'box-shadow', 'text-shadow',
  'outline-color', 'outline-width', 'accent-color', 'fill', 'stroke', 'opacity', 'filter', 'backdrop-filter', 'mask-image', 'text-decoration-color',
  'font-family', 'font-size', 'font-weight', 'line-height', 'letter-spacing', 'width', 'height', 'transform'];
/** Those properties of every element and its ::before and ::after, keyed by the element's path. @param {import('playwright').Page} page */
const styles = page => page.evaluate(PROPS => {
  /** @type {Record<string, Record<string, string>>} */ const all = {};
  const path = (/** @type {Element} */ e) => { const p = []; for (let n = e; n && n !== document.documentElement; n = /** @type {Element} */ (n.parentElement)) p.unshift(`${n.tagName.toLowerCase()}:${[...(n.parentElement?.children ?? [])].indexOf(n)}`); return p.join('/'); };
  for (const e of document.querySelectorAll('*')) for (const pseudo of ['', '::before', '::after']) {
    const cs = getComputedStyle(e, pseudo || null), o = /** @type {Record<string, string>} */ ({});
    for (const k of PROPS) o[k] = cs.getPropertyValue(k);
    all[path(e) + pseudo] = o;
  }
  return all;
}, PROPS);

const browser = await chromium.launch();
const servers = [await serve(beforeRoot), await serve(afterRoot)];
let bad = 0;
try {
  for (const v of VIEWS) {
    /** @type {{ css: Record<string, Record<string, string>>, png: Buffer }[]} */ const got = [];
    for (const srv of servers) {
      const ctx = await browser.newContext({ viewport: v.viewport, isMobile: v.mobile, hasTouch: v.mobile, deviceScaleFactor: 1 });
      const page = await ctx.newPage(); page.on('pageerror', e => console.log('  err', e.message));
      await page.addInitScript(() => { Math.random = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })(); });
      await page.goto(srv.url); await page.waitForSelector('.ball[data-id="0"]');
      await page.evaluate(async () => { await Promise.all(['500 16px Archivo', '700 16px Archivo', '800 16px Archivo', '400 16px Inter', '600 16px Inter', '400 16px "Paper Mono"'].map(f => document.fonts.load(f))); await document.fonts.ready; }); await page.evaluate(() => /** @type {any} */ (window).__pool.ai.setLevel(null));
      if (v.prep) await v.prep(page);
      await frame(page);
      got.push({ css: await styles(page), png: await page.screenshot() });
      await ctx.close();
    }
    const [a, b] = got;
    writeFileSync(`${out}/${v.name}.before.png`, a.png); writeFileSync(`${out}/${v.name}.after.png`, b.png);
    const diffs = [];
    for (const k of new Set([...Object.keys(a.css), ...Object.keys(b.css)])) for (const p of new Set([...Object.keys(a.css[k] ?? {}), ...Object.keys(b.css[k] ?? {})]))
      if (a.css[k]?.[p] !== b.css[k]?.[p]) diffs.push(`${k} ${p}: ${a.css[k]?.[p]} -> ${b.css[k]?.[p]}`);
    const px = await pixelDiff(a.png, b.png, `${out}/${v.name}.diff.png`);
    console.log(`${v.name}: ${Object.keys(a.css).length} elements, ${diffs.length} computed-style differences, ${px < 0 ? 'screenshots differ in size' : `${px} pixels differ`}`);
    for (const d of diffs.slice(0, 10)) console.log('  ' + d);
    if (diffs.length || px < 0) bad++;
  }
} finally { await browser.close(); for (const s of servers) await s.close(); }
process.exit(bad ? 1 : 0);

/** Count differing pixels in the browser; write a diff image (red where they differ) when any do. @param {Buffer} a @param {Buffer} b @param {string} file */
async function pixelDiff(a, b, file) {
  const page = await browser.newPage();
  const res = await page.evaluate(async ([a, b]) => {
    const load = async (/** @type {string} */ s) => createImageBitmap(await (await fetch(`data:image/png;base64,${s}`)).blob());
    const [ia, ib] = await Promise.all([load(a), load(b)]);
    if (ia.width !== ib.width || ia.height !== ib.height) return { n: -1, png: '' };
    const c = new OffscreenCanvas(ia.width, ia.height), g = /** @type {OffscreenCanvasRenderingContext2D} */ (c.getContext('2d'));
    g.drawImage(ia, 0, 0); const da = g.getImageData(0, 0, c.width, c.height);
    g.drawImage(ib, 0, 0); const db = g.getImageData(0, 0, c.width, c.height);
    let n = 0;
    for (let i = 0; i < da.data.length; i += 4) {
      const same = da.data[i] === db.data[i] && da.data[i + 1] === db.data[i + 1] && da.data[i + 2] === db.data[i + 2];
      if (!same) n++;
      db.data[i] = same ? db.data[i] * .3 : 255; db.data[i + 1] = same ? db.data[i + 1] * .3 : 0; db.data[i + 2] = same ? db.data[i + 2] * .3 : 0;
    }
    if (!n) return { n, png: '' };
    g.putImageData(db, 0, 0);
    const blob = await c.convertToBlob(), buf = new Uint8Array(await blob.arrayBuffer());
    let s = ''; for (const x of buf) s += String.fromCharCode(x); return { n, png: btoa(s) };
  }, [a.toString('base64'), b.toString('base64')]);
  await page.close();
  if (res.png) writeFileSync(file, Buffer.from(res.png, 'base64'));
  return res.n;
}
