// Match specimens use the same seed in both frames. For rare rulings, feed a prepared
// shot record to the game's reducer. It owns the wording, decisions, scores and penalties.
import { newGame, resolve, shotRecord, GAMES, lowest, footSpot } from '../src/rules/index.js';
import { seeded } from '../src/rng.js';
import { shotControls } from './play-states.js';

function rack(c, game, options = {}) {
  const { params, table, pockets } = c.model();
  const { state, balls } = newGame(game, { params, rng: seeded(9) }, table, options);
  return { match: state, balls, pockets, cloth: params.cloth, potted: [] };
}

function pot(s, seat, ids, pocket = 1) {
  for (const id of ids) {
    Object.assign(s.balls.find(b => b.id === id), { on: false, pocket });
    s.potted.push({ id, seat });
  }
}

// A prepared mid-rack position with room around each ball.
function openTable(c, game = 'nine', options) {
  const s = rack(c, game, options);
  Object.assign(s.match, { brk: false, clean: false, inHand: 'none', msg: '' });
  const { L, W } = c.model().params;
  for (const b of s.balls) if (b.id) {
    b.x = L * (.14 + ((b.id * 7) % 16) / 21);
    b.y = W * (.12 + ((b.id * 5) % 11) / 13);
  }
  return s;
}

function rule(c, s, record) {
  const { match, balls } = s;
  const base = shotRecord([], match, { ball: null, pocket: null, push: false,
    lowestBefore: lowest(balls), legalBefore: GAMES[match.game].legalFirst(match, balls) });
  const shot = { ...base, first: 1, railAfter: true, ...record };
  for (const p of shot.pots) pot(s, match.turn, [p.id], p.pocket);
  for (const id of shot.jumped) balls.find(b => b.id === id).on = false;
  const after = resolve(match, balls, shot, { params: c.model().params, rng: seeded(9) });
  c.restore({ ...s, match: after.state, balls: after.balls });
}

async function showScore({ phone, click, wait }) {
  if (!phone) return;
  const game = await wait('.game[data-bleed]');
  if (game.dataset.controls !== 'shown') click('#ctrlbtn');
}

function score(id, label, note, prepare, target = '#scoreline') {
  return { group: 'Score', id, label, note, target, async run(ctx) {
    await prepare(ctx.p.controller, ctx);
    await showScore(ctx);
  } };
}

function referee(id, label, note, game, record, breaking = false) {
  return { group: 'Referee', id, label, note: 'Prepared ruling. ' + note, target: '#status',
    run(ctx) {
      const c = ctx.p.controller;
      rule(c, breaking ? rack(c, game) : openTable(c, game), record);
      if (record.scratch) shotControls(ctx);   // Place cue ball comes with them
    } };
}

function choice(id, label, note, prepare, target = '#choicecard') {
  return { group: 'Choices', id, label, note, target, run: ctx => prepare(ctx.p.controller, ctx) };
}

function result(id, label, note, prepare, target = '#endcard') {
  return { group: 'Results', id, label, note, target, run: ctx => prepare(ctx.p.controller, ctx) };
}

function groups(c, full) {
  const s = openTable(c, 'eight');
  s.match.players[0].group = 'solids';
  s.match.players[1].group = 'stripes';
  pot(s, 0, full ? [1, 2, 3, 4, 5, 6, 7] : [7, 4]);
  pot(s, 1, full ? [15, 14, 13, 12, 11, 10, 9] : [9]);
  c.restore(s);
}

function push(c) {
  const s = openTable(c);
  s.match.brk = true;
  rule(c, s, { pots: [{ id: 5, pocket: 1 }] });
}

function drill(c, key, ctx) {
  const s = rack(c, 'drill', { drill: key });
  const d = s.match.drill;
  if (!ctx) return rule(c, s, { first: null, railAfter: false });
  Object.assign(d, { tries: d.of - 1, score: 6, best: 4 });
  s.match.players[0].score = 6;
  return lastShot(c, ctx, s, .04);
}

// The last ball of the day by a corner, three visits in.
function daily(c, ctx) {
  const s = rack(c, 'drill', { drill: 'daily', day: c.model().daily.today }), { L, W } = c.model().params;
  Object.assign(s.match.drill, { tries: 3, score: 8, best: 4 });
  s.match.players[0].stats.shots = 11;
  pot(s, 0, [1, 2, 3, 4, 5, 6, 7, 8]);
  for (const b of s.balls) if (b.id === 0 || b.id === 9) {
    const inset = b.id ? .22 : .50;
    b.x = L - inset;
    b.y = W - inset;
  }
  return lastShot(c, ctx, s, .3);
}

/** Refuse both ways to hand a text over, in this frame only. */
export function refuseShare({ doc }) {
  const refuse = async () => { throw new Error('Sharing unavailable in this example'); };
  const nav = doc.defaultView.navigator;
  Object.defineProperty(nav, 'share', { configurable: true, value: refuse });
  Object.defineProperty(nav, 'clipboard', { configurable: true, value: { writeText: refuse } });
}

// Play the last shot for real so Undo shot, XP, the log and replay all work.
async function lastShot(c, { wait }, s, power) {
  c.restore(s);
  c.setAim(Math.PI / 4);
  c.setPower(power);
  c.setTimeScale(12);
  try { c.fire(); await wait('#endcard'); }
  finally { c.setTimeScale(1); }
}

function finish(c, ctx, race = 5, game = 'nine') {
  const s = openTable(c, game, { race });
  const { L, W } = c.model().params;
  if (game === 'nine') {
    pot(s, 0, [1, 2, 3, 4]);
    pot(s, 1, [5, 6, 7, 8]);
    for (const player of s.match.players) {
      player.racks = 2;
      Object.assign(player.stats, { shots: 30, pots: 22, made: 20, bestRun: 5 });
    }
  } else {
    s.match.players.forEach((player, i) => {
      player.score = i ? 32 : 49;
      Object.assign(player.stats, { shots: player.score + 8, pots: player.score, made: player.score, bestRun: 12 });
    });
  }
  for (const b of s.balls) if (b.id === 0 || b.id === (game === 'nine' ? 9 : 1)) {
    const inset = b.id ? .22 : .50;
    b.x = L - inset;
    b.y = W - inset;
  }
  return lastShot(c, ctx, s, .3);
}

export const matchStates = [
  score('score-nine', '9-ball · race', 'The yellow dot marks the shooter. Read the race target between the scores, even on the phone.', c => c.restore(rack(c, 'nine'))),
  score('score-ten', '10-ball · open play', 'Open play between the scores means the match has no final rack.', c => c.restore(rack(c, 'ten', { race: 0 }))),
  score('score-eight', '8-ball · open table', 'Each player starts without a group. A called pot after the break assigns solids and stripes.', c => c.restore(rack(c, 'eight'))),
  score('score-groups', 'Solids and stripes', 'Prepared table. The desktop trays show balls in drop order. On a phone the stripe cuts across the middle of the dot.', c => groups(c, false), phone => phone ? '#p1 .dot.stripe' : '#trays .gully'),
  score('score-trays', 'Both players on the 8', 'Prepared table. Seven balls sit under each name and only the 8 remains to be called.', c => groups(c, true), phone => phone ? '#p0 .pot' : '#trays .gully'),
  score('score-straight', '14.1 · points and games', 'Prepared match. Points sit between the names. Each side tracks progress to 50 and games won.', c => {
    const s = openTable(c, 'straight', { race: 3 });
    Object.assign(s.match.players[0], { score: 42, racks: 1 });
    Object.assign(s.match.players[1], { score: 28, racks: 2 });
    c.restore(s);
  }),
  score('score-bank', 'Bank pool · ball owed', 'Prepared foul. A player with no balls to return owes one. The label explains the debt alongside the foul count.', c => rule(c, openTable(c, 'bank'), { first: null, railAfter: false })),
  score('score-pocket', 'One-pocket · corners', 'Each player’s score includes the assigned foot corner. Play to eight in your pocket.', c => {
    c.restore(rack(c, 'onepocket'));
    c.choose('pocket:1');
  }),
  score('score-winner', 'Winner highlighted', 'Prepared final shot. The turn dot clears and the winner’s name turns yellow.', finish, '#p0.won'),
  ...['stop', 'cut', 'lineup'].map(key => score('score-' + key, key === 'lineup' ? 'Line-up · runs' : key === 'cut' ? 'Cut shots · angle' : 'Stop shot · streak',
    'Practice hides the second player. The score tracks one set and the referee gives the next target.', c => c.restore(rack(c, 'drill', { drill: key })))),

  score('score-daily', 'Table of the day · visits', 'The visit and the balls left stand by the name. The day replaces the race, and there is no points number.', c => c.restore(rack(c, 'drill', { drill: 'daily', day: c.model().daily.today }))),

  referee('ref-keep', 'Keep shooting', 'The lowest ball went in. On a phone a new decision stays visible even with the controls hidden.', 'nine', { pots: [{ id: 1, pocket: 2 }] }),
  referee('ref-pass', 'Miss · change turns', 'Legal contact and a rail avoid a foul. Player 2 plays from here.', 'nine', {}),
  referee('ref-scratch', 'Scratch · ball in hand', 'Player 2 can place the cue ball on any free spot. Choose Place cue ball and tap the cloth or drag the cue ball.', 'nine', { scratch: true }),
  referee('ref-kitchen', 'Scratch on the break', 'In 14.1 the breaker loses a point. Choose Place cue ball and compare both sides of the head string.', 'straight', { scratch: true }, true),
  referee('ref-wrong', 'Wrong ball first', 'The decision names the lowest ball and explains where the next player may place the cue ball.', 'nine', { first: 2 }),
  referee('ref-no-hit', 'No ball hit', 'A shot that misses every object ball gives up the table.', 'nine', { first: null, railAfter: false }),
  referee('ref-no-rail', 'No rail after contact', 'Contact alone is insufficient when nothing drops.', 'nine', { railAfter: false }),
  referee('ref-jumped', 'Ball off the table', 'The referee names the returned 2 and awards ball in hand. The outline clears with the next press.', 'nine', { jumped: [2] }),
  referee('ref-illegal', 'Illegal break', 'Fewer than four balls reached a rail and nothing went down.', 'nine', { railBalls: [1, 2] }, true),
  { group: 'Referee', id: 'ref-rerack', label: '14.1 · cue in the rack', target: '#status',
    note: 'Prepared rerack. The cue ball finished inside the rack outline. Move it behind the head string to continue.',
    run({ p: { controller: c } }) {
      const s = openTable(c, 'straight');
      pot(s, 0, Array.from({ length: 13 }, (_, i) => i + 1));
      s.match.players[0].score = 13;
      Object.assign(s.balls.find(b => b.id === 0), footSpot(c.model().params));
      rule(c, s, { first: 14, calledBall: 14, calledPocket: 1, pots: [{ id: 14, pocket: 1 }] });
    } },
  { group: 'Referee', id: 'ref-dismissed', label: 'Decision dismissed', target: phone => phone ? '#table' : '#status',
    note: 'Prepared miss. Showing and hiding the phone controls dismisses the pill. Desktop keeps the message under the table.',
    async run(ctx) {
      const c = ctx.p.controller;
      rule(c, openTable(c), {});
      if (ctx.phone) {
        await new Promise(resolve => ctx.doc.defaultView.requestAnimationFrame(resolve));
        await showScore(ctx);
        ctx.click('#ctrlbtn');
      }
    } },
  { group: 'Referee', id: 'ref-thinking', label: 'Computer thinking', target: '#thinking',
    note: 'Live computer turn after a prepared miss. Watch the thinking indicator clear as the computer shoots, even with the toolbar hidden.',
    async run(ctx) {
      const c = ctx.p.controller;
      rule(c, openTable(c), {});
      ctx.change('#p2', 'club');
      await ctx.wait('#thinking');
    } },

  choice('choice', 'Choose a pocket', 'Player 1 chooses a scoring pocket. Player 2 gets the other corner. Hide the choices to inspect the table.', c => c.restore(rack(c, 'onepocket'))),
  choice('choice-hidden', 'Choice hidden', 'Hiding the choices leaves the decision open. Tap a marked pocket or select Show choices to answer.', async (c, ctx) => {
    c.restore(rack(c, 'onepocket'));
    await ctx.wait('#choicehide');
    ctx.click('#choicehide');
  }, '#choiceshow'),
  choice('choice-restored', 'Choice reopened', 'Restoring the card puts focus on the first option.', async (c, ctx) => {
    c.restore(rack(c, 'onepocket'));
    await ctx.wait('#choicehide');
    ctx.click('#choicehide');
    ctx.click('#choiceshow');
  }, '#choice button'),
  choice('choice-rerack', 'Shoot or rerack', 'Prepared 8-ball breaking violation. Player 2 can shoot from here or rerack for Player 1 to break.', c => rule(c, rack(c, 'eight'), { railBalls: [1, 2] })),
  choice('choice-straight', '14.1 · breaking violation', 'Prepared violation. Player 1 loses two points. Player 2 can shoot from here or rerack for Player 1 to break.', c => rule(c, rack(c, 'straight'), { railBalls: [1] })),
  choice('push-available', 'Push out available', 'Prepared legal 9-ball break. The player has one shot to declare a push out. On the phone the button comes with the controls.', async (c, ctx) => {
    push(c);
    await showScore(ctx);
  }, '#push'),
  choice('push-armed', 'Push out armed', 'Prepared break. Push out is on for this shot. Press again to cancel. After a legal push out the opponent decides who shoots.', async (c, ctx) => {
    push(c);
    await showScore(ctx);
    await ctx.wait('#push');
    ctx.click('#push');
  }, '#push[aria-pressed=true]'),
  choice('choice-push', 'After a push out', 'Prepared push out. Player 2 can shoot from here or let Player 1 shoot.', c => {
    push(c);
    rule(c, c.snapshot(), { push: true, first: null, railAfter: false });
  }),
  choice('choice-call', '10-ball · missed call', 'Prepared call. The 1 went down in a different pocket. Player 2 can shoot from here or let Player 1 shoot.', c => rule(c, openTable(c, 'ten'), {
    pots: [{ id: 1, pocket: 1 }], calledBall: 1, calledPocket: 2
  })),
  choice('choice-drill', 'New layout or repeat', 'Prepared miss. New layout and Repeat layout both use shot 2 of 10.', c => drill(c, 'stop')),
  choice('choice-run', 'Next run', 'Prepared line-up miss. The end of a run offers just one action.', c => drill(c, 'lineup')),

  result('result', 'Rack won', 'The game plays the last shot from a prepared position. Next rack carries the score forward. Undo shot restores the 9.', finish),
  result('result-details', 'Match details', 'Prepared final shot. The stats, the points earned and the next break unfold under the score.', async (c, ctx) => {
    await finish(c, ctx);
    ctx.click('#statfold');
  }, '#statvalues'),
  result('result-hidden', 'Result hidden', 'Prepared final shot. Hide the result to see the table. Select Show result to reopen the card.', async (c, ctx) => {
    await finish(c, ctx);
    ctx.click('#endhide');
  }, '#endshow'),
  result('result-restored', 'Result reopened', 'Prepared final shot. Reopening the card returns focus to Next rack.', async (c, ctx) => {
    await finish(c, ctx);
    ctx.click('#endhide');
    ctx.click('#endshow');
  }, '#endnext'),
  result('result-match', 'Match won', 'A prepared decider ends a race to three. Rematch and New match reset the score and match stats. Player 2 breaks in a rematch. Player 1 breaks in a new match.', (c, ctx) => finish(c, ctx, 3)),
  result('result-open', 'Open play', 'Prepared final shot. With no race the card counts racks won and offers another rack.', (c, ctx) => finish(c, ctx, 0)),
  result('result-fouls', 'Three consecutive fouls', 'Prepared position. A third foul awards the rack to the other player.', (c, ctx) => {
    const s = openTable(c);
    s.match.players[0].fouls = 2;
    s.match.players[0].stats.fouls = 2;
    s.match.players[0].stats.shots = 2;
    return lastShot(c, ctx, s, .04);
  }),
  ...[1, 3].map(race => result('result-points-' + race, race === 1 ? 'Points · single game' : 'Points · next game',
    race === 1 ? 'Prepared 14.1 finish. The two large figures compare points.' : 'Prepared 14.1 finish. In a race, the card counts games won. Next game preserves the match.',
    (c, ctx) => finish(c, ctx, race, 'straight'))),
  result('result-drill', 'Drill complete', 'Prepared set. The score counts successful shots. Check the best streak, then select Repeat drill or Play 9-ball.', (c, ctx) => drill(c, 'stop', ctx)),
  result('result-daily', 'Table of the day cleared', 'Prepared last ball. The visits are the score. Share result is the main action, because only the first clear counts.', daily),
  result('result-daily-copy', 'Table of the day · copy by hand', 'Prepared last ball. The browser refuses the copy, so the result waits in a selected field.', async (c, ctx) => {
    await daily(c, ctx);
    refuseShare(ctx);
    ctx.click('#endshare');
    await ctx.wait('#endsharetext');
  }),
  result('result-lineup', 'Line-up complete', 'Prepared set. The card totals the balls across three runs and calls out the best run.', (c, ctx) => drill(c, 'lineup', ctx)),
  ...[
    ['undo', 'Undo shot', 'The 9 returns to the table, the score rolls back to 2–2 and Redo becomes available.', 5, '#endundo'],
    ['next', 'Next rack', 'Player 2 breaks with the race still at 3–2.', 5, '#endnext'],
    ['new', 'New match', 'The same race starts over at 0–0. Player 1 breaks.', 5, '#endnew'],
    ['rematch', 'Rematch', 'The race resets to 0–0 and the break alternates to Player 2.', 3, '#endnext'],
    ['again', 'Repeat drill', 'The stop shot set starts again with a fresh layout and no score.', 0, '#endnext'],
    ['match', 'Play 9-ball', 'The practice set gives way to a two-player 9-ball race.', 0, '#endnew']
  ].map(([id, label, note, race, button]) => result('after-' + id, label, 'After a prepared finish. ' + note, async (c, ctx) => {
    if (race) await finish(c, ctx, race);
    else await drill(c, 'stop', ctx);
    ctx.click(button);
    await showScore(ctx);
  }, '#scoreline'))
];
