// The merge gate: reads a pull request's live state and says whether it may merge itself.
//   node tools/pr-gate.js <pr.json> <files.tsv> <rules.json> <default-branch> [evidence.json]
//     pr.json        GET repos/{owner}/{repo}/pulls/{n}
//     files.tsv      one changed file per line: its path, a tab, and its old path when renamed
//     rules.json     GET repos/{owner}/{repo}/rules/branches/{default-branch}
//     evidence.json  {events, checks, ciRuns}: the issue's label events, the head's check runs, and CI's pull_request
//                    runs on the head (see Evidence). Without it a pull request held for Kim never merges itself.
//   prints {"verdict", "lane", "reasons"}; .github/workflows/pr-gate.yml acts on the verdict.
// Verdicts: auto (enable auto-merge), wait (no auto-merge yet), kim (label `needs Kim`, no auto-merge; or, with Kim's
// approval and the review both valid on the head and CI green, auto: see heldFaults),
// error (the PR body names no lane: the gate check fails), skip (the PR is closed).
// docs/merging.md explains the lanes; tests/pr-gate.test.js plants each case.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

/** @typedef {'quick' | 'standard' | 'deep'} Lane */
/** @typedef {'auto' | 'wait' | 'kim' | 'error' | 'skip'} Verdict */
/** @typedef {{ event: string, created_at: string, label?: { name: string }, actor?: { login: string, type: string } | null, performed_via_github_app?: { slug: string } | null }} IssueEvent */
/** @typedef {{ id: number, name: string, status: string, conclusion: string | null, app?: { id: number } | null }} CheckRun */
/** @typedef {{ event: string, head_sha: string, created_at: string }} CiRun */
/**
 * What the gate reads to judge approvals on a held pull request, all from GitHub's API:
 * events (GET issues/{n}/events), checks (GET commits/{head}/check-runs) and ciRuns (GET
 * actions/workflows/ci.yml/runs?head_sha={head}&event=pull_request).
 * @typedef {{ events: IssueEvent[], checks: CheckRun[], ciRuns: CiRun[] }} Evidence
 */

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
/** Kim's approval of a held pull request. Only a label event by KIM_LOGIN, made without any GitHub App, counts. */
export const APPROVED_LABEL = 'kim-approved';
export const KIM_LOGIN = 'kimgranlund';
/** GitHub Actions' app id: only its check runs count as CI (main's ruleset pins the required checks to it too). */
export const ACTIONS_APP_ID = 15368;
/**
 * Whether a valid kim-approved label may stand for Kim's own approval. False until no agent acts through Kim's
 * personal token: a label Kim adds on github.com and one an agent adds with Kim's gh login or a personal token
 * look the same to the API (pull requests 147 and 162 were opened that way, with no app). Agents that act through
 * the Claude or Codex apps are told apart by the app. Flipping this is a Kim path, merged by Kim (docs/merging.md).
 */
export const TRUST_KIM_APPROVED = false;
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

/** The newest event that added the label, or null. @param {IssueEvent[]} events @param {string} name */
const lastLabeled = (events, name) => events.filter(e => e.event === 'labeled' && e.label?.name === name)
  .reduce((/** @type {IssueEvent | null} */ last, e) => (!last || Date.parse(e.created_at) >= Date.parse(last.created_at) ? e : last), null);

/**
 * When the head was last pushed, in ms: the newest CI pull_request run on that commit (GitHub stamps its created_at
 * when the push arrives). Null when CI has no run on it, so nothing can be dated against the head.
 * @param {CiRun[]} runs @param {string} sha
 */
export function headPushedAt(runs, sha) {
  const times = runs.filter(r => r.event === 'pull_request' && r.head_sha === sha).map(r => Date.parse(r.created_at));
  return times.length && times.every(Number.isFinite) ? Math.max(...times) : null;
}

/**
 * Why the label is not a valid approval of the head, or null when it is: present now, its newest labelled event after
 * the head was pushed and, when kimOnly, made by KIM_LOGIN as a user and through no GitHub App.
 * @param {string} name @param {Set<string>} labels @param {IssueEvent[]} events @param {number | null} pushedAt @param {boolean} kimOnly
 */
export function approvalFault(name, labels, events, pushedAt, kimOnly) {
  if (!labels.has(name)) return `no "${name}" label`;
  const e = lastLabeled(events, name);
  if (!e) return `no event shows who added "${name}"`;
  if (pushedAt === null) return `no CI run shows when the head was pushed, so "${name}" cannot be dated against it`;
  if (!(Date.parse(e.created_at) > pushedAt)) return `"${name}" was added before the head was pushed`;
  if (!kimOnly) return null;
  if (e.actor?.login !== KIM_LOGIN || e.actor?.type !== 'User') return `"${name}" was added by ${e.actor?.login ?? 'an unknown account'}, not ${KIM_LOGIN}`;
  if (e.performed_via_github_app) return `"${name}" was added through the ${e.performed_via_github_app.slug ?? 'unknown'} app, which agents use`;
  return null;
}

/** What keeps CI from being green on the head: for each required check, its newest GitHub Actions run. @param {CheckRun[]} checks */
export function ciFaults(checks) {
  return REQUIRED_CHECKS.flatMap(name => {
    const c = checks.filter(r => r.name === name && r.app?.id === ACTIONS_APP_ID).sort((a, b) => b.id - a.id)[0];
    if (!c) return [`no ${name} check on the head`];
    if (c.status !== 'completed') return [`${name} is ${c.status}`];
    return c.conclusion === 'success' ? [] : [`${name} ended ${c.conclusion}`];
  });
}

/**
 * What keeps a pull request held for Kim from merging itself; none means it may. It needs both approvals valid on the
 * head (the review and Kim's, neither standing for the other), CI green, and the gate trusting the label.
 * @param {string} head @param {Set<string>} labels @param {Evidence | undefined} evidence @param {boolean} trust
 */
export function heldFaults(head, labels, evidence, trust) {
  if (!labels.has(APPROVED_LABEL)) return [trust ? `waits for Kim to add "${APPROVED_LABEL}" or to merge` : 'waits for Kim to merge'];
  if (!evidence || !Array.isArray(evidence.events) || !Array.isArray(evidence.checks) || !Array.isArray(evidence.ciRuns))
    return ['no approval evidence was read'];
  const pushedAt = headPushedAt(evidence.ciRuns, head);
  const faults = [approvalFault(REVIEWED_LABEL, labels, evidence.events, pushedAt, false),
    approvalFault(APPROVED_LABEL, labels, evidence.events, pushedAt, true)].filter(f => f !== null);
  if (!trust) faults.push(`the gate does not trust "${APPROVED_LABEL}" yet: agents can add it with Kim's own token (TRUST_KIM_APPROVED)`);
  return [...faults, ...ciFaults(evidence.checks)];
}

/**
 * @param {{ state: string, draft: boolean, body: string | null, labels: { name: string }[], base: { ref: string }, head: { sha: string }, changed_files: number }} pr
 * @param {string[][]} changes one entry per changed file: its path, then its old path when renamed
 * @param {boolean} guarded the default branch's rules require CI (rulesGuardMain)
 * @param {string} defaultBranch
 * @param {Evidence} [evidence] read only for a pull request held for Kim
 * @param {boolean} [trust] TRUST_KIM_APPROVED unless a test sets it
 * @returns {{ verdict: Verdict, lane: Lane | null, reasons: string[] }}
 */
export function decide(pr, changes, guarded, defaultBranch, evidence, trust = TRUST_KIM_APPROVED) {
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
  const held = kimFiles.length > 0 || labels.has(HOLD_LABEL);

  /** @type {string[]} */ const waits = [];
  if (pr.base.ref !== defaultBranch) waits.push(`targets ${pr.base.ref}, not ${defaultBranch}: only pull requests into ${defaultBranch} merge themselves`);
  if (changes.length !== pr.changed_files) waits.push(`read ${changes.length} of ${pr.changed_files} changed files`);
  if (pr.draft) waits.push('draft');
  if (!guarded) waits.push(`main's rules do not yet require a pull request and the ${REQUIRED_CHECKS.join(' and ')} checks, so auto-merge would not wait for CI`);
  if (held) {
    const faults = [...heldFaults(pr.head?.sha ?? '', labels, evidence, trust), ...waits];
    if (faults.length) return { verdict: 'kim', lane, reasons: [...reasons, ...faults] };
    return { verdict: 'auto', lane, reasons: [...reasons, `approved by Kim and reviewed on ${pr.head.sha.slice(0, 7)}, CI green: merges itself`] };
  }
  if (lane === 'deep' && !labels.has(REVIEWED_LABEL)) waits.push(`deep lane: waits for the "${REVIEWED_LABEL}" label, added after the independent review`);
  if (waits.length) return { verdict: 'wait', lane, reasons: [...reasons, ...waits] };
  return { verdict: 'auto', lane, reasons: [...reasons, `${lane} lane: merges itself when CI is green`] };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const [prPath, filesPath, rulesPath, defaultBranch, evidencePath] = process.argv.slice(2);
  if (!defaultBranch) { console.error('usage: node tools/pr-gate.js <pr.json> <files.tsv> <rules.json> <default-branch> [evidence.json]'); process.exit(2); }
  const pr = JSON.parse(readFileSync(prPath, 'utf8'));
  const changes = readFileSync(filesPath, 'utf8').split('\n').filter(l => l.trim()).map(l => l.split('\t').map(s => s.trim()));
  const rules = JSON.parse(readFileSync(rulesPath, 'utf8'));
  const evidence = evidencePath ? JSON.parse(readFileSync(evidencePath, 'utf8')) : undefined;
  console.log(JSON.stringify(decide(pr, changes, rulesGuardMain(rules), defaultBranch, evidence)));
}
