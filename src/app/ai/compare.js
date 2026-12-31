// The play comparison for a confirmed layout (Kim's photo advisor goal, 2026-12-30): a plan for each strategy, or why
// there is none, one recommendation with its runner-up, and the shot's cautions. The search proposes strokes, play-outs
// (playahead.js) decide between them, and every rate in the answer is a count over the play-outs returned with it
// (`Rate`, `batches`): `traceFaults` (trace.js) counts and replays them, so whoever words the answer has no number of their own.

import { seeded } from '../../rng.js';
import { cautionsFor } from './cautions.js';
import { ERRORS, hiddenFrom, playTrial } from './playahead.js';
import { count, ran, ratesIn, share } from './rates.js';
import { stateFor } from './situation.js';
import { LEVELS, candidates, finalists, kindOf, noiseRows, steadied } from './plan.js';

/** @typedef {import('../../contracts').PlayComparison} PlayComparison */
/** @typedef {import('../../contracts').PlayPlan} PlayPlan */
/** @typedef {import('../../contracts').PlaySituation} PlaySituation */
/** @typedef {import('../../contracts').PlayStroke} PlayStroke */
/** @typedef {import('../../contracts').PlayTrial} PlayTrial */
/** @typedef {import('../../contracts').Rate} Rate */
/** @typedef {import('../../contracts').StrategyKey} StrategyKey */
/** @typedef {import('../../contracts').StrategyResult} StrategyResult */
/** @typedef {import('../../contracts').TrialEvent} TrialEvent */
/** @typedef {import('./evaluate.js').AiState} AiState */
/** @typedef {import('./plan.js').Cand} Cand */
/** @typedef {import('./playahead.js').TrialJob} TrialJob */
/** @typedef {{ evalBatch: import('./plan.js').EvalBatch, trialBatch: (s: AiState, jobs: TrialJob[]) => Promise<PlayTrial[]> }} Runner */
/** Batches of play-outs under their names; running a name again adds to it. @typedef {{ run(name: string, stroke: PlayStroke, n: number, how?: { visits?: 1 | 2 | 3, shifted?: boolean }): Promise<string>, rate(batch: string, event: TrialEvent): Rate, all: PlayComparison['batches'] }} Ledger */

/** The strokes tried: the pro search with fewer speeds and spins and more safeties, for a table that waits on one answer. */
export const BREADTH = { ...LEVELS.pro, lines: 8, speeds: [0.7, 1, 1.4], spins: /** @type {[number, number][]} */ ([[0, 0], [0, 0.45], [0, -0.45], [0.3, 0.1], [-0.3, 0.1]]), places: 3 };
const SAFETIES = 120, SAFETIES_IN_HAND = 20;
/** Strokes or play-outs per candidate to pick a strategy's stroke (a pot gets more: ten often passed over the pot that finishes 40% of racks for one that finishes 30%), and play-outs per plan for the rates in the answer (fresh ones: those that picked a stroke flatter it),
 *  and how many more when the first ones leave the answer in doubt. */
export const PICK = 10, PICK_POT = 30, FINAL = 40, MORE = 60;
/** Layouts with the balls moved by the photo's error that each plan is tried on, and the share it must work on. */
export const SHIFTS = 24, HOLDS = 0.75;
/** A run-out is offered when it finishes at least this often, a hook when this share of replies are fouls (less when the opponent's next foul loses the rack), a safety when it leaves no shot this often. Chosen, not measured. */
export const RUN_FROM = 0.3, HOOK_FROM = 0.25, LAST_FOUL_FROM = 0.15, SAFE_FROM = 0.5, PROBE_FROM = 0.4;
/** Too close to call on racks won: a pot made at least this often is played, else the safety (PickPocket's rule; Smith, Artificial Intelligence 171, 2007). */
export const POT_OVER_SAFE = 0.5;

/** @param {PlaySituation} q @param {PlayStroke} stroke @param {number} seed @param {1 | 2 | 3} visits @param {boolean} shifted @returns {TrialJob} */
export const job = (q, stroke, seed, visits, shifted) => ({ stroke, skills: [q.skill, q.opponent ?? q.skill], seed, visits, shifted });

/** @param {AiState} s @param {PlaySituation} q @param {Runner} runner @param {number} seed @returns {Ledger} */
export function ledger(s, q, runner, seed) {
  /** @type {PlayComparison['batches']} */ const all = {};
  let next = seed*100000;
  return { all,
    async run(name, stroke, n, { visits = 3, shifted = false } = {}) {
      const jobs = Array.from({ length: n }, () => job(q, stroke, ++next, visits, shifted)), before = all[name]?.trials ?? [];
      all[name] = { stroke, visits, shifted, trials: [...before, ...await runner.trialBatch(s, jobs)] };
      return name;
    },
    rate: (batch, event) => ({ batch, event, ...count(all[batch].trials, event) }),
  };
}

/** @param {Cand} t @param {number} phi @returns {PlayStroke} */
export const strokeOf = (t, phi) => ({ place: t.place, phi, theta: t.theta, a: t.a, b: t.b, V: t.V, ball: t.picks.ball, pocket: t.picks.pocket });
export const same = (/** @type {PlayStroke} */ a, /** @type {PlayStroke} */ b) => JSON.stringify(a) === JSON.stringify(b);
/** Racks won less racks lost, for picking among a strategy's own strokes. @param {Ledger} L @param {string} b */
const worth = (L, b) => share(L.rate(b, 'win')) - share(L.rate(b, 'loss'));

/** The strokes worth playing out: pots by what they keep and leave when struck with error, safeties by how often they leave no shot, hooks by how often they hide the cue ball. @param {AiState} s @param {PlaySituation} q @param {Runner} runner @param {Ledger} L @param {number} seed @param {(n: number) => void} found told how many strokes are looked at */
async function shortlist(s, q, runner, L, seed, found) {
  const breadth = { ...BREADTH, safeties: q.inHand ? SAFETIES_IN_HAND : SAFETIES }, tasks = candidates(s, breadth), rng = seeded(seed);
  found(tasks.length);
  const first = steadied(tasks, await runner.evalBatch(s, tasks)), of = (/** @type {boolean} */ pot) => tasks.map((_, i) => i).filter(i => (kindOf(tasks[i]) === 'pot') === pot);
  const pots = of(true).filter(i => first[i].kept), safes = of(false).sort((i, j) => first[j].mean - first[i].mean);
  const fin = finalists(pots.map(i => tasks[i]), pots.map(i => first[i]), Math.min(8, pots.length)).map(k => pots[k]);
  const again = fin.map(i => ({ ...tasks[i], phi: first[i].phi, refine: null, noise: noiseRows(ERRORS[q.skill], PICK + 1, rng).slice(1) }));
  const struck = await runner.evalBatch(s, again), order = again.map((_, k) => k).sort((a, b) => struck[b].mean - struck[a].mean);
  const hides = safes.filter(i => { const a = first[i].after; return a && !a.match.foul && a.match.turn === 1 && hiddenFrom({ ...s, balls: a.balls, match: a.match }); });
  const probe = [...new Set([...safes.slice(0, 6), ...hides.slice(0, 8)])];
  const names = await Promise.all(probe.map((i, k) => L.run(`probe ${k}`, strokeOf(tasks[i], first[i].phi), PICK, { visits: 1 })));
  // the most often successful, or the first of those: they come best leave first
  const best = (/** @type {TrialEvent} */ e, /** @type {string[]} */ from) => from.length ? L.rate(from.reduce((a, b) => share(L.rate(b, e)) > share(L.rate(a, e)) ? b : a), e) : null;
  // of the strokes that hide the cue ball most often, the hook is the one whose reply fouls most
  const hidden = best('hidden', names), hiding = names.filter(n => share(L.rate(n, 'hidden')) >= PROBE_FROM).sort((a, b) => L.rate(b, 'hidden').hits - L.rate(a, 'hidden').hits).slice(0, 4);
  const replies = await Promise.all(hiding.map((n, i) => L.run(`reply ${i}`, L.all[n].stroke, 2*PICK, { visits: 2 })));
  return { pots: order.slice(0, 3).map(k => strokeOf(again[k], again[k].phi)), closed: best('closed', names), hidden, hook: best('replyFoul', replies) };
}

/** A strategy's plan from its final play-outs. @param {AiState} s @param {PlaySituation} q @param {Pick<Ledger, 'all' | 'rate'>} L @param {StrategyKey} strategy @param {string} batch @param {string} shifted @returns {PlayPlan} */
export function planOf(s, q, L, strategy, batch, shifted) {
  const { stroke, trials } = L.all[batch], r = (/** @type {TrialEvent} */ e) => L.rate(batch, e);
  /** @type {PlayPlan['line']} */ const line = [];
  /** @type {PlayPlan['rest']} */ let rest = [];
  const meant = playTrial(s, { ...job(q, stroke, 0, 2, false), exact: true }, (before, t, after) => {
    const seat = before.match.turn, from = t.place ?? cueOf(before), to = cueOf(after);
    if (!line.length) rest = after.balls.filter(b => b.on).map(({ id, x, y }) => ({ id, x, y }));
    line.push({ seat, stroke: t, from: /** @type {[number, number]} */ (from), to: after.balls.some(b => b.id === 0 && b.on) ? to : null });
  });
  const stops = [...new Set(trials.map(t => t.shots[ran(t)]?.ball))].filter(b => b != null).map(ball => ({ ball, rate: r(`ends:${ball}`) })).sort((a, b) => b.rate.hits - a.rate.hits);
  const does = strategy === 'hook' ? 'hidden' : strategy === 'safety' ? 'closed' : 'kept', holds = L.rate(shifted, does);
  return { strategy, stroke, line, rest, win: r('win'), loss: r('loss'), out: r('out'), kept: r('kept'), two: r('two'), three: r('three'), scratch: r('scratch'), hidden: r('hidden'), closed: r('closed'),
    replyFoul: r('replyFoul'), replyKept: r('replyKept'), ends: stroke.pocket == null ? null : stops[0] ?? null, holds, fragile: count([meant], does).hits === 1 && share(holds) < HOLDS };
}
const cueOf = (/** @type {AiState} */ s) => { const c = s.balls.find(b => b.id === 0); return /** @type {[number, number]} */ ([c?.x ?? 0, c?.y ?? 0]); };

/**
 * Compare the strategies for a confirmed layout. The same layout, answers and seed always give the same comparison.
 * @param {import('../../contracts').CheckedLayout} layout @param {PlaySituation} q @param {Runner} runner @param {{ seed?: number, step?: (step: 'shots' | 'playouts' | 'best', strokes?: number) => void }} [opt] step: told what begins, and with 'shots' how many strokes
 * @returns {Promise<PlayComparison>}
 */
export async function comparePlays(layout, q, runner, opt = {}) {
  const s = stateFor(layout, q), seed = opt.seed ?? 1, L = ledger(s, q, runner, seed);
  const list = await shortlist(s, q, runner, L, seed, n => opt.step?.('shots', n));
  opt.step?.('playouts');
  const tried = list.pots.length > 1 ? await Promise.all(list.pots.map((t, i) => L.run(`pick ${i}`, t, PICK_POT))) : [];
  const top = (/** @type {(b: string) => number} */ score) => tried.length ? L.all[tried.reduce((a, b) => score(b) > score(a) ? b : a)].stroke : list.pots[0] ?? null;
  // a safety or hook that fails this often struck alone is dropped before the play-outs, which cost the most
  const strokeIn = (/** @type {Rate | null} */ r) => r && L.all[r.batch].stroke, stuck = !list.pots.length;   // with no pot the best safety is played whatever it leaves
  /** The likeliest safety or hook failed too often in its few strokes: struck again, since those picked it. @param {string} name @param {Rate | null} r @param {TrialEvent} event */
  const again = async (name, r, event) => r && L.rate(await L.run(name, L.all[r.batch].stroke, FINAL, { visits: 1 }), event);
  const poor = !stuck && (!list.closed || share(list.closed) < PROBE_FROM);
  const [closed, hidden] = await Promise.all([poor ? again('alone safety', list.closed, 'closed') : list.closed, list.hook ? list.hidden : again('alone hook', list.hidden, 'hidden')]);
  const passes = (/** @type {Rate | null} */ r) => r && share(r) >= PROBE_FROM ? strokeIn(r) : null;
  /** @type {[StrategyKey, PlayStroke | null][]} */ const picks = [
    ['run-out', top(b => share(L.rate(b, 'out')) + 0.1*worth(L, b))],
    ['safety', stuck ? strokeIn(closed) : passes(closed)],
    ['hook', strokeIn(list.hook) ?? passes(hidden)],
    ['next-shots', top(b => worth(L, b) + 0.5*share(L.rate(b, 'kept')))],
  ];
  /** @type {PlayStroke[]} */ const finals = [];
  for (const [, t] of picks) if (t && !finals.some(f => same(f, t))) finals.push(t);
  await Promise.all(finals.flatMap((t, i) => [L.run(`final ${i}`, t, FINAL), L.run(`shifted ${i}`, t, SHIFTS, { visits: 1, shifted: true })]));

  /** How often the plan does what its strategy is offered for, and the share that takes. @param {StrategyKey} k @param {string} b @returns {[Rate, number, import('../../contracts').NotOn] | null} */
  const bar = (k, b) => k === 'run-out' ? [L.rate(b, 'out'), RUN_FROM, 'seldom-finishes'] : k === 'safety' ? stuck ? null : [L.rate(b, 'closed'), SAFE_FROM, 'leaves-a-shot']
    : k === 'hook' ? [L.rate(b, 'replyFoul'), q.game === 'nine' && q.fouls[1] === 2 ? LAST_FOUL_FROM : HOOK_FROM, 'seldom-fouls'] : null;
  /** The final a strategy stands on: its own stroke's, but for a run-out the pot that finished most often. @param {StrategyKey} k @param {PlayStroke} t */
  const finalOf = (k, t) => {
    let i = finals.findIndex(f => same(f, t));
    if (k === 'run-out') for (const [j, f] of finals.entries()) if (f.pocket != null && share(L.rate(`final ${j}`, 'out')) > share(L.rate(`final ${i}`, 'out'))) i = j;
    return i;
  };
  const judge = () => picks.map(([strategy, t]) => {
    /** @returns {StrategyResult} */ const off = (/** @type {import('../../contracts').NotOn} */ why, /** @type {Rate | null} */ rate = null) => ({ strategy, on: false, why, rate });
    if (!t) return strategy === 'hook' ? off('seldom-hides', hidden) : strategy === 'safety' ? off('leaves-a-shot', closed) : off('no-pot');
    const i = finalOf(strategy, t);
    const need = bar(strategy, `final ${i}`);
    return need && share(need[0]) < need[1] ? off(need[2], need[0]) : /** @type {StrategyResult} */ ({ strategy, on: true, plan: planOf(s, q, L, strategy, `final ${i}`, `shifted ${i}`) });
  });
  const doubt = new Set(picks.flatMap(([k, t]) => {   // a strategy near its bar
    const b = t && `final ${finalOf(k, t)}`, need = b && bar(k, b);
    return need && Math.abs(share(need[0]) - need[1]) < 1.5*Math.sqrt(need[1]*(1 - need[1])/need[0].of) ? [b] : [];
  }));
  let strategies = judge();
  const plans = () => strategies.flatMap(r => r.on ? [r.plan] : []), first = recommend(plans());
  if (first.second && first.near) for (const p of [first.best, first.second]) doubt.add(p.win.batch);
  if (doubt.size) { await Promise.all([...doubt].map(b => L.run(b, L.all[b].stroke, MORE))); strategies = judge(); }
  opt.step?.('best');
  const { best, second, because } = recommend(plans());
  const cautions = await cautionsFor(s, best, [...list.pots, ...finals], L);
  // what picked a plan's stroke is no evidence for it, so only batches a rate in the answer names go with it
  const batches = Object.fromEntries(ratesIn([strategies, cautions]).map(r => [r.batch, L.all[r.batch]]));
  return { situation: q, strategies, recommended: best.strategy, runnerUp: second?.strategy ?? null, because, cautions, batches };
}

/** Racks won less racks lost, and the variance of that. */
const score = (/** @type {PlayPlan} */ p) => share(p.win) - share(p.loss);
const spread = (/** @type {PlayPlan} */ p) => (share(p.win) + share(p.loss) - score(p)**2 + 1/p.win.of)/p.win.of;

/** The chance that the recommended play wins more racks, less those lost, than its runner-up: the normal curve over
 *  the difference their play-outs show. Null with nothing to compare. @param {PlayComparison} c */
export function certainty(c) {
  const plan = (/** @type {StrategyKey | null} */ k) => { const r = c.strategies.find(s => s.strategy === k); return r?.on ? r.plan : null; };
  const a = plan(c.recommended), b = plan(c.runnerUp); if (!a || !b) return null;
  const z = (score(a) - score(b))/Math.sqrt(spread(a) + spread(b)), t = 1/(1 + 0.2316419*Math.abs(z));
  const tail = Math.exp(-z*z/2)/Math.sqrt(2*Math.PI)*t*(0.319381530 + t*(-0.356563782 + t*(1.781477937 + t*(-1.821255978 + t*1.330274429))));
  return z > 0 ? 1 - tail : tail;
}

/**
 * The plan to play and the next best with another first stroke. Racks won less racks lost decide when they differ by
 * more than the chance spread of the difference; when they do not, a pot made often enough comes first, then a hook, a safety, and any other pot last, as a player decides. The same pot is a
 * run-out when it finishes often enough, and a hook is named before the safety it also is.
 * @param {PlayPlan[]} plans
 */
export function recommend(plans) {
  if (!plans.length) throw new Error('No play was found for this layout.');
  const clear = (/** @type {PlayPlan} */ a, /** @type {PlayPlan} */ b, k = 1) => score(a) - score(b) > k*Math.sqrt(spread(a) + spread(b));
  const pot = (/** @type {PlayPlan} */ p) => p.strategy === 'run-out' || p.strategy === 'next-shots';
  const rank = (/** @type {PlayPlan} */ p) => pot(p) ? share(p.kept) < POT_OVER_SAFE ? 0 : p.strategy === 'run-out' ? 4 : 3 : p.strategy === 'hook' ? 2 : 1;
  /** Whether a is to be played over b. */
  const over = (/** @type {PlayPlan} */ a, /** @type {PlayPlan} */ b) => clear(a, b) || (!clear(b, a) && rank(a) > rank(b));
  const pick = (/** @type {PlayPlan[]} */ ps) => ps.reduce((a, b) => over(b, a) ? b : a), best = pick(plans);
  const others = plans.filter(p => !same(p.stroke, best.stroke)), second = others.length ? pick(others) : null;
  // near: play-outs could still change the order; two plans that hardly ever settle the rack are not worth more of them
  const near = !!second && pot(best) !== pot(second) && !clear(best, second, 2) && !clear(second, best, 2) && Math.max(share(best.win), share(best.loss), share(second.win), share(second.loss)) > 0.1;
  return { best, second, near, because: /** @type {PlayComparison['because']} */ (!second ? 'only' : clear(best, second) ? 'wins' : 'make') };
}
