// The public site (.github/workflows/pages.yml) holds every file the design system pages load or link to. The test runs
// the workflow's own assembly step in a copy of the repo, so the step and this check cannot drift apart, and plants the
// faults it must catch. It reads the source text: a path put together from parts is seen only when a part is itself a
// file name (`'doc.html'`), not when the name is computed (`'src/view/' + id + '.js'`).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { appendFileSync, cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, posix } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
/** The guide's checks run in Node; no page loads them, so what they import is not the site's. */
const NODE_ONLY = /\bfrom ['"](?:node:|playwright)/;

/** The assembly step's script, as the runner would run it. */
function assembly() {
  const lines = readFileSync(join(root, '.github/workflows/pages.yml'), 'utf8').split('\n');
  const from = lines.findIndex(l => l.trim() === '- name: Assemble the site');
  assert.ok(from >= 0 && lines[from + 1]?.trim() === 'run: |', 'pages.yml: the assembly step');
  const body = lines.slice(from + 2), end = body.findIndex(l => l.trim() && !l.startsWith(' '.repeat(10)));
  return body.slice(0, end < 0 ? undefined : end).map(l => l.slice(10)).join('\n');
}

/** Files a guide file names by a relative path (not a `[href="…"]` selector). @param {string} file @param {string} text */
function references(file, text) {
  const found = [...text.matchAll(/(?<!\[)\b(?:href|src)=\\?["']([^"'\\#?$]+)/g), ...text.matchAll(/["'`](\.\.?\/[^"'`\s#?$]*)["'`#?]/g),
    ...text.matchAll(/url\(["']?([^"')#]+)/g), ...text.matchAll(/\bfetch\(["'`]([^"'`#?$]+)/g)].map(m => m[1]);
  return found.filter(ref => !/^(?:[a-z]+:|\/\/)/.test(ref)).map(ref => {
    if (ref.startsWith('/')) return ref;   // absolute: never on the site, which is not at the root of its host
    const path = posix.join(posix.dirname(file), ref);
    return path === '.' || path === './' ? 'index.html' : path.endsWith('/') ? path + 'index.html' : path;
  });
}

/**
 * Assembles the site in a copy of the repo and lists what its guide pages name and the site lacks.
 * @param {{ script?: string, plant?: (dir: string) => void }} [fault]
 */
function check({ script = assembly(), plant } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'site-'));
  try {
    for (const name of readdirSync(root)) {
      if (!['node_modules', '.git', '_site'].includes(name)) cpSync(join(root, name), join(dir, name), { recursive: true });
    }
    plant?.(dir);
    execFileSync('bash', ['-e', '-c', script], { cwd: dir, stdio: 'pipe' });
    const site = join(dir, '_site'), missing = new Set(), seen = new Set();
    for (const name of readdirSync(join(site, 'design-system')).filter(f => /\.(?:html|js|css)$/.test(f))) {
      const file = 'design-system/' + name, text = readFileSync(join(site, file), 'utf8');
      if (NODE_ONLY.test(text)) continue;
      const named = references(file, text);
      // A bare file name in quotes that is a file of the repo: the pages join these to '../' when they fetch.
      for (const [, path] of text.matchAll(/["'`]([\w-][\w./-]*\.(?:html|css|js|json|svg|png))["'`]/g)) if (existsSync(join(dir, path))) named.push(path);
      for (const path of named) {
        seen.add(path);
        if (path.startsWith('/') || !existsSync(join(site, path))) missing.add(`${file} -> ${path}`);
      }
    }
    return { missing: [...missing], seen };
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

test('the published site holds every file the design system pages load or link to', () => {
  const { missing, seen } = check();
  assert.deepEqual(missing, [], 'add these to the assembly step in pages.yml');
  for (const path of ['tokens.json', 'index.html', 'doc.html', 'styles/shared.css', 'src/main.js', 'docs/brand.md']) assert.ok(seen.has(path), `the scan finds ${path}`);
});

test('the site check reports a file the step leaves out and a path the site cannot serve', () => {
  const step = assembly(), cut = step.replace(' tokens.json', '');
  assert.notEqual(cut, step);
  assert.ok(check({ script: cut }).missing.includes('design-system/reference.js -> tokens.json'));
  const add = (/** @type {string} */ code) => check({ plant: dir => appendFileSync(join(dir, 'design-system/guide.js'), `\n${code}\n`) }).missing;
  assert.deepEqual(add(`import('../tools/figures.js');`), ['design-system/guide.js -> tools/figures.js']);
  assert.deepEqual(add(`['vocabulary.json'].map(f => fetch('../' + f));`), ['design-system/guide.js -> vocabulary.json']);
  assert.deepEqual(add(`fetch('/tokens.json');`), ['design-system/guide.js -> /tokens.json']);
});
