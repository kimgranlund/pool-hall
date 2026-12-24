// Profile a 9-ball break in Chromium (Playwright), 4x CPU throttle, per CSS variant; prints per-second main-thread
// and compositor time, frame rate and layer count. usage: node tools/perf-break.js [variant,...] [runs] [size]
// sizes: phone, viewer, viewer393 (a 393 px iPhone in the same viewer), desktop; promax (a 17 Pro Max upright in player mode, today's layout) and bleed (the same with ?bleed:
// the full-bleed layout of docs/mobile-full-bleed.md)
import { chromium } from 'playwright';
import { serve } from '../tests/browser/serve.js';

const VARIANTS = {
  base: '',
  nofilter: '.table,.table[data-rot]{filter:none!important}',
  nolight: '.lightmap{display:none!important}',
  noshade: '.shd,.spc{display:none!important}',
  cv: '#writeup{content-visibility:auto;contain-intrinsic-size:auto 9000px}',
  shadowmove: '.table,.table[data-rot]{filter:none!important}.table::before{content:"";position:absolute;inset:0;border-radius:var(--castr);box-shadow:0 30px 40px rgba(0,0,0,.7)}.table[data-rot]::before{box-shadow:-30px 0 40px rgba(0,0,0,.7)}',
  all: '#writeup{content-visibility:auto;contain-intrinsic-size:auto 9000px}.table,.table[data-rot]{filter:none!important}.table::before{content:"";position:absolute;inset:0;border-radius:var(--castr);box-shadow:0 30px 40px rgba(0,0,0,.7)}.table[data-rot]::before{box-shadow:-30px 0 40px rgba(0,0,0,.7)}',
  nofilter_nolight: '.table,.table[data-rot]{filter:none!important}.lightmap{display:none!important}',
  // the full-bleed controls held shown (with the bleed size)
  controls: '.game[data-bleed] :is(.toolbar,#scoreline,.right){opacity:1!important;visibility:visible!important;transform:none!important}.game[data-bleed] :is(#shot,.powrow){visibility:visible!important}',
};
/** Window, touch and address per size. viewer: a Pro Max upright inside the Claude app's artifact viewer (about 440 x 815
 *  under its top bar; 780 tall leaves a margin). */
const SIZES = {
  phone: { viewport: { width: 390, height: 664 }, touch: true, path: '' },
  viewer: { viewport: { width: 440, height: 780 }, touch: true, path: '' },
  viewer393: { viewport: { width: 393, height: 711 }, touch: true, path: '' },
  desktop: { viewport: { width: 1300, height: 900 }, touch: false, path: '' },
  promax: { viewport: { width: 440, height: 956 }, touch: true, path: '#play' },
  bleed: { viewport: { width: 440, height: 956 }, touch: true, path: '?bleed#play' },
};
const names = (process.argv[2] || 'base').split(','), runs = +(process.argv[3] || 3), dev = process.argv[4] || 'phone';
const size = SIZES[dev];
if (!size) throw new Error(`unknown size ${dev}: one of ${Object.keys(SIZES).join(', ')}`);
const CATS = ['devtools.timeline', 'disabled-by-default-devtools.timeline', 'disabled-by-default-devtools.timeline.frame', 'viz', 'gpu', 'cc', 'benchmark', 'toplevel'].join(',');

const srv = await serve();
const browser = await chromium.launch({ args: ['--enable-gpu-rasterization', '--autoplay-policy=no-user-gesture-required'] });
const out = {};
for (const name of names) {
  out[name] = [];
  for (let run = 0; run < runs; run++) {
    const ctx = size.touch
      ? await browser.newContext({ viewport: size.viewport, deviceScaleFactor: 3, isMobile: true, hasTouch: true })
      : await browser.newContext({ viewport: size.viewport, deviceScaleFactor: 2 });
    const page = await ctx.newPage();
    await page.goto(srv.url + size.path); await page.waitForSelector('.ball[data-id="0"]');
    await page.evaluate(() => window.__pool.ai.setLevel(null));
    if (VARIANTS[name]) await page.addStyleTag({ content: VARIANTS[name] });
    await page.evaluate(() => document.fonts.ready);
    await page.keyboard.press('Shift');   // a first gesture, so the break is measured with its sound running
    await page.waitForTimeout(800);
    if (!await page.evaluate(() => window.__pool.audio.state().running)) throw new Error('the sound did not start: this would measure a silent break');
    const cdp = await ctx.newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    await cdp.send('LayerTree.enable');
    let layers = null;
    cdp.on('LayerTree.layerTreeDidChange', e => { if (e.layers) layers = e.layers; });
    const events = [];
    cdp.on('Tracing.dataCollected', e => events.push(...e.value));
    const done = new Promise(r => cdp.once('Tracing.tracingComplete', r));
    await cdp.send('Tracing.start', { categories: CATS, transferMode: 'ReportEvents' });
    // frame clock in the page, from the strike to rest
    await page.evaluate(() => {
      const c = window.__pool.controller; c.setAim(0); c.setPower(1);
      window.__frames = []; const f = t => { window.__frames.push(t); if (window.__pool.model().mode === 'run' || window.__frames.length < 3) requestAnimationFrame(f); };
      requestAnimationFrame(f); c.fire();
    });
    await page.waitForTimeout(1500);
    const midLayers = layers;
    await page.waitForFunction(() => window.__pool.model().mode !== 'run', null, { timeout: 60000 });
    await cdp.send('Tracing.end'); await done;
    const frames = await page.evaluate(() => window.__frames);
    const gaps = frames.slice(1).map((t, i) => t - frames[i]);
    const dur = (frames.at(-1) - frames[0]) / 1000;
    // aggregate trace: top-level-ish event totals on the renderer main thread, raster, and GPU/viz
    const threads = {};
    for (const e of events) if (e.ph === 'M' && e.name === 'thread_name') threads[e.pid + ':' + e.tid] = e.args.name;
    const tot = {};
    const add = (k, v) => tot[k] = (tot[k] || 0) + v;
    const t0 = frames[0] * 1000, t1 = frames.at(-1) * 1000;   // not same clock; use whole trace instead
    for (const e of events) {
      if (e.ph !== 'X' || !e.dur) continue;
      const th = threads[e.pid + ':' + e.tid] || '?';
      if (th === 'CrRendererMain' && ['FunctionCall', 'EvaluateScript', 'TimerFire', 'FireAnimationFrame', 'UpdateLayoutTree', 'Layout', 'PrePaint', 'Paint', 'Layerize', 'Commit', 'UpdateLayer', 'ParseHTML'].includes(e.name)) add('main:' + e.name, e.dur);
      if (e.name === 'RasterTask') add('raster', e.dur);
      if (/RunTask|RunTask$/.test(e.name) && e.cat && e.cat.includes('toplevel')) add('busy:' + th, e.dur);
    }
    const ms = {}; for (const [k, v] of Object.entries(tot)) ms[k] = +(v / 1000 / dur).toFixed(1);   // ms per second of break
    const lc = midLayers ? midLayers.filter(l => l.drawsContent).length : null;
    const reasons = {};
    if (midLayers && run === 0) {
      for (const l of midLayers.slice(0, 400)) {
        try { const r = await cdp.send('LayerTree.compositingReasons', { layerId: l.layerId }); for (const x of r.compositingReasonIds || r.compositingReasons || []) reasons[x] = (reasons[x] || 0) + 1; } catch { }
      }
    }
    const area = midLayers ? Math.round(midLayers.reduce((s, l) => s + (l.drawsContent ? l.width * l.height : 0), 0) / 1000) : null;
    out[name].push({ dur: +dur.toFixed(2), frames: frames.length, fps: +(frames.length / dur).toFixed(1), p95: +gaps.sort((a, b) => a - b)[Math.floor(gaps.length * 0.95)].toFixed(1), worst: +Math.max(...gaps).toFixed(1), layers: midLayers?.length, drawing: lc, kpx: area, ms, reasons: run === 0 ? reasons : undefined });
    await ctx.close();
  }
}
await browser.close(); await srv.close();
console.log(JSON.stringify(out, null, 1));
