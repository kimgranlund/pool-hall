// Module boundaries, enforced: each folder may import only the folders the table allows.
// JSDoc type imports (`import('...')` inside comments) are not runtime imports and are ignored.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const SRC = fileURLToPath(new URL('../src/', import.meta.url));
/** folder -> folders it may import at runtime (rng.js is shared and imports nothing) */
const ALLOWED = {
  physics: ['physics'],
  rules: ['rules', 'physics', 'rng.js'],
  app: ['app', 'physics', 'rules', 'rng.js'],
  view: ['view'],
  input: ['input'],
  audio: ['audio'],
  'main.js': ['app', 'rules', 'view', 'input', 'audio'],
  'rng.js': [],
};
const files = d => readdirSync(d).flatMap(f => { const p = join(d, f); return statSync(p).isDirectory() ? files(p) : p.endsWith('.js') ? [p] : []; });
const top = p => relative(SRC, p).split(/[\\/]/)[0];

for (const file of files(SRC)) {
  const from = top(file), code = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
  const specs = [...code.matchAll(/^\s*(?:import|export)\s[^'"]*?from\s+['"]([^'"]+)['"]|^\s*import\s+['"]([^'"]+)['"]/gm)].map(m => m[1] ?? m[2]);
  test(`boundaries: ${relative(SRC, file)}`, () => {
    for (const s of specs) {
      assert.ok(s.startsWith('.'), `${s}: no bare imports in src`);
      const to = top(resolve(dirname(file), s));
      assert.ok(ALLOWED[from]?.includes(to), `${from} may not import ${to} (${s})`);
    }
  });
}
