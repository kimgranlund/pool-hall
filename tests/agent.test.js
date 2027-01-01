// The agent chat (src/app/agent.js): the answer comes in as it is written, odds the game has not worked out never reach
// the page, tools show cards and carry nothing out, and pictures go along with the questions after them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ACTIONS, MODEL, agentLine, createAgentChat, oddsIn, soundWords, tableWords } from '../src/app/agent.js';
import { createController } from '../src/app/controller.js';
import { GAMES } from '../src/rules/index.js';

/** @import { ChatPicture, SampleChat, Tool } from '../src/app/agent.js' */
/** @typedef {Parameters<SampleChat>[1]} Opts */

const WORDS = 'Best play: pot the 3 in the top left pocket. It works about 7 times in 10.';
/** A chat over a stand-in for Claude, which answers with `reply`. @param {(o: Opts, n: number) => Promise<string>} reply @param {Partial<Parameters<typeof createAgentChat>[0]>} [ports] */
function chatWith(reply, ports = {}) {
  /** @type {{ turns: Parameters<SampleChat>[0], opts: Opts }[]} */ const asked = [];
  const sample = /** @type {SampleChat} */ (Object.assign(async (/** @type {any} */ turns, /** @type {Opts} */ opts) => { asked.push({ turns, opts }); return { text: await reply(opts, asked.length), truncated: false, modelApplied: opts.model }; }, { limits: async () => null }));
  /** @type {(() => void)[]} */ let waits = [];
  const chat = createAgentChat({ line: Promise.resolve({ sample, pictures: 4, tools: true }), table: () => 'Game: 9-ball.', pro: async () => [{ role: 'best', words: WORDS }], can: () => true, changed: () => { if (chat?.model().phase === 'idle') { for (const w of waits) w(); waits = []; } }, ...ports });
  return { chat, asked, done: () => new Promise(ok => { waits.push(() => ok(undefined)); }) };
}
const tool = (/** @type {Opts} */ o, /** @type {string} */ name, /** @type {unknown} */ input = {}) => /** @type {Tool} */ (o.tools?.find(t => t.name === name)).execute(input, { signal: new AbortController().signal });
const pic = (/** @type {string} */ url) => /** @type {ChatPicture} */ ({ blob: new Blob([url]), file: new Blob([url]), url });

test('agent words: odds nobody worked out are left out, and what is said beside them stays', () => {
  for (const lie of ['You make it 70% of the time.', 'It goes in 7 times in 10.', 'It works seven out of ten.', 'That is a one in three shot.', 'It is fifty-fifty.', 'About 62 percent go in.', 'It is a 50/50 shot.'])
    assert.deepEqual(soundWords(`Play the 3. ${lie} Hit it softly.`, new Set()), { text: 'Play the 3. Hit it softly.', left: true }, lie);
  for (const fine of ['Use 40% power.', 'A half-ball hit is 50% of the ball.', 'Play the 3 in the corner.', 'In 9-ball, three fouls in a row lose the rack.', 'Race to 5. You lead 3 to 2.', 'A 9 ft table has 4.5 by 9 feet.'])
    assert.deepEqual(soundWords(fine, new Set()), { text: fine, left: false }, fine);
  assert.deepEqual(oddsIn(WORDS), ['7/10']);
  assert.equal(soundWords('It works seven times in ten.', new Set(['7/10'])).left, false); assert.equal(soundWords('It works 8 times in 10.', new Set(['7/10'])).left, true);
});

test('agent chat: whole sentences appear as they are written, never half a figure', async () => {
  /** @type {(string | undefined)[]} */ const seen = [];
  const { chat, done } = chatWith(async o => { for (const text of ['Play sa', 'Play safe. It works 9', 'Play safe. It works 9 times in 10. Good']) { o.onText({ text }); seen.push(chat.model().live?.text); } return 'Play safe. It works 9 times in 10. Good luck.'; });
  const end = done(); assert.ok(chat.say('What now?')); assert.equal(chat.model().phase, 'thinking'); assert.equal(chat.say('And?'), false, 'one question at a time'); await end;
  assert.deepEqual(seen, ['', 'Play safe.', 'Play safe.']);
  assert.deepEqual(chat.model().entries.at(-1), { from: 'claude', text: 'Play safe. Good luck.', left: true, cut: false, cards: [] });
});

test('agent chat: the pro is asked through a tool, and its odds may then be repeated', async () => {
  const { chat, asked, done } = chatWith(async o => { assert.deepEqual(await tool(o, 'ask_pro'), [WORDS]); return 'Pot the 3. It works about 7 times in 10.'; });
  const end = done(); chat.say('What should I play?'); await end;
  const e = chat.model().entries.at(-1); assert.ok(e?.from === 'claude' && !e.left && e.text.endsWith('in 10.')); assert.deepEqual(e.cards, [{ kind: 'plays', plays: [{ role: 'best', words: WORDS }] }]);
  assert.match(asked[0].turns.at(-1)?.content ?? '', /The match on the screen now:\nGame: 9-ball\.[^]*What should I play\?/); assert.equal(asked[0].opts.cache, false);
});

test('agent chat: buttons come from the list, only those possible now, and none is pressed for the player', async () => {
  /** @type {unknown} */ let told;
  const { chat, done } = chatWith(async o => { told = await tool(o, 'show_buttons', { actions: ['new:nine', 'replay', 'delete', 'toString', 7], replies: ['Why?', '', 'x'.repeat(80)] }); await tool(o, 'show_buttons', 'junk'); await tool(o, 'show_buttons', { actions: ['new:nine'], replies: ['Why?'] }); return 'Ready when you are.'; }, { can: a => a !== 'replay' });
  const end = done(); chat.say('New game?'); await end;
  assert.deepEqual(told, { shown: [ACTIONS['new:nine'], 'Why?'], notPossibleNow: ['replay'] });
  const e = chat.model().entries.at(-1); assert.deepEqual(e?.from === 'claude' && e.cards, [{ kind: 'buttons', buttons: [{ do: 'new:nine', label: ACTIONS['new:nine'] }, { do: 'say:Why?', label: 'Why?' }] }]);
});

test('agent chat: pictures go along until others are sent, and are let go with the talk', async () => {
  /** @type {string[]} */ const freed = [];
  const { chat, asked, done } = chatWith(async () => 'A pool table.', { free: p => { freed.push(p.url); } });
  for (const [text, pics] of /** @type {[string, ChatPicture[]][]} */ ([['', [pic('a')]], ['And the 8?', []], ['This one?', [pic('b'), pic('c')]]])) { const end = done(); assert.ok(chat.say(text, pics)); await end; }
  assert.deepEqual(await Promise.all(asked.map(async a => (await Promise.all(a.opts.images?.map(b => b.text()) ?? [])).join())), ['a', 'a', 'b,c']);
  assert.equal(chat.picture()?.url, 'c'); assert.equal(asked[2].turns.filter(t => t.role === 'assistant').length, 2, 'the talk so far goes along');
  chat.clear(); assert.deepEqual(freed, ['a', 'b', 'c']); assert.deepEqual(chat.model().entries, []); assert.equal(chat.picture(), null); assert.equal(chat.say('  '), false);
});

/** A table run that plans at once, or says why not. @param {string} [why] */
function tableStandIn(why = '') {
  /** @type {unknown[]} */ const did = [];
  let n = 0;
  const real = /** @type {NonNullable<Parameters<typeof createAgentChat>[0]['real']>} */ (/** @type {unknown} */ ({
    model: () => ({ state: why || !n ? 'none' : 'done', text: why, asks: [{ do: 'size:8ft', label: '8 ft' }], run: null }), read: async () => { did.push('read'); n++; return !why; }, answer: (/** @type {string} */ a) => { did.push(a); n++; return Promise.resolve(true); },
    again: async (/** @type {unknown} */ c) => { did.push(c); n++; return true; }, facts: () => n && !why ? `Run ${n}.` : null, pockets: () => ['near left corner', 'far side'], stop: () => { did.push('stop'); }, clear: () => { n = 0; }, photo: () => null }));
  return { real, did };
}

test('agent chat: a picture is read and planned before Claude is asked, and the plan changes only through its tool or an answer', async () => {
  const { real, did } = tableStandIn(), { chat, asked, done } = chatWith(async (o, n) => {
    if (n === 2) assert.equal(await tool(o, 'plan_run', { pockets: [{ ball: 3, pocket: 'far side' }, { ball: 4, pocket: 'nowhere' }, 'x'], first: 99, in_hand: true, game: 'snooker', misread: [{ read: 2, is: 4 }], not_there: [7, 'x'] }), 'Run 2.');
    return 'Play the 1 first.';
  }, { real, level: () => 'beginner' });
  let end = done(); chat.say('', [pic('a')]); assert.equal(chat.model().phase, 'table'); await end;
  assert.deepEqual(chat.model().entries.map(e => e.from), ['you', 'table', 'claude']); const [rules, now] = [asked[0].turns[0].content, asked[0].turns.at(-1)?.content ?? ''];
  assert.match(now, /own table, from their picture:\nRun 1\.[^]*How do I run this out\?$/); assert.match(rules, /new to pool/); assert.match(rules, /plan_run/); assert.deepEqual([asked[0].opts.model, asked[0].opts.modelTier], [MODEL, 'default']);
  end = done(); chat.say('What if I go far side with the 3?'); await end;
  assert.deepEqual(did[1], { wish: { pockets: { 3: 1 } }, inHand: true, rename: [[2, 4]], gone: [7] }, 'only what makes sense gets through');
  assert.deepEqual(chat.model().entries.map(e => e.from), ['you', 'table', 'claude', 'you', 'table', 'claude']);
  end = done(); chat.tell('size:7ft', '7 ft'); chat.tell('size:8ft', '8 ft'); await end; assert.match(asked[2].turns.at(-1)?.content ?? '', /Run 3\.[^]*8 ft\. How do I run this out\?$/); assert.deepEqual(did.slice(2), ['size:8ft']);
});

test('agent chat: a picture with no table in it is still talked about, without a shot; another model than asked for is told', async () => {
  const { chat, asked, done } = chatWith(async () => 'A nice cue.', { real: tableStandIn('There is no pool table to read in this photo.').real }), end = done(); chat.say('Is this any good?', [pic('a')]); await end;
  assert.match(asked[0].turns.at(-1)?.content ?? '', /no table to plan on: There is no pool table/); assert.match(asked[0].turns[0].content, /do not pick a shot/); assert.ok(!asked[0].opts.tools?.some(t => t.name === 'plan_run'));
  const sample = /** @type {SampleChat} */ (Object.assign(async () => ({ text: 'Hi.', truncated: false }), { limits: async () => null })), other = chatWith(async () => '', { line: Promise.resolve({ sample, pictures: 0, tools: false }) }), last = other.done();
  other.chat.say('Hello'); await last; const e = other.chat.model().entries.at(-1); assert.ok(e?.from === 'claude' && e.other);
});

test('agent chat: a stop keeps what has come, a refusal keeps nothing, and a failed question can be asked again', async () => {
  const { chat, asked, done } = chatWith(async (o, n) => {
    if (n === 1) { o.onText({ text: 'First part. Second' }); await new Promise((_, no) => { o.signal.addEventListener('abort', () => no({ code: 'cancelled', text: 'First part. Second' })); chat.stop(); }); }
    if (n === 2) throw { code: 'refused', text: 'Something withdrawn. ' };
    return 'Here you go.';
  });
  let end = done(); chat.say('Go on'); await end; assert.deepEqual(chat.model().entries.at(-1), { from: 'failed', why: 'stopped', text: 'First part.', cards: [] });
  end = done(); chat.again(); await end; assert.deepEqual(chat.model().entries.at(-1), { from: 'failed', why: 'refused', text: '', cards: [] });
  end = done(); chat.again(); await end; assert.equal(chat.model().entries.length, 2); assert.equal(chat.model().entries.at(-1)?.from, 'claude');
  assert.equal(asked[2].turns.length, 2, 'failed answers are not part of the talk'); chat.again(); assert.equal(chat.model().phase, 'idle', 'nothing failed, nothing to ask again');
});

test('agent chat: a talk that is cleared while Claude answers stays empty', async () => {
  /** @type {(s: string) => void} */ let finish = () => {}; const { chat } = chatWith(() => new Promise(ok => { finish = ok; }));
  chat.say('Hello'); await new Promise(ok => setTimeout(ok)); chat.clear(); finish('Late.'); await new Promise(ok => setTimeout(ok)); assert.deepEqual(chat.model(), { entries: [], phase: 'idle', live: null });
});

test('agent line: what the page can send is read from claude.ai, and a page without it has no chat', async () => {
  const host = (/** @type {unknown} */ limits) => ({ use: async () => Object.assign(async () => {}, { limits: async () => limits }) });
  assert.equal(await agentLine(undefined), null); assert.equal(await agentLine({ use: async () => null }), null); assert.equal(await agentLine({ use: async () => { throw new Error('no'); } }), null);
  const full = await agentLine(host({ images: { maxCount: 20 }, tools: { maxCount: 8 } })); assert.deepEqual([full?.pictures, full?.tools], [4, true]);
  const bare = await agentLine(host(null)); assert.deepEqual([bare?.pictures, bare?.tools], [0, false]);
});

test('agent table: the match is told as it stands', () => {
  const c = createController({ game: 'nine' }), say = () => tableWords(c.model(), { game: GAMES[c.model().match.game], opponent: 'club', pocket: i => `p${i}` });
  assert.match(say(), /Table: 9 ft[^]*Game: 9-ball[^]*Player 1 0, the computer \(club\) 0[^]*Player 1 is to shoot, and it is the break[^]*hit first: 1\.[^]*On the table: 1 \(nearest pocket p\d\)/);
  c.newGame('drill', undefined, { drill: 'stop' }); assert.match(say(), /practice drill or lesson \(stop\)/); assert.doesNotMatch(say(), /Racks won/);
});
