// The chat about the plays (src/app/playchat.js, playfacts.js): a made-up number never reaches the page, a play that was
// not simulated is simulated before it is spoken of, and a reply that fails the check twice is not shown.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { claudeTalk, createPlayChat, readReply, unplayed } from '../src/app/playchat.js';
import { checkWords, factsOf, knownText } from '../src/app/playfacts.js';

/** @import { PlayPlan, Rate, StrategyKey, WhatIfAsk } from '../src/contracts.d.ts' */
/** @import { Known, Tried } from '../src/app/playfacts.js' */
/** @import { Turn } from '../src/app/playchat.js' */

/** @returns {Rate} */ const r = (/** @type {Rate['event']} */ event, /** @type {number} */ hits, of = 100, batch = 'final 0') => ({ batch, event, hits, of });
/** @returns {PlayPlan} */ const plan = (/** @type {StrategyKey} */ strategy, /** @type {number} */ ball) => ({
  strategy, stroke: { place: null, phi: 0, theta: 0, a: 0, b: 0.45, V: 2, ball, pocket: strategy === 'safety' ? null : 3 }, line: [], rest: [],
  win: r('win', 11), loss: r('loss', 12), out: r('out', 13), kept: r('kept', 62), two: r('two', 15), three: r('three', 16), scratch: r('scratch', 17), hidden: r('hidden', 18), closed: r('closed', 19),
  replyFoul: r('replyFoul', 0, 0), replyKept: r('replyKept', 21), ends: { ball: 9, rate: r('ends:9', 22) }, holds: r('kept', 23, 24, 'shifted 0'), fragile: false });
/** @returns {Known} */ const known = (/** @type {Tried[]} */ tried = []) => ({
  layout: { checked: true, size: '9ft', balls: [0, 2, 6, 8].map(id => ({ id, x: 0.3 + id/10, y: 0.5 })) }, launch: { 'next-shots': 2 }, tried, pocket: i => ['top left', 'top side', 'top right', 'bottom left', 'bottom side', 'bottom right'][i],
  comparison: { situation: { game: 'eight', group: 'solids', inHand: false, fouls: [0, 0], skill: 'club', opponent: null }, recommended: 'next-shots', runnerUp: 'safety', because: 'make', batches: {},
    strategies: [{ strategy: 'run-out', on: false, why: 'seldom-finishes', rate: r('out', 13) }, { strategy: 'safety', on: true, plan: plan('safety', 2) }, { strategy: 'hook', on: false, why: 'seldom-hides', rate: null }, { strategy: 'next-shots', on: true, plan: plan('next-shots', 2) }],
    cautions: [{ kind: 'scratch', rate: r('scratch', 17) }, { kind: 'spin', spin: 'draw', rate: r('kept', 9), plan: r('kept', 62) }] } });
const faults = (/** @type {string} */ s) => checkWords(s, factsOf(known())).faults;

test('chat words: a sound sentence comes back as words and values taken whole from the answer', () => {
  const { line, used, faults: none } = checkWords('Pot the {ball-2} in the {pocket-3}. You make it {next-shots.kept} of the time.', factsOf(known()));
  assert.deepEqual(none, []); assert.deepEqual(used, ['ball-2', 'pocket-3', 'next-shots.kept']);
  assert.deepEqual(line, ['Pot the ', { ball: 2 }, ' in the ', { pocket: 3 }, '. You make it ', { rate: r('kept', 62) }, ' of the time.']);
});

test('chat words (control): a made-up number is caught however it is written', () => {
  for (const lie of ['You make it 62% of the time.', 'You make it 62 percent of the time.', 'It works about six times in ten.', 'It goes in half the time.', 'That is twice as good.', 'It works one in every few, one out of many.', 'You win ٦٢ of them.', 'You win ½ of them.', 'Hit it at 4.5 mph.', 'Play the 6 first.', 'It is a coin flip.', 'Sixty-two of them go in.', 'It leaves zero good replies.', 'It is a one-in-a-million shot.', 'A sixth of them go in.', 'That halves your odds, {next-shots.kept}.', 'It is a threefold gain.', 'Doubling the speed helps.', 'A couple of tries went in.', 'It works a hundredth of the time.', 'Eight-ball is a game, but nine in ten is a lie.'])
    assert.match(faults(lie).join(), /number in the words/, lie);
  for (const name of ['{next-shots.odds}', '{run-out.win}', '{what-if-1.win}', '{62%}', '{ball-7}', '{pocket-6}', '{next-shots.replyFoul}', '{}']) assert.match(faults(`It works ${name} of the time.`).join(), /not a fact/, name);
  assert.match(faults('It works {next-shots.kept of the time.').join(), /broken fact/); assert.match(faults('You always make it \uE000.').join(), /not words/); assert.match(faults(' ').join(), /empty/);
  for (const vague of ['You will usually make this.', 'It works {next-shots.kept} of the time. They seldom reply.', 'The {ball-2} is a likely miss.', 'It sometimes goes in.', 'Hit it at {next-shots.speed} and you typically make it.']) assert.match(faults(vague).join(), /no figure/, vague);
  for (const fine of ['You usually make this, {next-shots.kept} of the time.', 'This tends to be the first choice, and the one to practise.', 'Often is a word, but here it rests on {safety.closed}!']) assert.deepEqual(faults(fine), [], fine);
});

test('chat words: the game may be named, and in 9-ball its three-foul rule', () => {
  const at = (/** @type {string} */ s, /** @type {'eight' | 'nine'} */ game) => checkWords(s, factsOf(known()), game).faults.length;
  assert.equal(at('In 9-ball the three-foul rule counts, in nine-ball alone.', 'nine'), 0); assert.equal(at('In 8-ball you may pick.', 'eight'), 0);
  assert.equal(at('In 9-ball you may pick.', 'eight'), 1); assert.equal(at('They have three fouls.', 'nine'), 1);
});

test('chat: Claude is given every fact it may use, with its value, and what is not on', () => {
  const text = knownText(known([{ key: 'what-if-1', launch: null, result: { ask: { ball: 6, pocket: null, kind: null, spin: null, power: null }, on: false, why: 'no-way' } }]));
  for (const f of factsOf(known()).values()) assert.doesNotMatch(f.means + (f.plan ?? []).filter(x => typeof x === 'string').join(''), /\d/, 'what the page says of a figure holds no digit');
  for (const [name, f] of factsOf(known())) if ('rate' in f.value) assert.ok(text.includes(`{${name}} = ${Math.round(100*f.value.rate.hits/f.value.rate.of)}%`), name);
  const verdicts = (/** @type {'worse' | 'close'} */ verdict, /** @type {'wins' | 'make' | 'close'} */ because) => knownText(known([{ key: 'what-if-1', launch: 2, result: { ask: { ball: 6, pocket: null, kind: null, spin: null, power: null }, on: true, plan: plan('next-shots', 6), verdict, because, batches: {} } }]));
  assert.match(verdicts('worse', 'wins'), /Verdict: worse than the recommended play, clearly/); assert.match(verdicts('close', 'close'), /Verdict: too close to the recommended/);
  assert.match(text, /hook: NOT ON, because the best try hides/); assert.match(text, /what-if-1 .*\n {2}NOT ON, because no stroke was found/); assert.doesNotMatch(text, /NaN|undefined|null%/);
});

/** A chat whose Claude says these replies in turn. @param {string[]} replies @param {{ simulate?: (w: WhatIfAsk) => Promise<string | null> }} [how] */
function talking(replies, how = {}) {
  /** @type {Turn[][]} */ const asked = [];
  /** @type {WhatIfAsk[]} */ const ran = [];
  /** @type {Tried[]} */ const tried = [];
  const base = known(), chat = createPlayChat({ known: () => ({ ...base, tried }), ask: async turns => { asked.push(turns); const s = replies.shift(); assert.ok(s != null, 'asked more often than expected'); return s; },
    simulate: how.simulate ?? (async w => { ran.push(w); const key = `what-if-${tried.length + 1}`; tried.push({ key, launch: 2, result: { ask: w, on: true, plan: plan('next-shots', w.ball), verdict: 'worse', because: 'make', batches: {} } }); return key; }) });
  return { chat, asked, ran, last: () => chat.model().entries.at(-1) };
}
const say = (/** @type {string} */ s) => JSON.stringify({ say: s });

test('chat: a made-up number is sent back once, and the corrected answer is shown with the figures it used', async () => {
  const t = talking([say('You make it 70% of the time.'), say('You make it {next-shots.kept} of the time.')]);
  assert.equal(await t.chat.say('Why this one?'), true);
  const e = t.last(); assert.ok(e?.from === 'claude'); assert.deepEqual(e.figures, [{ plan: ['next shots'], means: 'you make this shot', value: { rate: r('kept', 62) } }]);
  assert.match(t.asked[1].at(-1)?.content ?? '', /"70%" is a number in the words/);
});

test('chat (control): a reply that keeps its made-up number is never shown', async () => {
  const t = talking([say('You make it 70% of the time.'), say('You make it seventy percent of the time.')]);
  await t.chat.say('Why this one?'); assert.deepEqual(t.last(), { from: 'failed', why: 'words', tried: [] });
  assert.ok(!JSON.stringify(t.chat.model()).match(/70|seventy/));
});

test('chat: a play that was not simulated is simulated first, even when Claude answers without asking for it', async () => {
  const want = { ball: 6, pocket: null, kind: null, spin: null, power: null }, t = talking([say('The {ball-6} is worse.'), JSON.stringify({ try: [{ ...want, kind: 'bank', spin: 9 }] }), say('It is worse: it goes in {what-if-1.kept} of the time.')]);
  await t.chat.say('What if I play the 6 first?');
  assert.match(t.asked[1].at(-1)?.content ?? '', /has not been simulated/); assert.deepEqual(t.ran, [want], 'what is not a choice is dropped');
  assert.match(t.asked[2][0].content, /\{what-if-1\.kept\} = 62%/); const e = t.last(); assert.ok(e?.from === 'claude'); assert.deepEqual(e.tried, ['what-if-1']); assert.deepEqual(e.figures[0].plan, ['what-if on the ', { ball: 6 }]);
});

test('chat: what a question puts forward and nothing simulated covers', () => {
  const k = known(), says = (/** @type {string} */ q, now = k) => unplayed(q, now).join('; ');
  for (const q of ['What if I play the 6 first?', 'What happens if I play the 6?', 'Why not the 6?', 'Is the 6 better?', 'Would it be better to pot the 6?', 'what if I play the six first?', '6 instead?', 'Tell me about the #6']) assert.equal(says(q), 'the 6 as the next shot', q);
  assert.equal(says('Should I shoot the 6-ball or 8 ball instead?'), 'the 6 as the next shot; the 8 as the next shot');
  assert.equal(says('Can I hit it harder?'), 'the shot hit harder'); assert.equal(says('What if I use left english?'), 'the shot with left spin'); assert.equal(says('What if I draw it?'), '', 'a caution covers draw');
  assert.equal(says('Could I cut the 2 into the top-left corner?'), 'a shot at the top left pocket');
  for (const q of ['What if I play the 2 first?', 'Why is it 6 times worse?', 'What if I miss 6 shots?', 'What could go wrong?', 'What if I play safe?', 'Is that right?', 'Why not the bottom left?', 'Can I follow up?']) assert.equal(says(q), '', q);
  assert.equal(says('What if I play safe off the 6?'), 'the 6 as the next shot; a safety off the 6'); assert.equal(says('What if I play safe off the 2?'), '');
  // a ball that comes later in a plan may be spoken of, but not put forward
  const p = k.comparison.strategies[3]; assert.ok(p.on); p.plan.line = [{ seat: 0, stroke: { ...p.plan.stroke, ball: 6 }, from: [0, 0], to: null }];
  assert.equal(says('Where do I end up for the 6?'), ''); assert.equal(says('What if I go for the 6?'), 'the 6 as the next shot');
});

test('chat (control): a ball or play left out of the simulation is not argued: the reply is refused', async () => {
  const six = JSON.stringify({ try: [{ ball: 6 }] }), t = talking([six, say('Neither the {ball-6} nor the {ball-8} is good.'), say('The {ball-8} is worse.')]);
  await t.chat.say('What if I play the 6 or the 8?'); assert.deepEqual(t.last(), { from: 'failed', why: 'words', tried: ['what-if-1'] }); assert.match(t.asked[2].at(-1)?.content ?? '', /the 8 as the next shot has not been simulated/);
  const u = talking([say('The {ball-6} is in the way.'), say('Leave the {ball-6}.')]); await u.chat.say('Why this one?'); assert.equal(u.last()?.from, 'failed', 'a ball no simulated play touches');
  const v = talking([say('Fine.'), six, say('Worse: {what-if-1.kept} of the time.'), JSON.stringify({ try: [{ ball: 8 }] }), say('Both are worse.')]); await v.chat.say('What if I play the 6 or the 8?'); assert.equal(v.last()?.from, 'claude'); assert.deepEqual(v.ran.map(w => w.ball), [6, 8]);
});

test('chat: the talk goes along without the repairs, a stopped answer is dropped, and a new table clears it', async () => {
  const t = talking([say('Take 5.'), say('Fine.'), say('Again fine.')]);
  await t.chat.say('One?'); await t.chat.say('Two?');
  assert.deepEqual(t.asked[2].slice(1).map(x => x.content), ['One?', say('Fine.'), 'Two?']);
  /** @type {(s: string) => void} */ let answer = () => {};
  const still = known(), slow = createPlayChat({ known: () => still, ask: () => new Promise(ok => { answer = ok; }), simulate: async () => null });
  const going = slow.say('Why?'); assert.equal(slow.model().phase, 'thinking'); assert.equal(await slow.say('And?'), false, 'one at a time');
  slow.stop(); answer(say('Late.')); assert.equal(await going, false); assert.deepEqual(slow.model().entries.map(e => e.from), ['you', 'failed']); assert.equal(slow.model().phase, 'idle');
  let at = known(); const moved = createPlayChat({ known: () => at, ask: async () => say('Fine.'), simulate: async () => null });
  await moved.say('Why?'); at = { ...at }; assert.equal(moved.model().entries.length, 2, 'the same comparison');
  at = known(); assert.deepEqual(moved.model(), { entries: [], phase: 'idle' });
});

test('chat: failures say why, and a page that cannot ask Claude has no chat', async () => {
  const still = known(), no = createPlayChat({ known: () => still, ask: async () => { throw Object.assign(new Error('x'), { code: 'rate_limited' }); }, simulate: async () => null });
  await no.say('Why?'); assert.deepEqual(no.model().entries.at(-1), { from: 'failed', why: 'rate_limited', tried: [] });
  assert.equal(readReply('no json'), null); assert.equal(readReply('{"try": [{"ball": 0}]}'), null); assert.deepEqual(readReply('Sure: {"say": "Hi"}'), { say: 'Hi' });
  assert.equal(await claudeTalk(undefined), null); assert.equal(await claudeTalk({ use: async () => null }), null);
});
