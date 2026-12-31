// Each example starts in a fresh table.html. The game owns the copy, bindings and transitions.
import { SHOW_ME_AFTER } from '../src/app/onboarding.js';
import { matchStates, refuseShare } from './match-states.js';
import { LESSON_COPY } from '../src/view/onboarding.js';

function teach({ p }, key) {
  p.onboarding.open(key);
  p.controller.newGame('drill', 0, { drill: key });
  p.onboarding.view.show('lesson');
}

const firstVisit = [
  {
    group: 'Welcome', id: 'welcome', label: 'First visit', target: '#obwelcome',
    note: 'Start lessons opens the first of six lessons. Choose a game skips the lessons.',
    run: ({ p }) => p.onboarding.view.show('welcome')
  },
  {
    group: 'Welcome', id: 'welcome-keys', label: 'Keyboard only', target: '#obwelcome [data-ob=device]',
    note: 'Change hints cycles through mouse, keyboard and touch instructions. The next tap or key press keeps your choice.',
    run({ p }) {
      p.onboarding.view.setDevice('keys');
      p.onboarding.view.show('welcome');
    }
  },
  {
    group: 'Welcome', id: 'welcome-back', label: 'Resume a lesson', target: '#obwelcome [data-ob=begin]',
    note: 'Resume lesson opens Spin, lesson 4 of 6. Choose a game opens game selection.',
    run({ p }) {
      p.onboarding.open('lesson-draw');
      p.onboarding.view.show('resume');
    }
  }
];

const lessons = [
  ...Object.entries(LESSON_COPY).map(([key, { name, line }], i) => ({
    group: 'Lessons', id: i ? key : 'lesson', label: (i + 1) + ' · ' + name, target: '#obcall',
    note: line + ' ' + ({
      'lesson-shoot': 'To cancel, slide back to the starting point before you release.',
      'lesson-power': 'After a miss the marker shows where the cue ball stopped.',
      'lesson-angle': 'Use Raise to 40° or adjust the angle on the dial.',
      'lesson-call': 'Moving the cue ball is optional. Use Next ball and Next pocket to set the call.'
    }[key] ?? 'The spotlight follows the balls. The strip highlights the available inputs.'),
    run: ctx => teach(ctx, key)
  })),
  {
    group: 'Lessons', id: 'lesson-held', label: 'Key held', target: '#obcall kbd.hit',
    note: 'With a keyboard connected, holding the left arrow depresses its cap in both the instruction and the strip. Press and release the key to clear it.',
    run(ctx) {
      teach(ctx, 'lesson-aim');
      ctx.p.onboarding.view.setDevice('keys');
      ctx.p.onboarding.view.key('←', true);
    }
  },
  {
    group: 'Lessons', id: 'lesson-miss', label: 'After missed shots', target: '#obcall .obretry',
    note: 'After three misses, select Show me to watch an example. Try the same shot when the example ends.',
    run(ctx) {
      teach(ctx, 'lesson-shoot');
      for (let i = 0; i < SHOW_ME_AFTER; i++) ctx.p.onboarding.missed('lesson-shoot', 'Missed the pocket.');
    }
  },
  {
    group: 'Lessons', id: 'lesson-running', label: 'Shot in motion', target: '#obstrip',
    note: 'Watch the instruction fade while the balls move. The strip stays visible and the spotlight follows the shot.',
    async run(ctx) {
      teach(ctx, 'lesson-shoot');
      await ctx.wait('#obcall');
      ctx.p.controller.setPower(.5);
      ctx.p.controller.fire();
    }
  },
  {
    group: 'Lessons', id: 'lesson-done', label: 'Done → next lesson', target: '#obcall',
    note: 'At 40° the lesson confirms the jump cue is ready. Call opens next. No shot is needed.',
    async run(ctx) {
      teach(ctx, 'lesson-angle');
      await ctx.wait('#obcall');
      ctx.p.controller.setElevation(40);
      await ctx.wait('#obcall[data-passed]');
    }
  }
];

function shelf(id, label, target, note, game, opponent, steps = 0) {
  return {
    group: 'Game shelf', id, label, target, note,
    async run({ p, click, wait }) {
      p.onboarding.view.show('setup');
      await wait('#obsetup');
      if (game) click('[data-game="' + game + '"]');
      if (opponent) click('[data-opp="' + opponent + '"]');
      for (let i = 0; i < Math.abs(steps); i++) click('[data-len="' + Math.sign(steps) + '"]');
    }
  };
}

const games = [
  shelf('setup', 'Choose a game', '#obsetup', '9-ball, Club and a race to three are selected on entry. Start match stays visible as you scroll. More options opens Settings. Back to table discards the selection.'),
  shelf('setup-eight', '8-ball · person', '[data-opp=human]', 'Pick Person to share the table. Move through the opponents with the arrow keys. Tab leaves the group.', 'eight', 'human'),
  shelf('setup-ten', '10-ball · strong', '[data-opp=strong]', 'The opponent selector keeps the same four segments across match games. Start match begins a 10-ball match against the Strong computer opponent.', 'ten', 'strong'),
  shelf('setup-straight', '14.1 · points', '#oblenv', 'Choose 25, 50, 100 or 150 points. Switching games keeps the points and race targets separate until you leave game selection.', 'straight'),
  shelf('setup-one', 'One-pocket · open play', '[data-len="-1"]', 'At Open play, Shorter is unavailable. Longer returns to a race.', 'onepocket', 'club', -2),
  shelf('setup-bank', 'Bank pool · longest race', '[data-len="1"]', 'The longest race is 11. Longer dims at this limit. Shorter steps back to 9.', 'bank', 'pro', 4),
  shelf('setup-daily', 'Table of the day', '[data-game="drill:daily"]', 'Everyone gets the same nine balls each day. The opponent and match length disappear. Start table lays it out.', 'drill:daily'),
  ...[['stop', 'Stop shot'], ['cut', 'Cut shots'], ['lineup', 'Line-up']].map(([key, name]) =>
    shelf('setup-' + key, name + ' · solo', '[data-game="drill:' + key + '"]',
      'Select a practice tile to see the task. The opponent and match length disappear. Select Start drill to practise.', 'drill:' + key))
];

// Drive native controls. Rows that depend on a game change update on the next render.
function setting(tab, id, label, target, note, apply, prepare) {
  const group = { play: 'Play', gear: 'Equipment', view: 'Aim & view', ctl: 'Controls' }[tab];
  return { group, id, label, target, note, async run(ctx) {
    if (prepare) await prepare(ctx);
    ctx.click('#settingsbtn');
    ctx.click('#tab-' + tab);
    await apply?.(ctx);
  } };
}

/** Clear today's table, as its result example does. */
const clearDay = ctx => matchStates.find(s => s.id === 'result-daily').run(ctx);

async function recordShot({ p, doc }) {
  const c = p.controller;
  c.setPower(.05);
  c.setTimeScale(8);
  try {
    if (!c.fire()) throw new Error('Could not start the game log example.');
    const win = doc.defaultView, start = win.performance.now();
    while (!p.log.shots().length) {
      if (win.performance.now() - start > 5000) throw new Error('The shot did not reach the game log.');
      await new Promise(done => win.requestAnimationFrame(done));
    }
  } finally {
    c.setTimeScale(1);
  }
}

function gameLog(success) {
  return setting('play', success ? 'log-copied' : 'log-manual', success ? 'Log · copied' : 'Log · copy by hand',
    success ? '#lognote' : '#logtext',
    success ? 'The game confirms the shot count. This example simulates a successful copy and leaves your clipboard untouched.' :
      'The first copy fails. Copy the selected log yourself or use Retry. The example saves the original text in memory.',
    async ({ doc, click, wait }) => {
      // Limit the browser capability fixture to this frame. The click runs the production handler.
      let refused = false;
      Object.defineProperty(doc.defaultView.navigator, 'clipboard', { configurable: true, value: {
        async writeText(text) {
          if (!success && !refused) {
            refused = true;
            throw new Error('Copy unavailable in this example');
          }
          this.text = text;
        }
      } });
      click('#logbtn');
      await wait(success ? '#lognote' : '#logtext');
    }, recordShot);
}

const play = [
  setting('play', 'settings-play', 'Play tab', '#game', 'Changing the game or target resets the score immediately. Close Settings and select Undo to reverse the last restart. Open Lessons to check progress. Back returns to Play.'),
  setting('play', 'play-race', 'Race · open play', '#race', 'Open play removes the race limit. Pick a number to bring it back.', ({ change }) => change('#race', '0')),
  setting('play', 'play-goal', 'Games and points', '#goal', '14.1 has two targets, the number of games to win and the points in each game.', ({ change }) => {
    change('#game', 'straight');
    change('#goal', '100');
  }),
  setting('play', 'play-drill', 'Drill selected', '#game', 'A solo drill hides the race, points and Player 2 settings.', ({ change }) => change('#game', 'drill:lineup')),
  setting('play', 'play-daily', 'Table of the day cleared', '#dailyrow', 'Once today’s table is cleared, the row gives the result and offers to share it. Playing again is practice.', null, clearDay),
  setting('play', 'play-daily-copy', 'Table of the day · copy by hand', '#dailytext', 'The browser refuses the copy, so the result waits in a selected field.', async ctx => {
    refuseShare(ctx);
    ctx.click('#dailyshare');
    await ctx.wait('#dailytext');
  }, clearDay),
  setting('play', 'play-computer', 'Computer opponent', '#p2', 'Choose Person or a computer level for Player 2. The computer can take its turn while Settings is open.', ({ change }) => change('#p2', 'strong')),
  setting('play', 'lesson-list', 'Lessons', '#lessonlist', 'Start from Aim or choose a lesson. Completed lessons keep their progress. Back returns to Play.', ({ click }) => click('#lessonsbtn')),
  setting('play', 'record-page', 'Your record', '#recordpage', 'Player 1’s racks, best runs and drill sets, kept on this device. Choose an opponent to narrow the results. Back returns to Play.', ({ click }) => click('#recordbtn')),
  gameLog(true), gameLog(false)
];

function inHand(slot, label, game, angle) {
  return setting('gear', 'rack-' + slot, label, '#cuecard tr.hand', 'This prepared position is past the break. The row marked “in hand” follows the game and the cue angle.', null, ({ p }) => {
    const c = p.controller;
    c.newGame(game);
    const s = c.snapshot();
    s.match.brk = false;
    c.restore(s);
    c.setElevation(angle);
  });
}

const equipment = [
  setting('gear', 'equipment', 'Table finishes', '#pockets', 'Read the corner width first and the side width second under Pocket widths. Rails and castings change the finish independently.'),
  setting('gear', 'equipment-tight', 'Tight pockets · fast cloth', '#cloth', 'Pro tight pockets and Simonis 760 use a different mouth width and friction. Check the black rails and nickel castings in the corner preview.', ({ change }) => {
    change('#pockets', 'protight');
    change('#cloth', 't760');
    change('#railfin', 'black');
    change('#metal', 'nickel');
  }),
  setting('gear', 'equipment-rails', 'Black rails', '#railfin', 'The corner preview pairs black rails with the original bronze castings.', ({ change }) => change('#railfin', 'black')),
  setting('gear', 'equipment-metal', 'Nickel castings', '#metal', 'Nickel replaces bronze at the corners and side pockets. The rails stay walnut.', ({ change }) => change('#metal', 'nickel')),
  setting('gear', 'cues', 'Cue rack · locked', '#cue-break', 'Open a cue menu. Locked builds show the experience points needed and cannot be selected.'),
  { ...setting('gear', 'cues-unlocked', 'Cue rack · unlocked', '#cue-break', 'A temporary profile with 400 racks won opens every build. The break cue is set to Hickory break.', ({ change }) => change('#cue-break', 'brk-hickory')), unlocked: true },
  setting('gear', 'cues-second', 'Player 2 rack', '#cueseat', 'Player 2 has four separate cue choices. Switch back to compare with Player 1.', ({ change }) => change('#cueseat', '1')),
  setting('gear', 'cues-jump', 'Jump cue · maple', '#cue-jump', 'Changing a jump cue updates its rating beside the menu and its measurements in the table.', ({ change }) => change('#cue-jump', 'jmp-maple')),
  setting('gear', 'cues-game', 'Playing cue · practice', '#cue-game', 'The no-squirt practice cue has a long name and zero squirt. Compare it with the measured builds in the table.', ({ change }) => change('#cue-game', 'pl-nosquirt')),
  setting('gear', 'cues-straight', '14.1 cue · house', '#cue-straight', 'Both playing slots list the same builds. Choosing House cue here only changes the 14.1 slot.', ({ change }) => change('#cue-straight', 'pl-house')),
  setting('gear', 'rack-break', 'Break cue in hand', '#cuecard tr.hand', 'The break cue handles all breaks. Open How cue ratings work to compare the scores out of 100 and the rating for each role.'),
  inHand('game', 'Playing cue in hand', 'nine', 0),
  inHand('straight', '14.1 cue in hand', 'straight', 0),
  inHand('jump', 'Jump cue in hand', 'nine', 35),
  setting('gear', 'equipment-balls', 'Traditional ball set', '#set', 'Switching sets keeps the cue ball dots as you left them. Change the dots separately in Aim & view.', ({ change }) => change('#set', 'traditional'))
];

const view = [
  setting('view', 'settings', 'Aim & view tab', '#previewlen', 'Shot prediction, Aim guide and Trace work independently. Use the arrow keys on a tab to change panels.'),
  setting('view', 'view-trace', 'Trace on', '#trace', 'The trace records the cue ball’s path. Close Settings and play a shot to see it.', ({ click }) => click('#trace')),
  setting('view', 'view-off', 'Prediction and guide off', '#guide', 'Trace shows the cue ball’s actual path even with Shot prediction and Aim guide off.', ({ click, change }) => {
    change('#previewlen', 'off');
    click('#guide');
    click('#trace');
  }),
  setting('view', 'view-full', 'Full prediction · plain ball', '#spots', 'Full prediction shows the paths of the cue ball and the first ball it hits, even with the dots off.', ({ click, change }) => {
    change('#previewlen', 'full');
    click('#spots');
  }),
  setting('view', 'view-speed', 'Live speed · slow', '#speed', 'Close Settings to see the speed badge change to one tenth.', ({ change }) => change('#speed', '0.1')),
  setting('view', 'view-muted', 'Volume disabled', '#volume', 'Sound starts off in this example. The volume keeps its value while disabled.'),
  setting('view', 'view-sound', 'Sound on', '#teststrike', 'Press Test strike to hear Soft volume without spending a shot. Pool hall ambience plays on the welcome and game selection screens.', ({ click, change }) => {
    click('#sound');
    click('#room');
    change('#volume', '0.25');
  }),
  setting('view', 'view-bleed', 'Phone layout off', '#bleedset', 'Turn off Phone layout to keep the rails visible in portrait player mode. Close Settings to check the table.', ({ click }) => click('#bleedset')),
  { group: 'Aim & view', id: 'view-menu', label: 'Opened from the Menu', target: '#tab-view',
    note: 'On the edge-to-edge phone table Settings opens from the Menu. It leaves out what the Menu already holds and adds a Full screen switch, which leaves player mode.',
    async run(ctx) {
      if (ctx.phone) { await ctx.wait('.game[data-bleed]'); ctx.click('[data-menu=settings]'); }
      else ctx.click('#settingsbtn');
      ctx.click('#tab-view');
    } },
  setting('ctl', 'settings-controls', 'Controls tab', '#tab-ctl', 'Touch gestures appear before the key list on phones. Arrow keys move across the tabs. Home and End go to the first and last.'),
  setting('ctl', 'settings-keys', 'Key bindings', '#keyhelp', 'The keyboard list comes from the same bindings as the game shortcuts and lesson hints.')
];

/** An upright phone reads a photo on its own page, so the dialogs are shown on a phone on its side. */
const onSide = { landscape: true, phoneSize: [844, 390] };
/** The #photo link opens the example layout. @param {boolean} pick */
const photo = (pick, id, label, target, note) => ({ ...onSide, group: 'Photo layout', id, label, target, note, async run({ doc, wait, click }) {
  doc.defaultView.location.hash = '#photo';
  await wait('#layoutcheck[open] .ball');
  if (pick) click('#layoutconfirm');
} });
const photos = [
  { ...onSide, group: 'Coach', id: 'coach', label: 'Ask the coach', target: '#agent', note: 'The buttons that open it show only where the page can ask Claude. This guide shows it anyway. The match stays as it is.', async run({ doc, wait }) {
    const b = doc.querySelector('#coachbtn'); b.hidden = false; b.click(); await wait('#agent:not([hidden])');
  } },
  { ...onSide, group: 'Photo layout', id: 'photo-send', label: 'Choose a photo', target: '#photosend', note: 'The button shows only where the page can ask Claude. This guide shows it anyway. The match behind waits.', async run({ doc, wait }) {
    const b = doc.querySelector('#photobtn'); b.hidden = false; b.click(); await wait('#photosend[open]');
  } },
  { ...onSide, group: 'Photo layout', id: 'photo-steps', label: 'Reading a photo', target: '#photosteps', note: 'Twelve steps, from the photo to the best play. Each one done shows a score worked out from what it measured. The scores here are made up.', async run({ p, doc, wait }) {
    const b = doc.querySelector('#photobtn'); b.hidden = false; b.click(); await wait('#photosend[open]');
    doc.querySelector('#photosend').toggleAttribute('data-busy', true); doc.querySelector('#photopick').hidden = true; doc.querySelector('#photostop').textContent = 'Cancel';
    p.steps.start('open'); p.steps.done({ open: 1, table: 5/6, balls: 0.9 }); p.steps.start('numbers');
  } },
  photo(false, 'photo-check', 'Balls to check', '#layoutadd', 'An example stands in for a photo. Dashed rings mark the balls the reading left in doubt. The match behind waits.'),
  photo(true, 'photo-pick', 'Ball picked', '#layoutnumbers', 'Drag the ball, or pick its number. It’s right is off while two balls share a number.')
];

/** The plays screen, opened by confirming the example. nine: with only the balls 9-ball uses. wait: comparing. @param {{ nine?: boolean, wait?: boolean }} how */
const playsState = (id, label, target, note, { nine = false, wait: go = false } = {}) => ({ ...onSide, group: 'Plays', id, label, target, note, async run({ p, doc, wait, click }) {
  doc.defaultView.location.hash = '#photo';
  await wait('#layoutcheck[open] .ball');
  click('#layoutconfirm'); click('#layoutnumbers [data-id="7"]');
  while (p.photo().doubts) { click('#layoutconfirm'); click('#layoutok'); }
  for (const id of nine ? [11, 12, 14] : []) {
    const i = p.photo().balls.findIndex(b => b.id === id);
    doc.querySelector(`.layoutmark[data-i="${i}"]`).dispatchEvent(new doc.defaultView.FocusEvent('focusin', { bubbles: true }));
    click('#layoutremove');
  }
  click('#layoutconfirm');
  await wait('#plays[open] .ball');
  if (nine) click('#playsgame [value=nine]');
  if (go) { click('#playsgroup [value=solids]'); click('#playsskill [value=club]'); click('#playsgo'); }
} });
const ask = playsState('plays-ask', 'Questions', '#playsgroup', 'Only what the table cannot show is asked. Compare waits for the balls and the level.');
const plays = [
  ask,
  playsState('plays-fouls', 'Questions in 9-ball', '#playsmine', 'The game is asked when the table fits both. Fouls in a row count in 9-ball alone.', { nine: true }),
  playsState('plays-wait', 'Comparing', '#playsgo', 'The strokes simulated so far count up. Stop goes back to the questions with the answers kept.', { wait: true }),
  { ...ask, id: 'plays-chat', label: 'Asking about the plays', target: '#playschat', note: 'Under an answer, where the page can ask Claude. This guide shows it without one, so a question gets no reply here.', async run(at) {
    await ask.run(at); at.doc.querySelector('#plays').dataset.phase = 'ready'; at.doc.querySelector('#playschat').hidden = false; at.doc.querySelector('#playschat').scrollIntoView();
  } }
];

/** The phone's photo page. The desktop example is a tall, narrow window, which gets the page too. do: what is pressed on the way, by its data-do. */
const pageState = (id, label, target, note, press = [], then = (/** @type {Document} */ _) => {}) => ({ group: 'Photo page', id, label, target, note, desktopSize: [700, 900], async run({ p, doc, wait }) {
  const act = (/** @type {string} */ d) => /** @type {HTMLElement} */ (doc.querySelector(`#photopage :not([hidden]) > * [data-do="${d}"], #pagefoot [data-do="${d}"]`)).click();
  if (id === 'page-send') { const b = doc.querySelector('#photobtn'); b.hidden = false; b.click(); await wait('#photopage[data-scene=pick]'); return; }
  doc.defaultView.location.hash = '#photo'; await wait('#photopage[data-scene=check] .ball');
  if (press.includes('settle')) while (p.photo().doubts) doc.querySelector('#pagepop button').click();
  for (const d of press) if (d !== 'settle') act(d);
  then(doc);
} });
const pages = [
  pageState('page-send', 'Choose a photo', '#pagefoot', 'On an upright phone the photo is read on the table itself. The match behind waits.'),
  pageState('page-check', 'Which ball is this?', '#pagepop', 'A ball in doubt asks where it lies, with the likely balls to tap. The line at the top says how many are left.'),
  pageState('page-balls', 'Every ball', '#pagefoot', 'More shows all sixteen, to name the ball, approve it or take it off.', ['open:balls']),
  pageState('page-game', 'Is this your game?', '#pagefoot', 'The answers are those of last time, and a tap changes one. Watch it, Try it and Plans can be pressed before the plans are worked out.', ['settle']),
  pageState('page-chat', 'The conversation', '#pagechat', 'The same steps and answers as on the table. This guide shows it without Claude, so a question gets no reply here.', ['settle', 'open:chat'], doc => { for (const s of ['#pagestart', '#pageform']) /** @type {HTMLElement} */ (doc.querySelector(s)).hidden = false; })
];

export const setupStates = [...firstVisit, ...lessons, ...games, ...play, ...equipment, ...view, ...photos, ...pages, ...plays];
