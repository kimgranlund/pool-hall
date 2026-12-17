// Two versions of the computer player on the same tables: for each saved position, the shot each one chooses, what
// it claims that shot is worth, and what the shot is really worth struck with a real player's error (REAL in
// src/app/ai/plan.js, 32 strokes). Positions come from `DUMP=pos.json node tools/ai-bench.js ...`; the old version
// is a checkout of another commit, for example `git worktree add /tmp/old main`.
// Usage: node tools/ai-compare.js <positions.json> <count> <level> <oldRoot> [newRoot]
import fs from 'node:fs';
import path from 'node:path';

const [file, nArg = '40', level = 'pro', oldRoot, newRoot = path.resolve(import.meta.dirname, '..')] = process.argv.slice(2);
if (!file || !oldRoot) { console.error('usage: node tools/ai-compare.js <positions.json> <count> <level> <oldRoot> [newRoot]'); process.exit(2); }
const load = async (/** @type {string} */ root) => ({ plan: await import(path.resolve(root, 'src/app/ai/plan.js')), pool: await import(path.resolve(root, 'src/app/ai/pool.js')), rng: await import(path.resolve(root, 'src/rng.js')) });
const O = await load(oldRoot), N = await load(newRoot);
const PP = await import(path.resolve(newRoot, 'src/physics/index.js')), { evaluate } = await import(path.resolve(newRoot, 'src/app/ai/evaluate.js'));
const P = PP.DEFAULT_PARAMS, table = PP.buildTable(P, PP.POCKETS.regulation);
const all = JSON.parse(fs.readFileSync(file, 'utf8')).filter((/** @type {any} */ p) => !p.match.choice && p.match.winner == null);
const n = Number(nArg), step = Math.max(1, Math.floor(all.length/n)), pos = all.filter((/** @type {any} */ _, /** @type {number} */ i) => i % step === 0).slice(0, n);
/** what a plan is worth under the level's planning error (at least a real player's), judged by the new evaluator */
const judge = (/** @type {any} */ s, /** @type {any} */ p, /** @type {number} */ k) => evaluate(s, { ...p, refine: null, noise: N.plan.noiseRows(N.plan.planSigma(N.plan.LEVELS[level], p.V), 32, N.rng.seeded(1000 + k)) });
/** @type {Record<string, any>[]} */ const rows = [];
for (const [k, x] of pos.entries()) {
  const s = { params: P, table, balls: x.balls, match: x.match }, r = /** @type {Record<string, any>} */ ({});
  for (const [name, V] of /** @type {const} */ ([['old', O], ['new', N]])) {
    const t0 = performance.now(), p = await V.plan.plan(s, level, V.pool.evalLocal, V.rng.seeded(7 + k)), ms = performance.now() - t0, j = judge(s, p, k);
    r[name] = { kind: p.kind, shot: p.tag?.shot ?? p.kind, cut: p.tag?.cut, V: p.V, claimed: p.value, real: j.mean, kept: j.kept, ms };
  }
  rows.push(r);
  const f = (/** @type {any} */ q) => `${q.shot.padEnd(7)} ${q.cut != null ? `${(q.cut*180/Math.PI).toFixed(0).padStart(3)}°` : '    '} V=${q.V.toFixed(1)} claim=${q.claimed.toFixed(0).padStart(5)} real=${q.real.toFixed(0).padStart(5)} kept=${q.kept.toFixed(2)}`;
  console.log(`${String(k).padStart(3)} old ${f(r.old)} | new ${f(r.new)}`);
}
for (const name of ['old', 'new']) {
  const a = rows.map(r => r[name]), m = (/** @type {(q: any) => number} */ f) => a.reduce((t, q) => t + f(q), 0)/a.length;
  console.log(`${name}: real value ${m(q => q.real).toFixed(1)}, claimed ${m(q => q.claimed).toFixed(1)}, over-claim ${m(q => q.claimed - q.real).toFixed(1)}, ` +
    `safeties ${a.filter(q => q.kind === 'safety').length}, real kept ${m(q => q.kept).toFixed(2)}, think ${m(q => q.ms).toFixed(0)} ms`);
}
