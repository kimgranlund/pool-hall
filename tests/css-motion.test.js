// Guards for the checkable rules in .claude/rules/css-motion.md: they fail if a measured rendering fix is undone.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const html = readFileSync(new URL('index.html', root), 'utf8');
const css = html.slice(html.indexOf('<style>') + 7, html.indexOf('</style>')).replace(/\/\*[\s\S]*?\*\//g, '');
/** Declarations of every rule whose selector list contains `sel` exactly. @param {string} sel */
const rulesFor = sel => [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(m => m[1].split(',').map(s => s.trim()).includes(sel)).map(m => m[2]);

test('no filter, blend or mask on .table, which holds the moving balls', () => {
  for (const sel of ['.table', '.table[data-rot]']) for (const d of rulesFor(sel))
    assert.doesNotMatch(d, /(^|;)\s*(filter|mix-blend-mode|backdrop-filter|mask|clip-path)\s*:/, `${sel} { ${d} }`);
  assert.ok(rulesFor('.table::before').some(d => /box-shadow/.test(d)), 'the table shadow is a box-shadow on .table::before');
});

test('the write-up is skipped while off screen', () => {
  assert.ok(rulesFor('#writeup').some(d => /content-visibility\s*:\s*auto/.test(d)), '#writeup has content-visibility: auto');
});

test('keyframes animate only transform and opacity', () => {
  for (const [, name, body] of css.matchAll(/@keyframes\s+([\w-]+)\s*\{((?:[^{}]*\{[^{}]*\})*[^{}]*)\}/g))
    for (const [, prop] of body.matchAll(/([\w-]+)\s*:/g)) assert.ok(['opacity', 'transform'].includes(prop), `@keyframes ${name} animates ${prop}`);
});

test('stripe caps turn by transform only', () => {
  const js = readFileSync(new URL('src/view/balls.js', root), 'utf8');
  const fn = js.slice(js.indexOf('function renderStripe'), js.indexOf('\n}', js.indexOf('function renderStripe')));
  assert.match(fn, /if \(v\.capR !== r\)/, 'caps are sized only when the radius changes');
  assert.doesNotMatch(fn.replace(/if \(v\.capR !== r\)[^\n]*/, ''), /style\.(width|height|margin\w*)\s*=/, 'no size writes per frame');
});
