// Check the repo's knowledge files against the code, so they cannot drift:
//   vocabulary.json  shape (the KOS fields validate_kos.py reads), unique labels, every concept used
//                    somewhere in the code, the page or the docs, no retired label (hiddenLabel) in any of those
//                    or in the CSS under styles/ or the guide under design-system/, and every
//                    `path#identifier` evidence still naming a file that holds that identifier
//   routes           every repo path written in backticks in AGENTS.md, a rule (.claude/rules/*.md), a guide (docs/*.md) or a skill
//                    (.claude/skills/*/SKILL.md) exists, wherever it sits (src/, .claude/, .github/, docs/ ...),
//                    and every `npm run <script>` names a script in package.json
//   INDEX.md         in every folder that has one, the `- \`name\`` rows name exactly the folder's entries (files, and
//                    folders written with a trailing /; dotfiles, INDEX.md and CONTEXT.md not counted); each folder
//                    in FOLDERS has both an INDEX.md and a CONTEXT.md, each in SUBFOLDERS an INDEX.md; both kinds are
//                    route files and vocabulary corpus
//   README.md        its Layout block names every folder in FOLDERS, and every path a row starts with exists
//   guides           every guide in docs/ (each docs/*.md but INDEX.md and CONTEXT.md) is routed from AGENTS.md
//   node tools/check-context.js     exit 1 listing every finding (tests/check-context.test.js plants faults)
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const read = (/** @type {string} */ p) => readFileSync(root + p, 'utf8');
/** @type {string[]} */ const errors = [];
const fail = (/** @type {string} */ m) => errors.push(m);

const CONCEPT = new Set(['id', 'prefLabel', 'altLabel', 'hiddenLabel', 'definition', 'scopeNote', 'excludes', 'broader', 'narrower', 'related', 'scheme', 'evidence', 'deprecated', 'replacedBy']);
/** Folders that must carry an INDEX.md (what is here) and a CONTEXT.md (why, and what to watch for): src/ and each layer,
 * the tests, the tools and the guides. SUBFOLDERS must carry an INDEX.md; their parent's CONTEXT.md covers them. Any other
 * folder may add either; an INDEX.md outside dot folders and node_modules is checked. */
const FOLDERS = ['src', 'src/physics', 'src/rules', 'src/app', 'src/view', 'src/input', 'src/audio', 'tests', 'tools', 'docs'];
const SUBFOLDERS = ['src/app/ai', 'src/rules/games', 'tests/browser'];
const FOLDER_DOCS = ['INDEX.md', 'CONTEXT.md'];
const SKIP = new Set(['node_modules', '.git']);
/** Every INDEX.md and CONTEXT.md in the repo, as repo paths. */
function folderDocs() {
  /** @type {string[]} */ const out = [];
  /** @param {string} dir */
  const walk = dir => { for (const f of readdirSync(root + (dir || '.'))) {
    if (SKIP.has(f) || f.startsWith('.')) continue;
    const p = dir ? `${dir}/${f}` : f;
    if (statSync(root + p).isDirectory()) walk(p); else if (FOLDER_DOCS.includes(f)) out.push(p);
  } };
  walk('');
  return out.sort();
}
/** Where labels are looked for: the code, the page and the docs, where a concept must be used and a retired label must
 *  not appear; and the stylesheets under styles/ and the design-system guide (`scanOnly`), where a retired label must
 *  not appear but a label found (a selector such as `[data-variant=power]`, or the guide describing the game) is not a
 *  use of the concept. The guide's INDEX.md and CONTEXT.md are folder docs, so they stay in the first group. */
function corpus() {
  /** Every file under `dir` whose name matches `ext`. @param {string} dir @param {RegExp} ext @returns {string[]} */
  const walk = (dir, ext) => !existsSync(root + dir) ? [] : readdirSync(root + dir).flatMap(f => {
    const p = `${dir}/${f}`;
    return statSync(root + p).isDirectory() ? walk(p, ext) : ext.test(f) ? [p] : [];
  });
  const files = ['index.html', 'doc.html', 'README.md', 'AGENTS.md', ...walk('src', /\.(js|ts)$/), ...folderDocs()].filter(f => existsSync(root + f));
  const scanned = [...walk('styles', /\.css$/), ...walk('design-system', /\.(md|html|js|css)$/).filter(f => !files.includes(f))];
  return [...files.map(f => ({ f, text: read(f), scanOnly: false })), ...scanned.map(f => ({ f, text: read(f), scanOnly: true }))];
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
    if (live.length && !files.some(({ text, scanOnly }) => !scanOnly && live.some(l => termRe(l).test(text)))) fail(`${at}: no file under src/, index.html or the docs uses any of its labels; drop it or deprecate it`);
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
  for (const f of dir('docs')) if (f.endsWith('.md') && !FOLDER_DOCS.includes(f)) files.push(`docs/${f}`);   // guides AGENTS.md routes to
  return [...files, ...folderDocs()];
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

/** Each INDEX.md names exactly its folder's entries, and each folder in FOLDERS has both files. @returns {number} rows checked */
function checkIndexes() {
  let rows = 0;
  for (const d of FOLDERS) for (const f of FOLDER_DOCS) if (!existsExact(`${d}/${f}`)) fail(`${d}/ has no ${f}; every folder in FOLDERS (tools/check-context.js) carries one`);
  for (const d of SUBFOLDERS) if (!existsExact(`${d}/INDEX.md`)) fail(`${d}/ has no INDEX.md; every folder in SUBFOLDERS (tools/check-context.js) carries one`);
  for (const idx of folderDocs().filter(p => p.endsWith('INDEX.md'))) {
    const dir = idx.slice(0, -'INDEX.md'.length), text = read(idx).replace(/^```[\s\S]*?^```/gm, '');
    const named = [...text.matchAll(/^[-*] `([^`]+)`/gm)].map(m => m[1]);
    const have = readdirSync(root + (dir || '.')).filter(f => !f.startsWith('.') && !SKIP.has(f) && !FOLDER_DOCS.includes(f))
      .map(f => statSync(root + dir + f).isDirectory() ? `${f}/` : f);
    for (const n of new Set(named)) if (named.indexOf(n) !== named.lastIndexOf(n)) fail(`${idx} lists ${n} twice`);
    for (const f of have) if (!named.includes(f)) fail(`${idx} does not list ${f}`);
    for (const n of new Set(named)) if (!have.includes(n)) fail(`${idx} lists ${n}, which is not in ${dir || './'}${have.includes(`${n}/`) ? ` (a folder: write ${n}/)` : ''}`);
    rows += named.length;
  }
  return rows;
}

/** README's Layout block names every folder in FOLDERS, and every path a row starts with exists. */
function checkReadme() {
  const text = read('README.md'), at = text.indexOf('## Layout'), open = text.indexOf('```', at), close = text.indexOf('```', open + 3);
  if (at < 0 || open < 0 || close < 0) return fail('README.md: no ## Layout block with a fenced file list');
  const rows = [...text.slice(open + 3, close).matchAll(/^(\S+)/gm)].map(m => m[1]);
  for (const d of FOLDERS) if (!rows.includes(`${d}/`)) fail(`README.md Layout does not list ${d}/`);
  for (const r of rows) if (!existsExact(r)) fail(`README.md Layout lists ${r}, which does not exist`);
}

/** Every guide in docs/ is routed from AGENTS.md (docs/CONTEXT.md: a guide nothing routes to is dead weight). */
function checkGuides() {
  const agents = read('AGENTS.md');
  for (const f of readdirSync(root + 'docs')) {
    if (!f.endsWith('.md') || FOLDER_DOCS.includes(f)) continue;
    if (!agents.includes(`\`docs/${f}\``)) fail(`AGENTS.md does not route to docs/${f}; add a row for it, or fold it into the guide that owns the topic`);
  }
}

const n = checkVocabulary(), routes = checkRoutes(), rows = checkIndexes();
checkReadme();
checkGuides();
if (errors.length) { console.error(`context check failed:\n  ${errors.join('\n  ')}`); process.exit(1); }
console.log(`context: ${n} vocabulary concepts, ${routes} routes in AGENTS.md, rules, skills, guides and folder docs, ${rows} INDEX.md rows, README's Layout and the guides' routes match the repo`);
