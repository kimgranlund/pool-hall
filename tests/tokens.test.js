// tokens.json is the design-token contract: the :root rule of index.html declares exactly its tokens, the chrome
// uses them instead of literal colours, fonts, radii and font sizes, and every custom property in play is either
// a token or a listed runtime property. The last tests plant a fault of each kind and check that the audit reports it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const read = (/** @type {string} */ p) => readFileSync(new URL(p, root), 'utf8');
const html = read('index.html');
const css = html.slice(html.indexOf('<style>') + 7, html.indexOf('</style>'));
const doc = read('doc.html');
/** @type {{ groups: { id: string, panel: string | null }[], tokens: { name: string, group: string, value: string, role: string }[], runtime: { name: string, set: string, role: string }[], material: { selectors: string[] } }} */
const manifest = JSON.parse(read('tokens.json'));
/** @returns {string[]} */
const jsFiles = (dir = 'src') => readdirSync(new URL(dir, root)).flatMap(f => {
  const p = `${dir}/${f}`; return statSync(new URL(p, root)).isDirectory() ? jsFiles(p) : /\.js$/.test(f) ? [p] : [];
});
const js = jsFiles().map(read).join('\n');

const PANEL = ['chart colours', 'page colour', 'font', 'corners', 'text size'];
const LITERAL = [
  [/#[0-9a-fA-F]{3,8}\b/, 'a hex colour'], [/\b(rgba?|hsla?|oklch|lab|lch)\(/, 'a colour function'],
  [/\b(Archivo|Inter|JetBrains|system-ui|sans-serif|monospace)\b/, 'a font family'],
  [/border-radius\s*:[^;]*\d+px/, 'a pixel corner radius'], [/font-size\s*:[^;]*\d+px/, 'a pixel font size'],
  [/(^|;)\s*font\s*:[^;]*\d+px/, 'a pixel font size'],
];

/**
 * Every way the stylesheet, the write-up and the scripts can drift from the manifest.
 * @param {string} css @param {string} doc @param {typeof manifest} m @param {string} js @returns {string[]}
 */
function audit(css, doc, m, js) {
  /** @type {string[]} */ const out = [];
  const clean = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const tokens = new Map(m.tokens.map(t => [t.name, t])), runtime = new Set(m.runtime.map(r => r.name));
  const groups = new Set(m.groups.map(g => g.id));

  // the manifest itself
  if (tokens.size !== m.tokens.length) out.push('tokens.json: a token name repeats');
  for (const t of m.tokens) {
    if (!/^--[a-z][a-z0-9-]*$/.test(t.name)) out.push(`tokens.json ${t.name}: name is not --kebab-case`);
    if (!groups.has(t.group)) out.push(`tokens.json ${t.name}: unknown group ${t.group}`);
    if (!t.value?.trim() || !t.role?.trim()) out.push(`tokens.json ${t.name}: value and role are required`);
    if (runtime.has(t.name)) out.push(`tokens.json ${t.name}: both a token and a runtime property`);
  }
  for (const p of PANEL) if (m.groups.filter(g => g.panel === p).length !== 1) out.push(`tokens.json: panel setting "${p}" needs exactly one group`);

  // :root declares exactly the manifest
  const rootRule = /(?:^|\})\s*:root\s*\{([^}]*)\}/.exec(clean);
  /** @type {Map<string, string>} */ const declared = new Map();
  for (const [, n, v] of (rootRule?.[1] ?? '').matchAll(/(--[\w-]+)\s*:([^;]*)/g)) declared.set(n, v.trim());
  for (const t of m.tokens) {
    if (!declared.has(t.name)) out.push(`index.html :root: ${t.name} is in tokens.json but not declared`);
    else if (declared.get(t.name) !== t.value) out.push(`index.html :root: ${t.name} is ${declared.get(t.name)}, tokens.json says ${t.value}`);
  }
  for (const n of declared.keys()) if (!tokens.has(n)) out.push(`index.html :root: ${n} is declared but not in tokens.json`);

  // every token is used, every var() names a token or a runtime property, every property set at runtime is listed
  const body = clean.replace(/:root\s*\{[^}]*\}/, '') + '\n' + doc + '\n' + js;
  const used = new Set([...body.matchAll(/var\((--[\w-]+)/g), ...[...declared.values()].join(';').matchAll(/var\((--[\w-]+)/g)].map(x => x[1]));
  for (const t of m.tokens) if (!used.has(t.name)) out.push(`${t.name}: no rule, write-up or script uses it; drop it`);
  for (const [, n, fb] of (css + '\n' + doc + '\n' + js).matchAll(/var\((--[\w-]+)\s*(,[^)]*)?\)/g)) {
    if (!tokens.has(n) && !runtime.has(n)) out.push(`var(${n}) is neither a token nor a runtime property in tokens.json`);
    else if (fb && tokens.has(n)) out.push(`var(${n}${fb}): a token needs no fallback`);
  }
  const setNames = [...js.matchAll(/setProperty\('(--[\w-]+)'|putStyle\([^,]+,\s*'(--[\w-]+)'|[;`'"]\s*(--[\w-]+)\s*:/g), ...clean.replace(/:root\s*\{[^}]*\}/, '').matchAll(/[{;]\s*(--[\w-]+)\s*:/g), ...html.matchAll(/style="[^"]*?(--[\w-]+)\s*:/g)]
    .map(x => x[1] ?? x[2] ?? x[3]);
  for (const n of new Set(setNames)) if (!runtime.has(n)) out.push(`${n} is set outside :root but not listed under runtime in tokens.json`);

  // chrome rules use tokens; listed material rules may keep literals
  const material = new Set(m.material.selectors), seen = new Set();
  for (const [, rawSel, decls] of clean.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const sel = rawSel.trim().replace(/^@media[^{]*$/, '');
    if (/^@property|^:root$/.test(sel) || !decls.trim()) continue;
    const parts = sel.split(',').map(s => s.trim());
    parts.forEach(p => material.has(p) && seen.add(p));
    if (parts.every(p => material.has(p))) continue;
    for (const [re, what] of LITERAL) { const hit = /** @type {RegExp} */ (re).exec(decls); if (hit) out.push(`index.html ${sel} uses ${what} (${hit[0].replace(/^;?\s*/, '')}): use a token, or list the rule under material in tokens.json`); }
  }
  for (const s of material) if (!seen.has(s)) out.push(`tokens.json material: no rule in index.html has selector ${s}`);

  // the write-up's inline styles use tokens too
  for (const [, s] of doc.matchAll(/style="([^"]*)"/g)) if (/#[0-9a-fA-F]{3,8}\b|rgba?\(/.test(s)) out.push(`doc.html style="${s}" has a literal colour`);
  return out;
}

test('index.html, doc.html and the scripts agree with tokens.json', () => {
  assert.deepEqual(audit(css, doc, manifest, js), []);
});

test('the panel groups cover the five Properties panel settings', () => {
  for (const p of PANEL) assert.ok(manifest.groups.some(g => g.panel === p && manifest.tokens.some(t => t.group === g.id)), p);
});

// Negative controls: each planted fault must be reported, so a vacuous audit cannot pass the test above.
/** @param {Partial<{ css: string, doc: string, m: typeof manifest, js: string }>} o */
const findings = o => audit(o.css ?? css, o.doc ?? doc, o.m ?? manifest, o.js ?? js).join('\n');
const clone = () => /** @type {typeof manifest} */ (JSON.parse(JSON.stringify(manifest)));

test('audit reports a literal colour, font, radius or font size in a chrome rule', () => {
  assert.match(findings({ css: css + '.x{color:#123456}' }), /\.x uses a hex colour/);
  assert.match(findings({ css: css + '.x{background:rgba(0,0,0,.5)}' }), /\.x uses a colour function/);
  assert.match(findings({ css: css + '.x{font:600 15px Inter,sans-serif}' }), /\.x uses a font family/);
  assert.match(findings({ css: css + '.x{border-radius:12px}' }), /\.x uses a pixel corner radius/);
  assert.match(findings({ css: css + '.x{font-size:17px}' }), /\.x uses a pixel font size/);
  assert.doesNotMatch(findings({ css: css + '.rail{color:#123456}' }), /\.rail uses/, 'a material rule may keep literals');
});

test('audit reports :root and the manifest disagreeing', () => {
  assert.match(findings({ css: css.replace('--gold:#ffe08a', '--gold:#ffe08b') }), /--gold is #ffe08b, tokens\.json says #ffe08a/);
  assert.match(findings({ css: css.replace(':root{', ':root{--stray:1px;') }), /--stray is declared but not in tokens\.json/);
  const m = clone(); m.tokens.push({ name: '--ghost', group: 'page', value: '#000', role: 'x' });
  assert.match(findings({ m }), /--ghost is in tokens\.json but not declared/);
  const g = clone(); g.groups = g.groups.filter(x => x.panel !== 'corners');
  assert.match(findings({ m: g }), /panel setting "corners" needs exactly one group/);
});

test('audit reports unused tokens, unknown var() names, fallbacks and unlisted runtime properties', () => {
  assert.match(findings({ css: css.replaceAll('var(--maple)', '#e9d3a4') }), /--maple: no rule/);
  assert.match(findings({ css: css + '.x{color:var(--nope)}' }), /var\(--nope\) is neither a token nor a runtime property/);
  assert.match(findings({ css: css + '.x{color:var(--ink,#fff)}' }), /var\(--ink,#fff\): a token needs no fallback/);
  assert.match(findings({ js: js + "\nel.style.setProperty('--zz', '1');" }), /--zz is set outside :root/);
  assert.match(findings({ doc: doc + '<i style="background:#5e6b75"></i>' }), /doc\.html style=.* has a literal colour/);
  const m = clone(); m.material.selectors.push('.gone');
  assert.match(findings({ m }), /no rule in index\.html has selector \.gone/);
});
