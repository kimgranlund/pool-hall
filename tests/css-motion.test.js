// Guards for the checkable rules in .claude/rules/css-motion.md: they fail if a measured rendering fix is undone.
// Each guard is a function of the source text, run on the real file (no findings) and on a planted fault (a finding),
// so a guard that cannot fail is caught here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gameSheet } from '../design-system/css-inventory.js';
import { sharedFiles } from '../design-system/style-sources.js';

const root = new URL('../', import.meta.url);
const read = (/** @type {string} */ path) => readFileSync(new URL(path, root), 'utf8');
const ballsJs = read('src/view/balls.js');
const shared = sharedFiles(read('styles/shared.css')).map(read);
const css = [...shared, gameSheet(read('index.html'))].join('\n').replace(/\/\*[\s\S]*?\*\//g, '');
/** Declarations of every rule whose selector list contains `sel` exactly. @param {string} css @param {string} sel */
const rulesFor = (css, sel) => [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(m => m[1].split(',').map(s => s.trim()).includes(sel)).map(m => m[2]);

/** @param {string} css @returns {string[]} */
function tableEffects(css) {
  const out = [];
  for (const sel of ['.table', '.table[data-rot]']) for (const d of rulesFor(css, sel))
    if (/(^|;)\s*(filter|mix-blend-mode|backdrop-filter|mask|clip-path)\s*:/.test(d)) out.push(`${sel} { ${d.trim()} }`);
  if (!rulesFor(css, '.table::before').some(d => /box-shadow/.test(d))) out.push('the table shadow is not a box-shadow on .table::before');
  return out;
}
/** @param {string} css @returns {string[]} */
const writeupSkipped = css => rulesFor(css, '#writeup').some(d => /content-visibility\s*:\s*auto/.test(d)) ? [] : ['#writeup lacks content-visibility: auto'];
/** @param {string} css @returns {string[]} */
function keyframeProps(css) {
  const out = [];
  for (const [, name, body] of css.matchAll(/@keyframes\s+([\w-]+)\s*\{((?:[^{}]*\{[^{}]*\})*[^{}]*)\}/g))
    for (const [, prop] of body.matchAll(/([\w-]+)\s*:/g)) if (!['opacity', 'transform'].includes(prop)) out.push(`@keyframes ${name} animates ${prop}`);
  return out;
}
/** @param {string} js @returns {string[]} */
function stripeCaps(js) {
  const at = js.indexOf('function renderStripe');
  if (at < 0) return ['renderStripe is gone'];
  const fn = js.slice(at, js.indexOf('\n}', at)), out = [];
  if (!/if \(v\.capR !== r\)/.test(fn)) out.push('caps are not sized only when the radius changes');
  if (/style\.(width|height|margin\w*)\s*=/.test(fn.replace(/if \(v\.capR !== r\)[^\n]*/, ''))) out.push('a size write runs every frame');
  return out;
}

/** [name, guard, real source, planted fault] */
const guards = /** @type {[string, (s: string) => string[], string, string][]} */ ([
  ['no filter, blend or mask on .table, which holds the moving balls', tableEffects, css, css.replace(/\.table\s*\{/, '.table { filter: blur(0); ')],
  ['the write-up is skipped while off screen', writeupSkipped, css, css.replace(/content-visibility\s*:\s*auto/g, 'content-visibility: visible')],
  ['keyframes animate only transform and opacity', keyframeProps, css, css + '\n@layer components { @keyframes planted { from { left: 0 } to { left: 1px } } }'],
  ['stripe caps turn by transform only', stripeCaps, ballsJs, ballsJs.replace(/(function renderStripe\([^)]*\)\s*\{)/, '$1 v.el.style.width = "1px";')],
  ['stripe caps are sized only when the radius changes', stripeCaps, ballsJs, ballsJs.replace('if (v.capR !== r)', 'if (true)')],
  ['the table shadow stays a box-shadow on .table::before', tableEffects, css, css.replace(/(\.table::before\s*\{[^}]*?)box-shadow/, '$1outline')],
]);

for (const [name, guard, real, planted] of guards) {
  test(name, () => assert.deepEqual(guard(real), []));
  test(`${name}: a planted fault is caught`, () => { assert.notEqual(planted, real, 'the fault was planted'); assert.ok(guard(planted).length > 0, 'the guard found nothing'); });
}
