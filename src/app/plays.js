// The plays screen's session: what a confirmed layout leaves to ask, the play comparison as it runs (counted, and
// stopped when the player asks), and each plan's first shot worked out for drawing. It never touches the match.

import { aimQuery } from '../physics/index.js';
import { comparePlays } from './ai/compare.js';
import { playOut } from './ai/evaluate.js';
import { stateFor } from './ai/situation.js';
import { whatIf } from './ai/whatif.js';
import { createLevel } from './level.js';
import { createPlayWatch, placed, strokeSeen } from './playwatch.js';
import { previewPaths } from './preview.js';

/** @typedef {import('../contracts').CheckedLayout} CheckedLayout */
/** @typedef {import('../contracts').PlayComparison} PlayComparison */
/** @typedef {import('../contracts').PlayPlan} PlayPlan */
/** @typedef {import('../contracts').PlaySituation} PlaySituation */
/** @typedef {import('../contracts').SkillKey} SkillKey */
/** @typedef {import('../contracts').StrategyKey} StrategyKey */
/** @typedef {import('./ai/compare.js').Runner} Runner */
/** @typedef {import('./ai/evaluate.js').AiState} AiState */
/** @typedef {[number, number]} Spot */
/** What the player has said so far; null where only they can say and have not. @typedef {{ game: 'eight' | 'nine' | null, group: 'solids' | 'stripes' | 'open' | null, inHand: boolean, fouls: [number, number], skill: SkillKey }} Answers */
/**
 * A plan's first shot as drawn and said.
 * next: the player's shots after it in the same visit. ends: where the balls it moved stop, for a safety.
 * reply: the opponent's answer to it, off a cushion or not, when the plan has one.
 * @typedef {import('./playwatch.js').StrokeSeen & {
 *   next: { ball: number | null, pocket: number | null, from: Spot, ghost: Spot, way: Spot[] }[], ends: { id: number, x: number, y: number }[],
 *   reply: { ball: number | null, pocket: number | null, cushion: boolean } | null }} ShownShot
 */
/** A play the player asked about, simulated; shot: null when there is no such play. @typedef {{ key: string, result: import('../contracts').WhatIf, shot: ShownShot | null }} Tried */
/** strokes: how many the search looked at first; tried: the what-ifs so far; shown: a strategy, or one of those by its key. @typedef {{ comparison: PlayComparison, strokes: number, shots: Partial<Record<StrategyKey, ShownShot>>, tried: readonly Tried[], shown: string }} Ready */
/**
 * What the page draws. games: those this layout can be; needs: what is still to be said. now: the plan on show, null for one that is not on. watch: the stroke of it being played, null while nothing is. played: strokes simulated so far.
 * @typedef {{ layout: CheckedLayout, games: ('eight' | 'nine')[], answers: Answers, needs: 'group'[], cueMissing: boolean,
 *   phase: 'asking' | 'working' | 'ready' | 'failed', played: number, ready: Ready | null, now: { plan: PlayPlan, shot: ShownShot } | null, watch: import('./playwatch.js').WatchModel | null }} PlaysModel
 */

/** Most of the player's shots drawn after the first. */
const NEXT = 3;
/** Strokes sent to the workers at a time, for each worker, and how many such lots at once: small enough to stop soon, two so no worker waits. */
const LOT = 3, LOTS = 2;
class Stopped extends Error {}

const ballsOf = (/** @type {CheckedLayout} */ l) => l.balls.map(b => b.id).sort((a, b) => a - b).join();

/** The games a layout can be: each needs its last ball on the table, and 9-ball has no ball over 9. @param {CheckedLayout} l */
export const gamesOf = l => {
  const has = (/** @type {number} */ id) => l.balls.some(b => b.id === id);
  return /** @type {('eight' | 'nine')[]} */ ([...(has(8) ? ['eight'] : []), ...(has(9) && l.balls.every(b => b.id <= 9) ? ['nine'] : [])]);
};

/**
 * A runner that hands its work on in small lots, so it can be counted and stopped between them. The results are the
 * same: each row depends only on its own job. After `stop` every batch asked for, waiting or new, fails with Stopped.
 * @param {Runner} runner @param {number} size how many workers share a lot @param {(n: number) => void} done told how many strokes each lot ran
 */
export function inLots(runner, size, done) {
  let stopped = false, busy = 0;
  /** @type {(() => void)[]} */ const waiting = [];
  const pump = () => { while (waiting.length && (stopped || busy < LOTS)) /** @type {() => void} */ (waiting.shift())(); };
  /** @template A, B @param {A[]} items @param {(lot: A[]) => Promise<B[]>} run @returns {Promise<B[]>} */
  const split = async (items, run) => {
    /** @type {Promise<B[]>[]} */ const lots = [];
    for (let i = 0; i < items.length; i += LOT*size) lots.push(new Promise((ok, fail) => {
      const lot = items.slice(i, i + LOT*size);
      waiting.push(() => {
        if (stopped) { fail(new Stopped()); return; }
        busy++;
        run(lot).then(r => { if (stopped) fail(new Stopped()); else { done(lot.length); ok(r); } }, fail).finally(() => { busy--; pump(); });
      });
    }));
    pump();
    return (await Promise.all(lots)).flat();
  };
  return {
    /** @type {Runner} */ runner: { evalBatch: (s, tasks) => split(tasks, t => runner.evalBatch(s, t)), trialBatch: (s, jobs) => split(jobs, j => runner.trialBatch(s, j)) },
    stop() { stopped = true; pump(); },
  };
}

/** The plan shown and its shot, a strategy's or a what-if's; null for one that is not on. @param {Ready} r @returns {{ plan: PlayPlan, shot: ShownShot } | null} */
function shownPlan(r) {
  const t = r.tried.find(x => x.key === r.shown); if (t) return t.result.on && t.shot ? { plan: t.result.plan, shot: t.shot } : null;
  const s = r.comparison.strategies.find(x => x.strategy === r.shown), shot = s && r.shots[s.strategy];
  return s?.on && shot ? { plan: s.plan, shot } : null;
}

/** A plan's first shot and what follows it, struck exactly from the layout. @param {AiState} s @param {PlayPlan} plan @returns {ShownShot} */
export function shownShot(s, plan) {
  const { params, table } = s, t = plan.stroke, start = placed(s.balls, t.place);
  /** @type {ShownShot} */ const shot = {
    ...strokeSeen(s, start, t), next: [], reply: null,
    ends: t.pocket != null ? [] : plan.rest.filter(b => { const was = start.find(o => o.id === b.id); return !was || Math.hypot(was.x - b.x, was.y - b.y) > params.R; }),
  };
  let now = s;
  for (const [i, { stroke: k, seat }] of plan.line.entries()) {
    const balls = placed(now.balls, k.place), a = aimQuery(params, balls, k.phi);
    if (seat === 1) { shot.reply = { ball: k.ball, pocket: k.pocket, cushion: a.hit == null }; break; }
    if (i > 0 && shot.next.length < NEXT) {
      const cue = balls.find(b => b.id === 0), way = previewPaths(params, table, balls, k, 'full').obj;
      if (cue) shot.next.push({ ball: k.ball, pocket: k.pocket, from: [cue.x, cue.y], ghost: [a.ghost.x, a.ghost.y], way: way ?? [] });
    }
    const out = playOut(now, balls, k, { ball: k.ball, pocket: k.pocket });
    now = { ...now, balls: out.balls, match: out.st };
  }
  return shot;
}

/**
 * @param {{ runner: Runner, size: () => number, level?: import('./level.js').Level, changed?: () => void, step?: NonNullable<Parameters<typeof comparePlays>[3]>['step'], answered?: (r: Ready) => void, stopped?: () => void }} opts size: how many workers run a batch; level: the player's; changed: told when the model moves on by itself; step: what the comparison begins; answered: its answer is on the page; stopped: it was given up
 */
export function createPlays({ runner, size, level = createLevel(), changed = () => {}, step = () => {}, answered = () => {}, stopped = () => {} }) {
  /** @type {CheckedLayout | null} */ let layout = null;
  /** Kept from one layout to the next, but for the game, which the balls tell. @type {Omit<Answers, 'skill'>} */ let answers = { game: null, group: null, inHand: false, fouls: [0, 0] };
  /** @type {PlaysModel['phase']} */ let phase = 'asking';
  let played = 0;
  /** @type {Ready | null} */ let ready = null;
  /** The question `ready` answers. */ let about = '';
  /** @type {ReturnType<typeof inLots> | null} */ let run = null;

  const games = () => layout ? gamesOf(layout) : [];
  const cueMissing = () => !!layout && !layout.balls.some(b => b.id === 0);
  /** The answers as they apply to this layout. With the 9 on and no ball over it, it is taken for 9-ball until the player says otherwise. @returns {Answers} */
  const applied = () => { const g = games(), game = answers.game && g.includes(answers.game) ? answers.game : g.at(-1) ?? null; return { ...answers, skill: level.get(), game, inHand: answers.inHand || cueMissing() }; };
  const needs = (a = applied()) => /** @type {PlaysModel['needs']} */ (a.game === 'eight' && !a.group ? ['group'] : []);
  /** @returns {PlaySituation | null} */
  const situation = () => {
    const a = applied(); if (!a.game || needs(a).length) return null;
    // three fouls in a row lose the rack in 9-ball alone, so 8-ball is not asked
    return { game: a.game, group: a.game === 'eight' && a.group !== 'open' ? a.group : null, inHand: a.inHand, fouls: a.game === 'nine' ? a.fouls : [0, 0], skill: a.skill, opponent: null };
  };
  const watch = createPlayWatch();
  const stop = () => { watch.stop(); if (run) { run.stop(); run = null; stopped(); } };

  return {
    /** A layout to advise on. The answers already given stay, but other balls may be another game. @param {CheckedLayout} l */
    open(l) { stop(); if (ballsOf(l) !== (layout && ballsOf(layout))) answers = { ...answers, game: null }; layout = l; phase = 'asking'; },
    /** @param {Partial<Answers>} change */
    answer({ skill, ...change }) { stop(); answers = { ...answers, ...change }; phase = 'asking'; if (skill) level.set(skill); },
    /** Back to the questions, stopping a comparison that is running. */
    ask() { stop(); phase = 'asking'; },
    /** Compare the plays, or show the answer already found for the same question. False while something is still to be said. */
    async compare() {
      const l = layout, q = situation(); if (!l || !q || phase === 'working') return false;
      const key = JSON.stringify([l, q]); if (ready && about === key) { phase = 'ready'; answered(ready); return true; }
      const mine = run = inLots(runner, Math.max(1, size()), n => { played += n; changed(); });
      phase = 'working'; played = 0; ready = null; let strokes = 0;
      try {
        const comparison = await comparePlays(l, q, mine.runner, { step: (k, n) => { if (k === 'shots') strokes = n ?? 0; if (run === mine) step(k, n); } }), s = stateFor(l, q);
        if (run !== mine) return false;
        ready = { comparison, strokes, tried: [], shown: comparison.recommended, shots: Object.fromEntries(comparison.strategies.flatMap(r => r.on ? [[r.strategy, shownShot(s, r.plan)]] : [])) };
        about = key; phase = 'ready'; answered(ready);
      } catch (e) {
        if (run !== mine) return false;   // stopped, or another one has started
        console.warn('play comparison failed:', e); phase = 'failed'; stopped();
      }
      run = null; changed();
      return phase === 'ready';
    },
    /**
     * Simulate a play the player asks about and keep it with the answer. Gives its key, or null when the answer it follows is gone.
     * @param {import('../contracts').WhatIfAsk} ask @param {AbortSignal} signal stops it: it then fails
     */
    async whatIf(ask, signal) {
      const l = layout, r = ready; if (!l || !r || phase !== 'ready') return null;
      const had = r.tried.find(t => JSON.stringify(t.result.ask) === JSON.stringify(ask)); if (had) return had.key;
      const mine = inLots(runner, Math.max(1, size()), () => {}), key = `what-if-${r.tried.length + 1}`, halt = () => mine.stop();
      signal.addEventListener('abort', halt);
      try {
        const result = await whatIf(l, r.comparison, ask, mine.runner, { name: key }); signal.throwIfAborted();
        if (ready?.comparison !== r.comparison) return null;
        ready = { ...ready, tried: [...ready.tried, { key, result, shot: result.on ? shownShot(stateFor(l, r.comparison.situation), result.plan) : null }] };
        return key;
      } finally { signal.removeEventListener('abort', halt); }
    },
    /** What the chat may speak of. @param {(i: number) => string} pocket a pocket's name as the page shows it @returns {import('./playfacts.js').Known | null} */
    known(pocket) {
      const r = phase === 'ready' ? ready : null; if (!layout || !r) return null;
      return { layout, comparison: r.comparison, launch: Object.fromEntries(Object.entries(r.shots).map(([k, s]) => [k, s.launch])), tried: r.tried.map(t => ({ key: t.key, result: t.result, launch: t.shot?.launch ?? null })), pocket };
    },
    /** Look at another strategy, or a what-if by its key. @param {string} k */
    show(k) { watch.stop(); if (ready) ready = { ...ready, shown: k }; },
    /** The plan shown, with the table it was worked out on, to play it; null while there is none. @returns {{ s: AiState, plan: PlayPlan } | null} */
    chosen() {
      const r = phase === 'ready' ? ready : null, on = r && shownPlan(r);
      return layout && r && on ? { s: stateFor(layout, r.comparison.situation), plan: on.plan } : null;
    },
    /** Play stroke `i` of the plan shown on the plays screen's own table, from its start. @param {number} i */
    watch(i) { const p = this.chosen(); if (p) watch.play(p.s, p.plan, i); },
    /** Play the plan shown as one film, from its first stroke. */
    film() { const p = this.chosen(); if (p) watch.film(p.s, p.plan); },
    seek: watch.seek, hold: watch.hold, slow: watch.slow,
    unwatch: watch.stop,
    /** Move the stroke being watched on; what is heard, or null when nothing moved. @param {number} dt */
    frame: dt => watch.frame(dt),
    /** @returns {PlaysModel | null} */
    model: () => layout && { layout, games: games(), answers: applied(), needs: needs(), cueMissing: cueMissing(), phase, played, ready: phase === 'ready' ? ready : null, now: phase === 'ready' && ready ? shownPlan(ready) : null, watch: watch.model() },
  };
}
/** @typedef {ReturnType<typeof createPlays>} Plays */
