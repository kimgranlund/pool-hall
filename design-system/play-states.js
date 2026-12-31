// Each recipe gets a fresh copy of the game. Use its inputs for UI state and its
// controller for the stroke. The only persistence is the example frame's session.
import { createController } from '../src/app/controller.js';
import { stateFor } from '../src/app/ai/situation.js';
import { isMac } from '../src/input/gestures.js';

const rack = createController({ game: 'nine', seed: 9 }).snapshot();
// Keep the stop shot near mid-table so both views exercise the same limited space.
const stopShot = createController({ game: 'drill', seed: 1 }).snapshot();
const next = doc => new Promise(resolve => doc.defaultView.requestAnimationFrame(resolve));
const pair = (desktop, mobile) => phone => phone ? mobile : desktop;
const recipe = group => (id, label, note, target, run = () => {}) => ({ group, id, label, note, target, run });
const bar = recipe('Toolbar'), aim = recipe('Aim'), spin = recipe('Spin'), power = recipe('Power'), replay = recipe('Replay');

async function reveal({ phone, click, wait }) {
  if (!phone) return;
  const game = await wait('.game[data-bleed]');
  if (game.dataset.controls !== 'shown') click('#ctrlbtn');
  const toolbar = await wait('#gamebar');
  // Controls moves keyboard focus to Menu. Start the resting example
  // without that focus so the inspector can highlight one tool at a time.
  toolbar.ownerDocument.querySelector('#menubtn:focus')?.blur();
}

// On desktop the power steps, Place cue ball and Call come with the panel that Spin opens.
export function shotControls({ phone, doc, click }) {
  if (!phone && doc.querySelector('#spinbtn').ariaPressed !== 'true') click('#spinbtn');
}

// A tap on bare cloth opens the controls around it. A scripted press has no real pointer to capture.
async function tapCloth({ phone, doc, wait }) {
  if (!phone) return;
  await wait('.game[data-bleed]');
  const win = doc.defaultView, table = doc.querySelector('#table');
  table.setPointerCapture = () => {};
  for (const type of ['pointerdown', 'pointerup']) table.dispatchEvent(new win.PointerEvent(type, {
    bubbles: true, cancelable: true, isPrimary: true, pointerId: 1, pointerType: 'touch', button: 0,
    clientX: win.innerWidth*.3, clientY: win.innerHeight*.55
  }));
  delete table.setPointerCapture;
  await wait('.game[data-ring] #pullbtn');
}

// More belongs to the standard phone layout. The edge-to-edge phone has Menu instead.
async function standard(ctx) {
  if (!ctx.phone || !ctx.doc.querySelector('.game[data-bleed]')) return;
  ctx.click('#fullbtn');
  await ctx.wait('.game:not([data-bleed]) #morebtn');
}

async function more(ctx) {
  if (!ctx.phone) return;
  await ctx.wait('.game[data-bleed]');
  await standard(ctx);
  ctx.click('#morebtn');
}

async function face(ctx, prepare) {
  // Opening Controls acknowledges the previous message. Load any drill afterwards.
  await reveal(ctx);
  prepare?.();
  ctx.click('#spinbtn');
  await ctx.wait('#pad');
}

// Exercise the normal keyboard path. The game's keyup or blur releases the tool.
function hold({ doc }, key, shift = false) {
  const win = doc.defaultView;
  const stroke = key === 'stroke';
  const mac = isMac(win.navigator);
  if (stroke) key = mac ? 'Meta' : 'Control';
  win.dispatchEvent(new win.KeyboardEvent('keydown', {
    key, code: key.length === 1 ? 'Key' + key.toUpperCase() : key + 'Left',
    shiftKey: shift || key === 'Shift', metaKey: stroke && mac, ctrlKey: stroke && !mac
  }));
}

function startBreak({ p }) {
  const c = p.controller;
  c.restore(rack);
  c.setAim(.015);
  c.setPower(.68);
  c.fire();
}

// Advance to rest using the worker's samples. Each tick is capped by the game,
// so take several steps per frame while the rest of the tape arrives.
async function record(ctx) {
  const { p, doc } = ctx;
  startBreak(ctx);
  for (let frame = 0; p.model().mode === 'run'; frame++) {
    if (frame === 300) throw new Error('The example break did not settle.');
    await next(doc);
    for (let i = 0; i < 64 && p.model().mode === 'run'; i++) p.controller.tick(.1);
  }
  await next(doc);
  await reveal(ctx);
}

async function transport(ctx, rate, position) {
  await record(ctx);
  ctx.click('#replaybtn');
  ctx.click('[data-rate="' + rate + '"]');
  if (position != null) {
    ctx.p.replay.pause();
    const slider = ctx.doc.querySelector('#scrub');
    slider.value = position;
    slider.dispatchEvent(new ctx.doc.defaultView.Event('input', { bubbles: true }));
  }
}

async function share(ctx, refuse) {
  await record(ctx);
  // Keep the link inside this frame even if the browser permits clipboard access.
  const clipboard = { async writeText(text) {
    if (refuse) {
      refuse = false;
      throw new Error('Copy unavailable in this example');
    }
    this.text = text;
  } };
  Object.defineProperty(ctx.doc.defaultView.navigator, 'clipboard', { configurable: true, value: clipboard });
  ctx.click('#sharebtn');
}

async function openLink(ctx, bad) {
  if (bad) await reveal(ctx);
  else await record(ctx);
  const win = ctx.doc.defaultView;
  const url = win.location.href;
  // Let the game parse the fragment without adding a visit to browser history.
  win.history.replaceState(null, '', '#' + (bad ? 'shot-invalid' : ctx.p.replay.code()));
  win.dispatchEvent(new win.HashChangeEvent('hashchange'));
  win.history.replaceState(null, '', url);
  if (!bad) ctx.p.replay.pause();
}

/** A hand-set shot on the photo's table, since a real comparison takes too long to wait for here. */
const tryShot = (p, guided = false) => {
  const layout = { checked: true, size: '9ft', balls: [{ id: 0, x: 1.6, y: 0.5 }, { id: 9, x: 2.2, y: 1 }] };
  const table = stateFor(layout, { game: 'nine', group: null, inHand: false, fouls: [0, 0], skill: 'club', opponent: null });
  p.photoTable.play(table, { strategy: 'run-out', stroke: { place: null, phi: Math.atan2(0.5, 0.6), theta: 0, a: 0, b: 0, V: 1.6, ball: 9, pocket: null } }, guided);
};

export const playStates = [
  bar('play-hint', 'First visit', 'Desktop keeps the toolbar in sight. Tap bare cloth on the phone to dismiss the first hint and reveal the controls.', pair('#gamebar', '#taphint')),
  bar('toolbar', 'Controls shown', 'Player mode is active. A fresh rack has no shot to replay or share and no history to undo or redo.', '#gamebar', reveal),
  bar('play-ring', 'Controls around a tap', 'On the edge-to-edge phone table a tap on bare cloth opens this shot’s ring around the finger, with Pull to shoot in the middle, and the toolbar. Desktop keeps the toolbar in sight.', pair('#gamebar', '#shotring'), tapCloth),
  bar('play-ring-spin', 'English in the ring', 'The top sign puts the cue ball in the middle of the ring. Tap or drag on it to move the tip. Desktop sets it in the shot controls.', pair('#sbwrap', '#ringface'), async ctx => {
    await tapCloth(ctx);
    if (ctx.phone) ctx.click('#ringspin'); else shotControls(ctx);
  }),
  bar('play-hidden', 'Controls dismissed', 'Nothing covers the phone table during play. Tap bare cloth to show the score and toolbar again. On desktop press H to focus Settings.', '#table', async ctx => {
    await reveal(ctx);
    if (ctx.phone) ctx.click('#ctrlbtn');
  }),
  bar('play-standard', 'Leave player mode', 'The arrows now point out. On an upright phone the table fits above the shot controls and toolbar.', '#fullbtn[aria-pressed=false]', async ctx => {
    if (ctx.phone) { await ctx.wait('.game[data-bleed]'); await standard(ctx); }
    else ctx.click('#fullbtn');
  }),
  bar('play-menu', 'Menu open', 'On the edge-to-edge phone table, Menu holds what is not about this match: New game, the table of the day, practice, a table photo, your record and Settings. Desktop keeps Settings in the toolbar.', pair('#gamebar', '#gamemenu'), async ctx => {
    await reveal(ctx);
    if (ctx.phone) ctx.click('#menubtn');
  }),
  bar('play-more', 'More open', 'In the standard phone layout, More holds fine aim, Ask a pro, Keys, Live speed, Copy last shot link and Restart match at 0–0. Desktop keeps these controls in the toolbar.', '#moremenu', more),
  bar('play-keys', 'Keys open', 'Keys pins the legend above the table. On a phone leave player mode to reach Keys through More.', '#legend.open', async ctx => {
    await more(ctx);
    ctx.click('#keysbtn');
  }),
  ...[['1', 'Real time'], ['0.5', 'Half speed'], ['0.25', 'Quarter speed'], ['0.1', 'Tenth speed']].map(([rate, label]) =>
    bar('play-speed-' + rate.replace('.', ''), label, 'Live speed changes the pace of play. Desktop uses a fraction badge below real time. In More the row names the speed and stays open.', '#speedbtn', async ctx => {
      await more(ctx);
      ctx.change('#speed', rate);
    })),
  ...[['restart', 'Match restarted', 'Restart match at 0–0 clears the score and match stats. Undo restores the previous match.'],
    ['undo', 'Restart undone', 'Undo restores the previous match and enables Redo.'],
    ['both', 'Both directions', 'After two restarts and one Undo, you can restore either match.'],
    ['redo', 'Restart restored', 'Redo restores the new match and clears the forward history.']].map(([id, label, note]) =>
    bar('play-' + id, label, note, '#gamebar', async ctx => {
      await more(ctx);
      ctx.click('#restart');
      if (id === 'both') ctx.p.controller.restart();
      if (id !== 'restart') {
        await ctx.wait('#undo:enabled');
        ctx.click('#undo');
      }
      if (id === 'redo') {
        await ctx.wait('#redo:enabled');
        ctx.click('#redo');
      }
    })),
  bar('play-running', 'Balls moving', 'A second shot runs at quarter speed. Replay, Restart, Undo and Redo wait for the balls to stop.', '#restart:disabled', async ctx => {
    // The earlier recording makes the replay lock observable during play.
    await record(ctx);
    await more(ctx);
    ctx.change('#speed', '0.25');
    ctx.p.controller.setPower(.25);
    ctx.p.controller.fire();
  }),

  aim('play-pro', 'Ask a pro', 'The pro says its best play and why, and draws it. The row under the words, or beside them, picks another play.', '#proplays', async ctx => {
    await reveal(ctx);
    // Three balls keep the search short.
    const c = ctx.p.controller, s = c.snapshot(), at = { 0: [1.5, .5], 1: [2, .8], 9: [.7, .9] };
    c.restore({ ...s, balls: s.balls.map(b => at[b.id] ? { ...b, x: at[b.id][0], y: at[b.id][1] } : { ...b, on: false, pocket: 0 }), match: { ...s.match, brk: false, inHand: 'none', turn: 0 } });
    await ctx.wait('#askbtn:enabled');
    ctx.click('#askbtn');
    await ctx.wait('#proplays:not([hidden])');
  }),

  aim('aim-straight', 'Straight on', 'The dashed guide stops at the ghost ball. Select an object ball, then a pocket to aim a cut.', '.ghost'),
  aim('aim-cut', 'Cut with throw', 'The faint line shows the line of centres. The stronger line includes throw at the current cue speed.', '.guide.nothrow', ({ p }) => p.controller.setAim(.03)),
  aim('aim-wrong', 'Wrong first ball', 'The cue ball misses the 1. A dashed red ghost marks the illegal contact. A screen reader also hears the first ball named.', '.ghost.bad', ({ p }) => p.controller.setAim(.06)),
  aim('aim-rail', 'Cushion first', 'When the line misses every ball, the ghost ends at the cushion and the outgoing object-ball guide disappears.', '.ghost', ({ p }) => p.controller.setAim(.5)),
  aim('aim-clean', 'All guides off', 'The cue stays in place with both Aim guide and Shot prediction off.', '#table', ({ click, change }) => {
    click('#guide');
    change('#previewlen', 'off');
  }),
  ...[['off', 'Guide only'], ['short', 'Short prediction'], ['full', 'Full prediction']].map(([length, label]) =>
    aim('aim-preview-' + length, label, 'The same cut at 45% power. White follows the cue ball and pale yellow follows the first object ball when Shot prediction is on.', '.ghost', ({ p, change }) => {
      p.controller.setAim(.025);
      p.controller.setPower(.45);
      change('#previewlen', length);
    })),
  aim('aim-fine', 'Fine aim', 'Shift turns the dashed guide yellow and reduces the step to one tenth. Each press of a chevron turns the cue 0.05°. Hold to repeat.', pair('.pod .fine', '#nudgel'), async ctx => {
    if (ctx.phone) { await reveal(ctx); ctx.click('#nudgel'); }
    else hold(ctx, 'Shift');
  }),
  aim('aim-place', 'Place the cue ball', 'Drag the cue ball behind the head string, or choose Place cue ball and tap there. The button comes with the controls: Spin on desktop, a tap on bare cloth on the phone.', '.headline', async ctx => {
    ctx.p.controller.nudgeCue(-.18, .2);
    await reveal(ctx);
    shotControls(ctx);
  }),
  aim('aim-call', 'Call from aim', 'In straight pool the ring follows the first ball on the line. Choose Call to keep that ball selected when the cue turns.', '#callball', async ctx => {
    ctx.p.controller.newGame('straight');
    await reveal(ctx);
    shotControls(ctx);
  }),
  aim('aim-called', 'Ball and pocket called', 'The rings hold the explicit call when you turn the cue. Select the marked pocket again to release it.', '.pmark.on', ({ p }) => {
    p.controller.newGame('straight');
    p.controller.cycleCall('ball', 1);
    p.controller.callPocket(2);
  }),

  ...['Stop', 'Follow', 'Draw', 'Left', 'Right'].flatMap(name => (name === 'Stop' ? [1] : [1, 2]).map(step =>
    spin('spin-' + name.toLowerCase() + '-' + step, name + (step === 2 ? ' · strong' : ''),
      name === 'Stop' ? 'The chalk dot sits at the centre. Desktop pairs the pad with Power. The phone opens a face beside the cue ball.' :
        'A named spin sets the tip a quarter radius off centre. A second tap increases it to 0.45 radii. Read the strength beside the pad.',
      '#pad', async ctx => {
        await face(ctx);
        const key = name.toLowerCase();
        for (let i = 0; i < step; i++) ctx.click('[data-quick="' + key + '"]');
      }))),
  ...[['break', 'Steep break', 35, 'On the break the band stays grey even between 25° and 60°. The break cue stays in hand.'],
    ['low', 'Below the jump zone', 24, 'At 24° the playing cue is still in hand. The grey band marks the next range.'],
    ['jump', 'Jump cue', 35, 'On an ordinary shot, 35° selects the jump cue. The band and the angle readout both turn yellow.'],
    ['high', 'Above the jump zone', 65, 'At 65° the playing cue returns and the band loses its yellow highlight.'],
    ['limit', 'Upper limit', 80, 'At 80° the raise button disables. Use −1° or drag the knob back.']].map(([id, label, angle, note]) =>
    spin('spin-angle-' + id, label, note, '#angle', async ctx => {
      await face(ctx, () => {
        if (id !== 'break') ctx.p.controller.restore(stopShot);
        ctx.p.controller.setElevation(angle);
      });
      // The dial exists before the game paints the angle on the table.
      await ctx.wait('.cue-raised:not([hidden])');
    })),
  spin('spin-swipe', 'Adjust the angle', 'A wheel movement or two-finger swipe shows the cloth and angle marks briefly. Scroll over the pad to repeat.', '#sbwrap', async ctx => {
    await face(ctx);
    ctx.doc.querySelector('#sbwrap').dispatchEvent(new ctx.doc.defaultView.WheelEvent('wheel', { deltaY: -350 }));
  }),
  spin('spin-offset', 'Tip at the limit', 'The cue limits the offset to its grip radius. Drag beyond the rim and the dot stays inside that limit.', '#pad', async ctx => {
    ctx.p.controller.setTip(.8, .8);
    await face(ctx);
  }),
  ...[['spin', 'Spin beside the ball', 'the stroke key with Shift'], ['angle', 'Angle beside the ball', 'V'], ['power', 'Power beside the ball', 'the stroke key']].map(([tool, label, key]) =>
    power('power-pod-' + tool, label, 'Both views show a connected keyboard holding ' + key + '. On touch alone, tap the cue ball for spin and angle or pull the cue for power.', '.pod', ctx => {
      if (tool === 'angle') ctx.p.controller.newGame('drill', 0, { drill: 'stop' });
      ctx.p.controller.setElevation(tool === 'angle' ? 35 : 15);
      ctx.p.controller.setTip(.22, -.15);
      if (tool === 'power') ctx.p.controller.setPower(.6);
      hold(ctx, tool === 'angle' ? 'v' : 'stroke', tool === 'spin');
    })),
  ...[['Empty', 0], ['Soft', .2], ['Medium', .45], ['Firm', .6], ['Power', .8], ['Break', 1]].map(([label, fraction]) =>
    power('power-' + label.toLowerCase(), label + ' · ' + Math.round(fraction * 100) + '%', 'Adjust power in 10% steps, then choose Shoot. On the phone the standard layout also shows the power bar and cue ball speed.', '#power', async ctx => {
      if (ctx.phone) { await ctx.wait('.game[data-bleed]'); await standard(ctx); }
      else ctx.click('#spinbtn');
      ctx.p.controller.setPower(fraction);
    })),

  replay('replay-ready', 'Shot available', 'Once the break settles, Replay and Copy last shot link become available. The replay opens at normal speed.', '#sharebtn:enabled', async ctx => {
    await record(ctx);
    await more(ctx);
  }),
  replay('replay-playing', 'Playing', 'The play triangle becomes a stop square. The thumb follows the recording at quarter speed. Tap Pause or press Space.', '#replaypause', ctx => transport(ctx, .25)),
  ...[[1, 0, 'Start · 1×'], [.5, 500, 'Paused halfway · ½×'], [.25, 1000, 'Last frame · ¼×']].map(([rate, position, label]) =>
    replay('replay-seek-' + position, label, 'Drag the scrubber or step by a quarter second. The clock gives the elapsed and total time. Resume keeps the selected speed.', '#scrub:enabled', ctx => transport(ctx, rate, position))),
  replay('replay-trace', 'Cue-ball trace', 'Trace leaves a dotted trail behind the moving cue ball. The dots come from the recorded positions.', '#scrub:enabled', async ctx => {
    await record(ctx);
    ctx.click('#trace');
    ctx.p.replay.play(undefined, .25);
  }),
  replay('replay-stopped', 'Stopped', 'Stopping returns to the settled table. The badge on Replay shows the speed for the next recording.', '#replaybtn:enabled', async ctx => {
    await transport(ctx, .5, 500);
    ctx.click('#replaybtn');
  }),
  replay('replay-copy', 'Replay link copied', 'The game confirms a successful copy. This example keeps the link in memory and leaves your clipboard alone.', '#sharenote', ctx => share(ctx, false)),
  replay('replay-refused', 'Copy unavailable', 'The first copy fails. Copy the selected link yourself or tap Retry to save it in memory inside this example.', '#sharelink', ctx => share(ctx, true)),
  replay('replay-link', 'Shared shot opened', 'The game reads its own shot link and compares the resting positions. The replay is paused at the start.', '#sharenote', ctx => openLink(ctx, false)),
  replay('replay-invalid', 'Unreadable link', 'An unreadable shot link leaves replay closed. The message asks you to request a fresh link.', '#sharenote', ctx => openLink(ctx, true)),
  recipe('Plays')('plays-shot', 'Playing the shot', 'The shot is set up on the photo’s table. Shoot, then reset it. Back to match brings the game back as it was.', '#photobar', ({ p }) => tryShot(p)),
  { ...recipe('Plays')('plays-try', 'Finding the speed', 'On an upright phone the shot is practised one thing at a time. The line names what is yours to find and what is set.', '#practicefoot', ({ p }) => tryShot(p, true)), desktopSize: [700, 900] }
];
