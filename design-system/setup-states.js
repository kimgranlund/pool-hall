// Each example starts in a fresh table.html. The game owns the copy, bindings and transitions.
import { SHOW_ME_AFTER } from '../src/app/onboarding.js';
import { LESSON_COPY } from '../src/view/onboarding.js';

function teach({ p }, key) {
  p.onboarding.open(key);
  p.controller.newGame('drill', 0, { drill: key });
  p.onboarding.view.show('lesson');
}

const firstVisit = [
  {
    group: 'Welcome', id: 'welcome', label: 'First visit', target: '#obwelcome',
    note: 'Show me starts the lessons. Skip goes to the game shelf. Change cycles through mouse, keyboard and touch hints.',
    run: ({ p }) => p.onboarding.view.show('welcome')
  },
  {
    group: 'Welcome', id: 'welcome-keys', label: 'Keyboard only', target: '#obwelcome [data-ob=device]',
    note: 'Change chooses a hint style. The next tap or key press keeps your choice.',
    run({ p }) {
      p.onboarding.view.setDevice('keys');
      p.onboarding.view.show('welcome');
    }
  },
  {
    group: 'Welcome', id: 'welcome-back', label: 'Resume a lesson', target: '#obwelcome [data-ob=begin]',
    note: 'An unfinished lesson replaces the mark and device hint with a reminder. Carry on resumes Spin.',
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
      'lesson-shoot': 'Slide the cue back to zero before lifting to cancel the stroke.',
      'lesson-power': 'After a miss the marker shows where the cue ball stopped.',
      'lesson-angle': 'Use Raise to 40° or adjust the angle on the dial.',
      'lesson-call': 'Use the card to place the cue ball, then check both calls before shooting.'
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
    group: 'Lessons', id: 'lesson-miss', label: 'After missed shots', target: '#obcall .obline',
    note: 'After three misses the lesson gives a more specific hint. Try the shot or choose Skip to a game.',
    run(ctx) {
      teach(ctx, 'lesson-shoot');
      for (let i = 0; i < SHOW_ME_AFTER; i++) ctx.p.onboarding.missed('lesson-shoot');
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
    note: 'At 40° the jump cue comes into use. Jump cue ready appears before Ball in hand and call opens.',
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
  shelf('setup', 'Pick a game', '#obsetup', '9-ball, Club and a race to three are selected on entry. Start stays visible as you scroll. More options opens Settings. Back to table closes the shelf without starting.'),
  shelf('setup-eight', '8-ball · person', '[data-opp=human]', 'Pick Person to share the table. Move through the opponents with the arrow keys. Tab leaves the group.', 'eight', 'human'),
  shelf('setup-ten', '10-ball · strong', '[data-opp=strong]', 'The opponent selector keeps the same four segments across match games. Start plays 10-ball against Strong.', 'ten', 'strong'),
  shelf('setup-straight', '14.1 · points', '#oblenv', 'Choose 25, 50, 100 or 150 points. Switching games keeps the points and race targets separate until the shelf closes.', 'straight'),
  shelf('setup-one', 'One-pocket · open play', '[data-len="-1"]', 'At Open play, Shorter is unavailable. Longer returns to a race.', 'onepocket', 'club', -2),
  shelf('setup-bank', 'Bank pool · longest race', '[data-len="1"]', 'The longest race is 11. Longer dims at this limit. Shorter steps back to 9.', 'bank', 'pro', 4),
  ...[['stop', 'Stop shot'], ['cut', 'Cut shots'], ['lineup', 'Line-up']].map(([key, name]) =>
    shelf('setup-' + key, name + ' · solo', '[data-game="drill:' + key + '"]',
      'A practice tile has no rack diagram. The opponent and match length rows disappear when you select a drill.', 'drill:' + key))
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
  setting('play', 'settings-play', 'Play tab', '#game', 'The game menu groups matches and solo drills. Changes start a fresh match and Undo restores the previous game.'),
  setting('play', 'play-race', 'Race · open play', '#race', 'Open play removes the race limit. Pick a number to bring it back.', ({ change }) => change('#race', '0')),
  setting('play', 'play-goal', 'Games and points', '#goal', '14.1 has two targets, the number of games to win and the points in each game.', ({ change }) => {
    change('#game', 'straight');
    change('#goal', '100');
  }),
  setting('play', 'play-drill', 'Drill selected', '#game', 'A solo drill hides the race, points and Player 2 settings.', ({ change }) => change('#game', 'drill:lineup')),
  setting('play', 'play-computer', 'Computer opponent', '#p2', 'Choose a level for the second seat. A computer earns no experience points.', ({ change }) => change('#p2', 'strong')),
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
  setting('gear', 'equipment', 'Table finishes', '#pockets', 'Choose the pocket mouths and cloth. Rails and castings change the finish independently.'),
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
  setting('gear', 'cues-second', 'Player 2 rack', '#cueseat', 'The second seat has its own four cues. Switch back to compare with Player 1.', ({ change }) => change('#cueseat', '1')),
  setting('gear', 'cues-jump', 'Jump cue · maple', '#cue-jump', 'Changing a jump cue updates its rating beside the menu and its measurements in the table.', ({ change }) => change('#cue-jump', 'jmp-maple')),
  setting('gear', 'cues-game', 'Playing cue · practice', '#cue-game', 'The no-squirt practice cue has a long name and zero squirt. Compare it with the measured builds in the table.', ({ change }) => change('#cue-game', 'pl-nosquirt')),
  setting('gear', 'cues-straight', '14.1 cue · house', '#cue-straight', 'Both playing slots list the same builds. Choosing House cue here only changes the 14.1 slot.', ({ change }) => change('#cue-straight', 'pl-house')),
  setting('gear', 'rack-break', 'Break cue in hand', '#cuecard tr.hand', 'The comparison table pairs each physical measurement with its score. The final column weights them for each slot.'),
  inHand('game', 'Playing cue in hand', 'nine', 0),
  inHand('straight', '14.1 cue in hand', 'straight', 0),
  inHand('jump', 'Jump cue in hand', 'nine', 35),
  setting('gear', 'equipment-balls', 'Traditional ball set', '#set', 'Switching sets keeps the cue ball dots as you left them. Change the dots separately in Aim & view.', ({ change }) => change('#set', 'traditional'))
];

const view = [
  setting('view', 'settings', 'Aim & view tab', '#previewlen', 'The preview, guide and trace each have their own setting. Use the arrow keys on a tab to change panels.'),
  setting('view', 'view-trace', 'Trace on', '#trace', 'The trace records the cue ball’s path. Close Settings and play a shot to see it.', ({ click }) => click('#trace')),
  setting('view', 'view-off', 'Preview and guide off', '#guide', 'Turning off the prediction and the dashed guide leaves the cue ball trace independently available.', ({ click, change }) => {
    change('#previewlen', 'off');
    click('#guide');
    click('#trace');
  }),
  setting('view', 'view-full', 'Full preview · plain ball', '#spots', 'The preview can show the full path even when the cue ball dots are hidden.', ({ click, change }) => {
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
  setting('view', 'view-bleed', 'Phone layout off', '#bleedset', 'Close Settings to see the standard phone layout. On desktop this preference applies the next time you use a phone layout.', ({ click }) => click('#bleedset')),
  setting('ctl', 'settings-controls', 'Controls tab', '#tab-ctl', 'Touch gestures appear before the key list on phones. Arrow keys move across the tabs. Home and End go to the first and last.'),
  setting('ctl', 'settings-keys', 'Key bindings', '#keyhelp', 'The keyboard list comes from the same bindings as the game shortcuts and lesson hints.')
];

export const setupStates = [...firstVisit, ...lessons, ...games, ...play, ...equipment, ...view];
