// The play comparison (src/app/ai/compare.js) on the fixed layouts of tests/compare-layouts.js: the strategy written
// beforehand, the one recommended, the rates and the time. Add `--pro` to instead run out random 9-ball tables from
// ball in hand at pro level, to hold against the 62 to 69% of three professional tournaments (src/app/CONTEXT.md).
// Usage: node tools/compare-plays.js [name part] [--seed=1] [--workers=4] [--brief] | --pro
import os from 'node:os';
import { DEFAULT_PARAMS } from '../src/physics/index.js';
import { nodePool } from './ai-node-pool.js';
import { comparePlays } from '../src/app/ai/compare.js';
import { stateFor } from '../src/app/ai/situation.js';
import { quickShot } from '../src/app/ai/playahead.js';
import { count } from '../src/app/ai/rates.js';
import { seeded } from '../src/rng.js';
import { LAYOUTS, asked } from '../tests/compare-layouts.js';

const arg = (/** @type {string} */ k, /** @type {string} */ d) => process.argv.find(a => a.startsWith(`--${k}=`))?.split('=')[1] ?? d;
const part = process.argv.slice(2).find(a => !a.startsWith('--')) ?? '', brief = process.argv.includes('--brief'), size = Number(arg('workers', String(Math.min(4, os.cpus().length)))), seed = Number(arg('seed', '1'));
const pool = nodePool(size);
const pc = (/** @type {{ hits: number, of: number }} */ r) => `${r.hits}/${r.of}`;

if (process.argv.includes('--pro')) {
  const rng = seeded(seed), { L, W, R } = DEFAULT_PARAMS, tables = 80, each = 8; let hits = 0, of = 0;
  for (let k = 0; k < tables; k++) {
    /** @type {{ id: number, x: number, y: number }[]} */ const balls = [];
    for (let id = 9; id > 8 - k % 7; id--) for (;;) { const b = { id, x: 0.1 + rng()*(L - 0.2), y: 0.1 + rng()*(W - 0.2) }; if (balls.every(o => Math.hypot(o.x - b.x, o.y - b.y) > 2.2*R)) { balls.push(b); break; } }
    const s = stateFor({ checked: true, size: '9ft', balls }, { game: 'nine', group: null, inHand: true, fouls: [0, 0], skill: 'pro', opponent: null });
    const r = count(await pool.trialBatch(s, Array.from({ length: each }, (_, i) => ({ stroke: quickShot(s, 'pro'), skills: ['pro', 'pro'], seed: 1000*k + i, visits: 3 }))), 'out');
    hits += r.hits; of += r.of;
  }
  console.log(`pro from ball in hand, 1 to 7 balls: ${hits}/${of}`);
} else for (const l of LAYOUTS.filter(x => x.name.includes(part))) {
  const { layout, situation } = asked(l), t0 = performance.now(), c = await comparePlays(layout, situation, pool, { seed }), s = (performance.now() - t0)/1000;
  if (c.recommended !== l.expect) process.exitCode = 1;
  console.log(`${c.recommended === l.expect ? 'ok ' : 'NO '} ${l.name}: wrote ${l.expect}, got ${c.recommended} over ${c.runnerUp} (${c.because}), ${s.toFixed(1)} s`);
  if (brief) continue;
  for (const r of c.strategies) {
    if (!r.on) { console.log(`      ${r.strategy}: ${r.why} ${r.rate ? pc(r.rate) : ''}`); continue; }
    const p = r.plan;
    console.log(`      ${r.strategy}: ball ${p.stroke.ball} pocket ${p.stroke.pocket} V ${p.stroke.V.toFixed(1)} tip ${p.stroke.a},${p.stroke.b} win ${pc(p.win)} loss ${pc(p.loss)} out ${pc(p.out)} kept ${pc(p.kept)} closed ${pc(p.closed)} hidden ${pc(p.hidden)} replyFoul ${pc(p.replyFoul)} holds ${pc(p.holds)}${p.fragile ? ' FRAGILE' : ''} ends ${p.ends?.ball}`);
  }
  for (const x of c.cautions) console.log(`      ! ${x.kind} ${'spin' in x ? x.spin : 'power' in x ? x.power : 'ball' in x ? x.ball : ''} ${pc(x.rate)}${'plan' in x ? ` against ${pc(x.plan)}` : ''}`);
}
await pool.close();
