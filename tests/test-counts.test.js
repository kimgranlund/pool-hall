// The record of a test run (tools/test-counts.js) that tools/doc-figures.js reads instead of running the files again:
// it must count what the runner counts, and never stand for a run on other code, a partial run or a failing one.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { notCounted, readCounts, wholeRun } from '../tools/test-counts.js';
import { countFault } from '../tools/doc-figures.js';

const REPORTER = new URL('../tools/test-counts.js', import.meta.url).href;
const ONE = "import { test } from 'node:test';\nimport { N } from '../src/n.js';\nfor (let i = 0; i < N; i++) test('looped ' + i, async t => { await t.test('nested, not counted', () => {}); });\n";

/** A small checkout with two passing test files: one of 3 checks, one of 1. */
function repo(t) {
  const dir = mkdtempSync(tmpdir() + '/test-counts-') + '/';
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(dir + 'src'); mkdirSync(dir + 'tests');
  writeFileSync(dir + 'package.json', '{ "type": "module" }');
  writeFileSync(dir + 'src/n.js', 'export const N = 3;\n');
  writeFileSync(dir + 'tests/one.test.js', ONE);
  writeFileSync(dir + 'tests/helpers.js', "import { test } from 'node:test';\nexport const check = name => test(name, () => {});\n");
  writeFileSync(dir + 'tests/two.test.js', "import { check } from './helpers.js';\ncheck('made in a helper, as tests/helpers.js does');\n");
  return dir;
}
/** Run the checkout's tests through the reporter; its output is the record. */
function record(dir, ...options) {
  const env = { ...process.env }; delete env.NODE_TEST_CONTEXT; delete env.NODE_OPTIONS;   // a run of its own, not a child of this one
  return spawnSync(process.execPath, ['--test', '--test-reporter=' + REPORTER, ...options, 'tests/one.test.js', 'tests/two.test.js'], { cwd: dir, encoding: 'utf8', env }).stdout;
}

test('a whole green run records its top-level checks per file, and an unchanged checkout reads them back', t => {
  const dir = repo(t), rec = record(dir);
  assert.deepEqual(readCounts(dir, rec, ['one', 'two']), { one: 3, two: 1 });
});

test('a record is refused once the code, a test, a tool or the setup changes, or a file comes or goes', t => {
  const dir = repo(t), rec = record(dir);
  const now = () => readCounts(dir, rec, ['one', 'two']);
  const edits = { 'src/n.js': 'export const N = 4;\n', 'tests/one.test.js': ONE + '// edited\n', 'package.json': '{ "type": "module", "private": true }' };
  for (const [f, body] of Object.entries(edits)) {
    const was = readFileSync(dir + f, 'utf8');
    writeFileSync(dir + f, body); assert.equal(now(), null, `${f} edited`);
    writeFileSync(dir + f, was); assert.ok(now(), `${f} restored`);
  }
  mkdirSync(dir + 'tools');
  writeFileSync(dir + 'tools/new.js', ''); assert.equal(now(), null, 'a tool added');
  rmSync(dir + 'tools/new.js'); assert.ok(now());
  rmSync(dir + 'tests/two.test.js'); assert.equal(now(), null, 'a test file removed');
});

test('a run with a failing check, a file that did not run, or a run cut short is refused', t => {
  const dir = repo(t);
  assert.equal(readCounts(dir, record(dir), ['one', 'three']), null, 'three never ran');
  assert.equal(readCounts(dir, '', ['one']), null, 'an empty record');
  assert.equal(readCounts(dir, record(dir).slice(0, 40), ['one']), null, 'half a record');
  writeFileSync(dir + 'tests/two.test.js', "import { test } from 'node:test';\ntest('ok', () => {});\ntest('bad', () => { throw Error('no'); });\n");
  const rec = record(dir);
  assert.equal(readCounts(dir, rec, ['one', 'two']), null, 'two has a failing check');
  assert.deepEqual(readCounts(dir, rec, ['one']), { one: 3 }, 'one still ran green');
  assert.deepEqual(notCounted(rec, ['one', 'two', 'three']), ['two', 'three'], 'the failure names the files');
  writeFileSync(dir + 'tests/two.test.js', "import { before } from 'node:test';\nbefore(() => {});\n");   // the hook makes the runner report the file
  const none = record(dir);
  assert.deepEqual(JSON.parse(none).counts.two, { checks: 0, ok: true }, 'two passed with no checks');
  assert.equal(readCounts(dir, none, ['one', 'two']), null, 'two holds no checks');
  assert.match(countFault(0, none, ['one', 'two']), /passed .* no checks reported by tests\/two\.test\.js \(/);
  assert.match(countFault(1, rec, ['one', 'two']), /exit 1, failed or without checks: tests\/two\.test\.js;/);
  assert.match(countFault(0, '', ['one', 'two']), /a file changed while they ran$/);
  writeFileSync(dir + 'tests/two.test.js', "import { test } from 'node:test';\ntest('ok', () => {});\nprocess.on('exit', () => { process.exitCode = 3; });\n");
  assert.equal(readCounts(dir, record(dir), ['one', 'two']), null, 'two exits badly after its check passed');
});

test('a run that leaves checks out, or whose code changes under it, writes no record', t => {
  const dir = repo(t);
  assert.equal(record(dir, '--test-name-pattern=looped 1'), '');
  writeFileSync(dir + 'tests/two.test.js', "import { test } from 'node:test';\nimport { writeFileSync } from 'node:fs';\ntest('edits the code', () => writeFileSync('src/n.js', 'export const N = 5;'));\n");
  assert.equal(record(dir), '');
  assert.equal(wholeRun(['--test', '--test-reporter=spec', '--test-reporter-destination', 'stdout']), true);
  assert.equal(wholeRun(['--test', '--test-shard=1/2']), false);
  assert.equal(wholeRun(['--test'], '--test-skip-pattern=x'), false);
});

test('npm test writes the record tools/doc-figures.js reads, over every headless test file', () => {
  const root = fileURLToPath(new URL('../', import.meta.url));
  const { scripts } = JSON.parse(readFileSync(root + 'package.json', 'utf8'));
  assert.match(scripts.test, /--test-reporter=\.\/tools\/test-counts\.js --test-reporter-destination=\.test-counts\.json "tests\/\*\.test\.js"$/);
  assert.ok(scripts.verify.indexOf('npm test') < scripts.verify.indexOf('doc-figures'), 'the run comes before the check that reads it');
});
