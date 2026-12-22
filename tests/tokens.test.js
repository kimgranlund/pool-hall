// tokens.json is the design-token contract: the shared :root rule declares exactly its tokens, the chrome
// uses them instead of literal colours, fonts, radii and font sizes, and every custom property in play is either
// a token or a listed runtime property. The last tests plant a fault of each kind and check that the audit reports it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { gameSheet } from '../design-system/css-inventory.js';
import { sharedFiles } from '../design-system/style-sources.js';

const root = new URL('../', import.meta.url);
const read = (/** @type {string} */ p) => readFileSync(new URL(p, root), 'utf8');
const page = read('index.html');
const shared = sharedFiles(read('styles/shared.css')).map(read);
const css = [...shared, gameSheet(page)].join('\n');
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
  [/#[0-9a-fA-F]{3,8}\b/, 'a hex colour'], [/\b(rgba?|hsla?|oklch|oklab|lab|lch|hwb|color)\(/, 'a colour function'],
  [/(?<![\w-])(white|black|red|green|blue|yellow|orange|gray|grey|silver|gold|navy|teal|purple|pink|brown|cyan|magenta)(?![\w-])/i, 'a named colour'],
  [/\b(Archivo|Inter|Paper Mono|JetBrains|system-ui|sans-serif|serif|monospace)\b/, 'a font family'], [/font-family\s*:\s*(?!var\()/, 'a font family'],
  [/border(-\w+)*-radius\s*:[^;]*\d(px|rem)/, 'a length corner radius'], [/font-size\s*:[^;]*\d(px|rem)/, 'a length font size'],
  [/(^|;)\s*font\s*:[^;]*\d(px|rem)/, 'a length font size'],
];

/**
 * Every way the stylesheet, the write-up and the scripts can drift from the manifest.
 * @param {string} css @param {string} doc @param {typeof manifest} m @param {string} js @param {string} [html] the page around the stylesheet @returns {string[]}
 */
function audit(css, doc, m, js, html = page) {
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
  const roots = [...clean.matchAll(/(?:^|(?<=[{};]))\s*:root\s*,\s*::backdrop\s*\{([^}]*)\}/g)];
  if (roots.length !== 1) out.push('game CSS must declare exactly one :root,::backdrop rule');
  /** @type {Map<string, string>} */ const declared = new Map();
  for (const [, n, v] of (roots[0]?.[1] ?? '').matchAll(/(--[\w-]+)\s*:([^;]*)/g)) {
    if (declared.has(n)) out.push(`:root: ${n} is declared twice`);
    declared.set(n, v.trim());
  }
  for (const t of m.tokens) {
    if (!declared.has(t.name)) out.push(`:root: ${t.name} is in tokens.json but not declared`);
    else if (declared.get(t.name) !== t.value) out.push(`:root: ${t.name} is ${declared.get(t.name)}, tokens.json says ${t.value}`);
  }
  for (const n of declared.keys()) if (!tokens.has(n)) out.push(`:root: ${n} is declared but not in tokens.json`);

  // every token is used, every var() names a token or a runtime property, every property set at runtime is listed
  const body = clean.replace(/:root\s*,\s*::backdrop\s*\{[^}]*\}/, '') + '\n' + doc + '\n' + js;
  const used = new Set([...body.matchAll(/var\((--[\w-]+)/g), ...[...declared.values()].join(';').matchAll(/var\((--[\w-]+)/g)].map(x => x[1]));
  for (const t of m.tokens) if (!used.has(t.name)) out.push(`${t.name}: no rule, write-up or script uses it; drop it`);
  for (const [, n, fb] of (css + '\n' + doc + '\n' + js).matchAll(/var\((--[\w-]+)\s*(,[^)]*)?\)/g)) {
    if (!tokens.has(n) && !runtime.has(n)) out.push(`var(${n}) is neither a token nor a runtime property in tokens.json`);
    else if (fb && tokens.has(n)) out.push(`var(${n}${fb}): a token needs no fallback`);
  }
  const setNames = [...js.matchAll(/setProperty\('(--[\w-]+)'|putStyle\([^,]+,\s*'(--[\w-]+)'|[;`'"]\s*(--[\w-]+)\s*:/g), ...clean.replace(/:root\s*,\s*::backdrop\s*\{[^}]*\}/, '').matchAll(/[{;]\s*(--[\w-]+)\s*:/g), ...html.matchAll(/style="[^"]*?(--[\w-]+)\s*:/g)]
    .map(x => x[1] ?? x[2] ?? x[3]);
  for (const n of new Set(setNames)) if (!runtime.has(n)) out.push(`${n} is set outside :root but not listed under runtime in tokens.json`);

  // chrome rules use tokens; listed material rules may keep literals
  const material = new Set(m.material.selectors), seen = new Set();
  for (const [, rawSel, decls] of clean.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const sel = rawSel.trim();
    // A font-face descriptor declares the source. The token rule applies to its consumers.
    if (/^@font-face$|^@property|^:root\s*,\s*::backdrop$/.test(sel) || !decls.trim()) continue;
    const parts = sel.split(',').map(s => s.trim());
    parts.forEach(p => material.has(p) && seen.add(p));
    if (parts.every(p => material.has(p))) continue;
    for (const [re, what] of LITERAL) { const hit = /** @type {RegExp} */ (re).exec(decls); if (hit) out.push(`game CSS ${sel} uses ${what} (${hit[0].replace(/^;?\s*/, '')}): use a token, or list the rule under material in tokens.json`); }
  }
  for (const s of material) if (!seen.has(s)) out.push(`tokens.json material: no rule in game CSS has selector ${s}`);

  // the write-up's inline styles use tokens too
  const body2 = html.slice(html.indexOf('</style>'));
  for (const [f, text] of /** @type {const} */ ([['doc.html', doc], ['index.html', body2]])) {
    for (const [, s] of text.matchAll(/style="([^"]*)"/g)) for (const [re, what] of LITERAL) { const hit = /** @type {RegExp} */ (re).exec(s); if (hit) out.push(`${f} style="${s}" uses ${what}`); }
    for (const [a] of text.matchAll(/\s(fill|stroke|color|stop-color)="(?!none|currentColor|url\()[^"]+"/g)) out.push(`${f}:${a.trim()} is a literal colour attribute; use a class and a token`);
  }
  return out;
}

test('shared styles, index.html, doc.html and the scripts agree with tokens.json', () => {
  assert.deepEqual(audit(css, doc, manifest, js), []);
});

test('the panel groups cover the five Properties panel settings', () => {
  for (const p of PANEL) assert.ok(manifest.groups.some(g => g.panel === p && manifest.tokens.some(t => t.group === g.id)), p);
});

// Negative controls: each planted fault must be reported, so a vacuous audit cannot pass the test above.
/** @param {Partial<{ css: string, doc: string, m: typeof manifest, js: string, html: string }>} o */
const findings = o => audit(o.css ?? css, o.doc ?? doc, o.m ?? manifest, o.js ?? js, o.html ?? page).join('\n');
const clone = () => /** @type {typeof manifest} */ (JSON.parse(JSON.stringify(manifest)));

test('audit reports a literal colour, font, radius or font size in a chrome rule', () => {
  assert.match(findings({ css: css + '@layer components { .ui-switch{color:#123456} }' }), /\.ui-switch uses a hex colour/);
  assert.match(findings({ css: css + '.x{color:#123456}' }), /\.x uses a hex colour/);
  assert.match(findings({ css: css + '.x{background:rgba(0,0,0,.5)}' }), /\.x uses a colour function/);
  assert.match(findings({ css: css + '.x{font:600 15px Inter,sans-serif}' }), /\.x uses a font family/);
  assert.match(findings({ css: css + '.x{border-radius:12px}' }), /\.x uses a length corner radius/);
  assert.match(findings({ css: css + '.x{font-size:17px}' }), /\.x uses a length font size/);
  assert.match(findings({ css: css + '.x{color:white}' }), /\.x uses a named colour/);
  assert.match(findings({ css: css + '.x{color:color(srgb 1 0 0)}' }), /\.x uses a colour function/);
  assert.match(findings({ css: css + '.x{font-family:Georgia}' }), /\.x uses a font family/);
  assert.match(findings({ css: css + '.x{border-top-left-radius:.5rem}' }), /\.x uses a length corner radius/);
  assert.doesNotMatch(findings({ css: css + '.rail{color:#123456}' }), /\.rail uses/, 'a material rule may keep literals');
});

test('audit reports :root and the manifest disagreeing', () => {
  assert.match(findings({ css: css + ':root,::backdrop{--accent:#000;}' }), /exactly one :root/);
  assert.match(findings({ css: css.replace('--accent:', '--accent:#000;--accent:') }), /--accent is declared twice/);
  assert.match(findings({ css: css.replace('--accent:#f6b40e', '--accent:#f6b40f') }), /--accent is #f6b40f, tokens\.json says #f6b40e/);
  assert.match(findings({ css: css.replace(':root,::backdrop{', ':root,::backdrop{--stray:1px;') }), /--stray is declared but not in tokens\.json/);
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
  assert.match(findings({ doc: doc + '<i style="background:#5e6b75"></i>' }), /doc\.html style=.* uses a hex colour/);
  assert.match(findings({ doc: doc + '<circle fill="#ff00ff"/>' }), /doc\.html:fill="#ff00ff" is a literal colour attribute/);
  assert.match(findings({ html: page.replace('</body>', '<b style="font-size:13px"></b></body>') }), /index\.html style="font-size:13px" uses a length font size/);
  assert.match(findings({ html: page.replace('</body>', '<b style="--zz2:1"></b></body>') }), /--zz2 is set outside :root/);
  const m = clone(); m.material.selectors.push('.gone');
  assert.match(findings({ m }), /no rule in game CSS has selector \.gone/);
});

// The text and corner groups are scales, not a list of every size in use: fixed steps sit far enough apart to read
// as different sizes, so a near-duplicate (13.5px beside 14px) has to pick a step instead of joining the list.
const SCALE_GAP = /** @type {const} */ ({ text: 1.08, corner: 1.25 });
/** @param {typeof manifest} m @returns {string[]} */
function scaleGaps(m) {
  /** @type {string[]} */ const out = [];
  for (const [group, gap] of Object.entries(SCALE_GAP)) {
    const steps = m.tokens.filter(t => t.group === group && /^\d+(\.\d+)?px$/.test(t.value)).map(t => ({ name: t.name, px: parseFloat(t.value) }))
      .filter(s => s.name !== '--radius-pill').sort((a, b) => a.px - b.px);
    for (let i = 1; i < steps.length; i++) if (steps[i].px / steps[i - 1].px < gap)
      out.push(`${group} scale: ${steps[i - 1].name} (${steps[i - 1].px}px) and ${steps[i].name} (${steps[i].px}px) are closer than ${Math.round((gap - 1) * 100)}%; use one step`);
  }
  return out;
}

test('the text and corner scales have no near-duplicate steps', () => {
  assert.deepEqual(scaleGaps(manifest), []);
  const m = clone(); m.tokens.push({ name: '--text-near', group: 'text', value: '13.5px', role: 'x' });
  assert.match(scaleGaps(m).join('\n'), /--text-near \(13\.5px\) and --text-m \(14px\) are closer than 8%/);
  const c = clone(); c.tokens.push({ name: '--radius-near', group: 'corner', value: '18px', role: 'x' });
  assert.match(scaleGaps(c).join('\n'), /--radius-m \(16px\) and --radius-near \(18px\)/);
});

// The brand foundation (15 Dec 2026): the ball colours carry meaning only (which ball, which player, which data
// series) and never become chrome; the one exception is the accent, which is the 1-ball yellow by choice. The ivory
// is the cue ball's. Both are read from the ball sets in src/view/scene.js, so a change to the set reaches this check.
const scene = read('src/view/scene.js');
/** @param {string} set @returns {{ colors: string[], one: string, ivory: string }} */
function ballSet(set) {
  const line = new RegExp(`^\\s*${set}:\\s*\\{.*$`, 'm').exec(scene)?.[0] ?? '';
  const colors = [...line.matchAll(/\d:'(#[0-9a-f]{6})'/gi)].map(x => x[1].toLowerCase());
  return { colors, one: colors[0], ivory: (/ivory:'(#[0-9a-f]{6})'/i.exec(line)?.[1] ?? '').toLowerCase() };
}
const CHROME = new Set(['page', 'accent', 'shadow']);
/** @param {typeof manifest} m @returns {string[]} */
function brandAudit(m) {
  /** @type {string[]} */ const out = [];
  const modern = ballSet('aramith'), balls = new Set([...modern.colors, ...ballSet('traditional').colors]);
  for (const set of ['aramith', 'traditional']) if (ballSet(set).colors.length !== 8) out.push(`src/view/scene.js: could not read the ${set} ball set`);
  const value = (/** @type {string} */ n) => m.tokens.find(t => t.name === n)?.value.toLowerCase();
  if (value('--accent') !== modern.one) out.push(`--accent is ${value('--accent')}, the 1 ball is ${modern.one}`);
  if (value('--ivory') !== modern.ivory) out.push(`--ivory is ${value('--ivory')}, the cue ball's ivory is ${modern.ivory}`);
  for (const name of ['--selection', '--segment', '--focus', '--inverse']) {
    const source = name === '--inverse' ? '--bg' : '--ivory';
    if (value(name) !== `var(${source})`) out.push(`${name} must follow ${source}`);
  }
  for (const t of m.tokens) if (CHROME.has(t.group) && t.name !== '--accent')
    for (const [hex] of t.value.toLowerCase().matchAll(/#[0-9a-f]{6}\b/g)) if (balls.has(hex)) out.push(`${t.name} borrows the ball colour ${hex}; ball colours are for balls, players and data`);
  return out;
}

test('the chrome takes its accent and ivory from the ball set and borrows no other ball colour', () => {
  assert.deepEqual(brandAudit(manifest), []);
  const b = clone(); /** @type {any} */ (b.tokens.find(t => t.name === '--face')).value = '#1F3FAE';
  assert.match(brandAudit(b).join('\n'), /--face borrows the ball colour #1f3fae/);
  const a = clone(); /** @type {any} */ (a.tokens.find(t => t.name === '--accent')).value = '#ffe08a';
  assert.match(brandAudit(a).join('\n'), /--accent is #ffe08a, the 1 ball is #f6b40e/);
  const i = clone(); /** @type {any} */ (i.tokens.find(t => t.name === '--ivory')).value = '#efe4c8';
  assert.match(brandAudit(i).join('\n'), /--ivory is #efe4c8/);
});

test('setup selection and focus follow cue ball ivory, with page ink for inverse text', () => {
  assert.deepEqual(brandAudit(manifest), []);
  const m = clone();
  for (const t of m.tokens) {
    if (['--selection', '--segment', '--focus'].includes(t.name)) t.value = 'var(--accent)';
    if (t.name === '--inverse') t.value = 'var(--bg2)';
  }
  assert.deepEqual(brandAudit(m), [
    '--selection must follow --ivory', '--segment must follow --ivory',
    '--focus must follow --ivory', '--inverse must follow --bg',
  ]);
});

test('the favicon draws in the brand fields: ink tile, the 1-ball accent, the ivory cue disc on top', () => {
  const icon = read('icon.svg'), value = (/** @type {string} */ n) => manifest.tokens.find(t => t.name === n)?.value.toLowerCase();
  const fills = [...icon.matchAll(/fill="(#[0-9a-f]{6})"/gi)].map(x => x[1].toLowerCase());
  assert.deepEqual(fills, [value('--bg'), value('--accent'), value('--ivory')], 'icon.svg: tile, yellow disc, white disc on top, in that order');
});
