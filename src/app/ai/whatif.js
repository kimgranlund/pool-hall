// One play the player names ("what if I play the 6 first?"), simulated and held against the recommended plan. It gets the
// treatment a strategy's stroke gets in the comparison (compare.js): the search proposes, play-outs pick the stroke, and
// fresh ones count its rates, so `whatIfFaults` (trace.js) can prove an answer about it too.

import { GAMES } from '../../rules/index.js';
import { seeded } from '../../rng.js';
import { BREADTH, FINAL, MORE, PICK, PICK_POT, RUN_FROM, SHIFTS, ledger, planOf, recommend, same, strokeOf } from './compare.js';
import { ERRORS } from './playahead.js';
import { candidates, finalists, kindOf, noiseRows, steadied } from './plan.js';
import { share } from './rates.js';
import { stateFor } from './situation.js';

/** @typedef {import('../../contracts').PlayPlan} PlayPlan */
/** @typedef {import('../../contracts').PlayStroke} PlayStroke */
/** @typedef {import('../../contracts').WhatIf} WhatIf */
/** @typedef {import('../../contracts').WhatIfAsk} WhatIfAsk */
/** @typedef {import('./plan.js').Cand} Cand */

/** Tip offsets for a spin asked for (as the cautions try them), and how much harder or softer than the plan counts as asked for. */
const SPINS = /** @type {const} */ ({ follow: [0, 0.45], draw: [0, -0.45], left: [-0.45, 0], right: [0.45, 0], centre: [0, 0] }), POWER = 1.2;
/** The search's caps count every ball, so they are set past what a table holds: a play is told missing only when none was found for
 *  the ball asked about. Then its likeliest pots and a spread of its safeties are struck. */
const WIDE = { ...BREADTH, lines: 200, combos: 200, fans: 50, safeties: 5000, places: 60 }, POTS = 180, SAFES = 120;
/** Speeds tried when a harder or softer stroke is asked for. */
const SPEEDS = [0.4, 0.55, 0.7, 1, 1.4, 1.9, 2.5];

/** @template T @param {T[]} list @param {number} n */
const spread = (list, n) => list.length <= n ? list : Array.from({ length: n }, (_, i) => list[Math.floor(i*list.length/n)]);

/** Whether a stroke has the spin asked for. @param {{ a: number, b: number }} t @param {WhatIfAsk['spin']} spin */
const spun = (t, spin) => !spin || (spin === 'centre' ? Math.hypot(t.a, t.b) < 0.1 : t.a*SPINS[spin][0] + t.b*SPINS[spin][1] > 0.08);
const alike = (/** @type {PlayStroke} */ a, /** @type {PlayStroke} */ b) => a.ball === b.ball && (a.pocket != null) === (b.pocket != null);
/** Whether a stroke is what was asked for. Harder and softer are against the recommended stroke when that plays this ball the same way;
 *  when it does not there is nothing to hold them against here. @param {PlayStroke} t @param {WhatIfAsk} ask @param {PlayStroke} best the recommended one */
export const fits = (t, ask, best) => t.ball === ask.ball && (ask.pocket == null || t.pocket === ask.pocket) && (!ask.kind || (t.pocket != null) === (ask.kind === 'pot')) && spun(t, ask.spin)
  && (!ask.power || !alike(t, best) || paced(t.V, ask.power, best.V));
const paced = (/** @type {number} */ V, /** @type {'softer' | 'harder'} */ power, /** @type {number} */ from) => power === 'harder' ? V > from*POWER : V < from/POWER;

/** The strokes the search has for what was asked. @param {import('./evaluate.js').AiState} s @param {WhatIfAsk} ask @param {boolean} pot @param {PlayStroke} best the recommended one */
function strokes(s, ask, pot, best) {
  const [a, b] = ask.spin ? SPINS[ask.spin] : [null, null];
  const lone = GAMES[s.match.game].legalFirst(s.match, s.balls).length === 1;   // a blind sweep is played for no ball in particular
  const all = candidates(s, { ...WIDE, speeds: ask.power ? SPEEDS : WIDE.speeds, spins: a == null ? WIDE.spins : [[a, b]] })
    .filter(t => t.tag.shot !== 'fallback' && (lone || t.tag.shot !== 'sweep') && t.picks.ball === ask.ball && (kindOf(t) === 'pot') === pot && (!pot || ask.pocket == null || t.picks.pocket === ask.pocket))
    .map(t => a == null ? t : { ...t, a, b });
  // harder or softer than the recommended stroke when that plays this ball the same way, else than the middle speed of the strokes there are
  const speeds = all.map(t => t.V).sort((x, y) => x - y), from = best.ball === ask.ball && (best.pocket != null) === pot ? best.V : speeds[speeds.length >> 1];
  const kept = all.filter(t => !ask.power || paced(t.V, ask.power, from));
  const once = [...new Map(kept.map(t => [JSON.stringify([t.place, t.phi, t.a, t.b, t.V, t.picks]), t])).values()];
  return pot ? once.sort((x, y) => (y.tag.p ?? 0) - (x.tag.p ?? 0)).slice(0, POTS) : spread(once, SAFES);
}

/**
 * Simulate the play asked for. The same question and seed always give the same answer.
 * @param {import('../../contracts').CheckedLayout} layout @param {import('../../contracts').PlayComparison} c the comparison it follows @param {WhatIfAsk} ask
 * @param {import('./compare.js').Runner} runner @param {{ seed?: number, name?: string }} [opt] name: of its batches, to tell several what-ifs apart
 * @returns {Promise<WhatIf>}
 */
export async function whatIf(layout, c, ask, runner, opt = {}) {
  const q = c.situation, plans = c.strategies.flatMap(r => r.on ? [r.plan] : []), against = /** @type {PlayPlan} */ (plans.find(p => p.strategy === c.recommended));
  const s = stateFor(layout, q), seed = opt.seed ?? 9001, name = opt.name ?? 'what if', moved = `${name} shifted`, L = ledger(s, q, runner, seed), rng = seeded(seed);
  /** @returns {WhatIf} */ const off = (/** @type {Extract<WhatIf, { on: false }>['why']} */ why) => ({ ask, on: false, why });
  if (!s.balls.some(b => b.on && b.id === ask.ball && b.id !== 0)) return off('not-there');
  if (fits(against.stroke, ask, against.stroke)) return off('recommended');
  const legal = GAMES[s.match.game].legalFirst(s.match, s.balls).includes(ask.ball);

  /** The stroke to play out in full, or null when none does what was asked. @param {boolean} pot @returns {Promise<PlayStroke | null>} */
  const choose = async pot => {
    const tasks = strokes(s, ask, pot, against.stroke); if (!tasks.length) return null;
    const first = steadied(tasks, await runner.evalBatch(s, tasks)), at = tasks.map((_, i) => i).filter(i => !pot || first[i].kept); if (!at.length) return null;
    const fin = finalists(at.map(i => tasks[i]), at.map(i => first[i]), Math.min(8, at.length)).map(k => at[k]);
    const again = fin.map(i => ({ ...tasks[i], phi: first[i].phi, refine: null, noise: noiseRows(ERRORS[q.skill], PICK + 1, rng).slice(1) }));
    const struck = await runner.evalBatch(s, again), best = again.map((_, k) => k).sort((x, y) => struck[y].mean - struck[x].mean).slice(0, 3).map(k => strokeOf(again[k], again[k].phi));
    // a plan of the comparison that is what was asked competes too: that search may have found a better one
    for (const p of plans) if (fits(p.stroke, ask, against.stroke) && !(ask.power && !alike(p.stroke, against.stroke)) && (p.stroke.pocket != null) === pot && !best.some(t => same(t, p.stroke))) best.push(p.stroke);
    const names = await Promise.all(best.map((t, i) => L.run(`pick ${pot} ${i}`, t, PICK_POT, { visits: pot ? 3 : 1 })));
    const score = (/** @type {string} */ n) => pot ? share(L.rate(n, 'win')) - share(L.rate(n, 'loss')) + 0.5*share(L.rate(n, 'kept')) : share(L.rate(n, 'closed'));
    return L.all[names.reduce((x, y) => score(y) > score(x) ? y : x)].stroke;
  };
  const stroke = ask.kind === 'safety' ? null : await choose(true), t = stroke ?? (ask.kind === 'pot' || ask.pocket != null ? null : await choose(false));
  if (!t) return off(legal ? 'no-way' : 'not-first');
  await Promise.all([L.run(name, t, FINAL), L.run(moved, t, SHIFTS, { visits: 1, shifted: true })]);
  const out = L.rate(name, 'out');   // more play-outs where a few could change what it is called, as in the comparison
  if ((t.pocket != null && Math.abs(share(out) - RUN_FROM) < 1.5*Math.sqrt(RUN_FROM*(1 - RUN_FROM)/out.of)) || recommend([against, planOf(s, q, L, strategyOf(t, out), name, moved)]).near) await L.run(name, t, MORE);
  const plan = planOf(s, q, L, strategyOf(t, L.rate(name, 'out')), name, moved);
  return { ask, on: true, plan, ...verdict(plan, against), batches: { [name]: L.all[name], [moved]: L.all[moved] } };
}

/** What kind of play a stroke came out as. @param {PlayStroke} t @param {import('../../contracts').Rate} out @returns {PlayPlan['strategy']} */
export const strategyOf = (t, out) => t.pocket == null ? 'safety' : share(out) >= RUN_FROM ? 'run-out' : 'next-shots';

/** The play against the recommended one, by the rule that chose that one; close when that rule keeps whichever comes first. @param {PlayPlan} plan @param {PlayPlan} against @returns {Pick<Extract<WhatIf, { on: true }>, 'verdict' | 'because'>} */
export function verdict(plan, against) {
  const { best, because } = recommend([against, plan]), other = recommend([plan, against]).best;
  if (best !== other || because === 'only') return { verdict: 'close', because: 'close' };
  return { verdict: best === plan ? 'better' : 'worse', because };
}
