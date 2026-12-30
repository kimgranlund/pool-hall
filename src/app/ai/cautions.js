// What to watch for on the recommended shot: the same stroke is struck again with other spins and speeds, and the
// simpler strokes from the search beside it. Each caution carries the counts it rests on (`Rate`).

import { MAX_V } from './plan.js';
import { reaim } from './playahead.js';
import { apart, share } from './rates.js';

/** @typedef {import('../../contracts').Caution} Caution */
/** @typedef {import('../../contracts').PlayPlan} PlayPlan */
/** @typedef {import('../../contracts').PlayStroke} PlayStroke */
/** @typedef {import('./evaluate.js').AiState} AiState */
/** @typedef {import('./compare.js').Ledger} Ledger */

/** Strokes per variation. */
export const TRIES = 32;
/** A scratch this often is worth saying; a next shot missed this often after a made one is tight position; a stroke this hard or this far off centre is a hard one; another this close to its rate does about as well. Chosen, not measured. */
const SCRATCH = 0.06, TIGHT = 0.6, HARD = 3.2, OFF = 0.35, CLOSE = 0.1;

/** @param {PlayStroke} t */
const tricky = t => t.V > HARD || Math.hypot(t.a, t.b) > OFF;

/** The variations a player might try instead. @type {({ kind: 'spin', spin: 'follow' | 'draw' | 'left' | 'right', a: number, b: number } | { kind: 'power', power: 'softer' | 'harder', k: number })[]} */
export const VARY = [
  { kind: 'spin', spin: 'follow', a: 0, b: 0.45 }, { kind: 'spin', spin: 'draw', a: 0, b: -0.45 },
  { kind: 'spin', spin: 'left', a: -0.45, b: 0 }, { kind: 'spin', spin: 'right', a: 0.45, b: 0 },
  { kind: 'power', power: 'softer', k: 0.65 }, { kind: 'power', power: 'harder', k: 1.5 },
];

/**
 * @param {AiState} s @param {PlayPlan} plan @param {PlayStroke[]} others every stroke the comparison played out @param {Ledger} L
 * @returns {Promise<Caution[]>}
 */
export async function cautionsFor(s, plan, others, L) {
  const t = plan.stroke, pot = t.pocket != null, event = pot ? 'kept' : plan.strategy === 'hook' ? 'hidden' : 'closed', base = plan[event];
  const side = (/** @type {typeof VARY[number]} */ v) => v.kind === 'spin' && v.a !== 0;
  const varied = await Promise.all(VARY.map(async (v, i) => {
    if (!pot && side(v)) return null;   // sidespin throws the aim off, and only a pot line can be aimed again for it
    if (v.kind === 'power' && v.k > 1 && t.V > 0.9*MAX_V) return null;   // no harder to try
    if (v.kind === 'spin' && Math.hypot(v.a - t.a, v.b - t.b) < 0.25) return null;   // the plan's own spin
    const as = v.kind === 'spin' ? { ...t, a: v.a, b: v.b } : { ...t, V: Math.min(MAX_V, t.V*v.k) };
    const aimed = pot ? reaim(s, as, s) : as; if (!aimed) return null;   // aimed for its own throw, as a player would
    const rate = L.rate(await L.run(`vary ${i}`, aimed, TRIES, { visits: 1 }), event);
    if (share(rate) >= share(base) || !apart(rate, base)) return null;
    return /** @type {Caution} */ (v.kind === 'spin' ? { kind: 'spin', spin: v.spin, rate, plan: base } : { kind: 'power', power: v.power, rate, plan: base });
  }));
  /** @type {Caution[]} */ const out = varied.filter(c => c != null);
  if (share(plan.scratch) >= SCRATCH) out.unshift({ kind: 'scratch', rate: plan.scratch });
  const next = plan.line[1];
  if (pot && next?.seat === 0 && next.stroke.ball != null && plan.two.hits < TIGHT*plan.kept.hits) out.push({ kind: 'tight-position', ball: next.stroke.ball, rate: plan.two, plan: plan.kept });
  if (tricky(t)) {
    const plain = others.filter((o, i) => (o.pocket != null) === pot && !tricky(o) && others.findIndex(x => JSON.stringify(x) === JSON.stringify(o)) === i).slice(0, 2);
    const rates = await Promise.all(plain.map(async (o, i) => ({ o, rate: L.rate(await L.run(`simpler ${i}`, o, TRIES, { visits: 1 }), event) })));
    const best = rates.sort((a, b) => share(b.rate) - share(a.rate))[0];
    if (best && share(best.rate) >= share(base) - CLOSE) out.push({ kind: 'simpler', stroke: best.o, rate: best.rate, plan: base });
  }
  return out;
}
