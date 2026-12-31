// Plays one seat through the controller's own commands, as a person would: answers choices,
// places the cue ball, sets aim, spin and the call, shows the aim for a moment, then strokes.
// The search runs off the main thread (see pool.js); anything that changes the table while it
// thinks (undo, a new game, a settings change) makes it drop that plan and look again.

import { cueSpeed, PULL_MAX } from '../controller.js';
import { seeded } from '../../rng.js';
import { chooseOption, plan, strokeWithError } from './plan.js';

/** @typedef {import('./plan.js').Level} Level */
/** @typedef {import('./plan.js').EvalBatch} EvalBatch */
/** @typedef {import('./plan.js').Plan} Plan */
/** @typedef {import('./evaluate.js').AiState} AiState */
/** @typedef {ReturnType<typeof import('../controller.js').createController>} Controller */

/** Pull-back that gives cue speed V (cueSpeed is increasing in the pull). */
export function pullFor(/** @type {number} */ V, /** @type {boolean} */ brk) {
  let lo = 0, hi = PULL_MAX;
  for (let k = 0; k < 50; k++) { const mid = (lo + hi)/2; if (cueSpeed(mid, brk) < V) lo = mid; else hi = mid; }
  return hi;
}

/**
 * @param {Controller} c
 * @param {{ evalBatch: EvalBatch, seat?: 0 | 1, seed?: number, showMs?: number, wait?: (ms: number) => Promise<void> }} opts
 */
export function createDriver(c, opts) {
  const seat = opts.seat ?? 1, rng = seeded(opts.seed ?? 12345), showMs = opts.showMs ?? 700;
  const wait = opts.wait ?? (ms => new Promise(r => setTimeout(r, ms)));
  /** @type {Level | null} */ let level = null;
  let busy = false, gen = 0;
  /** @type {Plan | null} */ let last = null;

  const key = () => { const m = c.model(); return JSON.stringify([m.match.turn, m.match.msg, m.match.inHand, m.balls.map(b => [b.x, b.y, b.on]), m.pockets, m.params.size, m.cloth.name, m.cueBuild.id]); };
  const state = () => { const m = c.model(); return /** @type {AiState} */ (structuredClone({ params: m.params, table: m.table, balls: m.balls, match: m.match })); };
  const myTurn = () => { const m = c.model(); return level != null && m.mode === 'aim' && m.match.winner == null && m.match.turn === seat; };

  async function act() {
    busy = true;
    try {
      // the plan is for level strokes: put down a jump cue left in hand by the last stroke's cue angle first, so the
      // cue planned with is the cue fired
      if (c.model().cueSlot === 'jump') c.setElevation(0);
      const g = gen, k = key();
      const still = () => g === gen && level != null && key() === k && myTurn();
      const s = state();
      if (s.match.choice) { await wait(showMs); if (still()) c.choose(chooseOption(s)); return; }
      const p = await plan(s, /** @type {Level} */ (level), opts.evalBatch, rng);
      if (!still()) return;
      last = p;
      const x = strokeWithError(p, /** @type {Level} */ (level), rng);
      if (x.place) { const cue = c.model().balls.find(b => b.id === 0); if (cue && c.beginPlace(cue.x, cue.y)) { c.dragCue(x.place[0], x.place[1]); c.endPlace(); } }
      c.setAim(x.phi); c.setElevation(x.theta*180/Math.PI); c.setTip(x.a, x.b);
      if (x.picks.pocket != null && c.model().picks.pocket !== x.picks.pocket) c.callPocket(x.picks.pocket);
      if (x.picks.ball != null && c.model().picks.ball !== x.picks.ball && c.model().callType !== 'none') {
        const b = c.model().balls.find(b => b.id === x.picks.ball); if (b) c.callBallAt(b.x, b.y);
      }
      const k2 = key();
      await wait(showMs);
      if (g !== gen || level == null || key() !== k2 || !myTurn()) return;
      c.setPull(pullFor(x.V, c.model().match.brk)); c.fire();
    } catch (e) { console.warn('computer player failed to choose a shot:', e); }
    finally { busy = false; }
  }

  return {
    /** Call once per frame. */
    tick() { if (!busy && myTurn()) void act(); },
    /** @param {Level | null} l */
    setLevel(l) { level = l; gen++; },
    /** Forget the plan being worked out or shown; the next tick plans again. For when the frames stop, since a plan ends outside them. */
    drop() { gen++; },
    level: () => level,
    thinking: () => busy && myTurn(),
    /** the last plan chosen, for tests and the write-up */
    lastPlan: () => last,
  };
}
