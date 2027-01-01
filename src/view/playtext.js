// The plays screen's words, built from a play comparison. A line is a list of parts: plain words, which never hold a
// digit, and values taken whole from the answer. So a number can only reach the page with where it came from beside it,
// and what a rate is called comes from the event it counts (`LABEL`), not from the sentence that uses it.

import { powerText } from './hud.js';

/** @typedef {import('../contracts').Caution} Caution */
/** @typedef {import('../contracts').PlayComparison} PlayComparison */
/** @typedef {import('../contracts').PlayPlan} PlayPlan */
/** @typedef {import('../contracts').PlayStroke} PlayStroke */
/** @typedef {import('../contracts').Rate} Rate */
/** @typedef {import('../contracts').StrategyKey} StrategyKey */
/** @typedef {import('../app/plays.js').ShownShot} ShownShot */
/** tries: the fewest and the most play-outs behind the rates on show. @typedef {string | { rate: Rate } | { ball: number } | { pocket: number } | { launch: number } | { fouls: number } | { tries: [number, number] }} Part */
/** @typedef {Part[]} Line */
/** @typedef {{ label: string, rate: Rate }} Row */

/** @type {Readonly<Record<StrategyKey, string>>} */
export const NAME = { 'run-out': 'Run-out', safety: 'Safety', hook: 'Hook', 'next-shots': 'Next shots' };
/** @type {Readonly<Record<StrategyKey, string>>} */
const THE = { 'run-out': 'the run-out', safety: 'the safety', hook: 'the hook', 'next-shots': 'potting the next ball' };
const LEVEL = { beginner: 'beginner', club: 'club', strong: 'A-player', pro: 'pro' };
/** What a row of an answer counts, by its event. A play-out runs to the end of the player's next visit. */
const LABEL = /** @type {const} */ ({
  out: 'You finish the rack this visit', kept: 'You make this shot', two: 'You make this and the next', three: 'You make three in a row',
  win: 'You win by your next visit', loss: 'You lose by your next visit', hidden: 'They can’t see a ball to hit', closed: 'They are left no shot',
  replyFoul: 'They foul on the reply', replyKept: 'They make their reply',
});
/** The rows each strategy shows, the first also on its button. @type {Readonly<Record<StrategyKey, readonly (keyof typeof LABEL)[]>>} */
const ROWS = {
  'run-out': ['out', 'kept', 'win', 'loss'], safety: ['closed', 'replyKept', 'replyFoul', 'win', 'loss'],
  hook: ['replyFoul', 'hidden', 'replyKept', 'win', 'loss'], 'next-shots': ['kept', 'two', 'three', 'win', 'loss'],
};
/** Tip offsets under this, as a fraction of the ball's radius, read as a centre hit; over the second, as a lot. */
const SHOWN = 0.08, LOTS = 0.35;

/** @param {{ a: number, b: number }} t */
export function tipWords({ a, b }) {
  const much = (/** @type {number} */ v) => Math.abs(v) > LOTS ? 'plenty of' : 'a little';
  const says = [Math.abs(b) > SHOWN ? `${much(b)} ${b > 0 ? 'follow' : 'draw'}` : '', Math.abs(a) > SHOWN ? `${much(a)} ${a > 0 ? 'right' : 'left'} spin` : ''].filter(Boolean);
  return says.join(' and ') || 'a centre hit';
}
/** @param {number} full */
const thickness = full => full > 0.95 ? 'full in the face' : full > 0.65 ? 'thick' : full > 0.4 ? 'about half full' : full > 0.15 ? 'thin' : 'very thin';

/** What to do, for a first shot. @param {PlayStroke} t @param {import('../app/playwatch.js').StrokeSeen} shot @returns {Line} */
function doThis(t, shot) {
  const ball = t.ball ?? shot.first, via = shot.first != null && shot.first !== ball ? [' off the ', { ball: shot.first }] : [];
  if (ball == null) return ['Play safe.'];
  if (t.pocket != null) return ['Pot the ', { ball }, ...via, ' in the ', { pocket: t.pocket }, ' pocket.'];
  return shot.first == null ? ['Kick at the ', { ball }, ' off a cushion and leave nothing.'] : ['Play safe off the ', { ball: shot.first }, '.'];
}
/** How: speed, tip and aim. @param {PlayStroke} t @param {ShownShot} shot @returns {Line} */
function how(t, shot) {
  const aim = shot.first == null ? '' : ` Hit the first ball ${thickness(shot.full)}${shot.full > 0.95 ? '' : `, on its ${shot.side} side as you look at it`}.`;
  return [...(shot.place ? ['Put the cue ball where it is shown. '] : []), 'Speed ', { launch: shot.launch }, `, with ${tipWords(t)}.${aim}`];
}
/** The stroke being watched: what it is, and how it is struck. @param {import('../app/playwatch.js').WatchModel} w @returns {{ say: Line, how: Line }} */
export function watchText({ stroke: t, shot, reply }) {
  return { say: [reply ? 'Their reply: ' : '', ...doThis(t, shot)], how: ['Speed ', { launch: shot.launch }, `, with ${tipWords(t)}.`] };
}
/** The same on one short line, for the phone's film. @param {import('../app/playwatch.js').WatchModel} w @returns {{ say: Line, how: Line }} */
export function shortText(w) {
  const { stroke: t, shot, reply } = w;
  return { say: t.ball != null && t.pocket != null ? [reply ? 'Their ' : '', { ball: t.ball }, ' in the ', { pocket: t.pocket }] : watchText(w).say, how: [{ launch: shot.launch }, `, ${tipWords(t)}`] };
}
/** What comes after it. @param {PlayPlan} p @param {ShownShot} shot @returns {Line | null} */
function after(p, shot) {
  /** @type {Line} */ const out = [];
  if (shot.next.length) {
    out.push('Then ');
    shot.next.forEach((n, i) => { if (i) out.push(', then '); if (n.ball == null) out.push('a safety'); else if (n.pocket == null) out.push('a safety off the ', { ball: n.ball }); else out.push('the ', { ball: n.ball }, ' in the ', { pocket: n.pocket }); });
    out.push('.');
  }
  if (p.ends && p.strategy === 'run-out') out.push(out.length ? ' ' : '', 'If the run breaks down, it is most often on the ', { ball: p.ends.ball }, '.');
  const r = shot.reply;
  if (r && p.stroke.pocket == null && r.ball != null) out.push('Their best answer we found: ', ...(r.pocket != null ? ['pot the ', { ball: r.ball }, ' in the ', { pocket: r.pocket }] : [r.cushion ? 'kick at the ' : 'play safe off the ', { ball: r.ball }, r.cushion ? ' off a cushion' : '']), '.');
  return out.length ? out : null;
}
const planIn = (/** @type {PlayComparison} */ c, /** @type {StrategyKey | null} */ k) => { const r = c.strategies.find(s => s.strategy === k); return r?.on ? r.plan : null; };
export const sameStroke = (/** @type {PlayPlan | null} */ a, /** @type {PlayPlan | null} */ b) => !!a && !!b && JSON.stringify(a.stroke) === JSON.stringify(b.stroke);
/** What the recommended plan is good at, for a call too close on racks won. @param {PlayPlan} p @returns {Line} */
const point = p => p.strategy === 'run-out' ? [' You finish the rack this visit ', { rate: p.out }, ' of the time.']
  : p.strategy === 'next-shots' ? [' You make this shot ', { rate: p.kept }, ' of the time.']
  : p.strategy === 'hook' ? [' They foul on the reply ', { rate: p.replyFoul }, ' of the time.'] : [' It leaves them no shot ', { rate: p.closed }, ' of the time.'];

/** Why the recommended plan, against the runner-up. @param {PlayComparison} c @returns {Line} */
export function whyText(c) {
  const best = /** @type {PlayPlan} */ (planIn(c, c.recommended)), next = planIn(c, c.runnerUp), at = `At ${LEVEL[c.situation.skill]} level `;
  if (!next || !c.runnerUp) return ['Nothing else here gives you a different shot worth playing.', ...point(best)];
  const record = (/** @type {PlayPlan} */ p) => /** @type {Line} */ (['wins ', { rate: p.win }, ' of racks and loses ', { rate: p.loss }]);
  if (c.because === 'wins') return [`${at}it `, ...record(best), ' by your next visit. ', `${THE[c.runnerUp][0].toUpperCase()}${THE[c.runnerUp].slice(1)} `, ...record(next), '.'];
  return [`${at}it is too close to call on racks won against ${THE[c.runnerUp]}.`, ...point(best), ...(next.stroke.pocket != null && best.stroke.pocket == null ? [' The pot goes only ', { rate: next.kept }, ' of the time.'] : [])];
}

/** Why a strategy is not on. @param {Extract<import('../contracts').StrategyResult, { on: false }>} r @returns {Line} */
export function notOnText({ why, rate }) {
  const r = rate?.of ? { rate } : null;
  switch (why) {
    case 'no-pot': return ['No pot is worth trying from here.'];
    case 'seldom-finishes': return r ? ['You would finish the rack only ', r, ' of the time.'] : ['You would seldom finish the rack.'];
    case 'leaves-a-shot': return r ? ['The best safety leaves them no shot only ', r, ' of the time.'] : ['Every safety leaves them a shot.'];
    case 'seldom-hides': return r ? ['The best try hides every ball they may hit only ', r, ' of the time.'] : ['Nothing hides the cue ball.'];
    case 'seldom-fouls': return r ? ['They would foul only ', r, ' of the time.'] : ['They would seldom foul.'];
  }
}

/** @param {Caution} w @param {PlayPlan} p @returns {Line} */
export function cautionText(w, p) {
  const pot = p.stroke.pocket != null, works = pot ? 'you make it ' : p.strategy === 'hook' ? 'it hides the balls ' : 'it leaves no shot ';
  if (w.kind === 'scratch') return ['Scratch risk: the cue ball goes in, or off the table, ', { rate: w.rate }, ' of the time.'];
  const against = /** @type {Line} */ ([{ rate: w.rate }, ' of the time, not ', { rate: w.plan }, '.']);
  if (w.kind === 'tight-position') return ['Tight position: you make this shot ', { rate: w.plan }, ' of the time, but this and then the ', { ball: w.ball }, ' only ', { rate: w.rate }, '.'];
  if (w.kind === 'simpler') {
    const s = w.stroke, softer = s.V < 0.8*p.stroke.V ? 'softer, ' : '';
    return ['A simpler way: ', ...(s.pocket != null && s.ball != null ? ['pot the ', { ball: s.ball }, ' in the ', { pocket: s.pocket }, ', '] : ['play safe, ']), `${softer}with ${tipWords(s)}. It works `, { rate: w.rate }, ' of the time, against ', { rate: w.plan }, '.'];
  }
  const what = w.kind === 'spin' ? `With plenty of ${w.spin === 'left' || w.spin === 'right' ? `${w.spin} spin` : w.spin} instead` : `Hit much ${w.power}`;
  return [`${what}, ${works}`, ...against];
}

/** Everything the page says about one plan, a strategy's or a what-if's. @param {PlayComparison} c @param {PlayPlan} p @param {ShownShot} shot */
export function planText(c, p, shot) {
  const best = planIn(c, c.recommended), rows = ROWS[p.strategy].map(e => /** @type {Row} */ ({ label: LABEL[e], rate: p[e] })).filter(r => r.rate.of > 0);
  /** @type {Line[]} */ const watch = sameStroke(p, best) ? c.cautions.map(w => cautionText(w, p)) : [];
  if (p.fragile) watch.unshift(['Check where the balls lie. With them moved as little as a photo can be out, it still works only ', { rate: p.holds }, ' of the time.']);
  return { say: doThis(p.stroke, shot), how: how(p.stroke, shot), after: after(p, shot), rows, watch, best: sameStroke(p, best) };
}

/** @typedef {import('../contracts').WhatIf} WhatIf */
/** How a what-if stands against the best play, or why there is no such play. @param {WhatIf} w @returns {Line} */
export function whatIfText(w) {
  if (w.on) return w.verdict === 'close' ? ['Too close to the best play for the simulations to tell them apart.'] : [`${w.verdict === 'better' ? 'Better' : 'Worse'} than the best play${w.because === 'wins' ? ', on racks won and lost' : ', though close on racks won'}.`];
  const ball = { ball: w.ask.ball };
  switch (w.why) {
    case 'recommended': return ['That is the best play already.'];
    case 'not-there': return ['The ', ball, ' is not on the table.'];
    case 'not-first': return ['The ', ball, ' may not be hit first here, and no combination on it was found.'];
    case 'no-way': return ['No shot was found that does that with the ', ball, '.'];
  }
}

/** The row on a strategy's button. @param {PlayPlan} p @returns {Row} */
export const headline = p => { const e = ROWS[p.strategy][0]; return { label: LABEL[e], rate: p[e] }; };

/** What the figures are. @param {readonly Rate[]} rates those on show @returns {Line} */
export function footText(rates) {
  const n = rates.map(r => r.of);
  return ['Each figure counts ', { tries: [Math.min(...n), Math.max(...n)] }, ' simulated tries with your kind of error, against an opponent at your level. Read them as rough.'];
}

/** A line as the page and a screen reader have it. @param {Part} p @param {(i: number) => string} pocket @returns {string} */
export function partText(p, pocket) {
  if (typeof p === 'string') return p;
  if ('rate' in p) return `${Math.round(100*p.rate.hits/p.rate.of)}%`;
  if ('ball' in p) return String(p.ball);
  if ('pocket' in p) return pocket(p.pocket);
  if ('fouls' in p) return String(p.fouls);
  if ('launch' in p) return powerText({ V: p.launch, launch: p.launch, fraction: 1 });
  return p.tries[0] === p.tries[1] ? String(p.tries[0]) : `${p.tries[0]} to ${p.tries[1]}`;
}
