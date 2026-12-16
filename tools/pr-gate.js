// The merge gate: reads a pull request's live state and says whether it may merge itself.
//   node tools/pr-gate.js <pr.json> <files.tsv> <rules.json> <default-branch>
//     pr.json     GET repos/{owner}/{repo}/pulls/{n}
//     files.tsv   one changed file per line: its path, a tab, and its old path when renamed
//     rules.json  GET repos/{owner}/{repo}/rules/branches/{default-branch}
//   prints {"verdict", "lane", "reasons"}; .github/workflows/pr-gate.yml acts on the verdict.
// Verdicts: auto (enable auto-merge), wait (no auto-merge yet), kim (label `needs Kim`, no auto-merge),
// error (the PR body names no lane: the gate check fails), skip (the PR is closed).
// docs/merging.md explains the lanes; tests/pr-gate.test.js plants each case.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

/** @typedef {'quick' | 'standard' | 'deep'} Lane */
/** @typedef {'auto' | 'wait' | 'kim' | 'error' | 'skip'} Verdict */

// In the path lists, a pattern ending in `/` matches everything under that folder; any other matches one path.
/** Paths only Kim merges: the gate and CI themselves, the agents' rules, dependencies, and what moves saved shots. */
export const KIM_PATHS = [
  '.github/', '.claude/', 'AGENTS.md', 'CLAUDE.md', 'package.json', 'package-lock.json', 'tools/pr-gate.js',
  'tests/fixtures/', 'tests/golden.test.js', 'tests/shotcode.test.js', 'tests/helpers.js', 'tests/pr-gate.test.js',
  'src/app/shotcode.js', 'tsconfig.json',
];
/** Paths that make a pull request deep: the engine, the referee, the shared types, and the checks CI runs. */
export const DEEP_PATHS = [
  'src/physics/', 'src/rules/', 'src/contracts.d.ts', 'tools/check-context.js', 'tools/doc-figures.js', 'tools/figures.js',
  'tests/check-context.test.js', 'tests/boundaries.test.js', 'tests/repo-context.test.js',
];
/** The CI jobs main's rules must require before anything merges itself. */
export const REQUIRED_CHECKS = ['verify', 'browser'];
export const HOLD_LABEL = 'needs Kim';
export const REVIEWED_LABEL = 'reviewed';
/** @type {Lane[]} */ const ORDER = ['quick', 'standard', 'deep'];

/** @param {string} path @param {string[]} patterns */
export const matches = (path, patterns) => patterns.some(p => (p.endsWith('/') ? path.startsWith(p) : path === p));

/** The lane the body declares on a `Lane:` line, or null. @param {string | null | undefined} body @returns {Lane | null} */
export function readLane(body) {
  const text = (body ?? '').replace(/^```[\s\S]*?^```/gm, '').replace(/<!--[\s\S]*?-->/g, '');   // not inside code or comments
  const m = /^[ \t*_-]*Lane[*_]*:[*_ \t]*(quick|standard|deep)\b/im.exec(text);
  return m ? /** @type {Lane} */ (m[1].toLowerCase()) : null;
}

/**
 * Whether main's active rules make a merge wait for CI: a pull request rule and a status-check rule naming every
 * REQUIRED_CHECKS job. Without them auto-merge would merge at once, before CI ran.
 * @param {{ type: string, parameters?: { required_status_checks?: { context: string }[] } }[]} rules
 */
export function rulesGuardMain(rules) {
  if (!Array.isArray(rules)) return false;
  const checks = new Set(rules.filter(r => r.type === 'required_status_checks').flatMap(r => r.parameters?.required_status_checks ?? []).map(c => c.context));
  return rules.some(r => r.type === 'pull_request') && REQUIRED_CHECKS.every(c => checks.has(c));
}

/**
 * @param {{ state: string, draft: boolean, body: string | null, labels: { name: string }[], base: { ref: string }, changed_files: number }} pr
 * @param {string[][]} changes one entry per changed file: its path, then its old path when renamed
 * @param {boolean} guarded the default branch's rules require CI (rulesGuardMain)
 * @param {string} defaultBranch
 * @returns {{ verdict: Verdict, lane: Lane | null, reasons: string[] }}
 */
export function decide(pr, changes, guarded, defaultBranch) {
  const files = changes.flat().filter(Boolean);
  const declared = readLane(pr.body), labels = new Set(pr.labels.map(l => l.name));
  /** @type {string[]} */ const reasons = [];
  if (pr.state !== 'open') return { verdict: 'skip', lane: declared, reasons: [`the pull request is ${pr.state}`] };
  if (!declared) return { verdict: 'error', lane: null, reasons: ['the body has no "Lane: quick", "Lane: standard" or "Lane: deep" line'] };

  const kimFiles = files.filter(f => matches(f, KIM_PATHS)), deepFiles = files.filter(f => matches(f, DEEP_PATHS));
  /** @type {Lane} */ let lane = declared;
  if (deepFiles.length && lane !== 'deep') { reasons.push(`declared ${lane}, but ${deepFiles.join(', ')} make it deep`); lane = 'deep'; }
  if (kimFiles.length) reasons.push(`only Kim merges changes to ${kimFiles.join(', ')}`);
  if (labels.has(HOLD_LABEL)) reasons.push(`labelled "${HOLD_LABEL}"`);
  if (kimFiles.length || labels.has(HOLD_LABEL)) return { verdict: 'kim', lane, reasons };

  /** @type {string[]} */ const waits = [];
  if (pr.base.ref !== defaultBranch) waits.push(`targets ${pr.base.ref}, not ${defaultBranch}: only pull requests into ${defaultBranch} merge themselves`);
  if (changes.length !== pr.changed_files) waits.push(`read ${changes.length} of ${pr.changed_files} changed files`);
  if (pr.draft) waits.push('draft');
  if (lane === 'deep' && !labels.has(REVIEWED_LABEL)) waits.push(`deep lane: waits for the "${REVIEWED_LABEL}" label, added after the independent review`);
  if (!guarded) waits.push(`main's rules do not yet require a pull request and the ${REQUIRED_CHECKS.join(' and ')} checks, so auto-merge would not wait for CI`);
  if (waits.length) return { verdict: 'wait', lane, reasons: [...reasons, ...waits] };
  return { verdict: 'auto', lane, reasons: [...reasons, `${lane} lane: merges itself when CI is green`] };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const [prPath, filesPath, rulesPath, defaultBranch] = process.argv.slice(2);
  if (!defaultBranch) { console.error('usage: node tools/pr-gate.js <pr.json> <files.tsv> <rules.json> <default-branch>'); process.exit(2); }
  const pr = JSON.parse(readFileSync(prPath, 'utf8'));
  const changes = readFileSync(filesPath, 'utf8').split('\n').filter(l => l.trim()).map(l => l.split('\t').map(s => s.trim()));
  const rules = JSON.parse(readFileSync(rulesPath, 'utf8'));
  console.log(JSON.stringify(decide(pr, changes, rulesGuardMain(rules), defaultBranch)));
}
