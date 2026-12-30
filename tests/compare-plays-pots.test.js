// The play comparison on two slower fixed layouts, so a hook and next shots are each recommended somewhere in `npm test`.
// Its own file, so it runs beside compare-plays.test.js.
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { comparePlays } from '../src/app/ai/compare.js';
import { traceFaults } from '../src/app/ai/trace.js';
import { LAYOUTS, asked } from './compare-layouts.js';
import { nodePool } from '../tools/ai-node-pool.js';

const pool = nodePool(2);
after(() => pool.close());

for (const name of ['1 on the rail, wall in front', 'open solid, solids clustered']) test(`compare plays: ${name}: the strategy written beforehand, and its numbers traced`, async () => {
  const l = LAYOUTS.find(x => x.name === name); assert.ok(l, name);
  const { layout, situation } = asked(l), c = await comparePlays(layout, situation, pool);
  assert.equal(c.recommended, l.expect);
  assert.equal(pool.size(), 2, 'the workers played them');
  assert.deepEqual(traceFaults(layout, c, 3), []);
});
