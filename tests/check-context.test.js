// tools/check-context.js must fail on each kind of drift it claims to catch: each case plants one fault in a scratch
// copy of the repo and checks that the run exits 1 naming it, and the boundary cases check what must not be flagged.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appendFileSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const repo = fileURLToPath(new URL('../', import.meta.url));
/** The tracked files plus untracked ones not ignored, so a scratch copy holds what a fresh checkout of this change would. */
const files = spawnSync('git', ['ls-files', '--cached', '--others', '--exclude-standard'], { cwd: repo, encoding: 'utf8' }).stdout.split('\n').filter(Boolean);

/** Run the checker on a fresh copy after `plant` edits it. @param {(dir: string) => void} plant */
function runPlanted(plant) {
  const dir = mkdtempSync(join(tmpdir(), 'context-'));
  try {
    for (const f of files) if (existsSync(join(repo, f))) { mkdirSync(dirname(join(dir, f)), { recursive: true }); copyFileSync(join(repo, f), join(dir, f)); }
    plant(dir);
    const r = spawnSync(process.execPath, [join(dir, 'tools/check-context.js')], { encoding: 'utf8' });
    return { code: r.status, out: r.stdout + r.stderr };
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
const append = (/** @type {string} */ f, /** @type {string} */ s) => (/** @type {string} */ dir) => appendFileSync(join(dir, f), s);

test('the unchanged repo passes', () => { assert.ok(files.includes('AGENTS.md'), 'git ls-files listed the repo'); const r = runPlanted(() => {}); assert.equal(r.code, 0, r.out); });

const faults = /** @type {[string, (dir: string) => void, RegExp][]} */ ([
  ['AGENTS.md routes to a missing .github path', append('AGENTS.md', '\nSee `.github/workflows/gone.yml`.\n'), /AGENTS\.md routes to \.github\/workflows\/gone\.yml/],
  ['AGENTS.md routes to a missing docs path', append('AGENTS.md', '\nSee `docs/gone.md`.\n'), /AGENTS\.md routes to docs\/gone\.md/],
  ['AGENTS.md routes to a missing bare file', append('AGENTS.md', '\nSee `gone.json`.\n'), /routes to gone\.json/],
  ['a path inside a command is missing', append('AGENTS.md', '\nRun `node tools/gone.js <dir>`.\n'), /routes to tools\/gone\.js/],
  ['a rule routes to a missing file', append('.claude/rules/css-motion.md', '\nSee `src/view/gone.js`.\n'), /css-motion\.md routes to src\/view\/gone\.js/],
  ['a skill routes to a missing file', append('.claude/skills/verify/SKILL.md', '\nSee `tests/gone.test.js`.\n'), /verify\/SKILL\.md routes to tests\/gone\.test\.js/],
  ['a ./ path is missing', append('AGENTS.md', '\nSee `./tools/gone.js`.\n'), /routes to tools\/gone\.js/],
  ['a path has the wrong case', append('AGENTS.md', '\nSee `Tools/figures.js`.\n'), /routes to Tools\/figures\.js/],
  ['an npm script with a flag does not exist', append('AGENTS.md', '\nRun `npm run -s gone`.\n'), /names npm run gone/],
  ['an npm script that does not exist', append('AGENTS.md', '\nRun `npm run gone`.\n'), /names npm run gone/],
  ['vocabulary evidence names an identifier the code lost', dir => {
    const f = join(dir, 'src/rules/layout.js'); writeFileSync(f, readFileSync(f, 'utf8').replaceAll('kitchenX', 'kitchenAt'));
  }, /kitchen: src\/rules\/layout\.js no longer has kitchenX/],
  ['a file in tools/ is missing from its INDEX.md', dir => writeFileSync(join(dir, 'tools/new-tool.js'), '// new\n'), /tools\/INDEX\.md does not list new-tool\.js/],
  ['the row of a tool is deleted though another row mentions it', dir => { const f = join(dir, 'tools/INDEX.md'); writeFileSync(f, readFileSync(f, 'utf8').replace(/^- `ai-bench\.js`.*\n/m, '')); }, /tools\/INDEX\.md does not list ai-bench\.js/],
  ['a new folder is missing from its parent INDEX.md', dir => { mkdirSync(join(dir, 'src/physics/extra')); writeFileSync(join(dir, 'src/physics/extra/a.js'), ''); }, /src\/physics\/INDEX\.md does not list extra\//],
  ['an INDEX.md in a subfolder lists a file that is gone', dir => rmSync(join(dir, 'src/rules/games/bank.js')), /src\/rules\/games\/INDEX\.md lists bank\.js, which is not in src\/rules\/games\//],
  ['an INDEX.md names a folder without its slash', dir => { const f = join(dir, 'src/app/INDEX.md'); writeFileSync(f, readFileSync(f, 'utf8').replace('- `ai/`', '- `ai`')); }, /src\/app\/INDEX\.md lists ai, which is not in src\/app\/ \(a folder: write ai\/\)/],
  ['an INDEX.md lists a file twice', append('docs/INDEX.md', '\n- `merging.md`: again.\n'), /docs\/INDEX\.md lists merging\.md twice/],
  ['a required folder has no CONTEXT.md', dir => rmSync(join(dir, 'src/view/CONTEXT.md')), /src\/view\/ has no CONTEXT\.md/],
  ['a required folder has no INDEX.md', dir => rmSync(join(dir, 'tests/INDEX.md')), /tests\/ has no INDEX\.md/],
  ['a subfolder loses its INDEX.md', dir => rmSync(join(dir, 'src/app/ai/INDEX.md')), /src\/app\/ai\/ has no INDEX\.md/],
  ['a new layer folder appears under src/', dir => { mkdirSync(join(dir, 'src/haptics')); writeFileSync(join(dir, 'src/haptics/a.js'), ''); }, /src\/INDEX\.md does not list haptics\//],
  ['an INDEX.md lists two files twice', append('docs/INDEX.md', '\n- `merging.md`: again.\n- `add-a-game.md`: again.\n'), /docs\/INDEX\.md lists add-a-game\.md twice/],
  ['a CONTEXT.md routes to a missing file', append('src/physics/CONTEXT.md', '\nSee `src/physics/gone.js`.\n'), /src\/physics\/CONTEXT\.md routes to src\/physics\/gone\.js/],
  ['an INDEX.md routes to a missing file', append('tests/INDEX.md', '\nSee `tools/gone.js`.\n'), /tests\/INDEX\.md routes to tools\/gone\.js/],
  ['README Layout drops a required folder', dir => { const f = join(dir, 'README.md'); writeFileSync(f, readFileSync(f, 'utf8').replace(/^src\/input\/.*\n/m, '')); }, /README\.md Layout does not list src\/input\//],
  ['README Layout names a path that is gone', dir => { const f = join(dir, 'README.md'); writeFileSync(f, readFileSync(f, 'utf8').replace(/^src\/rng\.js/m, 'src/gone.js')); }, /README\.md Layout lists src\/gone\.js, which does not exist/],
  ['a guide in docs/ routes to a missing file', append('docs/add-a-game.md', '\nSee `src/rules/games/gone.js`.\n'), /add-a-game\.md routes to src\/rules\/games\/gone\.js/],
  ['a guide in docs/ that AGENTS.md does not route to', dir => { writeFileSync(join(dir, 'docs/orphan.md'), '# Orphan\n'); appendFileSync(join(dir, 'docs/INDEX.md'), '\n- `orphan.md`: indexed, not routed.\n'); }, /AGENTS\.md does not route to docs\/orphan\.md/],
  ['tools/INDEX.md lists a tool that is gone', dir => rmSync(join(dir, 'tools/rail-matrix.js')), /tools\/INDEX\.md lists rail-matrix\.js, which is not in tools\//],
  ['a retired label in a CONTEXT.md', dir => {
    const f = join(dir, 'vocabulary.json'), v = JSON.parse(readFileSync(f, 'utf8'));
    v.concepts.find((/** @type {{ id: string }} */ c) => c.id === 'cushion').hiddenLabel = ['bumper'];
    writeFileSync(f, JSON.stringify(v)); appendFileSync(join(dir, 'src/view/CONTEXT.md'), '\nThe bumper.\n');
  }, /src\/view\/CONTEXT\.md:\d+: retired label "bumper"/],
  ['a retired label in the code', dir => {
    const f = join(dir, 'vocabulary.json'), v = JSON.parse(readFileSync(f, 'utf8'));
    v.concepts.find((/** @type {{ id: string }} */ c) => c.id === 'cushion').hiddenLabel = ['bumper'];
    writeFileSync(f, JSON.stringify(v)); appendFileSync(join(dir, 'src/rng.js'), '\n// bumper\n');
  }, /src\/rng\.js:\d+: retired label "bumper"/],
  ['a retired label in a stylesheet under styles/', dir => {
    const f = join(dir, 'vocabulary.json'), v = JSON.parse(readFileSync(f, 'utf8'));
    v.concepts.find((/** @type {{ id: string }} */ c) => c.id === 'cushion').hiddenLabel = ['fender'];
    writeFileSync(f, JSON.stringify(v)); appendFileSync(join(dir, 'styles/components/button.css'), '\n/* fender */\n');
  }, /styles\/components\/button\.css:\d+: retired label "fender"/],
  ['a concept whose label appears only in a stylesheet', dir => {
    const f = join(dir, 'vocabulary.json'), v = JSON.parse(readFileSync(f, 'utf8'));
    v.concepts.push({ id: 'fender', prefLabel: 'fender', definition: 'A planted concept.', scheme: v.concepts[0].scheme });
    writeFileSync(f, JSON.stringify(v)); appendFileSync(join(dir, 'styles/components/button.css'), '\n.fender { color: inherit }\n');
  }, /vocabulary\.json fender: no file under src\/, index\.html or the docs uses any of its labels/],
  ...['guide.js', 'guide.css', 'index.html', 'PLAN.md'].map(name => /** @type {[string, (dir: string) => void, RegExp]} */ ([`a retired label in design-system/${name}`, dir => {
    const f = join(dir, 'vocabulary.json'), v = JSON.parse(readFileSync(f, 'utf8'));
    v.concepts.find((/** @type {{ id: string }} */ c) => c.id === 'cushion').hiddenLabel = ['fender'];
    writeFileSync(f, JSON.stringify(v)); appendFileSync(join(dir, 'design-system', name), '\n/* fender */\n');
  }, new RegExp(`design-system/${name.replace('.', '\\.')}:\\d+: retired label "fender"`)])),
  ['a concept whose label appears only in the design-system guide', dir => {
    const f = join(dir, 'vocabulary.json'), v = JSON.parse(readFileSync(f, 'utf8'));
    v.concepts.push({ id: 'fender', prefLabel: 'fender', definition: 'A planted concept.', scheme: v.concepts[0].scheme });
    writeFileSync(f, JSON.stringify(v)); appendFileSync(join(dir, 'design-system/PLAN.md'), '\nThe fender.\n');
  }, /vocabulary\.json fender: no file under src\/, index\.html or the docs uses any of its labels/],
]);
for (const [name, plant, expect] of faults) test(`fails when ${name}`, () => {
  const r = runPlanted(plant); assert.equal(r.code, 1, r.out); assert.match(r.out, expect);
});

test("the guide's CONTEXT.md is a folder doc: a label there counts as a use, and a retired one is reported once", () => {
  const plant = (/** @type {'prefLabel' | 'hiddenLabel'} */ kind) => runPlanted(dir => {
    const f = join(dir, 'vocabulary.json'), v = JSON.parse(readFileSync(f, 'utf8'));
    if (kind === 'prefLabel') v.concepts.push({ id: 'fender', prefLabel: 'fender', definition: 'A planted concept.', scheme: v.concepts[0].scheme });
    else v.concepts.find((/** @type {{ id: string }} */ c) => c.id === 'cushion').hiddenLabel = ['fender'];
    writeFileSync(f, JSON.stringify(v)); appendFileSync(join(dir, 'design-system/CONTEXT.md'), '\nThe fender.\n');
  });
  assert.doesNotMatch(plant('prefLabel').out, /vocabulary\.json fender/);
  assert.equal(plant('hiddenLabel').out.match(/design-system\/CONTEXT\.md:\d+: retired label "fender"/g)?.length, 1);
});

test('text that is not a repo path is not a route', () => {
  const r = runPlanted(append('AGENTS.md', [
    '', 'Push to `origin/main` or `origin/claude/<topic>`; name a test `tests/<name>.test.js`; see `SKILL.md` and `Node.js`.',
    'Speeds in `8 m/s`, odds `50/50`, `application/json`, `@types/node`, `$HOME/x.js`, `http://localhost:3000/doc.html`,',
    '`/mnt/elsewhere/gone/`, `~/gone.md`, `../gone.md`, `npm run -s verify`.', '```', 'tools/gone.js in a fenced block', '```', ''].join('\n')));
  assert.equal(r.code, 0, r.out);
});

test('a dotfile in tools/ (.DS_Store) is not a tool', () => { const r = runPlanted(dir => writeFileSync(join(dir, 'tools/.DS_Store'), '')); assert.equal(r.code, 0, r.out); });

test('in an INDEX.md, a bullet that does not open with a backticked name, and a fenced block, are not rows', () => {
  const r = runPlanted(append('docs/INDEX.md', '\n- plain prose, naming `gone.js` later\n```\n- `gone.js`: in a fence\n```\n'));
  assert.equal(r.code, 0, r.out);
});
