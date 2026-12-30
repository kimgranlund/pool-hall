// What Claude may say about the plays, and the check on what it did say. Claude never writes a number: it names a fact
// from this list ("{hook.replyFoul}") and the page puts the value in, taken whole from the simulations. Words that hold
// a digit, a number in letters, a fact that is not on the list or a chance with no figure beside it are faults, and a
// reply with a fault is never shown (playchat.js).

/** @typedef {import('../contracts').PlayComparison} PlayComparison */
/** @typedef {import('../contracts').PlayPlan} PlayPlan */
/** @typedef {import('../contracts').Rate} Rate */
/** @typedef {import('../contracts').StrategyKey} StrategyKey */
/** @typedef {import('../contracts').WhatIf} WhatIf */
/** @typedef {{ rate: Rate } | { ball: number } | { pocket: number } | { launch: number }} Value */
/** plan: which play the value is about, as the figures under a reply name it; null for a ball or a pocket. The words hold no digit. @typedef {{ value: Value, means: string, plan: (string | Value)[] | null }} Fact */
/** A what-if that was run, under its key, with its shot when it is on. @typedef {{ key: string, result: WhatIf, launch: number | null }} Tried */
/** @typedef {{ layout: import('../contracts').CheckedLayout, comparison: PlayComparison, launch: Partial<Record<StrategyKey, number>>, tried: readonly Tried[], pocket: (i: number) => string }} Known */

const NAME = /** @type {const} */ ({ 'run-out': 'run-out', safety: 'safety', hook: 'hook', 'next-shots': 'next shots' });
/** What each rate of a plan counts. */
const MEANS = /** @type {const} */ ({
  win: 'you win the rack by your next visit', loss: 'you lose the rack by your next visit', out: 'you finish the rack this visit', kept: 'you make this shot',
  two: 'you make this shot and the next', three: 'you make three in a row', scratch: 'the cue ball goes in or off the table on this shot', hidden: 'the opponent sees no ball they may hit',
  closed: 'the opponent is left no shot', replyFoul: 'the opponent fouls on the reply', replyKept: 'the opponent makes the reply', holds: 'the play still works when the balls lie as far off as a photo can put them',
});
const RATES = /** @type {(keyof typeof MEANS)[]} */ (Object.keys(MEANS));
/** Why a strategy or a what-if is not on. */
const OFF = /** @type {const} */ ({
  'no-pot': 'no pot is worth trying', 'seldom-finishes': 'it finishes the rack too seldom', 'leaves-a-shot': 'the best safety leaves a shot too often', 'seldom-hides': 'the best try hides the balls too seldom', 'seldom-fouls': 'the opponent would foul too seldom',
  recommended: 'the recommended play already is exactly that', 'not-there': 'that ball is not on the table', 'not-first': 'that ball may not be hit first, and no combination that pots it and keeps the table was found', 'no-way': 'no stroke was found that does it',
});
const percent = (/** @type {Rate} */ r) => `${Math.round(100*r.hits/r.of)}%`;

/** A what-if by what was asked for. @param {import('../contracts').WhatIfAsk} a @returns {(string | Value)[]} */
export const namedAs = a => ['what-if on the ', { ball: a.ball }, ...(a.pocket != null ? [' in the ', { pocket: a.pocket }] : []), [a.kind, a.spin, a.power].filter(Boolean).map(w => `, ${w}`).join('')].filter(x => x !== '');

/** Every fact Claude may use, by name. @param {Known} k @returns {Map<string, Fact>} */
export function factsOf({ layout, comparison: c, launch, tried }) {
  /** @type {Map<string, Fact>} */ const out = new Map();
  const rate = (/** @type {string} */ key, /** @type {Rate | null} */ r, /** @type {string} */ means, /** @type {Fact['plan']} */ plan) => { if (r?.of) out.set(key, { value: { rate: r }, means, plan }); };
  const planFacts = (/** @type {string} */ key, /** @type {PlayPlan} */ p, /** @type {Fact['plan']} */ name, /** @type {number | null | undefined} */ v) => {
    for (const e of RATES) rate(`${key}.${e}`, p[e], MEANS[e], name);
    if (p.ends) rate(`${key}.ends`, p.ends.rate, 'a run that fails stops on the ball it most often does', name);
    if (v != null) out.set(`${key}.speed`, { value: { launch: v }, means: 'the speed to hit it', plan: name });
  };
  for (const r of c.strategies) {
    if (r.on) planFacts(r.strategy, r.plan, [NAME[r.strategy]], launch[r.strategy]); else rate(`${r.strategy}.off`, r.rate, r.rate ? /** @type {Record<string, string>} */ (MEANS)[r.rate.event] ?? '' : '', [NAME[r.strategy]]);
  }
  c.cautions.forEach((w, i) => rate(`caution-${i + 1}`, w.rate, w.kind === 'spin' ? `the shot works with plenty of ${w.spin} instead` : w.kind === 'power' ? `the shot works hit much ${w.power}` : w.kind === 'scratch' ? MEANS.scratch
    : w.kind === 'tight-position' ? MEANS.two : 'the simpler shot works', [NAME[c.recommended]]));
  for (const t of tried) if (t.result.on) planFacts(t.key, t.result.plan, namedAs(t.result.ask), t.launch);
  for (const b of layout.balls) if (b.id) out.set(`ball-${b.id}`, { value: { ball: b.id }, means: 'a ball', plan: null });
  for (let i = 0; i < 6; i++) out.set(`pocket-${i}`, { value: { pocket: i }, means: 'a pocket', plan: null });
  return out;
}

const tip = (/** @type {{ a: number, b: number }} */ { a, b }) => [Math.abs(b) > 0.08 ? b > 0 ? 'follow' : 'draw' : '', Math.abs(a) > 0.08 ? a > 0 ? 'right spin' : 'left spin' : ''].filter(Boolean).join(' and ') || 'no spin';
/** A plan as Claude reads it: its shots, then its facts. @param {string} key @param {PlayPlan} p @param {(i: number) => string} pocket */
function planLines(key, p, pocket) {
  const shot = (/** @type {import('../contracts').PlayStroke} */ t) => t.ball == null ? 'a safety' : t.pocket == null ? `a safety off {ball-${t.ball}}` : `pot {ball-${t.ball}} in {pocket-${t.pocket}} (${pocket(t.pocket)})`;
  const mine = p.line.filter(l => l.seat === 0).slice(1, 4).map(l => shot(l.stroke)), reply = p.line.find(l => l.seat === 1);
  return `${key}: ${shot(p.stroke)} with ${tip(p.stroke)}${p.stroke.place ? ', cue ball placed by hand' : ''}.${mine.length ? ` Then, if all goes well: ${mine.join(', then ')}.` : ''}${reply && p.stroke.pocket == null ? ` The opponent's best answer found: ${shot(reply.stroke)}.` : ''}${p.ends ? ` A run that fails most often stops on {ball-${p.ends.ball}}.` : ''}${p.fragile ? ' FRAGILE: works too seldom if a ball is slightly off from where the photo put it.' : ''}`;
}

/** Everything known about the table and the plays, as the prompt gives it. @param {Known} k */
export function knownText(k) {
  const { comparison: c, layout, tried, pocket } = k, q = c.situation, facts = factsOf(k);
  const value = (/** @type {Value} */ v) => 'rate' in v ? percent(v.rate) : 'launch' in v ? `${(v.launch*2.237).toFixed(1)} mph` : '';
  const about = (/** @type {string} */ key) => [...facts].filter(([n]) => n.startsWith(key + '.')).map(([n, f]) => `  {${n}} = ${value(f.value)}: ${f.means}`);
  return [
    `Game: ${q.game === 'eight' ? '8-ball' : '9-ball'}. The player shoots next, at ${q.skill} level, against an opponent of the same level.${q.game === 'eight' ? ` Their balls: ${q.group ?? 'open table'}.` : ''}${q.inHand ? ' Ball in hand.' : ''}${q.game === 'nine' ? ` Fouls in a row: player ${q.fouls[0]}, opponent ${q.fouls[1]}.` : ''}`,
    `Balls on the table: ${layout.balls.filter(b => b.id).map(b => b.id).join(', ')}.`,
    `Pockets: ${Array.from({ length: 6 }, (_, i) => `{pocket-${i}} ${pocket(i)}`).join(', ')}.`, '',
    `RECOMMENDED: ${c.recommended}. Runner-up: ${c.runnerUp ?? 'none'}. Decided by: ${{ wins: 'it wins clearly more racks than it loses, compared with the runner-up', make: 'too close to call on racks won, so the play most likely to do its job', only: 'nothing else is worth playing' }[c.because]}.`, '',
    ...c.strategies.flatMap(r => r.on ? [planLines(r.strategy, r.plan, pocket), ...about(r.strategy)] : [`${r.strategy}: NOT ON, because ${OFF[r.why]}.`, ...about(r.strategy)]),
    ...(c.cautions.length ? ['', 'Warnings about the recommended play:', ...c.cautions.map((w, i) => `  {caution-${i + 1}} = ${percent(w.rate)}: ${facts.get(`caution-${i + 1}`)?.means}${'plan' in w ? `, against ${percent(w.plan)} for the play as recommended` : ''}`)] : []),
    ...tried.flatMap(({ key, result: w }) => ['', `${key} (the player asked for: ${JSON.stringify(w.ask)}):`, ...(w.on
      ? [planLines(key, w.plan, pocket), ...about(key), `  Verdict: ${w.verdict === 'close' ? 'too close to the recommended play for the simulations to tell them apart' : `${w.verdict} than the recommended play, ${w.because === 'wins' ? 'clearly, on racks won and lost' : 'though too close to call on racks won: by the kind of play and how likely it is to do its job'}`}.`] : [`  NOT ON, because ${OFF[w.why]}.`])]),
  ].join('\n');
}

/** Numbers in letters. "One" and "first" are left out: they are mostly not numbers. */
const NUMBER = /\b(?:(?:two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|(?:thir|four|fif|six|seven|eigh|nine)teen|(?:twen|thir|for|fif|six|seven|eigh|nine)ty|hundreds?|thousands?|dozens?|half|halves|thirds?|quarters?|fourths?|fifths?|tenths?|twice|thrice|doubled?|doubles|tripled?|percent(?:age)?|per cent|coin (?:flip|toss))\b|one (?:in|out of|time in) )/i;
/** Words for a chance, which need a figure in the same sentence. */
const CHANCE = /\b(?:always|never|usually|mostly|rarely|seldom|hardly ever|often|frequently|guaranteed?|certain(?:ly)?|sure thing|surely|definitely|likely|unlikely|probabl[ey]|most of the time|every time|odds|chances?)\b/i;
const FACT = /\{([^{}]*)\}/g;

/**
 * What Claude wrote as parts the page can draw, or what is wrong with it. A fault names the words it is about.
 * @param {string} text @param {ReadonlyMap<string, Fact>} facts
 * @returns {{ line: (string | Value)[], used: string[], faults: string[] }}
 */
export function checkWords(text, facts) {
  /** @type {(string | Value)[]} */ const line = [];
  /** @type {string[]} */ const used = [], faults = [];
  let at = 0;
  for (const m of text.matchAll(FACT)) {
    const f = facts.get(m[1].trim()); if (m.index > at) line.push(text.slice(at, m.index)); at = m.index + m[0].length;
    if (!f) { faults.push(`${m[0]} is not a fact on the list`); continue; }
    line.push(f.value); used.push(m[1].trim());
  }
  if (at < text.length) line.push(text.slice(at));
  if (!text.trim()) faults.push('the answer is empty');
  // a full stop inside a fact's name is no sentence end, so facts are masked before the text is cut into sentences
  for (const sentence of text.replace(FACT, (_, k) => facts.get(k.trim()) && !/^(?:ball|pocket)-/.test(k.trim()) ? '§' : '¤').split(/(?<=[.!?])\s+|\n+/)) {
    const words = sentence.replace(/[§¤]/g, ' '), n = words.match(/[\p{N}%‰]+/u)?.[0] ?? words.match(NUMBER)?.[0], c = words.match(CHANCE)?.[0];
    if (n) faults.push(`"${n.trim()}" is a number in the words: "${sentence.trim()}"`);
    if (c && !sentence.includes('§')) faults.push(`"${c}" speaks of a chance with no figure in its sentence: "${sentence.trim()}"`);
    if (/[{}]/.test(words)) faults.push(`a broken fact name in: "${sentence.trim()}"`);
  }
  return { line, used, faults };
}
