// Module boundaries, enforced: each folder may import only the folders the table allows.
// JSDoc type imports (`import('...')` inside comments) are not runtime imports and are ignored.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { posix } from 'node:path';

const SRC = new URL('../src/', import.meta.url);
/** folder -> folders it may import at runtime (rng.js is shared and imports nothing) @type {Record<string, string[]>} */
const ALLOWED = {
  physics: ['physics'],
  rules: ['rules', 'physics', 'rng.js'],
  app: ['app', 'physics', 'rules', 'rng.js'],
  view: ['view'],
  input: ['input'],
  audio: ['audio'],
  'main.js': ['app', 'rules', 'view', 'input', 'audio'],
  'rng.js': [],
  'writeup.js': [],
};
const top = (/** @type {string} */ p) => p.split('/')[0];

/** Every import a file may not make. @param {string} file its path under src/ @param {string} text @returns {string[]} */
function broken(file, text) {
  const code = text.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
  const specs = [...code.matchAll(/^\s*(?:import|export)\s[^'"]*?from\s+['"]([^'"]+)['"]|^\s*import\s+['"]([^'"]+)['"]/gm)].map(m => m[1] ?? m[2]);
  return specs.flatMap(s => {
    if (!s.startsWith('.')) return [`${file}: no bare imports in src (${s})`];
    const from = top(file), to = top(posix.join(posix.dirname(file), s));
    return ALLOWED[from]?.includes(to) ? [] : [`${file}: ${from} may not import ${to} (${s})`];
  });
}

test('boundaries: every file under src/ imports only the layers it may', () => {
  const files = readdirSync(SRC, { recursive: true, encoding: 'utf8' }).map(f => f.replaceAll('\\', '/')).filter(f => f.endsWith('.js'));
  assert.ok(Object.keys(ALLOWED).every(k => files.some(f => top(f) === k)), 'every layer was read');
  assert.deepEqual(files.flatMap(f => broken(f, readFileSync(new URL(f, SRC), 'utf8'))), []);
});

test('boundaries: a planted import across layers, a bare one, a re-export and a folder outside the table are caught; a type import is not', () => {
  assert.deepEqual(broken('view/hud.js', "import { a } from '../app/cues.js';"), ['view/hud.js: view may not import app (../app/cues.js)']);
  assert.deepEqual(broken('app/ai/plan.js', "import {\n  a,\n  b,\n} from '../../view/index.js';\nimport '../cues.js';"), ['app/ai/plan.js: app may not import view (../../view/index.js)']);
  assert.deepEqual(broken('physics/ball.js', "export * from '../rules/index.js';"), ['physics/ball.js: physics may not import rules (../rules/index.js)']);
  assert.deepEqual(broken('rules/match.js', "import x from 'lodash';"), ['rules/match.js: no bare imports in src (lodash)']);
  assert.deepEqual(broken('net/sync.js', "import { a } from '../app/cues.js';"), ['net/sync.js: net may not import app (../app/cues.js)']);
  assert.deepEqual(broken('view/hud.js', "/** @typedef {import('../app/cues.js').Cue} Cue */\nimport { a } from './icons.js';"), []);
});
