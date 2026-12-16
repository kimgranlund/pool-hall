// The merge gate: reads a pull request's live state and says whether it may merge itself.
//   node tools/pr-gate.js <pr.json> <files.txt> <rules.json>
//     pr.json     GET repos/{owner}/{repo}/pulls/{n}
//     files.txt   one changed path per line (renames list the old path too)
//     rules.json  GET repos/{owner}/{repo}/rules/branches/main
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
  'tests/fixtures/', 'tests/golden.test.js', 'src/app/shotcode.js',
];
/** Paths that make a pull request deep: the engine, the referee, the shared types, and the checks CI runs. */
export const DEEP_PATHS = [
  'src/physics/', 'src/rules/', 'src/contracts.d.ts', 'tools/check-context.js', 'tools/doc-figures.js', 'tools/figures.js',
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
  const m = /^[ \t>*_-]*Lane[*_]*:[*_ \t]*(quick|standard|deep)\b/im.exec(body ?? '');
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
 * @param {{ state: string, draft: boolean, body: string | null, labels: { name: string }[] }} pr
 * @param {string[]} files @param {boolean} guarded main's rules require CI (rulesGuardMain)
 * @returns {{ verdict: Verdict, lane: Lane | null, reasons: string[] }}
 */
export function decide(pr, files, guarded) {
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
  if (pr.draft) waits.push('draft');
  if (lane === 'deep' && !labels.has(REVIEWED_LABEL)) waits.push(`deep lane: waits for the "${REVIEWED_LABEL}" label, added after the independent review`);
  if (!guarded) waits.push(`main's rules do not yet require a pull request and the ${REQUIRED_CHECKS.join(' and ')} checks, so auto-merge would not wait for CI`);
  if (waits.length) return { verdict: 'wait', lane, reasons: [...reasons, ...waits] };
  return { verdict: 'auto', lane, reasons: [...reasons, `${lane} lane: merges itself when CI is green`] };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const [prPath, filesPath, rulesPath] = process.argv.slice(2);
  if (!rulesPath) { console.error('usage: node tools/pr-gate.js <pr.json> <files.txt> <rules.json>'); process.exit(2); }
  const pr = JSON.parse(readFileSync(prPath, 'utf8'));
  const files = readFileSync(filesPath, 'utf8').split('\n').map(s => s.trim()).filter(Boolean);
  const rules = JSON.parse(readFileSync(rulesPath, 'utf8'));
  console.log(JSON.stringify(decide(pr, files, rulesGuardMain(rules))));
}
