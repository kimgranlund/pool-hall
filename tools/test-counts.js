// How many checks each test file ran, recorded by the run itself, so the write-up's check (tools/doc-figures.js)
// can quote them without running the files a second time. As a node --test reporter it writes one JSON record:
//   npm test   writes it to .test-counts.json (not in git), beside the normal output
// The record names the code it ran on (fingerprint). readCounts takes a record only when that is still the code on
// disk, every file asked for ran whole and nothing in it failed; anything else is null, and the caller runs the files.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { basename, join } from 'node:path';

export const COUNTS_FILE = '.test-counts.json';
/** What can change how many checks a file runs: the code, the tests, the tools they import, and the setup. */
const INPUTS = ['src', 'tests', 'tools', 'package.json', 'package-lock.json'];
/** Node options that leave every check in the run. Any other (a name pattern, a shard) may drop some, so no record. */
const WHOLE_RUN = /^--test(-reporter(-destination)?(=.*)?)?$/;

/** @typedef {{ fingerprint: string, counts: Record<string, { checks: number, ok: boolean }> }} Counts */

/** A hash of the Node version and every file under INPUTS, by path and content. @param {string} root */
export function fingerprint(root) {
  const h = createHash('sha256').update(process.version);
  const add = (/** @type {string} */ rel) => { const body = readFileSync(join(root, rel)); h.update(`\n${rel}\n${body.length}\n`).update(body); };
  for (const input of INPUTS) {
    if (!existsSync(join(root, input))) continue;
    if (/\.json$/.test(input)) { add(input); continue; }
    const files = readdirSync(join(root, input), { recursive: true, withFileTypes: true }).filter(e => e.isFile());
    for (const f of files.map(e => join(e.parentPath, e.name).slice(join(root, '/').length)).sort()) add(f);
  }
  return h.digest('hex');
}

/** Whether these Node options run every check of the files named. @param {string[]} execArgv @param {string} [nodeOptions] */
export function wholeRun(execArgv, nodeOptions = '') {
  const options = execArgv.filter((a, i) => !/^--test-reporter(-destination)?$/.test(execArgv[i - 1] ?? ''));   // drop the values given after a space
  return options.every(a => WHOLE_RUN.test(a)) && !/--test/.test(nodeOptions);
}

/**
 * The recorded counts for these test files (`physics` for tests/physics.test.js), or null when the record cannot
 * stand for a run now. @param {string} root @param {string} text the record @param {string[]} names
 * @returns {Record<string, number> | null}
 */
export function readCounts(root, text, names) {
  /** @type {Counts} */ let rec;
  try { rec = JSON.parse(text); } catch { return null; }   // none, or a run cut short
  if (!rec?.counts || rec.fingerprint !== fingerprint(root)) return null;
  if (notCounted(text, names).length) return null;
  return Object.fromEntries(names.map(n => [n, rec.counts[n].checks]));
}

/** The files among these that failed, did not finish or held no checks in the recorded run; none are named when the record cannot be read. @param {string} text @param {string[]} names */
export function notCounted(text, names) {
  /** @type {Counts | null} */ let rec;
  try { rec = JSON.parse(text); } catch { return []; }
  return names.filter(n => { const c = rec?.counts?.[n]; return !(c && c.ok && c.checks > 0); });
}

/** The reporter: top-level checks per file, written once, when the run ends. @param {AsyncIterable<any>} source */
export default async function* testCounts(source) {
  const root = process.cwd(), before = wholeRun(process.execArgv, process.env.NODE_OPTIONS) ? fingerprint(root) : null;
  /** @type {Counts['counts']} */ const counts = {};
  /** @type {Set<string>} */ const broken = new Set();
  const nameOf = (/** @type {string} */ file) => basename(file, '.test.js');
  for await (const { type, data } of source) {
    // Counted from each file's own summary: an event's `file` is where test() was called, tests/helpers.js for check().
    if (type === 'test:summary' && data.file) counts[nameOf(data.file)] = { checks: data.counts.topLevel, ok: data.success };
    // A file that exits badly after its checks passed fails under its own name, and its summary still says success.
    else if (type === 'test:fail' && data.nesting === 0) broken.add(nameOf(data.name));
  }
  for (const f of broken) if (counts[f]) counts[f].ok = false;
  if (before && before === fingerprint(root)) yield JSON.stringify({ fingerprint: before, counts }) + '\n';   // code edited mid-run: no record
}
