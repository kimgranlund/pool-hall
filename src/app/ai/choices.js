// The plays Ask a pro offers beside its own: the best play first, then a safety and an easier pot when there are any,
// out of the finalists the search chose from (`search` in plan.js). Each is struck afresh here, so the
// rate said is not the one that got it picked.

import { GAMES } from '../../rules/index.js';
import { leaveOpts, playOut } from './evaluate.js';
import { canReach, leave } from './geometry.js';
import { LEVELS, noiseRows, planSigma } from './plan.js';

/** @typedef {import('./evaluate.js').AiState} AiState */
/** @typedef {import('./plan.js').Plan} Plan */
/** best: what the pro would play; safe: leave the other player little; pot: go for a pot when the best play is a safety; easy: a pot likelier to drop than the best one. @typedef {'best' | 'safe' | 'pot' | 'easy'} Role */
/**
 * Why a play is worth playing, as measured. rate: the share of `RATE` strokes, off by a real player's error, that kept the
 * table or won; wins: struck well, it wins the rack. For a safety struck well, `hides` is whether the other player then sees none
 * of their balls, and `left` the make chance of the best pot it leaves them; both null when it is not their shot after it.
 * instead: the rate of the best pot, given when the best play is a safety.
 * @typedef {{ rate: number, wins: boolean, hides: boolean | null, left: number | null, instead: number | null }} Why
 */
/** @typedef {{ role: Role, plan: Plan, why: Why }} Choice */

/** Strokes a play's rate is counted over, and how much surer a pot must be than the best one to be offered as easier. Chosen. */
export const RATE = 40, SURER = 0.15;

/** The plays to offer, before their rates are counted. @param {Plan} play the pro's own @param {Plan[]} struck the search's, best value first @returns {{ role: Role, plan: Plan }[]} */
export function pick(play, struck) {
  /** @type {{ role: Role, plan: Plan }[]} */ const out = [{ role: 'best', plan: play }];
  if (play.kind === 'break') return out;
  const pots = struck.filter(p => p.kind === 'pot'), safe = struck.find(p => p.kind === 'safety');
  if (play.kind === 'safety') { if (pots.length) out.push({ role: 'pot', plan: pots[0] }); return out; }
  if (safe) out.push({ role: 'safe', plan: safe });
  const surest = pots.reduce((a, p) => p.kept > a.kept ? p : a, play);
  if (surest.kept >= play.kept + SURER) out.push({ role: 'easy', plan: surest });
  return out;
}

/** What the other player faces after a stroke played well. @param {AiState} s @param {Plan} p @returns {Pick<Why, 'wins' | 'hides' | 'left'>} */
function after(s, p) {
  const balls = p.place ? s.balls.map(b => b.id === 0 ? { ...b, x: /** @type {[number, number]} */ (p.place)[0], y: /** @type {[number, number]} */ (p.place)[1], on: true, pocket: null } : b) : s.balls;
  const { st, balls: now } = playOut(s, balls, p, p.picks), me = s.match.turn, cue = now.find(b => b.id === 0);
  if (st.winner != null || st.turn === me || st.choice || st.inHand !== 'none' || !cue?.on) return { wins: st.winner === me, hides: null, left: null };
  const legal = GAMES[st.game].legalFirst(st, now), theirs = now.filter(b => b.on && legal.includes(b.id));
  return { wins: false, hides: !theirs.some(o => canReach(s.params, now, cue.x, cue.y, o)), left: leave(s.params, s.table, now, legal, { ...leaveOpts(st, 0), next: undefined }) };
}

/**
 * The plays to choose from, the pro's own first, each with why.
 * @param {AiState} s @param {{ play: Plan, struck: Plan[] }} found @param {import('./plan.js').EvalBatch} evalBatch @param {import('../../contracts').Rng} rng @returns {Promise<Choice[]>}
 */
export async function choices(s, found, evalBatch, rng) {
  const picked = pick(found.play, found.struck);
  if (found.play.kind === 'break') return picked.map(c => ({ ...c, why: { rate: found.play.kept, wins: false, hides: null, left: null, instead: null } }));
  const rates = await evalBatch(s, picked.map(({ plan: p }) => ({ place: p.place, phi: p.phi, theta: p.theta, a: p.a, b: p.b, V: p.V, picks: p.picks, refine: null, ahead: 0, noise: noiseRows(planSigma(LEVELS.pro, p.V), RATE + 1, rng).slice(1) })));
  const pot = picked.findIndex(c => c.role === 'pot');
  return picked.map((c, i) => ({ ...c, why: { rate: rates[i].kept, ...after(s, c.plan), instead: c.role === 'best' && pot > 0 ? rates[pot].kept : null } }))
    .filter((c, i) => c.role !== 'easy' || rates[i].kept > rates[0].kept);   // the easier pot has to stay easier on the new strokes
}
