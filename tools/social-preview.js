// Draws social-preview.png, the 2048x1024 link preview (og:image, twitter:image and the repo's Social preview) and
// claude.ai thumbnail (artifact-thumbnail in index.html): the
// speed-gram, white and the eight ball colours in an even diagonal run that leaves the card at the top right, beside
// the lock-up and the line. Chosen by Kim in the preview-and-icon exploration (round 6 card, round 7 lock-up,
// 2026-12-20; docs/brand.md, Marks). Colours come from tokens.json and the Aramith ball set; the fonts load from
// Google Fonts, as the page's do, so this needs the network. Run: node tools/social-preview.js [out.png]
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
import { SETS } from '../src/view/scene.js';

const out = process.argv[2] || 'social-preview.png';
/** The card is laid out at W by H and drawn at SCALE: 2048 px wide is the most claude.ai takes, and its profile card draws the picture about 1570 px wide on a 2x screen. */
const W = 1280, H = 640, SCALE = 1.6;
/** The run: first disc centre, the step between discs, the disc radius (the "in between" size: discs 47% of the card's height). */
const RUN = { x: 560, y: 480, dx: 88, dy: -50, r: 150 };
const LINE = 'Church of the<br>Good Hustle.';

const tokens = /** @type {{ tokens: { name: string, value: string }[] }} */ (JSON.parse(readFileSync(new URL('../tokens.json', import.meta.url), 'utf8')));
const tok = (/** @type {string} */ n) => { const t = tokens.tokens.find(t => t.name === n); if (!t) throw new Error(`no token ${n}`); return t.value; };
const ink = tok('--bg'), ivory = tok('--ivory'), accent = tok('--accent');
const set = SETS.aramith;
if (set.colors[1].toLowerCase() !== accent.toLowerCase()) throw new Error('the 1 ball is not the accent');
/** White, then the 1 to 8, in rack order. */
const discs = [set.ivory, ...[1, 2, 3, 4, 5, 6, 7, 8].map(n => set.colors[n])];

/** WCAG relative luminance, to find the disc that vanishes on ink (the 8): it gets a faint ivory outline. */
const lum = (/** @type {string} */ h) => { const c = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)/255).map(v => v <= .03928 ? v/12.92 : ((v + .055)/1.055)**2.4); return .2126*c[0] + .7152*c[1] + .0722*c[2]; };
const contrast = (/** @type {string} */ a, /** @type {string} */ b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + .05)/(y + .05); };

// back to front: the 8 first, the white last and on top; each disc carries a 5 px ink keyline
const run = discs.map((c, i) => ({ c, x: RUN.x + i*RUN.dx, y: RUN.y + i*RUN.dy })).reverse().map(d =>
  `<circle cx="${d.x}" cy="${d.y}" r="${RUN.r}" fill="${d.c}" stroke="${ink}" stroke-width="5"/>` +
  (contrast(d.c, ink) < 1.6 ? `<circle cx="${d.x}" cy="${d.y}" r="${RUN.r - 2.5}" fill="none" stroke="${ivory}" stroke-opacity=".45" stroke-width="3"/>` : '')).join('');

/** The mark, in units of one disc radius (docs/brand.md, Lock-up): the yellow up and right of the white by the run's own step. */
/** The run step of the exploration (82 by 40 at a 118 radius), so the mark is two discs of the same run. */
const DX = 82/118, DY = 40/118;
const mark = `<svg viewBox="0 0 ${2 + DX} ${2 + DY}" aria-hidden="true"><circle cx="${1 + DX}" cy="1" r=".97" fill="${accent}" stroke="${ink}" stroke-width=".06"/><circle cx="1" cy="${1 + DY}" r=".97" fill="${ivory}" stroke="${ink}" stroke-width=".06"/></svg>`;

const browser = await chromium.launch();
try {
  const card = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: SCALE });
  await card.setContent(`<!doctype html><meta charset="utf-8">
<link href="https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@62..125,500..800&display=swap" rel="stylesheet">
<style>
body{margin:0}
.card{position:relative;width:${W}px;height:${H}px;overflow:hidden;background:${ink}}
.card>svg{position:absolute;inset:0}
.lockup{position:absolute;left:72px;top:72px;margin:0;display:flex;align-items:baseline;--t:40px}
/* lock-up C: the mark 1.5 cap heights tall, centred on the capitals, half a disc from the name */
.lockup svg{width:calc(var(--t)*1.184);height:calc(var(--t)*1.028);position:relative;top:calc(var(--t)*.171);margin-right:calc(var(--t)*.439);flex:none}
.wordmark{font:800 var(--t)/1 Archivo;font-stretch:80%;letter-spacing:-.02em;color:${tok('--ink')}}
h1{position:absolute;left:72px;top:150px;max-width:430px;margin:0;font:800 60px/1 Archivo;font-stretch:80%;letter-spacing:-.02em;color:${ivory}}
</style>
<div class="card">
 <svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" aria-hidden="true">${run}</svg>
 <p class="lockup">${mark}<span class="wordmark">Pool Hall</span></p>
 <h1>${LINE}</h1>
</div>`);
  await card.evaluate(() => document.fonts.ready);
  // fonts.check() is true when no face is declared at all, so ask for loaded faces instead
  const loaded = await card.evaluate(async () => (await document.fonts.load('800 60px Archivo')).length > 0);
  if (!loaded) throw new Error('Archivo did not load (the fonts need the network)');
  await card.locator('.card').screenshot({ path: out });
  console.log(`wrote ${out}`);
} finally { await browser.close(); }
