// Computer against computer, headless: plays racks through the real controller and driver and
// reports what each level does. Usage: node tools/ai-bench.js [game] [racks] [levelA] [levelB] [workers]
// For an A/B test, CTRL='{"combos":0}' defines level "ctrl" as pro with those settings changed (on both seats with OLD);
// CTRL2 likewise defines "ctrl2" for Player 2.
// OLD=<checkout> plays Player 1 with the computer player of another checkout (git worktree add /tmp/old main), for
// an A/B of two versions; SEED=n changes the racks. DUMP=positions.json saves every table a shot was planned on (breaks left out), for tools/ai-compare.js.
import { Worker } from 'node:worker_threads';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { LEVELS } from '../src/app/ai/plan.js';
import { createController } from '../src/app/controller.js';
import { createDriver } from '../src/app/ai/driver.js';
import { createPool } from '../src/app/ai/pool.js';

const [game = 'nine', racksArg = '4', A = 'pro', B = 'pro', nW = '4'] = process.argv.slice(2);
/** a node Worker shaped like a browser one */
export const nodeWorker = () => { const w = new Worker(new URL('./ai-node-worker.js', import.meta.url)), o = { onmessage: null, onerror: null, postMessage: m => w.postMessage(m), terminate: () => w.terminate() };
  w.on('message', data => o.onmessage?.({ data })); w.on('error', e => o.onerror?.(e)); return o; };
if (process.env.CTRL) /** @type {any} */ (LEVELS).ctrl = { ...LEVELS.pro, ...JSON.parse(process.env.CTRL) };
if (process.env.CTRL2) /** @type {any} */ (LEVELS).ctrl2 = { ...LEVELS.pro, ...JSON.parse(process.env.CTRL2) };
const pool = createPool({ spawn: nodeWorker, size: Number(nW) });
/** Player 1's driver and pool: this checkout's, or with OLD set, another checkout's (its own planner in its own workers). */
const seatA = process.env.OLD ? await (async root => {
  const spawn = () => { const w = new Worker(pathToFileURL(path.resolve(root, 'tools/ai-node-worker.js'))), o = { onmessage: null, onerror: null, postMessage: m => w.postMessage(m), terminate: () => w.terminate() };
    w.on('message', data => o.onmessage?.({ data })); w.on('error', e => o.onerror?.(e)); return o; };
  if (process.env.CTRL) { const old = (await import(pathToFileURL(path.resolve(root, 'src/app/ai/plan.js')).href)).LEVELS; old.ctrl = { ...old.pro, ...JSON.parse(process.env.CTRL) }; }
  return { createDriver: (await import(pathToFileURL(path.resolve(root, 'src/app/ai/driver.js')).href)).createDriver, pool: (await import(pathToFileURL(path.resolve(root, 'src/app/ai/pool.js')).href)).createPool({ spawn, size: Number(nW) }) };
})(process.env.OLD) : { createDriver, pool };
const c = createController({ game, seed: Number(process.env.SEED ?? 99) });
const drv = [seatA.createDriver(c, { evalBatch: seatA.pool.evalBatch, seat: 0, seed: 1, showMs: 0, wait: async () => {} }), createDriver(c, { evalBatch: pool.evalBatch, seat: 1, seed: 2, showMs: 0, wait: async () => {} })];
drv[0].setLevel(A); drv[1].setLevel(B);
const stats = [0, 1].map(() => ({ shots: 0, kept: 0, fouls: 0, racks: 0, think: 0, runs: 0, safeties: 0, luck: 0 }));
/** @type {object[]} */ const dump = [];
let racks = 0, inning = [0, 0], shots = 0;
while (racks < Number(racksArg) && shots < Number(process.env.MAX_SHOTS ?? 400)) {
  const m = c.model();
  if (m.match.winner != null) { stats[m.match.winner].racks++; racks++; console.log(`rack ${racks}: ${m.match.msg}`); c.nextRack(); continue; }
  if (m.mode === 'run') { c.tick(1/30); continue; }
  if (process.env.DUMP && !m.match.brk) dump.push({ balls: m.balls.map(b => ({ ...b })), match: m.match });
  const seat = m.match.turn, before = JSON.stringify(m.match), t0 = performance.now(), onBefore = new Set(m.balls.filter(b => b.on && b.id !== 0).map(b => b.id));
  drv[seat].tick();
  while (JSON.stringify(c.model().match) === before && c.model().mode !== 'run') await new Promise(r => setTimeout(r, 2));
  if (c.model().mode !== 'run') continue;   // a choice was answered
  stats[seat].think += performance.now() - t0; stats[seat].shots++; shots++;
  const p = drv[seat].lastPlan();
  while (c.model().mode === 'run') c.tick(1/30);
  const after = c.model().match, msg = after.msg;
  const kept = after.winner === seat || (after.winner == null && after.turn === seat);
  if (kept) stats[seat].kept++;
  if (/foul|scratch|wrong ball|no rail/i.test(msg)) stats[seat].fouls++;
  // luck: the turn was kept, or the rack won, without the called ball going in its called pocket (lucky() in src/app/ai/evaluate.js)
  const potted = [...onBefore].filter(id => !c.model().balls.some(b => b.id === id && b.on)), planned = p?.picks.ball != null && p.picks.pocket != null && c.model().balls.some(b => b.id === p.picks.ball && !b.on && b.pocket === p.picks.pocket);
  const luck = kept && potted.length > 0 && !planned && p?.kind !== 'break';
  if (luck) stats[seat].luck++;
  if (p?.kind === 'safety') stats[seat].safeties++;
  const tag = p?.tag ? `${p.tag.shot}${p.tag.p != null ? ` p=${p.tag.p.toFixed(2)} cut=${((p.tag.cut ?? 0)*180/Math.PI).toFixed(0)}°` : ''}` : '';
  console.log(`  P${seat+1} ${p ? `${tag} v=${p.value.toFixed(0)} kept=${p.kept.toFixed(2)} V=${p.V.toFixed(2)}` : ''} -> ${msg}${luck ? ' [luck]' : ''}`);
}
stats.forEach((s, i) => console.log(`P${i+1} (${i ? B : A}): racks ${s.racks}, shots ${s.shots}, kept turn ${(100*s.kept/Math.max(1,s.shots)).toFixed(0)}%, fouls ${s.fouls}, safeties ${s.safeties}, lucky ${s.luck}, think ${(s.think/Math.max(1,s.shots)/1000).toFixed(2)} s/shot`));
if (process.env.DUMP) (await import('node:fs')).writeFileSync(process.env.DUMP, JSON.stringify(dump));
process.exit(0);
