// Check the repo's knowledge files against the code, so they cannot drift:
//   vocabulary.json  shape (the KOS fields validate_kos.py reads), unique labels, every concept used
//                    somewhere, no retired label (hiddenLabel) in the UI or docs, and every
//                    `path#identifier` evidence still naming a file that holds that identifier
//   routes           every repo path written in backticks in AGENTS.md, a rule (.claude/rules/*.md), a guide (docs/*.md) or a skill
//                    (.claude/skills/*/SKILL.md) exists, wherever it sits (src/, .claude/, .github/, docs/ ...),
//                    and every `npm run <script>` names a script in package.json
//   README.md       its Layout block names every file in tools/, and every tools/ file it names exists
//   node tools/check-context.js     exit 1 listing every finding (tests/check-context.test.js plants faults)
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const read = (/** @type {string} */ p) => readFileSync(root + p, 'utf8');
/** @type {string[]} */ const errors = [];
const fail = (/** @type {string} */ m) => errors.push(m);

const CONCEPT = new Set(['id', 'prefLabel', 'altLabel', 'hiddenLabel', 'definition', 'scopeNote', 'excludes', 'broader', 'narrower', 'related', 'scheme', 'evidence', 'deprecated', 'replacedBy']);
/** Where labels are looked for: the code, the page and the docs. Retired labels must not appear in any of them. */
function corpus() {
  /** @type {string[]} */ const files = ['index.html', 'doc.html', 'README.md', 'AGENTS.md'];
  /** @param {string} dir */
  const walk = dir => { for (const f of readdirSync(root + dir)) { const p = `${dir}/${f}`; if (statSync(root + p).isDirectory()) walk(p); else if (/\.(js|ts)$/.test(f)) files.push(p); } };
  walk('src');
  return files.filter(f => existsSync(root + f)).map(f => ({ f, text: read(f) }));
}
/** @param {string} label */
const termRe = label => new RegExp(`(?<![\\w-])${label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '[\\s-]+')}(?![\\w-])`, 'i');

/** @typedef {{ id: string, prefLabel: string, altLabel?: string[], hiddenLabel?: string[], definition: string, scheme: string, evidence?: string[], related?: string[], broader?: string[], narrower?: string[], excludes?: { neighbor: string, statement: string }[], deprecated?: boolean, replacedBy?: string }} Concept */
function checkVocabulary() {
  /** @type {{ schemes: { id: string }[], concepts: Concept[] }} */ let v;
  try { v = JSON.parse(read('vocabulary.json')); } catch (e) { return fail(`vocabulary.json: ${/** @type {Error} */ (e).message}`); }
  const schemes = new Set(v.schemes.map(s => s.id)), ids = new Set(), labels = new Map(), files = corpus();
  for (const c of v.concepts) {
    const at = `vocabulary.json ${c.id}`;
    for (const k of Object.keys(c)) if (!CONCEPT.has(k)) fail(`${at}: unknown field ${k}`);
    if (ids.has(c.id)) fail(`${at}: id repeats`); ids.add(c.id);
    if (!c.prefLabel || !c.definition?.trim()) fail(`${at}: prefLabel and definition are required`);
    if (!schemes.has(c.scheme)) fail(`${at}: unknown scheme ${c.scheme}`);
    if (c.deprecated && !c.replacedBy) fail(`${at}: deprecated without replacedBy`);
    for (const l of [c.prefLabel, ...(c.altLabel ?? []), ...(c.hiddenLabel ?? [])]) {
      const k = l.toLowerCase();
      if (labels.has(k) && labels.get(k) !== c.id) fail(`${at}: label "${l}" also belongs to ${labels.get(k)}`);
      labels.set(k, c.id);
    }
    const live = c.deprecated ? [] : [c.prefLabel, ...(c.altLabel ?? [])];
    if (live.length && !files.some(({ text }) => live.some(l => termRe(l).test(text)))) fail(`${at}: no file under src/, index.html or the docs uses any of its labels; drop it or deprecate it`);
    const retired = [...(c.hiddenLabel ?? []), ...(c.deprecated ? [c.prefLabel, ...(c.altLabel ?? [])] : [])];
    for (const l of retired) for (const { f, text } of files) {
      const m = termRe(l).exec(text);
      if (m) fail(`${f}:${text.slice(0, m.index).split('\n').length}: retired label "${l}"; write "${c.deprecated ? c.replacedBy : c.prefLabel}"`);
    }
    for (const e of c.evidence ?? []) {
      const m = /^([\w./-]+\.\w+)(?:#([\w$]+))?$/.exec(e);
      if (!m) continue;                                       // prose evidence: a quote, not checked
      if (!existsSync(root + m[1])) { fail(`${at}: evidence file ${m[1]} is gone`); continue; }
      if (m[2] && !new RegExp(`(?<![\\w$])${m[2]}(?![\\w$])`).test(read(m[1]))) fail(`${at}: ${m[1]} no longer has ${m[2]}; update the concept or the code`);
    }
    for (const k of /** @type {const} */ (['related', 'broader', 'narrower'])) for (const id of c[k] ?? []) if (!v.concepts.some(o => o.id === id)) fail(`${at}: ${k} names unknown concept ${id}`);
    for (const x of c.excludes ?? []) if (!v.concepts.some(o => o.id === x.neighbor)) fail(`${at}: excludes names unknown concept ${x.neighbor}`);
  }
  return v.concepts.length;
}

/** The files an agent is routed by: the entry, the rules, the skills and the guides in docs/. */
function routeFiles() {
  /** @type {string[]} */ const files = ['AGENTS.md'];
  const dir = (/** @type {string} */ d) => existsSync(root + d) ? readdirSync(root + d) : [];
  for (const f of dir('.claude/rules')) if (f.endsWith('.md')) files.push(`.claude/rules/${f}`);
  for (const d of dir('.claude/skills')) if (existsSync(root + `.claude/skills/${d}/SKILL.md`)) files.push(`.claude/skills/${d}/SKILL.md`);
  for (const f of dir('docs')) if (f.endsWith('.md')) files.push(`docs/${f}`);   // guides AGENTS.md routes to
  return files;
}
/** Top-level entries and every file name in the repo (not node_modules or .git), to tell a repo path from other text. */
function repoNames() {
  const skip = new Set(['node_modules', '.git']), top = new Set(readdirSync(root).filter(f => !skip.has(f)).map(f => f.toLowerCase())), names = new Set();
  /** @param {string} dir */
  const walk = dir => { for (const f of readdirSync(root + dir)) { if (skip.has(f)) continue; const p = dir ? `${dir}/${f}` : f; if (statSync(root + p).isDirectory()) walk(p); else names.add(f); } };
  walk('');
  return { top, names };
}
/** Exists with this exact case, also on a case-insensitive disk (macOS), so a route that works there works in CI. @param {string} p */
const existsExact = p => { let dir = ''; for (const seg of p.replace(/\/$/, '').split('/')) { if (!existsSync(root + dir) || !readdirSync(root + (dir || '.')).includes(seg)) return false; dir += `${seg}/`; } return true; };
const BARE = /^[\w.-]+\.(md|json|html|sh|ya?ml|cjs|ts)$/;
/**
 * Repo paths and npm scripts named inside the backticked spans of a Markdown text. Each whitespace-separated token
 * is a candidate. A token with a slash is a repo path when its first segment is a top-level entry of the repo
 * (so `origin/main`, `50/50` or `application/json` are not); a bare file name with an extension (not .js, which
 * reads as prose in `Node.js`) is one too. A token holding a placeholder or a variable (`<topic>`, `$HOME`, `@x`,
 * `a:b`, `*`) or starting at `/`, `~` or `..` (outside the repo) is not. Fenced code blocks are not read.
 * @param {string} text @param {{ top: Set<string> }} repo @returns {{ paths: string[], scripts: string[] }}
 */
function routesIn(text, repo) {
  /** @type {string[]} */ const paths = [], scripts = [];
  const prose = text.replace(/^```[\s\S]*?^```/gm, '');
  for (const [, span] of prose.matchAll(/`([^`]+)`/g)) {
    for (const [, s] of span.matchAll(/(?:^|\s)npm run (?:-\S+\s+)*([\w:-]+)/g)) scripts.push(s);
    for (let tok of span.split(/\s+/)) {
      tok = tok.replace(/^\.\//, '').replace(/[),.;]+$|\(\d*\)$/g, '');
      if (!tok || /[<>$@:*{}=?]/.test(tok) || /^(\/|~|\.\.)/.test(tok) || /[()]/.test(tok)) continue;
      if (tok.includes('/') ? repo.top.has(tok.split('/')[0].toLowerCase()) : BARE.test(tok)) paths.push(tok);
    }
  }
  return { paths, scripts };
}
function checkRoutes() {
  const scripts = JSON.parse(read('package.json')).scripts ?? {}, repo = repoNames();
  let n = 0;
  for (const f of routeFiles()) {
    const { paths, scripts: named } = routesIn(read(f), repo);
    for (const p of new Set(paths)) {
      n++;
      if (p.includes('/') ? !existsExact(p) : !repo.names.has(p)) fail(`${f} routes to ${p}, which does not exist`);
    }
    for (const s of new Set(named)) if (!(s in scripts)) fail(`${f} names npm run ${s}, which package.json does not define`);
  }
  return n;
}

/** README's Layout block must name every file in tools/ and nothing in tools/ that is gone. */
function checkReadme() {
  const text = read('README.md'), at = text.indexOf('## Layout'), open = text.indexOf('```', at), close = text.indexOf('```', open + 3);
  if (at < 0 || open < 0 || close < 0) return fail('README.md: no ## Layout block with a fenced file list');
  const block = text.slice(open + 3, close), named = new Set([...block.matchAll(/^tools\/([\w-]+(?:\.[\w-]+)+)/gm)].map(m => m[1]));   // a row's own name, at line start
  const have = readdirSync(root + 'tools').filter(f => !f.startsWith('.') && statSync(root + 'tools/' + f).isFile());
  for (const f of have) if (!named.has(f)) fail(`README.md Layout does not list tools/${f}`);
  for (const f of named) if (!have.includes(f)) fail(`README.md Layout lists tools/${f}, which does not exist`);
}

const n = checkVocabulary(), routes = checkRoutes();
checkReadme();
if (errors.length) { console.error(`context check failed:\n  ${errors.join('\n  ')}`); process.exit(1); }
console.log(`context: ${n} vocabulary concepts and ${routes} routes in AGENTS.md, rules, skills and guides, and README's tools list, match the repo`);
