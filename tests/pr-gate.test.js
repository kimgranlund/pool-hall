// The merge gate (tools/pr-gate.js) must hold back every pull request it claims to hold back. Each case plants one
// condition; the first case is the control that does merge, so a gate that holds everything also fails here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { decide, readLane, rulesGuardMain, REQUIRED_CHECKS } from '../tools/pr-gate.js';

const read = (/** @type {string} */ p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const ruleset = JSON.parse(read('.github/rulesets/main.json'));
/** @param {Partial<{ state: string, draft: boolean, body: string, labels: string[] }>} o */
const pr = (o = {}) => ({ state: 'open', draft: false, body: 'Lane: standard\n\n## Changes', ...o, labels: (o.labels ?? []).map(name => ({ name })) });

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

test('deep paths raise the lane and wait for the reviewed label', () => {
  const d = decide(pr({ body: 'Lane: quick' }), ['src/physics/params.js'], true);
  assert.deepEqual([d.verdict, d.lane], ['wait', 'deep']);
  assert.equal(decide(pr({ body: 'Lane: deep' }), ['src/rules/outcome.js'], true).verdict, 'wait');
  assert.equal(decide(pr({ body: 'Lane: deep', labels: ['reviewed'] }), ['src/rules/outcome.js'], true).verdict, 'auto');
  assert.equal(decide(pr({ body: 'Lane: deep' }), ['src/view/hud.js'], true).verdict, 'wait', 'a declared deep lane is kept');
});

test('Kim paths and the needs Kim label hold for Kim, reviewed or not', () => {
  for (const f of ['.github/workflows/ci.yml', '.claude/rules/physics.md', 'AGENTS.md', 'package-lock.json', 'tools/pr-gate.js',
    'tests/fixtures/physics-golden.json', 'src/app/shotcode.js', 'tests/golden.test.js'])
    assert.equal(decide(pr({ body: 'Lane: deep', labels: ['reviewed'] }), ['src/view/hud.js', f], true).verdict, 'kim', f);
  assert.equal(decide(pr({ labels: ['needs Kim'] }), ['README.md'], true).verdict, 'kim');
});

test('a closed pull request is skipped', () => assert.equal(decide(pr({ state: 'closed' }), [], true).verdict, 'skip'));

test('the lane line is read in the shapes the template and threads write', () => {
  assert.equal(readLane('Lane: quick'), 'quick');
  assert.equal(readLane('**Lane:** Deep\nmore'), 'deep');
  assert.equal(readLane('intro\n- Lane: standard'), 'standard');
  assert.equal(readLane('Lane: fast'), null);
  assert.equal(readLane('Plane: quick'), null);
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
  assert.doesNotMatch(wf, /head\.(sha|ref)|npm (ci|install|run|test)/);
});
