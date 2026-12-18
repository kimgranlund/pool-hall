// Fill the write-up's engine figures and check counts from the code, or check they match.
//   node tools/doc-figures.js           check: exit 1 listing every stale figure
//   node tools/doc-figures.js --write   rewrite doc.html (timings included)
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { figures, breakTiming, charts } from './figures.js';
import { fillCharts } from './charts.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const docPath = root + 'doc.html';
const write = process.argv.includes('--write');

/** Checks per test file, counted from the node --test TAP output. */
function counts() {
  /** @type {Record<string, number>} */ const out = {};
  for (const f of ['physics', 'golden', 'pockets', 'rules', 'match', 'controller', 'input', 'shot', 'boundaries']) {
    const tap = execFileSync(process.execPath, ['--test', '--test-reporter=tap', `tests/${f}.test.js`], { cwd: root, encoding: 'utf8' });
    const fail = tap.match(/^not ok \d+/gm);
    if (fail) throw new Error(`tests/${f}.test.js has ${fail.length} failing checks; fix them before documenting counts`);
    out['n-' + f] = (tap.match(/^ok \d+/gm) || []).length;
  }
  out['n-total'] = Object.values(out).reduce((a, b) => a + b, 0);
  out['n-browser'] = browserTests(root + 'tests/browser/');   // after the sum: n-total is the headless checks only
  return Object.fromEntries(Object.entries(out).map(([k, v]) => [k, String(v)]));
}

/**
 * Browser tests, counted from the source, since running them needs Chromium: each top-level `test(` call in a
 * `*.test.js` file. A `test.skip` or `test.only` is not counted, nor is a test inside a loop or a block.
 * @param {string} dir
 */
export function browserTests(dir) {
  return readdirSync(dir).filter(f => f.endsWith('.test.js')).reduce((n, f) => n + (readFileSync(dir + f, 'utf8').match(/^test\(/gm) || []).length, 0);
}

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
  const want = { ...figures(), ...counts() };
  if (write) {
    const t = breakTiming();
    Object.assign(want, { 't-break-play': t.play.toFixed(1), 't-break-ms': String(Math.round(t.ms/10)*10), 't-break-share': String(Math.round(t.share*100)), 't-break-worst': String(Math.round(t.worst)) });
  }
  const r = checkDoc(readFileSync(docPath, 'utf8'), want, charts(), write);
  if (r.unknown.length) { console.error('doc.html names figures or charts the code does not compute:', r.unknown.join(', ')); process.exit(1); }
  if (r.unused.length) console.warn('computed but not quoted:', r.unused.join(', '));
  if (r.unusedCharts.length) console.warn('charts computed but not drawn:', r.unusedCharts.join(', '));
  if (write) { writeFileSync(docPath, r.doc); console.log(r.stale.length ? `updated ${r.stale.length} figures and charts:\n  ${r.stale.join('\n  ')}` : 'doc.html already current'); }
  else if (r.stale.length) { console.error(`doc.html is stale (run npm run docs):\n  ${r.stale.join('\n  ')}`); process.exit(1); }
  else console.log(`doc.html: ${r.figures} figures and ${r.charts} charts match the code`);
}
