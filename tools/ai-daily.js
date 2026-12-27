// How hard the tables of the day are: the computer player clears each day's table alone, headless, and the visits and
// shots it takes are printed by day. A day far above the rest is worth a look before it comes round.
// Usage: node tools/ai-daily.js [first day] [days] [level] [workers] [error], for example 2027-01-01 30 strong 4 3.
// error multiplies the level's stroke error (LEVELS in src/app/ai/plan.js), to stand in for a weaker player.
import { DEFAULT_PARAMS as P, POCKETS, buildTable } from '../src/physics/index.js';
import { newGame } from '../src/rules/index.js';
import { LEVELS, plan, strokeWithError } from '../src/app/ai/plan.js';
import { playOut } from '../src/app/ai/evaluate.js';
import { createPool } from '../src/app/ai/pool.js';
import { seeded } from '../src/rng.js';
import { Worker } from 'node:worker_threads';

const [first = new Date().toISOString().slice(0, 10), nDays = '14', level = 'strong', nW = '4', error = '1'] = process.argv.slice(2);
/** A node Worker shaped like a browser one. */
const spawn = () => { const w = new Worker(new URL('./ai-node-worker.js', import.meta.url)), o = { onmessage: null, onerror: null, postMessage: m => w.postMessage(m), terminate: () => w.terminate() };
  w.on('message', data => o.onmessage?.({ data })); w.on('error', e => o.onerror?.(e)); return o; };
const pool = createPool({ spawn, size: Number(nW) }), table = buildTable(P, POCKETS.regulation);
// no safeties: with nobody to leave safe, one only spends a visit
LEVELS.solo = { ...LEVELS[level], safeties: 0, sigma: LEVELS[level].sigma.map(s => s*Number(error)) };
/** Give up on a table after this many shots, and say so. */
const MAX_SHOTS = 80;

/** One day's table cleared alone. @param {string} day @param {number} seed */
async function clear(day, seed) {
  const search = seeded(1000 + seed), hand = seeded(2000 + seed);
  let { state: match, balls } = newGame('drill', { params: P, rng: seeded(1) }, table, { drill: 'daily', day });
  let shots = 0;
  while (match.winner == null && shots < MAX_SHOTS) {
    // The planner reads "still my turn" as having kept the table, which here is true after a miss too. It plans the
    // same balls as a line-up run, where a miss ends the run; the stroke is then refereed as the table of the day.
    // A line-up scores its run when the run ends, so the streak starts at 0 here or a miss late in a visit would pay.
    const asRun = { ...match, drill: { ...match.drill, key: 'lineup', of: 3, tries: 0, streak: 0 } };
    const p = await plan({ params: P, table, balls, match: asRun }, 'solo', pool.evalBatch, search);
    const placed = balls.map(b => b.id === 0 && p.place ? { ...b, x: p.place[0], y: p.place[1] } : { ...b });
    const out = playOut({ params: P, table, balls: placed, match }, placed, strokeWithError(p, 'solo', hand), p.picks);
    match = out.st; balls = out.balls; shots++;
    // the controller puts a potted cue ball back on the head spot, or beside it; ball in hand moves it from there
    const cue = balls.find(b => b.id === 0);
    if (!cue.on) { let x = P.L/4; while (balls.some(b => b.id && b.on && Math.hypot(b.x - x, b.y - P.W/2) < 2.05*P.R)) x -= 2.1*P.R; Object.assign(cue, { on: true, x, y: P.W/2, pocket: null }); }
  }
  return { day, visits: match.drill.tries, shots, cleared: match.winner != null };
}

const rows = [], start = Date.parse(`${first}T00:00:00Z`);
for (let i = 0; i < Number(nDays); i++) {
  const r = await clear(new Date(start + i*864e5).toISOString().slice(0, 10), i); rows.push(r);
  console.log(`${r.day}  ${String(r.visits).padStart(2)} visits  ${String(r.shots).padStart(2)} shots${r.cleared ? '' : '  NOT CLEARED'}`);
}
const visits = rows.map(r => r.visits).sort((a, b) => a - b), mean = visits.reduce((a, b) => a + b, 0)/visits.length;
console.log(`${level}, stroke error x${error}: ${rows.length} days, visits mean ${mean.toFixed(1)}, median ${visits[visits.length >> 1]}, most ${visits.at(-1)}, one visit on ${visits.filter(v => v === 1).length}, not cleared ${rows.filter(r => !r.cleared).length}`);
process.exit(0);
