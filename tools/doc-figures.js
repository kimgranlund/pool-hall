// Fill the write-up's engine figures and check counts from the code, or check they match.
//   node tools/doc-figures.js           check: exit 1 listing every stale figure
//   node tools/doc-figures.js --write   rewrite doc.html (timings included)
import { readFileSync, writeFileSync } from 'node:fs';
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
  return Object.fromEntries(Object.entries(out).map(([k, v]) => [k, String(v)]));
}

const want = { ...figures(), ...counts() };
if (write) {
  const t = breakTiming();
  Object.assign(want, { 't-break-play': t.play.toFixed(1), 't-break-ms': String(Math.round(t.ms/10)*10), 't-break-share': String(Math.round(t.share*100)), 't-break-worst': String(Math.round(t.worst)) });
}
let doc = readFileSync(docPath, 'utf8');
const stale = [], unknown = new Set();
doc = doc.replace(/<span data-fig="([^"]+)">([^<]*)<\/span>/g, (m, key, have) => {
  if (key.startsWith('t-') && !write) return m;           // timings: recorded, never checked
  if (!(key in want)) { unknown.add(key); return m; }
  if (have !== want[key]) stale.push(`${key}: page says ${have}, code gives ${want[key]}`);
  return `<span data-fig="${key}">${want[key]}</span>`;
});
const ch = fillCharts(doc, charts()); doc = ch.doc;
for (const k of ch.stale) stale.push(`chart ${k}: the page's copy differs from what the engine draws`);
for (const k of ch.unknown) unknown.add('chart ' + k);
if (ch.unused.length) console.warn('charts computed but not drawn:', ch.unused.join(', '));
const used = new Set([...doc.matchAll(/data-fig="([^"]+)"/g)].map(m => m[1]));
const unused = Object.keys(want).filter(k => !used.has(k));
if (unknown.size) { console.error('doc.html names figures the code does not compute:', [...unknown].join(', ')); process.exit(1); }
if (unused.length) console.warn('computed but not quoted:', unused.join(', '));
if (write) { writeFileSync(docPath, doc); console.log(stale.length ? `updated ${stale.length} figures:\n  ${stale.join('\n  ')}` : 'doc.html already current'); }
else if (stale.length) { console.error(`doc.html is stale (run npm run docs):\n  ${stale.join('\n  ')}`); process.exit(1); }
else console.log(`doc.html: ${used.size} figures and ${Object.keys(charts()).length - ch.unused.length} charts match the code`);
