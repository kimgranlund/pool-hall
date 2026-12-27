// The linter (.oxlintrc.json) must catch each fault it is there for, the type-aware ones included: they come from a
// second program, and a run without it, or with a rule list it no longer reads, would pass everything.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SCRIPT = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).scripts.lint;

/** Lint planted files with the repo's own command and config; returns "path rule" for each finding.
 * @param {Record<string, string>} files */
function lint(files) {
  const dir = mkdtempSync(join(tmpdir(), 'lint-'));
  try {
    for (const d of ['src', 'tests', 'tools']) mkdirSync(join(dir, d));
    for (const f of ['.oxlintrc.json', 'tsconfig.json', 'tests/tsconfig.json']) copyFileSync(join(ROOT, f), join(dir, f));
    symlinkSync(join(ROOT, 'node_modules'), join(dir, 'node_modules'));
    for (const [f, text] of Object.entries(files)) { mkdirSync(dirname(join(dir, f)), { recursive: true }); writeFileSync(join(dir, f), text); }
    const [bin, ...args] = SCRIPT.split(' ');
    const run = spawnSync(join(ROOT, 'node_modules/.bin', bin), [...args, '--format=json'], { cwd: dir, encoding: 'utf8' });
    const found = JSON.parse(run.stdout).diagnostics.map((/** @type {{ code: string, filename: string }} */ d) => `${d.filename} ${d.code.replace(/^.*\((.+)\)$/, '$1')}`).sort();
    assert.equal(run.status === 0, found.length === 0, run.stderr);
    return found;
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

const CLEAN = 'export async function save() { await Promise.resolve(); }\n';
const FLOATING = `${CLEAN}export function run() { save(); }\n`;

test('lint: clean files pass, so a finding below comes from its planted fault', () => {
  assert.deepEqual(lint({ 'src/app/a.js': CLEAN, 'tests/a.test.js': CLEAN, 'tools/a.js': CLEAN }), []);
});

test('lint: each planted fault is caught', () => {
  assert.deepEqual(lint({
    'src/app/floating.js': FLOATING,
    'src/app/misused.js': `${CLEAN}export const wait = (/** @type {number[]} */ a) => a.forEach(save);\n`,
    'src/app/switch.js': "export function f(/** @type {'a' | 'b'} */ x) { switch (x) { case 'a': return 1; } return 0; }\n",
    'src/app/any.js': 'export const f = (/** @type {any} */ x) => x.y;\n',
    'src/physics/any.js': 'export const f = (/** @type {any} */ x) => x.y;\n',
    'src/app/plain.js': 'export function f(/** @type {number} */ x) { x = x; return x === x; }\n',
    'tests/unused.test.js': 'const unused = 1;\nexport const f = (/** @type {number} */ a, /** @type {string} */ b) => a == b;\n',
    'tests/floating.test.js': FLOATING,
    'tools/floating.js': FLOATING,
  }), [
    'src/app/floating.js no-floating-promises',
    'src/app/misused.js no-misused-promises',
    'src/app/plain.js no-self-assign',
    'src/app/plain.js no-self-compare',
    'src/app/switch.js switch-exhaustiveness-check',
    'src/physics/any.js no-unsafe-member-access',
    'src/physics/any.js no-unsafe-return',
    'tests/floating.test.js no-floating-promises',
    'tests/unused.test.js eqeqeq',
    'tests/unused.test.js no-unused-vars',
    'tools/floating.js no-floating-promises',
  ]);
});

// the exemption reaches an unawaited subtest too: there Node's runner is the check, which cancels it and fails its parent
test('lint: a test() may go unawaited; any other promise beside it may not', () => {
  const file = (/** @type {string} */ body) => `import { test } from 'node:test';\n${CLEAN}${body}\n`;
  assert.deepEqual(lint({
    'tests/ok.test.js': file("test('a', async t => { await t.test('b', () => {}); });"),
    'tests/promise.test.js': file("test('a', () => { save(); });"),
  }), ['tests/promise.test.js no-floating-promises']);
});

test('types: the list of headless tests left out of the type check only shrinks', () => {
  const { exclude } = JSON.parse(readFileSync(join(ROOT, 'tests/tsconfig.json'), 'utf8'));
  for (const f of exclude) assert.ok(existsSync(join(ROOT, 'tests', f)), `${f} is gone: take it off the list`);
  assert.ok(exclude.length <= 22, 'type the new test instead of leaving it out; lower this number when a file leaves the list');
});

test('lint: a second config in a folder changes nothing', () => {
  assert.deepEqual(lint({ 'src/app/.oxlintrc.json': '{ "rules": { "no-unused-vars": "off" } }', 'src/app/a.js': 'const unused = 1;\n' }), ['src/app/a.js no-unused-vars']);
});
