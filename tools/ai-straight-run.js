// Straight-pool end-of-rack test for the computer player: random tables with 3 to 5 balls left (seeded), the shooter
// alone at the tournament error until the turn passes (30 shots at most); prints balls run, reracks, and runs that went
// on two balls past the rerack. Same seeds for two checkouts give a paired comparison. Usage: node tools/ai-straight-run.js <checkout> [tables] [workers] [first]
import path from 'node:path'; import { Worker } from 'node:worker_threads'; import { pathToFileURL } from 'node:url';
const [root, nArg = '40', nW = '2', first = '0'] = process.argv.slice(2);
const imp = p => import(pathToFileURL(path.resolve(root, p)).href);
const PP = await imp('src/physics/index.js'), { seeded } = await imp('src/rng.js'), PL = await imp('src/app/ai/plan.js'), { playOut } = await imp('src/app/ai/evaluate.js'), { createPool } = await imp('src/app/ai/pool.js'), { newGame } = await imp('src/rules/index.js'), { slots, TRI15 } = await imp('src/rules/layout.js');
const spawn = () => { const w = new Worker(pathToFileURL(path.resolve(root, 'tools/ai-node-worker.js'))), o = { onmessage: null, onerror: null, postMessage: m => w.postMessage(m), terminate: () => w.terminate() };
  w.on('message', data => o.onmessage?.({ data })); w.on('error', e => o.onerror?.(e)); return o; };
const pool = createPool({ spawn, size: Number(nW) });
PL.LEVELS.ctrl = { ...PL.LEVELS.pro, sigma: [0.00218, 0.03, 0.0175, 0.0175] };
const P = PP.DEFAULT_PARAMS, table = PP.buildTable(P, PP.POCKETS.regulation), R = P.R, rack = slots(P, TRI15);
let potted = 0, through = 0, reracks = 0; const per = [];
for (let k = +first; k < +first + +nArg; k++) {
  const g = seeded(3000 + k), n = 3 + (k % 3), spots = [];
  const free = (x, y) => spots.every(([a, b]) => Math.hypot(a - x, b - y) > 2.2*R) && rack.every(q => Math.hypot(q.x - x, q.y - y) > 3*R);
  while (spots.length < n + 1) { const x = R + g()*(P.L - 2*R), y = R + g()*(P.W - 2*R); if (free(x, y)) spots.push([x, y]); }
  const ids = [1, 2, 3, 4, 5, 6].slice(0, n), m = newGame('straight', { params: P, rng: seeded(k) }, table).state;
  const balls = [PP.makeBall(0, ...spots[0]), ...ids.map((id, i) => PP.makeBall(id, ...spots[i + 1]))];
  for (let id = 1; id <= 15; id++) if (!ids.includes(id)) { const b = PP.makeBall(id, 0, 0); b.on = false; balls.push(b); }
  let s = { params: P, table, balls, match: { ...m, brk: false, inHand: 'none', turn: 0 } };
  const rng = seeded(500 + k), hand = seeded(900 + k); let run = 0, racked = -1;
  for (let i = 0; i < 30; i++) {
    const p = await PL.plan(s, 'ctrl', pool.evalBatch, rng), st = PL.strokeWithError(p, 'ctrl', hand);
    const bs = s.balls.map(b => b.id === 0 && p.place ? { ...b, x: p.place[0], y: p.place[1], on: true, pocket: null } : { ...b });
    const r = playOut(s, bs, st, p.picks), sc = r.st.players[0].score - s.match.players[0].score;
    if (r.st.turn !== 0 || r.st.winner != null || r.st.choice) break;
    run += sc; if (racked < 0 && r.balls.filter(b => b.on && b.id !== 0).length >= 14 && /Rerack/.test(r.st.msg ?? '')) racked = run;
    s = { ...s, balls: r.balls, match: r.st };
  }
  if (racked >= 0) { reracks++; if (run >= racked + 2) through++; }
  potted += run; per.push(run);
}
console.log(JSON.stringify({ root, tables: +nArg, potted, reracks, through, per }));
process.exit(0);
