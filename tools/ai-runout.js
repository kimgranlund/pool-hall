// Run-out test for the computer player: from saved tables (DUMP= in tools/ai-bench.js), the shooter plays alone,
// striking with the tournament error (REAL in src/app/ai/plan.js), until the turn passes; it prints the balls potted and
// racks won from each table. The same tables and seeds (one generator for the search, another for the stroke error) for two checkouts give a paired comparison, much less noisy than
// head-to-head racks. Usage: node tools/ai-runout.js <checkout> <positions.json> [count] [workers]
import fs from 'node:fs'; import path from 'node:path'; import { Worker } from 'node:worker_threads'; import { pathToFileURL } from 'node:url';
const [root, file, nArg = '40', nW = '2'] = process.argv.slice(2);
const imp = p => import(pathToFileURL(path.resolve(root, p)).href);
const PP = await imp('src/physics/index.js'), { seeded } = await imp('src/rng.js'), PL = await imp('src/app/ai/plan.js'), { playOut } = await imp('src/app/ai/evaluate.js'), { createPool } = await imp('src/app/ai/pool.js');
const spawn = () => { const w = new Worker(pathToFileURL(path.resolve(root, 'tools/ai-node-worker.js'))), o = { onmessage: null, onerror: null, postMessage: m => w.postMessage(m), terminate: () => w.terminate() };
  w.on('message', data => o.onmessage?.({ data })); w.on('error', e => o.onerror?.(e)); return o; };
const pool = createPool({ spawn, size: Number(nW) });
PL.LEVELS.ctrl = { ...PL.LEVELS.pro, sigma: [0.00218, 0.03, 0.0175, 0.0175] };
const P = PP.DEFAULT_PARAMS, table = PP.buildTable(P, PP.POCKETS.regulation);
const all = JSON.parse(fs.readFileSync(file, 'utf8')).filter(p => !p.match.choice && p.match.winner == null);
const n = Number(nArg), step = Math.max(1, Math.floor(all.length/n)), pos = all.filter((_, i) => i % step === 0).slice(0, n);
let potted = 0, wins = 0, shots = 0; const per = [];
for (const [k, x] of pos.entries()) {
  let s = { params: P, table, balls: x.balls.map(b => ({ ...b })), match: structuredClone(x.match) }; const rng = seeded(500 + k), hand = seeded(900 + k), me = s.match.turn; let run = 0, won = 0;
  for (let i = 0; i < 16; i++) {
    const p = await PL.plan(s, 'ctrl', pool.evalBatch, rng), st = PL.strokeWithError(p, 'ctrl', hand); shots++;
    const balls = s.balls.map(b => b.id === 0 && p.place ? { ...b, x: p.place[0], y: p.place[1], on: true, pocket: null } : { ...b });
    const before = balls.filter(b => b.on && b.id !== 0).length;
    const r = playOut(s, balls, st, p.picks); const after = r.balls.filter(b => b.on && b.id !== 0).length;
    if (r.st.winner === me) { won = 1; run += before - after; break; }
    if (r.st.winner != null || r.st.turn !== me || r.st.choice) break;
    run += before - after; s = { ...s, balls: r.balls, match: r.st };
  }
  potted += run; wins += won; per.push(run + 100*won);
}
console.log(JSON.stringify({ root, positions: pos.length, potted, wins, shots, per }));
process.exit(0);
