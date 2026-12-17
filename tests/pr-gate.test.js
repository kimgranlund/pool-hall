// The merge gate (tools/pr-gate.js) must hold back every pull request it claims to hold back. Each case plants one
// condition; the first case is the control that does merge, so a gate that holds everything also fails here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { decide as decideOn, readLane, rulesGuardMain, REQUIRED_CHECKS, KIM_PATHS, DEEP_PATHS } from '../tools/pr-gate.js';

const read = (/** @type {string} */ p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const ruleset = JSON.parse(read('.github/rulesets/main.json'));
/** @param {Partial<{ state: string, draft: boolean, body: string, labels: string[] }>} o */
const pr = (o = {}) => ({ state: 'open', draft: false, body: 'Lane: standard\n\n## Changes', changed_files: -1, base: { ref: 'main' }, ...o, labels: (o.labels ?? []).map(name => ({ name })) });
/** Decide on a list of paths into main; changed_files matches the list unless the case sets it. A pattern ending in / stands for a file under it.
 * @param {ReturnType<typeof pr>} p @param {string[]} files @param {boolean} guarded */
const decide = (p, files, guarded) => decideOn({ ...p, changed_files: p.changed_files < 0 ? files.length : p.changed_files }, files.map(f => [f.endsWith('/') ? `${f}x.js` : f]), guarded, 'main');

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
    'tools/figures.js', 'tests/check-context.test.js', 'tests/boundaries.test.js', 'tests/repo-context.test.js'])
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
  assert.equal(decide(pr({ body: 'Lane: deep', labels: ['reviewed'] }), ['src/rules/outcome.js'], true).verdict, 'auto');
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
  const jobs = [...read('.github/workflows/ci.yml').split(/^jobs:\s*$/m)[1].matchAll(/^ {2}([\w-]+):\s*$/gm)].map(m => m[1]);
  assert.deepEqual(jobs.sort(), [...REQUIRED_CHECKS].sort(), 'ci.yml jobs and the required checks disagree');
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
  assert.match(wf, /issues\/\$PR\/labels\/reviewed/, 'a push takes the reviewed label off');
  assert.match(wf, /types: \[[^\]]*auto_merge_enabled/);
});

test('docs/merging.md lists every Kim path', () => {
  const doc = read('docs/merging.md');
  for (const f of KIM_PATHS) assert.ok(doc.includes(`\`${f}\``), `docs/merging.md does not name ${f}`);
});

test('CI on main: starts only when main\'s head has no CI run, one at a time', () => {
  const wf = read('.github/workflows/main-ci.yml'), gate = read('.github/workflows/pr-gate.yml');
  assert.ok(wf.indexOf('head_sha=$head') > 0 && wf.indexOf('head_sha=$head') < wf.indexOf('gh workflow run ci.yml'), 'checks for a run before starting one');
  assert.match(wf, /if \[ "\$runs" -eq 0 \]; then\s+gh workflow run ci\.yml/);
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
