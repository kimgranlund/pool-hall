// Fill the write-up's engine figures and check counts from the code, or check they match.
//   node tools/doc-figures.js           check: exit 1 listing every stale figure
//   node tools/doc-figures.js --write   rewrite doc.html (timings included)
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { figures, breakTiming, charts } from './figures.js';
import { fillCharts } from './charts.js';
import { COUNTS_FILE, notCounted, readCounts } from './test-counts.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const docPath = root + 'doc.html';
const write = process.argv.includes('--write');

const SUITES = ['physics', 'golden', 'pockets', 'rules', 'match', 'controller', 'input', 'shot', 'boundaries'];

/** Checks per test file: from the last `npm test` when it ran whole on this very code, else by running the files now. */
function counts() {
  const record = root + COUNTS_FILE;
  const ran = readCounts(root, existsSync(record) ? readFileSync(record, 'utf8') : '', SUITES) ?? runSuites();
  /** @type {Record<string, number>} */ const out = {};
  for (const f of SUITES) out['n-' + f] = ran[f];
  out['n-total'] = Object.values(out).reduce((a, b) => a + b, 0);
  out['n-browser'] = browserTests(root + 'tests/browser/');   // after the sum: n-total is the headless checks only
  return Object.fromEntries(Object.entries(out).map(([k, v]) => [k, String(v)]));
}

/** Run the counted files and read the same record from the run's output. */
function runSuites() {
  console.log(`no usable ${COUNTS_FILE} from npm test; running the ${SUITES.length} counted test files`);
  const env = { ...process.env }; delete env.NODE_OPTIONS; delete env.NODE_TEST_CONTEXT;   // a whole run of its own
  const r = spawnSync(process.execPath, ['--test', '--test-reporter=./tools/test-counts.js', ...SUITES.map(f => `tests/${f}.test.js`)], { cwd: root, encoding: 'utf8', env });
  const got = r.status === 0 ? readCounts(root, r.stdout, SUITES) : null;
  if (got) return got;
  throw new Error(countFault(r.status, r.stdout, SUITES) + '\n' + r.stderr);
}

/** Why a run's checks could not be counted, naming the files. @param {number | null} status @param {string} text its record @param {string[]} names */
export function countFault(status, text, names) {
  const files = notCounted(text, names).map(f => `tests/${f}.test.js`).join(', ');
  if (status !== 0) return `could not count the checks: node --test exit ${status}${files ? `, failed or without checks: ${files}` : ''}; run npm test and fix it before documenting counts`;
  if (!files) return 'the tests passed but could not be counted: a file changed while they ran';
  return `the tests passed but could not be counted: no checks reported by ${files} (Node 22.12 or later reports them; this is ${process.version})`;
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
