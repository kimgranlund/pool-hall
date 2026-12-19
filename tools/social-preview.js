// Draws social-preview.png, the 1280x640 link preview (og:image, twitter:image and the repo's Social preview):
// a real 9-ball break on the CSS table, frozen in replay a few hundredths of a second after the cue ball meets the
// rack, beside the lock-up and one line on what the game is. Colours come from tokens.json; the fonts load from
// Google Fonts, as the page's do, so this needs the network. Run: node tools/social-preview.js [out.png]
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
import { serve } from '../tests/browser/serve.js';

const out = process.argv[2] || 'social-preview.png';
const W = 1280, H = 640;
/** Seconds after the stroke that show the burst: the rack opened into a ring, the 1 ball still beside the cue ball. */
const BURST = Number(process.env.BURST || 0.11);
/** Math.random's seed in the page, so the rack order (9-ball shuffles all but the 1 and the 9) is the same each run. */
const SEED = Number(process.env.SEED || 1);
/** Where the table sits: its height on the card and its top-left corner (the burst lands right of the words). */
const TABLE = { h: 820, left: -140, top: -90 };

const tokens = /** @type {{ tokens: { name: string, value: string }[] }} */ (JSON.parse(readFileSync(new URL('../tokens.json', import.meta.url), 'utf8')));
const tok = (/** @type {string} */ n) => { const t = tokens.tokens.find(t => t.name === n); if (!t) throw new Error(`no token ${n}`); return t.value; };

/** Two animation frames: the view has drawn what the last command set. */
const frames = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => r(undefined))));

const site = await serve();
const browser = await chromium.launch();
try {
  // 1. The table: break at full power, then freeze the replay at the burst. Three device pixels per CSS pixel, so the
  //    table stays sharp when the card scales it up.
  const game = await browser.newPage({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 3 });
  await game.addInitScript(seed => { let a = seed >>> 0; Math.random = () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0)/4294967296; }; }, SEED);
  await game.goto(site.url); await game.waitForSelector('.ball[data-id="0"]');
  await game.evaluate(() => { const p = /** @type {any} */ (window).__pool; p.ai.setLevel(null); p.controller.setPower(1); if (!p.controller.fire()) throw new Error('break did not fire'); });
  // the break is recorded whole only once the balls stop and the shot settles
  await game.waitForFunction(() => { const p = /** @type {any} */ (window).__pool; return p.controller.model().mode !== 'run' && p.replay.count() > 0; }, null, { timeout: 30000 });
  await game.evaluate(() => { const r = /** @type {any} */ (window).__pool.replay; r.play(); r.pause(); });
  await game.evaluate(frames);
  await game.evaluate(t => { const r = /** @type {any} */ (window).__pool.replay; r.seek(t/r.state().duration); }, BURST);
  await game.evaluate(frames);
  const table = (await game.locator('#table').screenshot()).toString('base64');

  // 2. The card.
  const card = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  await card.setContent(`<!doctype html><meta charset="utf-8">
<link href="https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@62..125,500..800&family=Inter:wght@400;600&display=swap" rel="stylesheet">
<style>
body{margin:0}
.card{position:relative;width:${W}px;height:${H}px;overflow:hidden;background:${tok('--bg')}}
.table{position:absolute;height:${TABLE.h}px;left:${TABLE.left}px;top:${TABLE.top}px}
.fade{position:absolute;inset:0;background:linear-gradient(90deg,${tok('--bg')} 560px,${tok('--bg')}cc 620px,${tok('--bg')}00 760px)}
.copy{position:absolute;left:72px;top:72px;bottom:72px;width:520px;display:flex;flex-direction:column}
.lockup{display:flex;align-items:baseline;gap:10px;margin:0}.lockup svg{width:37px;height:37px}
.wordmark{font:800 40px/1 Archivo;font-stretch:80%;letter-spacing:-.02em;color:${tok('--ink')}}
h1{margin:auto 0 0;font:800 64px/1 Archivo;font-stretch:80%;letter-spacing:-.02em;color:${tok('--ivory')}}
h1 span{color:${tok('--mute')}}
p{margin:22px 0 0;font:400 22px/1.35 Inter;color:${tok('--mute')};max-width:420px}
</style>
<div class="card">
 <img class="table" src="data:image/png;base64,${table}">
 <div class="fade"></div>
 <div class="copy">
  <p class="lockup"><svg viewBox="10 10 100 100"><path fill="${tok('--ivory')}" d="M10 10h56a44 44 0 0 0 44 44v56H10z"/><circle fill="${tok('--accent')}" cx="96" cy="24" r="13"/></svg><span class="wordmark">Pool Hall</span></p>
  <h1>A pool table<br>drawn in CSS.<br><span>The physics is real.</span></h1>
  <p>Six games and a computer opponent, on a desktop or a phone.</p>
 </div>
</div>`);
  await card.evaluate(() => document.fonts.ready);
  // fonts.check() is true when no face is declared at all, so ask for loaded faces instead
  const loaded = await card.evaluate(async () => (await document.fonts.load('800 64px Archivo')).length > 0 && (await document.fonts.load('22px Inter')).length > 0);
  if (!loaded) throw new Error('Archivo or Inter did not load (the fonts need the network)');
  await card.locator('.card').screenshot({ path: out });
  console.log(`wrote ${out}`);
} finally { await browser.close(); await site.close(); }
