// The repo's agent context stays wired: CLAUDE.md loads AGENTS.md and every skill has a name and a description.
// The paths that AGENTS.md, the rules and the skills route to are checked by tools/check-context.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const read = (/** @type {string} */ p) => readFileSync(new URL(p, root), 'utf8');

test('CLAUDE.md is exactly @AGENTS.md', () => assert.equal(read('CLAUDE.md').trim(), '@AGENTS.md'));

test('every skill has a SKILL.md with name and description', () => {
  const dirs = readdirSync(new URL('.claude/skills/', root));
  assert.ok(dirs.length > 0, 'no skills found');
  for (const d of dirs) assert.match(read(`.claude/skills/${d}/SKILL.md`), new RegExp(`^---\\nname: ${d}\\ndescription: .{20,}`), `${d}: front matter`);
});
