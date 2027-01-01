// The public site (.github/workflows/pages.yml) holds every file the design system pages load or link to. The test runs
// the workflow's own assembly step into a temporary copy, so the step and this check cannot drift apart.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, posix } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
/** Node-only checks: no page loads them, so what they import is not the site's. */
const NODE_ONLY = /(?:check|checks|audit)\.js$/;

/** The assembly step's script, as the runner would run it. */
function assembly() {
  const lines = readFileSync(join(root, '.github/workflows/pages.yml'), 'utf8').split('\n');
  const from = lines.findIndex(l => l.trim() === '- name: Assemble the site');
  assert.ok(from >= 0 && lines[from + 1]?.trim() === 'run: |', 'pages.yml: the assembly step');
  const body = lines.slice(from + 2), end = body.findIndex(l => l.trim() && !l.startsWith(' '.repeat(10)));
  return body.slice(0, end).map(l => l.slice(10)).join('\n');
}

/** Files a guide file names by a relative path (not a `[href="…"]` selector). @param {string} file @param {string} text */
function references(file, text) {
  const found = [...text.matchAll(/(?<!\[)\b(?:href|src)=\\?["']([^"'\\#?$]+)/g), ...text.matchAll(/["'`](\.\.?\/[^"'`\s#?$]*)["'`#?]/g),
    ...text.matchAll(/url\(["']?([^"')#]+)/g)].map(m => m[1]);
  return found.filter(ref => !/^(?:[a-z]+:|\/\/)/.test(ref)).map(ref => {
    assert.ok(!ref.startsWith('/'), `${file}: ${ref} is absolute, and the site is not at the root of its host`);
    const path = posix.join(posix.dirname(file), ref);
    return path === '.' || path === './' ? 'index.html' : path.endsWith('/') ? path + 'index.html' : path;
  });
}

test('the published site holds every file the design system pages load or link to', () => {
  const dir = mkdtempSync(join(tmpdir(), 'site-'));
  try {
    for (const name of readdirSync(root)) {
      if (!['node_modules', '.git', '_site'].includes(name)) cpSync(join(root, name), join(dir, name), { recursive: true });
    }
    execFileSync('bash', ['-e', '-c', assembly()], { cwd: dir, stdio: 'pipe' });
    const site = join(dir, '_site');
    const files = readdirSync(join(site, 'design-system')).filter(f => /\.(?:html|js|css)$/.test(f) && !NODE_ONLY.test(f));
    const missing = new Set(), seen = new Set();
    for (const name of files) {
      const file = 'design-system/' + name;
      for (const path of references(file, readFileSync(join(site, file), 'utf8'))) {
        seen.add(path);
        if (!existsSync(join(site, path))) missing.add(`${file} -> ${path}`);
      }
    }
    assert.deepEqual([...missing], [], 'add these to the assembly step in pages.yml');
    for (const path of ['tokens.json', 'index.html', 'styles/shared.css', 'src/main.js', 'docs/brand.md']) assert.ok(seen.has(path), `the scan finds ${path}`);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
