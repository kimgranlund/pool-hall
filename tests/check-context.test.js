// tools/check-context.js must fail on each kind of drift it claims to catch: each case plants one fault in a scratch
// copy of the repo and checks that the run exits 1 naming it, and the boundary cases check what must not be flagged.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appendFileSync, cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const repo = fileURLToPath(new URL('../', import.meta.url));
const SKIP = new Set(['node_modules', '.git']);

/** Run the checker on a fresh copy after `plant` edits it. @param {(dir: string) => void} plant */
function runPlanted(plant) {
  const dir = mkdtempSync(join(tmpdir(), 'context-'));
  try {
    cpSync(repo, dir, { recursive: true, filter: src => !SKIP.has(src.slice(repo.length).split(/[\\/]/)[0]) });
    plant(dir);
    const r = spawnSync(process.execPath, [join(dir, 'tools/check-context.js')], { encoding: 'utf8' });
    return { code: r.status, out: r.stdout + r.stderr };
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
const append = (/** @type {string} */ f, /** @type {string} */ s) => (/** @type {string} */ dir) => appendFileSync(join(dir, f), s);

test('the unchanged repo passes', () => { const r = runPlanted(() => {}); assert.equal(r.code, 0, r.out); });

const faults = /** @type {[string, (dir: string) => void, RegExp][]} */ ([
  ['AGENTS.md routes to a missing .github path', append('AGENTS.md', '\nSee `.github/workflows/gone.yml`.\n'), /AGENTS\.md routes to \.github\/workflows\/gone\.yml/],
  ['AGENTS.md routes to a missing docs path', append('AGENTS.md', '\nSee `docs/gone.md`.\n'), /AGENTS\.md routes to docs\/gone\.md/],
  ['AGENTS.md routes to a missing bare file', append('AGENTS.md', '\nSee `gone.json`.\n'), /routes to gone\.json/],
  ['a path inside a command is missing', append('AGENTS.md', '\nRun `node tools/gone.js <dir>`.\n'), /routes to tools\/gone\.js/],
  ['a rule routes to a missing file', append('.claude/rules/css-motion.md', '\nSee `src/view/gone.js`.\n'), /css-motion\.md routes to src\/view\/gone\.js/],
  ['a skill routes to a missing file', append('.claude/skills/verify/SKILL.md', '\nSee `tests/gone.test.js`.\n'), /verify\/SKILL\.md routes to tests\/gone\.test\.js/],
  ['an npm script that does not exist', append('AGENTS.md', '\nRun `npm run gone`.\n'), /names npm run gone/],
  ['vocabulary evidence names an identifier the code lost', dir => {
    const f = join(dir, 'src/rules/layout.js'); writeFileSync(f, readFileSync(f, 'utf8').replaceAll('kitchenX', 'kitchenAt'));
  }, /kitchen: src\/rules\/layout\.js no longer has kitchenX/],
  ['a retired label in the code', dir => {
    const f = join(dir, 'vocabulary.json'), v = JSON.parse(readFileSync(f, 'utf8'));
    v.concepts.find((/** @type {{ id: string }} */ c) => c.id === 'cushion').hiddenLabel = ['bumper'];
    writeFileSync(f, JSON.stringify(v)); appendFileSync(join(dir, 'src/rng.js'), '\n// bumper\n');
  }, /src\/rng\.js:\d+: retired label "bumper"/],
]);
for (const [name, plant, expect] of faults) test(`fails when ${name}`, () => {
  const r = runPlanted(plant); assert.equal(r.code, 1, r.out); assert.match(r.out, expect);
});

test('placeholders, paths outside the repo and code tokens are not routes', () => {
  const r = runPlanted(append('AGENTS.md', '\nPush to `claude/<topic>`; see `/mnt/elsewhere/gone/`, `var(--name)`, `path#identifier`, `*_API_KEY`.\n'));
  assert.equal(r.code, 0, r.out);
});
