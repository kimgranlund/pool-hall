// Check the repo's knowledge files against the code, so they cannot drift:
//   vocabulary.json  shape (the KOS fields validate_kos.py reads), unique labels, every concept used
//                    somewhere, no retired label (hiddenLabel) in the UI or docs, and every
//                    `path#identifier` evidence still naming a file that holds that identifier
//   routes           every repo path written in backticks in AGENTS.md, a rule (.claude/rules/*.md) or a skill
//                    (.claude/skills/*/SKILL.md) exists, wherever it sits (src/, .claude/, .github/, docs/ ...),
//                    and every `npm run <script>` names a script in package.json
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

/** The files an agent is routed by: the entry, the rules and the skills. */
function routeFiles() {
  /** @type {string[]} */ const files = ['AGENTS.md'];
  const dir = (/** @type {string} */ d) => existsSync(root + d) ? readdirSync(root + d) : [];
  for (const f of dir('.claude/rules')) if (f.endsWith('.md')) files.push(`.claude/rules/${f}`);
  for (const d of dir('.claude/skills')) if (existsSync(root + `.claude/skills/${d}/SKILL.md`)) files.push(`.claude/skills/${d}/SKILL.md`);
  return files;
}
/**
 * Repo paths and npm scripts named inside the backticked spans of a Markdown text. A path is a token with a slash,
 * or a file name with an extension; a token that runs into a placeholder (`claude/<topic>`) or starts at `/` (a
 * path outside the repo) is not one.
 * @param {string} text @returns {{ paths: string[], scripts: string[] }}
 */
function routesIn(text) {
  /** @type {string[]} */ const paths = [], scripts = [];
  for (const [, span] of text.matchAll(/`([^`\n]+)`/g)) {
    for (const [, s] of span.matchAll(/(?:^|\s)npm run ([\w:-]+)/g)) scripts.push(s);
    for (const [, p] of span.matchAll(/(?<![\w.\/<*-])(\.?[\w-]+(?:[.\/][\w-]+)*\/?)(?![\w<>(-])/g))
      if (p.includes('/') || /\.(md|json|html|js|cjs|ts|ya?ml|sh|png)$/.test(p)) paths.push(p);
  }
  return { paths, scripts };
}
function checkRoutes() {
  const scripts = JSON.parse(read('package.json')).scripts ?? {};
  let n = 0;
  for (const f of routeFiles()) {
    const { paths, scripts: named } = routesIn(read(f));
    for (const p of new Set(paths)) { n++; if (!existsSync(root + p)) fail(`${f} routes to ${p}, which does not exist`); }
    for (const s of new Set(named)) if (!(s in scripts)) fail(`${f} names npm run ${s}, which package.json does not define`);
  }
  return n;
}

const n = checkVocabulary(), routes = checkRoutes();
if (errors.length) { console.error(`context check failed:\n  ${errors.join('\n  ')}`); process.exit(1); }
console.log(`context: ${n} vocabulary concepts and ${routes} routes in AGENTS.md, rules and skills match the repo`);
