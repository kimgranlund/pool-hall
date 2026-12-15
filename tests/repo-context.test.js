// The repo's agent context stays wired: CLAUDE.md loads AGENTS.md, every skill has a name and a description,
// every file a skill or the cloud section names exists.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const read = (/** @type {string} */ p) => readFileSync(new URL(p, root), 'utf8');

test('CLAUDE.md is exactly @AGENTS.md', () => assert.equal(read('CLAUDE.md').trim(), '@AGENTS.md'));

test('every skill has a SKILL.md with name and description, and the files it names exist', () => {
  const dirs = readdirSync(new URL('.claude/skills/', root));
  assert.ok(dirs.length > 0, 'no skills found');
  for (const d of dirs) {
    const s = read(`.claude/skills/${d}/SKILL.md`);
    assert.match(s, new RegExp(`^---\\nname: ${d}\\ndescription: .{20,}`), `${d}: front matter`);
    for (const [, p] of s.matchAll(/(?<=[\s`(])((?:tools|tests|src|docs|\.claude)\/[\w./-]*[\w/])/g)) assert.ok(existsSync(new URL(p.replace(/\/$/, ''), root)), `${d} names ${p}`);
  }
});

test('the cloud section names files that exist', () => {
  const s = read('AGENTS.md');
  for (const [, p] of s.matchAll(/(?<=[\s`(])((?:tools|\.claude)\/[\w./-]*[\w/])/g)) assert.ok(existsSync(new URL(p, root)), `AGENTS.md names ${p}`);
});
