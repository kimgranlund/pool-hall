// Fill the engine figures the write-up and the page below the game quote from the code, or check they match.
//   node tools/doc-figures.js           check: exit 1 listing every stale figure
//   node tools/doc-figures.js --write   rewrite both pages (timings included)
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { figures, breakTiming, charts } from './figures.js';
import { fillCharts } from './charts.js';

const root = fileURLToPath(new URL('../', import.meta.url));
/** The pages that quote figures: the write-up, and the page below the game. */
export const PAGES = ['doc.html', 'index.html'];
const write = process.argv.includes('--write');

/**
 * Fill the page's figures and charts from the code. Returns the new page and every finding: figures and charts the
 * code does not compute (unknown), ones whose copy differs (stale), and ones computed but not used.
 * Timings (keys starting t-) are filled only when write is set, and never counted stale.
 * @param {string} doc @param {Record<string, string>} want @param {Record<string, import('./charts.js').Chart>} specs @param {boolean} write
 */
export function checkDoc(doc, want, specs, write) {
  /** @type {string[]} */ const stale = [], unknown = [];
  let out = doc.replace(/<span data-fig="([^"]+)">([^<]*)<\/span>/g, (m, key, have) => {
    if (key.startsWith('t-') && !write) return m;           // timings: recorded, never checked
    if (!(key in want)) { unknown.push(key); return m; }
    if (have !== want[key]) stale.push(`${key}: page says ${have}, code gives ${want[key]}`);
    return `<span data-fig="${key}">${want[key]}</span>`;
  });
  const ch = fillCharts(out, specs); out = ch.doc;
  for (const k of ch.stale) stale.push(`chart ${k}: the page's copy differs from what the engine draws`);
  for (const k of ch.unknown) unknown.push('chart ' + k);
  const used = new Set([...out.matchAll(/data-fig="([^"]+)"/g)].map(m => m[1]));
  return { doc: out, stale, unknown, unused: Object.keys(want).filter(k => !used.has(k)), unusedCharts: ch.unused, figures: used.size, charts: Object.keys(specs).length - ch.unused.length };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const want = figures();
  if (write) {
    const t = breakTiming();
    Object.assign(want, { 't-break-play': t.play.toFixed(1), 't-break-ms': String(Math.round(t.ms/10)*10), 't-break-share': String(Math.round(t.share*100)), 't-break-worst': String(Math.round(t.worst)) });
  }
  const unused = new Set(), unusedCharts = new Set(), specs = charts();
  let stale = false;
  PAGES.forEach((page, i) => {
    const r = checkDoc(readFileSync(root + page, 'utf8'), want, specs, write);
    if (r.unknown.length) { console.error(`${page} names figures or charts the code does not compute:`, r.unknown.join(', ')); process.exit(1); }
    // unused: on no page
    for (const [all, here] of /** @type {const} */ ([[unused, r.unused], [unusedCharts, r.unusedCharts]])) {
      if (!i) here.forEach(k => all.add(k)); else for (const k of all) if (!here.includes(k)) all.delete(k);
    }
    if (write) { writeFileSync(root + page, r.doc); console.log(r.stale.length ? `updated ${r.stale.length} figures and charts in ${page}:\n  ${r.stale.join('\n  ')}` : `${page} already current`); }
    else if (r.stale.length) { stale = true; console.error(`${page} is stale (run npm run docs):\n  ${r.stale.join('\n  ')}`); }
    else console.log(`${page}: ${r.figures} figures and ${r.charts} charts match the code`);
  });
  if (unused.size) console.warn('computed but not quoted:', [...unused].join(', '));
  if (unusedCharts.size) console.warn('charts computed but not drawn:', [...unusedCharts].join(', '));
  if (stale) process.exit(1);
}
