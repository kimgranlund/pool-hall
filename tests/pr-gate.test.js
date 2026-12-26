// The merge gate (tools/pr-gate.js) must hold back every pull request it claims to hold back. Each case plants one
// condition; the first case is the control that does merge, so a gate that holds everything also fails here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { decide as decideOn, readLane, rulesGuardMain, REQUIRED_CHECKS, KIM_PATHS, DEEP_PATHS, KIM_LOGIN, ACTIONS_APP_ID,
  TRUST_KIM_APPROVED, HEAD_EVENTS, APPROVAL_APPS } from '../tools/pr-gate.js';

const read = (/** @type {string} */ p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const ruleset = JSON.parse(read('.github/rulesets/main.json'));
/** @param {Partial<{ state: string, draft: boolean, body: string, labels: string[] }>} o */
const pr = (o = {}) => ({ state: 'open', draft: false, body: 'Lane: standard\n\n## Changes', changed_files: -1, base: { ref: 'main' }, head: { sha: HEAD, ref: BRANCH }, ...o, labels: (o.labels ?? []).map(name => ({ name })) });
/** Decide on a list of paths into main; changed_files matches the list unless the case sets it. A pattern ending in / stands for a file under it.
 * @param {ReturnType<typeof pr>} p @param {string[]} files @param {boolean} guarded
 * @param {import('../tools/pr-gate.js').Evidence} [evidence] @param {boolean} [trust] */
const decide = (p, files, guarded, evidence, trust) => decideOn({ ...p, changed_files: p.changed_files < 0 ? files.length : p.changed_files }, files.map(f => [f.endsWith('/') ? `${f}x.js` : f]), guarded, 'main', evidence, trust);

// Approval evidence for a held pull request: by default the head was pushed at minute 5, the reviewer (through the
// Claude app) added `reviewed` at 10, Kim added `kim-approved` by hand at 12, and both required checks are green.
const HEAD = 'c0ffee1c0ffee1c0ffee1c0ffee1c0ffee1c0ff', BRANCH = 'claude/gate-case';
const at = (/** @type {number} */ minute) => new Date(Date.UTC(2026, 11, 23, 1, minute)).toISOString();
const KIM = { login: KIM_LOGIN, type: 'User' }, CLAUDE = { slug: 'claude' };
/** @param {string} name @param {number} minute @param {{ login: string, type: string } | null} actor @param {{ slug: string } | null} app */
const labeled = (name, minute, actor = KIM, app = null) => ({ event: 'labeled', created_at: at(minute), label: { name }, actor, performed_via_github_app: app });
/** @param {string} name @param {string} status @param {string | null} conclusion */
const check = (name, status = 'completed', conclusion = 'success', id = 100, appId = ACTIONS_APP_ID) => ({ id, name, status, conclusion, app: { id: appId } });
const pushed = (/** @type {number} */ minute, sha = HEAD, branch = BRANCH) => ({ event: 'pull_request', head_sha: sha, head_branch: branch, created_at: at(minute) });
/** @param {Partial<import('../tools/pr-gate.js').Evidence>} o @returns {import('../tools/pr-gate.js').Evidence} */
const evidence = (o = {}) => ({
  events: [labeled('reviewed', 10, KIM, CLAUDE), labeled('kim-approved', 12)],
  checks: REQUIRED_CHECKS.map((n, i) => check(n, 'completed', 'success', 100 + i)), ciRuns: [pushed(5)], ...o,
});
const BOTH = ['needs Kim', 'reviewed', 'kim-approved'];
/** A pull request held for Kim by a Kim path, with the given labels and evidence, judged with the label trusted. */
const held = (/** @type {string[]} */ labels, ev = evidence(), o = {}) =>
  decide(pr({ body: 'Lane: deep', labels, ...o }), ['.github/workflows/ci.yml', 'src/view/hud.js'], true, ev, true);

test('control: a standard view change on a guarded main merges itself', () => {
  assert.equal(decide(pr(), ['src/view/hud.js', 'tests/browser/trays.test.js'], true).verdict, 'auto');
  assert.equal(decide(pr({ body: 'Lane: quick' }), ['README.md'], true).verdict, 'auto');
});

test('no lane line fails the gate', () => {
  assert.equal(decide(pr({ body: '## Changes\nstandard work' }), ['src/view/hud.js'], true).verdict, 'error');
  assert.equal(decide(pr({ body: '' }), [], true).verdict, 'error');
});

test('main without required checks: nothing merges itself', () => {
  assert.equal(decide(pr(), ['src/view/hud.js'], false).verdict, 'wait');
});

test('drafts wait', () => assert.equal(decide(pr({ draft: true }), ['src/view/hud.js'], true).verdict, 'wait'));

test('every deep path raises the lane', () => {
  for (const f of ['src/physics/params.js', 'src/rules/outcome.js', 'src/contracts.d.ts', 'tools/check-context.js', 'tools/doc-figures.js',
    'tools/figures.js', 'tools/test-counts.js', 'tests/test-counts.test.js', 'tests/check-context.test.js', 'tests/boundaries.test.js', 'tests/repo-context.test.js'])
    assert.equal(decide(pr(), [f], true).lane, 'deep', f);
  for (const f of DEEP_PATHS) assert.deepEqual([decide(pr({ body: 'Lane: quick' }), [f], true).verdict, decide(pr(), [f], true).lane], ['wait', 'deep'], f);
});

test('a pull request into another branch, or with files read short, waits', () => {
  assert.equal(decide(pr({ base: { ref: 'claude/x' } }), ['src/view/hud.js'], true).verdict, 'wait');
  assert.equal(decide(pr({ changed_files: 3001 }), ['src/view/hud.js'], true).verdict, 'wait');
});

test('deep paths raise the lane and wait for the reviewed label', () => {
  const d = decide(pr({ body: 'Lane: quick' }), ['src/physics/params.js'], true);
  assert.deepEqual([d.verdict, d.lane], ['wait', 'deep']);
  assert.equal(decide(pr({ body: 'Lane: deep' }), ['src/rules/outcome.js'], true).verdict, 'wait');
  assert.equal(decide(pr({ body: 'Lane: deep', labels: ['reviewed'] }), ['src/rules/outcome.js'], true, evidence()).verdict, 'auto');
  assert.equal(decide(pr({ body: 'Lane: deep', labels: ['reviewed'] }), ['src/rules/outcome.js'], true).verdict, 'wait', 'no evidence to date the review');
  assert.equal(decide(pr({ body: 'Lane: deep' }), ['src/view/hud.js'], true).verdict, 'wait', 'a declared deep lane is kept');
});

test('every Kim path, and the needs Kim label, hold for Kim, reviewed or not', () => {
  for (const f of KIM_PATHS) assert.equal(decide(pr({ body: 'Lane: deep', labels: ['reviewed'] }), ['src/view/hud.js', f], true).verdict, 'kim', f);
  for (const f of ['.github/workflows/ci.yml', '.github/rulesets/main.json', '.claude/rules/physics.md', 'CLAUDE.md', 'package.json',
    'tests/fixtures/physics-golden.json', 'tests/shotcode.test.js', 'tsconfig.json'])
    assert.equal(decide(pr(), [f], true).verdict, 'kim', f);
  const renamed = decideOn({ ...pr(), changed_files: 1 }, [['src/view/gate.js', 'tools/pr-gate.js']], true, 'main');
  assert.equal(renamed.verdict, 'kim', 'a file renamed away from a Kim path is still held');
  assert.equal(decide(pr({ labels: ['needs Kim'] }), ['README.md'], true).verdict, 'kim');
});

test('control: a held pull request with both approvals on its head and CI green merges itself', () => {
  const d = held(BOTH);
  assert.equal(d.verdict, 'auto', d.reasons.join('; '));
  assert.equal(held(BOTH, evidence(), { body: 'Lane: quick' }).verdict, 'auto', 'a held change needs the review whatever its lane');
});

test('a held pull request without both approvals waits for Kim', () => {
  assert.equal(held(['needs Kim']).verdict, 'kim', 'neither');
  const onlyKim = held(['needs Kim', 'kim-approved']);
  assert.deepEqual([onlyKim.verdict, onlyKim.reasons.includes('no "reviewed" label')], ['kim', true], 'kim-approved never stands for the review');
  const onlyReview = held(['needs Kim', 'reviewed']);
  assert.equal(onlyReview.verdict, 'kim', 'the review never stands for Kim');
  assert.match(onlyReview.reasons.join('; '), /waits for Kim's approval \("kim-approved"\) or Kim's merge/);
});

test('an approval taken off no longer counts, though its event remains; added again after the push it does', () => {
  for (const kept of [['needs Kim', 'reviewed'], ['needs Kim', 'kim-approved']]) assert.equal(held(kept).verdict, 'kim', kept.join(', '));
  const removed = { ...labeled('kim-approved', 13), event: 'unlabeled' };
  assert.equal(held(BOTH, evidence({ events: [...evidence().events, removed, labeled('kim-approved', 14)] })).verdict, 'auto');
  const d = held(BOTH, evidence({ events: [...evidence().events, removed] }));
  assert.deepEqual([d.verdict, d.reasons.includes('the newest event for "kim-approved" removed it')], ['kim', true],
    'a label whose newest event removed it does not count, even if the label list still shows it');
});

test('a push after an approval makes that approval stale, and the gate takes it off', () => {
  /** @type {[ReturnType<typeof pushed>[], string[]][]} */
  const cases = [[[pushed(5), pushed(11)], ['reviewed']], [[pushed(13)], ['reviewed', 'kim-approved']], [[pushed(12)], ['reviewed', 'kim-approved']]];
  for (const [ciRuns, stale] of cases) {
    const d = held(BOTH, evidence({ ciRuns }));
    assert.deepEqual([d.verdict, d.stale], ['kim', stale], JSON.stringify(ciRuns));
    for (const l of stale) assert.ok(d.reasons.includes(`"${l}" was added before the head was pushed or reopened`), d.reasons.join('; '));
  }
  assert.deepEqual(held(BOTH).stale, [], 'valid approvals stay');
  for (const event of HEAD_EVENTS) {
    const after = held(BOTH, evidence({ events: [...evidence().events, { event, created_at: at(13) }] }));
    assert.deepEqual([after.verdict, after.stale], ['kim', ['reviewed', 'kim-approved']], `${event} after the approvals`);
    const before = held(BOTH, evidence({ events: [{ event, created_at: at(7) }, ...evidence().events] }));
    assert.deepEqual([before.verdict, before.stale], ['auto', []], `${event} before the approvals leaves them valid`);
  }
  assert.deepEqual([...HEAD_EVENTS].sort(), ['automatic_base_change_succeeded', 'base_ref_changed', 'head_ref_force_pushed', 'reopened']);
  const deep = decide(pr({ body: 'Lane: deep', labels: ['reviewed'] }), ['src/rules/outcome.js'], true, evidence({ ciRuns: [pushed(11)] }));
  assert.deepEqual([deep.verdict, deep.stale], ['wait', ['reviewed']], 'a deep review from before the push no longer merges it');
  assert.equal(held(BOTH, evidence({ ciRuns: [pushed(5, 'an-older-commit')] })).verdict, 'kim', 'no CI run dates the head');
  assert.equal(held(BOTH, evidence({ ciRuns: [{ ...pushed(5), event: 'push' }] })).verdict, 'kim', 'only pull_request runs date the head');
  assert.equal(held(BOTH, evidence({ ciRuns: [pushed(5, HEAD, 'claude/another-pr')] })).verdict, 'kim', 'another branch\'s run on a shared commit does not date this head');
  const foreignLater = held(BOTH, evidence({ ciRuns: [pushed(5), pushed(13, HEAD, 'claude/another-pr')] }));
  assert.deepEqual([foreignLater.verdict, foreignLater.stale], ['auto', []], 'another branch\'s later run on the shared commit does not stale this pull request\'s approvals');
  assert.equal(held(BOTH, evidence({ ciRuns: [{ ...pushed(5), head_branch: null }] })).verdict, 'kim', 'a run with no branch does not date the head');
  assert.equal(held(BOTH, evidence(), { head: { sha: HEAD } }).verdict, 'kim', 'a pull request with no head branch is not dated');
  assert.equal(held(BOTH, evidence({ ciRuns: [{ ...pushed(5), created_at: 'soon' }] })).verdict, 'kim', 'an unreadable time fails closed');
});

test('CI must be green on the head: failed, pending, cancelled, missing or foreign checks hold', () => {
  const green = evidence().checks, [first, second] = REQUIRED_CHECKS;
  /** @type {[string, ReturnType<typeof check>[]][]} */
  const cases = [
    ['failed', [check(first, 'completed', 'failure', 1), green[1]]],
    ['pending', [check(first, 'in_progress', null, 1), green[1]]],
    ['queued', [green[0], check(second, 'queued', null, 2)]],
    ['cancelled', [check(first, 'completed', 'cancelled', 1), green[1]]],
    ['skipped', [check(first, 'completed', 'skipped', 1), green[1]]],
    ['missing one', [green[0]]],
    ['missing all', []],
    ['from another app', [check(first, 'completed', 'success', 1, 999), green[1]]],
    ['a newer run failed', [...green, check(first, 'completed', 'failure', 500)]],
  ];
  for (const [name, checks] of cases) assert.equal(held(BOTH, evidence({ checks })).verdict, 'kim', name);
  assert.equal(held(BOTH, evidence({ checks: [check(first, 'completed', 'failure', 1), ...green] })).verdict, 'auto', 'a newer green run replaces an old red one');
});

test('a manually held pull request follows the same rule', () => {
  const manual = (/** @type {string[]} */ labels, ev = evidence()) => decide(pr({ labels }), ['README.md'], true, ev, true);
  assert.equal(manual(['needs Kim']).verdict, 'kim');
  assert.equal(manual(['needs Kim', 'reviewed']).verdict, 'kim');
  assert.equal(manual(BOTH).verdict, 'auto');
});

test('kim-approved counts only when added as Kim, by hand or through the Claude app', () => {
  assert.deepEqual(APPROVAL_APPS, ['claude'], 'which apps may approve for Kim is Kim\'s decision (docs/merging.md, 2026-12-24)');
  assert.equal(held(BOTH, evidence({ events: [labeled('reviewed', 10, KIM, CLAUDE), labeled('kim-approved', 12, KIM, CLAUDE)] })).verdict, 'auto',
    'a thread records an approval Kim gave in the project');
  /** @type {[string, ReturnType<typeof labeled>][]} */
  const cases = [
    ['through the Claude app by another account', labeled('kim-approved', 12, { login: 'someone-else', type: 'User' }, CLAUDE)],
    ['through an app with no slug', labeled('kim-approved', 12, KIM, /** @type {{ slug: string }} */ (/** @type {unknown} */ ({})))],
    ...['claude-code', 'not-claude', 'Claude', 'claude ', 'claudebot'].map(slug => /** @type {[string, ReturnType<typeof labeled>]} */ ([`through a near-miss app ${slug}`, labeled('kim-approved', 12, KIM, { slug })])),
    ['through the Codex app', labeled('kim-approved', 12, KIM, { slug: 'chatgpt-codex-connector' })],
    ['by the gate', labeled('kim-approved', 12, { login: 'github-actions[bot]', type: 'Bot' })],
    ['by another account', labeled('kim-approved', 12, { login: 'someone-else', type: 'User' })],
    ['by a bot named like Kim', labeled('kim-approved', 12, { login: KIM_LOGIN, type: 'Bot' })],
    ['by an unknown actor', labeled('kim-approved', 12, null)],
    ['with no record of the app', (({ performed_via_github_app, ...rest }) => rest)(labeled('kim-approved', 12))],
  ];
  for (const [name, event] of cases) assert.equal(held(BOTH, evidence({ events: [labeled('reviewed', 10, KIM, CLAUDE), event] })).verdict, 'kim', name);
  const handThenApp = [labeled('reviewed', 10, KIM, CLAUDE), labeled('kim-approved', 11), labeled('kim-approved', 12, KIM, { slug: 'chatgpt-codex-connector' })];
  assert.equal(held(BOTH, evidence({ events: handThenApp })).verdict, 'kim', 'the newest event decides, not any valid one');
  assert.equal(held(BOTH, evidence({ events: [labeled('reviewed', 10, KIM, CLAUDE)] })).verdict, 'kim', 'no event to check');
  assert.equal(decide(pr({ body: 'Lane: deep', labels: BOTH }), ['.github/workflows/ci.yml'], true, undefined, true).verdict, 'kim', 'no evidence read');
  const malformed = /** @type {import('../tools/pr-gate.js').Evidence} */ (/** @type {unknown} */ ({ events: {}, checks: [], ciRuns: [] }));
  assert.equal(held(BOTH, malformed).verdict, 'kim', 'malformed evidence');
});

test('a kim-approved added through the Claude app is dated and needs the review like any other', () => {
  const byClaude = [labeled('reviewed', 10, KIM, CLAUDE), labeled('kim-approved', 12, KIM, CLAUDE)];
  const stale = held(BOTH, evidence({ events: byClaude, ciRuns: [pushed(13)] }));
  assert.deepEqual([stale.verdict, stale.stale], ['kim', ['reviewed', 'kim-approved']], 'a push after it');
  const partly = held(BOTH, evidence({ events: byClaude, ciRuns: [pushed(11)] }));
  assert.deepEqual([partly.verdict, partly.stale], ['kim', ['reviewed']], 'a review older than the push');
  assert.equal(held(['needs Kim', 'kim-approved'], evidence({ events: [byClaude[1]] })).verdict, 'kim', 'no review');
  const removed = { ...labeled('kim-approved', 13, KIM, CLAUDE), event: 'unlabeled' };
  assert.equal(held(BOTH, evidence({ events: [...byClaude, removed] })).verdict, 'kim', 'taken off to stop the merge');
});

test('provenance read from real label events (recorded 2026-12-23)', () => {
  // Trimmed from GET issues/{n}/events: #139 reviewed added through the Claude app, #152 through the Codex connector,
  // #162 kim-approved by hand (or by an agent with Kim's personal token: the record cannot tell), and the gate's own label.
  const recorded = [
    { event: 'labeled', created_at: at(10), label: { name: 'reviewed' }, actor: { login: 'kimgranlund', type: 'User' }, performed_via_github_app: { slug: 'claude' } },
    { event: 'labeled', created_at: at(11), label: { name: 'needs Kim' }, actor: { login: 'github-actions[bot]', type: 'Bot' }, performed_via_github_app: null },
    { event: 'labeled', created_at: at(12), label: { name: 'kim-approved' }, actor: { login: 'kimgranlund', type: 'User' }, performed_via_github_app: null },
  ];
  // GET actions/workflows/ci.yml/runs?head_sha=…&event=pull_request on PR 163's own head: head_branch is the pull
  // request's head.ref, which the dating relies on.
  const recordedRun = { event: 'pull_request', head_sha: '2a95cc75c3b18d2685629a4ff44c1078997d9ca6', head_branch: 'claude/project-thread-svvpl3', created_at: at(5) };
  const head = { sha: recordedRun.head_sha, ref: 'claude/project-thread-svvpl3' };
  assert.equal(held(BOTH, evidence({ events: recorded, ciRuns: [recordedRun] }), { head }).verdict, 'auto');
  const viaCodex = { ...recorded[2], performed_via_github_app: { slug: 'chatgpt-codex-connector' } };
  assert.equal(held(BOTH, evidence({ events: [recorded[0], viaCodex] })).verdict, 'kim');

});

test('the command line reads the evidence file the workflow writes', () => {
  const dir = mkdtempSync(join(tmpdir(), 'pr-gate-')), file = (/** @type {string} */ n, /** @type {string} */ body) => (writeFileSync(join(dir, n), body), join(dir, n));
  const p = { ...pr({ body: 'Lane: deep', labels: ['reviewed'] }), changed_files: 1 };
  const args = [file('pr.json', JSON.stringify(p)), file('files.tsv', 'src/rules/outcome.js\t\n'), file('rules.json', JSON.stringify(ruleset.rules)), 'main'];
  const run = (/** @type {string[]} */ extra) => JSON.parse(execFileSync('node', ['tools/pr-gate.js', ...args, ...extra], { cwd: new URL('..', import.meta.url) }).toString());
  assert.equal(run([file('evidence.json', JSON.stringify(evidence()))]).verdict, 'auto');
  assert.deepEqual(run([file('stale.json', JSON.stringify(evidence({ ciRuns: [pushed(11)] })))]).stale, ['reviewed']);
  assert.equal(run([]).verdict, 'wait', 'no evidence file');
});

test('the label is trusted by Kim\'s decision; with trust off, a fully approved held pull request waits for Kim', () => {
  assert.equal(TRUST_KIM_APPROVED, true, 'trusting kim-approved is Kim\'s decision (docs/merging.md, 2026-12-23); change this test with it');
  assert.equal(decide(pr({ body: 'Lane: deep', labels: BOTH }), ['.github/workflows/ci.yml'], true, evidence()).verdict, 'auto', 'the committed default');
  const d = decide(pr({ body: 'Lane: deep', labels: BOTH }), ['.github/workflows/ci.yml'], true, evidence(), false);
  assert.deepEqual([d.verdict, d.reasons.some(r => /does not trust "kim-approved"/.test(r))], ['kim', true]);
});

test('the usual waits still apply to a held pull request', () => {
  assert.equal(held(BOTH, evidence(), { draft: true }).verdict, 'kim', 'draft');
  assert.equal(held(BOTH, evidence(), { base: { ref: 'claude/x' } }).verdict, 'kim', 'another base');
  assert.equal(held(BOTH, evidence(), { changed_files: 3001 }).verdict, 'kim', 'files read short');
  assert.equal(decide(pr({ body: 'Lane: deep', labels: BOTH }), ['.github/workflows/ci.yml'], false, evidence(), true).verdict, 'kim', 'main unguarded');
});

test('kim-approved changes nothing outside the held path', () => {
  assert.equal(decide(pr({ labels: ['kim-approved'] }), ['src/view/hud.js'], true).verdict, 'auto');
  assert.equal(decide(pr({ body: 'Lane: deep', labels: ['kim-approved'] }), ['src/rules/outcome.js'], true, evidence(), true).verdict, 'wait',
    'a deep pull request still waits for the review');
});

test('a closed pull request is skipped', () => assert.equal(decide(pr({ state: 'closed' }), [], true).verdict, 'skip'));

test('the lane line is read in the shapes the template and threads write', () => {
  assert.equal(readLane('Lane: quick'), 'quick');
  assert.equal(readLane('**Lane:** Deep\nmore'), 'deep');
  assert.equal(readLane('intro\n- Lane: standard'), 'standard');
  assert.equal(readLane('Lane: fast'), null);
  assert.equal(readLane('Plane: quick'), null);
  assert.equal(readLane('```\nLane: quick\n```\nLane: deep'), 'deep', 'a lane inside a code block is not read');
  assert.equal(readLane('<!-- Lane: quick -->'), null);
});

test('the committed ruleset guards main, and requires exactly the CI jobs', () => {
  assert.equal(rulesGuardMain(ruleset.rules), true);
  assert.equal(ruleset.enforcement, 'active');
  assert.equal(rulesGuardMain(ruleset.rules.filter((/** @type {{ type: string }} */ r) => r.type !== 'required_status_checks')), false);
  assert.equal(rulesGuardMain(ruleset.rules.filter((/** @type {{ type: string }} */ r) => r.type !== 'pull_request')), false);
  assert.equal(rulesGuardMain([]), false);
});

test('every CI job can hold a merge: it is a required check, or the required `browser` waits for it', () => {
  const body = read('.github/workflows/ci.yml').split(/^jobs:\s*$/m)[1];
  const starts = [...body.matchAll(/^ {2}([\w-]+):\s*$/gm)];
  const jobs = new Map(starts.map((m, i) => [m[1], body.slice(m.index, starts[i + 1]?.index)]));
  const browser = jobs.get('browser') ?? '';
  const needs = (/^ {4}needs: \[([^\]]+)\]$/m.exec(browser)?.[1] ?? '').split(', ');
  assert.deepEqual([...jobs.keys()].sort(), [...REQUIRED_CHECKS, ...needs].sort(), 'a job outside these would not hold a merge');
  for (const job of REQUIRED_CHECKS) assert.doesNotMatch(jobs.get(job) ?? '', /^ {4}name:/m, `${job}: a name would rename its check`);
  assert.match(browser, /^ {4}if: always\(\)$/m, 'a skipped required check counts as passed');
  const required = needs.map(job => `[ "$${new RegExp(`(\\w+): \\$\\{\\{ needs\\.${job}\\.result \\}\\}`).exec(browser)?.[1]}" = success ]`);
  assert.equal(browser.trimEnd().split('\n').at(-1)?.trim(), required.join(' && '), 'the last command decides, and needs every job green');
});

test('the gate workflow judges from main and never runs the pull request', () => {
  const wf = read('.github/workflows/pr-gate.yml');
  assert.match(wf, /pull_request_target:/);
  assert.doesNotMatch(wf, /^\s+pull_request:/m);
  assert.match(wf, /ref: \$\{\{ github\.event\.repository\.default_branch \}\}/);
  assert.doesNotMatch(wf, /npm (ci|install|run|test)|ref: .*head/);
  assert.match(wf, /--paginate "repos\/\$REPO\/pulls\/\$PR\/files/, 'reads every page of changed files');
  assert.match(wf, /previous_filename/, 'reads the old path of a rename');
  assert.match(wf, /kim\)\s+disable; gh pr edit "\$PR" --repo "\$REPO" --add-label "needs Kim"/, 'turns auto-merge off before labelling');
  assert.match(wf, /wait\)\s+disable/);
  assert.match(wf, /if: failure\(\)\s+run: gh pr merge "\$PR" --repo "\$REPO" --disable-auto/, 'fails closed');
  assert.match(wf, /--match-head-commit "\$HEAD"/);
  const decideStep = wf.slice(wf.indexOf('- name: Decide'), wf.indexOf('- name: Act'));
  assert.match(decideStep, /if \[ "\$ACTION" = synchronize \]; then\s+for label in reviewed kim-approved; do\s+if jq -e --arg l "\$label" '\.labels \| any\(\.name == \$l\)' "\$RUNNER_TEMP\/pr\.json" >\/dev\/null; then\s+gh api -X DELETE "repos\/\$REPO\/issues\/\$PR\/labels\/\$label" >\/dev\/null\s+fi\s+done\s+gh api "repos\/\$REPO\/pulls\/\$PR" > "\$RUNNER_TEMP\/pr\.json"\s+fi/,
    'a push takes both approvals off, then the pull request is read again');
  assert.match(wf, /issues\/\$PR\/events/, 'reads who added each label');
  assert.match(wf, /commits\/\$head\/check-runs/, 'reads the head\'s checks');
  assert.match(wf, /workflows\/ci\.yml\/runs\?head_sha=\$head&event=pull_request/, 'reads when the head was pushed');
  assert.match(wf, /"\$DEFAULT_BRANCH" "\$RUNNER_TEMP\/evidence\.json"/, 'passes the evidence to the gate');
  assert.match(wf, /- name: Decide\s+id: decide\s+run: \|\s+set -o pipefail\n/, 'a failed read fails the Decide step');
  assert.match(wf, /actions: read\s+checks: read/);
  assert.match(wf, /LIVE: '\[\.state, \.draft, \.base\.ref, \.head\.ref, \.head\.sha, \(\[\.labels\[\]\.name\] \| sort\)\]'/, 're-reads state, draft, base, head and labels');
  assert.match(wf, /\.stale\[\]\?[\s\S]*?-X DELETE "repos\/\$REPO\/issues\/\$PR\/labels\/\$label"/, 'takes stale approvals off');
  const act = wf.slice(wf.indexOf('- name: Act')), recheck = act.indexOf('"$STATE"'), enable = act.indexOf('--auto --squash');
  assert.ok(recheck > 0 && recheck < enable, 'reads the live head and labels again just before enabling auto-merge');
  assert.match(act, /now=\$\(gh api "repos\/\$REPO\/pulls\/\$PR" \| jq -c "\$LIVE"\)\s+if \[ -z "\$STATE" \] \|\| \[ "\$now" != "\$STATE" \]; then echo "[^"]*"; exit 1; fi/,
    'an empty or changed state stops the step before auto-merge');
  assert.match(wf, /state=\$\(jq -c "\$LIVE" "\$RUNNER_TEMP\/pr\.json"\); \[ -n "\$state" \]/, 'the decided state is never empty');
  assert.match(wf, /types: \[[^\]]*auto_merge_enabled/);
});

test('docs/merging.md lists every Kim path', () => {
  const doc = read('docs/merging.md');
  for (const f of KIM_PATHS) assert.ok(doc.includes(`\`${f}\``), `docs/merging.md does not name ${f}`);
});

test('CI on main: starts only when main\'s head has no CI run, one at a time', () => {
  const wf = read('.github/workflows/main-ci.yml'), gate = read('.github/workflows/pr-gate.yml');
  assert.ok(wf.indexOf('head_sha=$head') > 0 && wf.indexOf('head_sha=$head') < wf.indexOf('gh workflow run ci.yml'), 'checks for a run before starting one');
  assert.match(wf, /group: main-ci-start\s+cancel-in-progress: false/);
  assert.match(wf, /cron: '\d+ \* \* \* \*'/, 'the backstop runs at most hourly');
  assert.doesNotMatch(wf, /pull-requests: write|contents: write/);
  assert.match(read('.github/workflows/ci.yml'), /workflow_dispatch:/, 'ci.yml must accept a dispatch');
  assert.doesNotMatch(gate, /schedule:/, 'the gate never runs on a schedule, where it has no pull request');
});

test('CI on main: which runs wake it, and how it reports a red main', () => {
  const wf = read('.github/workflows/main-ci.yml');
  assert.equal((/^ {4}if: (.+)$/m.exec(wf) ?? [])[1], "github.event_name != 'workflow_run' || github.event.workflow_run.event == 'push' || github.event.workflow_run.event == 'workflow_dispatch' || github.event.workflow_run.conclusion == 'success'");
  assert.deepEqual([...wf.matchAll(/^ {2}([\w-]+):\s*$/gm)].map(m => m[1]).filter(j => wf.indexOf(`\n  ${j}:`) > wf.indexOf('\njobs:')), ['start'], 'one job: a dispatched CI run fires no workflow_run, so none may wait for one');
  assert.match(wf, /jq '\[\.\[\] \| select\(\.conclusion != "cancelled"\)\]' all\.json > runs\.json/, 'cancelled runs do not count');
  assert.match(wf, /latest=\$\(jq -r '\.conclusion \/\/ ""' latest\.json\); url=\$\(jq -r '\.html_url \/\/ ""' latest\.json\)/, 'latest and url come from one run');
  assert.match(wf, /if \[ "\$runs" -eq 0 \] && \[ "\$cancelled" -ge 2 \]; then\s+latest=cancelled_repeatedly/, 'repeated cancels count as red, not as a reason to start CI again');
  assert.match(wf, /issues\?state=all&labels=ci/, 'a closed issue for the commit is not filed again');
  assert.match(wf, /^permissions: \{\}$/m, 'write permissions are per job');
  assert.match(wf, /pull-requests: read/);
  assert.match(wf, /jq '\[\.\[\] \| select\(\.status == "completed"\)\]\[0\] \/\/ \{\}' runs\.json > latest\.json/, 'judges the newest finished run on the head');
  const dedupe = wf.indexOf('grep -qxF "$title"'), create = wf.indexOf('gh issue create');
  assert.ok(dedupe > 0 && dedupe < create, 'checks for an open issue on the commit before filing');
  assert.match(wf, /failure\|timed_out\|startup_failure\|cancelled_repeatedly\)/);
  assert.match(wf, /gh label create ci /);
  assert.match(wf, /gh issue create --repo "\$REPO" --label ci --label "needs Kim" --assignee "\$OWNER"/);
  assert.match(wf, /issues\?state=open&labels=ci&per_page=100" --jq '\.\[\] \| select\(\.pull_request \| not\)/, 'issue lookups use the label the report files with, and skip pull requests');
  assert.match(wf, /titles=\$\(gh api [^\n]*\n\s+if printf '%s\\n' "\$titles" \| grep -qxF "\$title"/, 'a failed lookup stops the step instead of filing');
  assert.match(wf, /success\)\s+numbers=\$\(open_red \.number\)\s+for n in \$numbers[\s\S]*gh issue close/, 'a green head closes the red-main issues');
});

// The two scripts that decide from the runs and statuses on main's head, run as committed against a stand-in `gh`:
// it answers a read from the case's replies (through the script's own --jq), fails one that has none, and logs the rest.
const FAKE_GH = `#!/usr/bin/env bash
if [ "$1" = api ] && [ "$3" != -f ]; then
  jq -e --arg u "$2" 'has($u)' "$CASE/replies.json" >/dev/null || { echo "no reply for $2" >&2; exit 1; }
  jq --arg u "$2" '.[$u]' "$CASE/replies.json" | jq -r "\${4:-.}"
else
  echo "$*" >> "$CASE/calls.txt"
fi
`;
const MERGE = 'aaaaaaa1', PARENT = 'bbbbbbb1', PR_HEAD = 'ccccccc1', RUN_URL = 'https://ci.example/run/1';
const COVERED = (/^ {6}COVERED: (.+)$/m.exec(read('.github/workflows/main-ci.yml')) ?? [])[1];
const ciRun = (/** @type {string | null} */ conclusion, head_branch = 'main') =>
  ({ status: conclusion ? 'completed' : 'in_progress', conclusion, head_branch, html_url: RUN_URL });
const recorded = (login = 'github-actions[bot]') => ({ context: COVERED, state: 'success', target_url: RUN_URL, creator: { login } });
/** Run a workflow's script. Replies are keyed by API path under the repository; returns what it wrote and called.
 * @param {string} file @param {Record<string, unknown>} replies @param {Record<string, string>} env */
const runScript = (file, replies, env) => {
  const dir = mkdtempSync(join(tmpdir(), 'workflow-'));
  const script = (/^( *)(?:- )?run: \|\n((?:\1 .*\n|\n)+)/m.exec(read(file)) ?? [])[2];
  writeFileSync(join(dir, 'script.sh'), script);
  writeFileSync(join(dir, 'gh'), FAKE_GH, { mode: 0o755 });
  writeFileSync(join(dir, 'replies.json'), JSON.stringify(Object.fromEntries(Object.entries(replies).map(([k, v]) => [`repos/o/r/${k}`, v]))));
  execFileSync('bash', ['-e', 'script.sh'], { cwd: dir, stdio: 'pipe',
    env: { ...process.env, PATH: dir + delimiter + process.env.PATH, CASE: dir, REPO: 'o/r', GITHUB_OUTPUT: join(dir, 'output.txt'), ...env } });
  const text = (/** @type {string} */ f) => existsSync(join(dir, f)) ? readFileSync(join(dir, f), 'utf8') : '';
  return { calls: text('calls.txt'), output: text('output.txt') };
};
/** main-ci.yml on a head whose pull request passed CI on the same code, with some replies changed.
 * @param {Record<string, unknown>} changed */
const mainCi = (changed = {}) => {
  const { calls } = runScript('.github/workflows/main-ci.yml', {
    'commits/main': { sha: MERGE },
    [`actions/workflows/ci.yml/runs?head_sha=${MERGE}&branch=main&per_page=20`]: { workflow_runs: [] },
    [`commits/${MERGE}/statuses?per_page=100`]: [],
    [`commits/${MERGE}/pulls`]: [{ number: 7, title: 'Case', merge_commit_sha: MERGE, merged_at: at(0), head: { sha: PR_HEAD, ref: BRANCH } }],
    [`commits/${PR_HEAD}/pulls`]: [{ number: 7 }],
    'issues/7/events?per_page=100': [{ event: 'merged' }],
    [`git/commits/${MERGE}`]: { parents: [{ sha: PARENT }], tree: { sha: 'tree1' } },
    [`git/commits/${PR_HEAD}`]: { tree: { sha: 'tree1' } },
    [`compare/${PARENT}...${PR_HEAD}`]: { behind_by: 0 },
    [`actions/workflows/ci.yml/runs?head_sha=${PR_HEAD}&event=pull_request&per_page=20`]: { workflow_runs: [ciRun('success', BRANCH)] },
    'issues?state=open&labels=ci&per_page=100': [], 'issues?state=all&labels=ci&per_page=100&sort=created&direction=desc': [],
    ...changed,
  }, { BRANCH: 'main', OWNER: 'o', COVERED });
  return { started: calls.includes('workflow run ci.yml'), recorded: calls.includes(`api repos/o/r/statuses/${MERGE} -f state=success`), filed: calls.includes('issue create') };
};
const STARTS = { started: true, recorded: false, filed: false };

test('CI on main: a merge whose pull request passed CI on the same code is recorded, not tested again', () => {
  assert.deepEqual(mainCi(), { started: false, recorded: true, filed: false });
  assert.deepEqual(mainCi({ [`commits/${MERGE}/statuses?per_page=100`]: [recorded()], [`commits/${MERGE}/pulls`]: [] }),
    { started: false, recorded: false, filed: false }, 'already recorded');
});

test('CI on main: it starts CI whenever the code might not be what the pull request tested', () => {
  const prRuns = `actions/workflows/ci.yml/runs?head_sha=${PR_HEAD}&event=pull_request&per_page=20`;
  /** @type {[string, Record<string, unknown>][]} */
  const cases = [
    ['a push with no pull request', { [`commits/${MERGE}/pulls`]: [] }],
    ['a merge commit, not a squash', { [`git/commits/${MERGE}`]: { parents: [{ sha: PARENT }, { sha: PR_HEAD }], tree: { sha: 'tree1' } } }],
    ['another tree', { [`git/commits/${PR_HEAD}`]: { tree: { sha: 'tree2' } } }],
    ['a branch behind main', { [`compare/${PARENT}...${PR_HEAD}`]: { behind_by: 1 } }],
    ['a red run', { [prRuns]: { workflow_runs: [ciRun('failure', BRANCH), ciRun('success', BRANCH)] } }],
    ['an unfinished run', { [prRuns]: { workflow_runs: [ciRun(null, BRANCH), ciRun('success', BRANCH)] } }],
    ['no run', { [prRuns]: { workflow_runs: [] } }],
    ['a run from another branch', { [prRuns]: { workflow_runs: [ciRun('success', 'claude/other')] } }],
    ['a second pull request from the commit', { [`commits/${PR_HEAD}/pulls`]: [{ number: 7 }, { number: 8 }] }],
    ['a change of base', { 'issues/7/events?per_page=100': [{ event: 'base_ref_changed' }] }],
    ['a base GitHub changed', { 'issues/7/events?per_page=100': [{ event: 'automatic_base_change_succeeded' }] }],
    ['a history longer than a page', { 'issues/7/events?per_page=100': Array(100).fill({ event: 'labeled' }) }],
    ['a status someone else wrote', { [`commits/${MERGE}/statuses?per_page=100`]: [recorded('someone')], [`commits/${MERGE}/pulls`]: [] }],
    ['one cancelled run on main', { [`actions/workflows/ci.yml/runs?head_sha=${MERGE}&branch=main&per_page=20`]: { workflow_runs: [ciRun('cancelled')] } }],
  ];
  for (const [name, changed] of cases) assert.deepEqual(mainCi(changed), STARTS, name);
});

test('CI on main: a head with its own CI run is judged by that run', () => {
  const own = `actions/workflows/ci.yml/runs?head_sha=${MERGE}&branch=main&per_page=20`;
  const quiet = { started: false, recorded: false, filed: false };
  assert.deepEqual(mainCi({ [own]: { workflow_runs: [ciRun('success')] } }), quiet);
  assert.deepEqual(mainCi({ [own]: { workflow_runs: [ciRun(null)] } }), quiet);
  assert.deepEqual(mainCi({ [own]: { workflow_runs: [ciRun('failure')] } }), { ...quiet, filed: true });
  assert.deepEqual(mainCi({ [own]: { workflow_runs: [ciRun('cancelled'), ciRun('cancelled')] } }), { ...quiet, filed: true });
});

test('the public page deploys on a green run, or on the recorded pass only while main\'s head has no run of its own', () => {
  /** @param {number} green @param {number} any @param {unknown[]} statuses */
  const deploys = (green, any, statuses) => runScript('.github/workflows/pages.yml', {
    [`actions/workflows/ci.yml/runs?head_sha=${MERGE}&branch=main&status=success&per_page=1`]: { total_count: green },
    [`actions/workflows/ci.yml/runs?head_sha=${MERGE}&branch=main&per_page=1`]: { total_count: any },
    [`commits/${MERGE}/statuses?per_page=100`]: statuses, [`deployments?environment=github-pages&sha=${MERGE}&per_page=20`]: [],
  }, { SHA: MERGE }).output.trim() === 'deploy=true';
  assert.equal(deploys(1, 1, []), true);
  assert.equal(deploys(0, 0, [recorded()]), true);
  assert.equal(deploys(0, 0, []), false);
  assert.equal(deploys(0, 0, [recorded('someone')]), false);
  assert.equal(deploys(0, 1, [recorded()]), false, 'a red run of its own wins');
});
