// Counting play-outs: what each event of a row is, and how often a batch has it.

/** @typedef {import('../../contracts').PlayTrial} PlayTrial */
/** @typedef {import('../../contracts').Rate} Rate */
/** @typedef {import('../../contracts').TrialEvent} TrialEvent */

/** How many strokes the shooter kept the table for from the first. @param {PlayTrial} t */
export const ran = t => { const i = t.shots.findIndex(s => !s.kept); return i < 0 ? t.shots.length : i; };
const reply = (/** @type {PlayTrial} */ t) => t.shots.find(s => s.seat === 1);
/** For each event: whether a row has it, or null when the row is not one of those asked about. @type {Record<Exclude<TrialEvent, `ends:${number}`>, (t: PlayTrial) => boolean | null>} */
const EVENTS = {
  win: t => t.winner === 0,
  loss: t => t.winner === 1,
  out: t => t.winner === 0 && ran(t) === t.shots.length,
  kept: t => ran(t) >= 1,
  two: t => ran(t) >= 2 || (t.winner === 0 && ran(t) === t.shots.length),
  three: t => ran(t) >= 3 || (t.winner === 0 && ran(t) === t.shots.length),
  scratch: t => t.shots[0]?.foul === 'scratch',
  hidden: t => t.shots.length ? t.shots[0].hidden : false,
  // the first stroke gave the opponent nothing: they have no shot, or the shooter is still at the table; not when it lost the rack
  closed: t => { const s = t.shots[0]; return !!s && !s.foul && !s.open && !(t.shots.length === 1 && t.winner === 1); },
  replyFoul: t => { const r = reply(t); return r ? r.foul != null : null; },
  replyKept: t => { const r = reply(t); return r ? r.kept : null; },
};
/** @param {PlayTrial[]} trials @param {TrialEvent} event @returns {{ hits: number, of: number }} */
export function count(trials, event) {
  const ends = event.startsWith('ends:') ? Number(event.slice(5)) : null;
  // the ball a failed run stopped on: what the stroke that gave up the table was played for; a row with no such stroke is not asked
  const has = ends != null ? (/** @type {PlayTrial} */ t) => ran(t) < t.shots.length ? t.shots[ran(t)].ball === ends : null : EVENTS[/** @type {keyof typeof EVENTS} */ (event)];
  const said = trials.map(has).filter(x => x != null);
  return { hits: said.filter(Boolean).length, of: said.length };
}

/** Every `Rate` in an answer. @param {unknown} v @returns {Rate[]} */
export const ratesIn = v => !v || typeof v !== 'object' ? [] : 'batch' in v && 'event' in v ? [/** @type {Rate} */ (v)] : Object.values(v).flatMap(ratesIn);
export const share = (/** @type {Rate} */ r) => r.of ? r.hits/r.of : 0;
/** Whether two rates differ by more than twice the chance spread of their difference. @param {Rate} a @param {Rate} b */
export const apart = (a, b) => { const v = (/** @type {Rate} */ r) => { const p = (r.hits + 1)/(r.of + 2); return p*(1 - p)/(r.of + 2); }; return Math.abs(share(a) - share(b)) > 2*Math.sqrt(v(a) + v(b)); };
