// Computer against computer, headless: plays racks through the real controller and driver and
// reports what each level does. Usage: node tools/ai-bench.js [game] [racks] [levelA] [levelB] [workers]
// For an A/B test, CTRL='{"combos":0}' defines level "ctrl" as pro with those settings changed.
import { Worker } from 'node:worker_threads';
import { LEVELS } from '../src/app/ai/plan.js';
import { createController } from '../src/app/controller.js';
import { createDriver } from '../src/app/ai/driver.js';
import { createPool } from '../src/app/ai/pool.js';

const [game = 'nine', racksArg = '4', A = 'pro', B = 'pro', nW = '4'] = process.argv.slice(2);
/** a node Worker shaped like a browser one */
export const nodeWorker = () => { const w = new Worker(new URL('./ai-node-worker.js', import.meta.url)), o = { onmessage: null, onerror: null, postMessage: m => w.postMessage(m), terminate: () => w.terminate() };
  w.on('message', data => o.onmessage?.({ data })); w.on('error', e => o.onerror?.(e)); return o; };
if (process.env.CTRL) /** @type {any} */ (LEVELS).ctrl = { ...LEVELS.pro, ...JSON.parse(process.env.CTRL) };
const pool = createPool({ spawn: nodeWorker, size: Number(nW) });
const c = createController({ game, seed: 99 });
const drv = [createDriver(c, { evalBatch: pool.evalBatch, seat: 0, seed: 1, showMs: 0, wait: async () => {} }), createDriver(c, { evalBatch: pool.evalBatch, seat: 1, seed: 2, showMs: 0, wait: async () => {} })];
drv[0].setLevel(A); drv[1].setLevel(B);
const stats = [0, 1].map(() => ({ shots: 0, kept: 0, fouls: 0, racks: 0, think: 0, runs: 0 }));
let racks = 0, inning = [0, 0], shots = 0;
while (racks < Number(racksArg) && shots < Number(process.env.MAX_SHOTS ?? 400)) {
  const m = c.model();
  if (m.match.winner != null) { stats[m.match.winner].racks++; racks++; console.log(`rack ${racks}: ${m.match.msg}`); c.nextRack(); continue; }
  if (m.mode === 'run') { c.tick(1/30); continue; }
  const seat = m.match.turn, before = JSON.stringify(m.match), t0 = performance.now();
  drv[seat].tick();
  while (JSON.stringify(c.model().match) === before && c.model().mode !== 'run') await new Promise(r => setTimeout(r, 2));
  if (c.model().mode !== 'run') continue;   // a choice was answered
  stats[seat].think += performance.now() - t0; stats[seat].shots++; shots++;
  const p = drv[seat].lastPlan();
  while (c.model().mode === 'run') c.tick(1/30);
  const after = c.model().match, msg = after.msg;
  if (after.winner === seat || (after.winner == null && after.turn === seat)) stats[seat].kept++;
  if (/foul|scratch|wrong ball|no rail/i.test(msg)) stats[seat].fouls++;
  console.log(`  P${seat+1} ${p ? `${p.kind} v=${p.value.toFixed(0)} V=${p.V.toFixed(2)}` : ''} -> ${msg}`);
}
stats.forEach((s, i) => console.log(`P${i+1} (${i ? B : A}): racks ${s.racks}, shots ${s.shots}, kept turn ${(100*s.kept/Math.max(1,s.shots)).toFixed(0)}%, fouls ${s.fouls}, think ${(s.think/Math.max(1,s.shots)/1000).toFixed(2)} s/shot`));
process.exit(0);
