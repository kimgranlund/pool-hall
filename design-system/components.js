import { absent, components, componentId, componentIndex, componentSlug, guidance } from './component-library.js';
import { phoneSize, states } from './moments.js';
import { mountSample } from './component-view.js';
import { shotControls } from './play-states.js';
import { createController } from '../src/app/controller.js';

const $ = id => document.getElementById(id);
function node(tag, text = '') {
  const el = document.createElement(tag);
  el.textContent = text;
  return el;
}

function controlNames(game, selector) {
  const el = game.querySelector(selector);
  if (!el) return '';
  const names = [el.localName, el.type, el.role, el.ariaLabel, el.id];
  if (el.matches('select')) names.push('picker dropdown');
  if (el.matches('input[type=checkbox]')) names.push('switch toggle');
  if (el.matches('.ic')) names.push('icon button');
  if (el.matches('.ui-button')) {
    names.push(el.dataset.variant,el.dataset.size);
    if (el.matches('.link')) names.push('underlined');
    if (el.matches('#moremenu .ic')) names.push('with icon');
    if (el.hasAttribute('aria-pressed')) names.push('toggle');
    if (el.hasAttribute('aria-expanded')) names.push('disclosure');
  }
  if (el.matches('button,a')) names.push(el.textContent);
  return names.join(' ');
}

const byId = new Map(states.map(state => [state.id,state]));
// Keep transitions that need neighbouring controls in the component's own
// state list. Run the shared game recipe before taking the additional steps.
async function startPlacement(ctx) {
  // The opening rack can already show Place. Let updateAim see the new
  // match before arming placement, since a match change cancels it.
  await new Promise(resolve => ctx.doc.defaultView.requestAnimationFrame(resolve));
  // The button comes with the controls, on the edge-to-edge phone and on desktop.
  shotControls(ctx);
  if (ctx.doc.querySelector('.game[data-bleed]:not([data-controls=shown])')) ctx.click('#ctrlbtn');
  await ctx.wait('#placecue');
  ctx.click('#placecue');
  await ctx.wait('#table[data-placing=anywhere]');
}
async function place(ctx) {
  await byId.get('ref-scratch').run(ctx);
  await startPlacement(ctx);
}
async function withControls(ctx, id) {
  await byId.get(id).run(ctx);
  if (ctx.phone) {
    ctx.click('#ctrlbtn');
    await ctx.wait('#scoreline');
  }
}
const placement = {
  ...byId.get('ref-scratch'), run:place, target:'#placecue',
  note:'Tap a free spot near either end of the table. Cancel placement stays outside the playing surface.'
};
const tablet = id => ({
  ...byId.get(id), variant:'tablet', label:'Stacked labels · 600 px', phoneSize:[600,900],
  note:'At 600 px in portrait, each picker with a hint stacks under its label. Both lines start 18 px inside the field.'
});
// Pin a transient style on the actual input without changing its selection.
function previewFor(source, prepare) {
  const state = typeof source === 'string' ? byId.get(source) : source;
  return (variant, label, selector, look, note) => ({
    ...state, variant, label, selector, note, keepFocus:true,
    async run(ctx) {
      await state.run(ctx);
      if (prepare) await prepare(ctx);
      if (!look || (ctx.phone && (look === 'hover' || state.phoneNotice))) return;
      const control = await ctx.wait(selector);
      if (selector === '#table' && look === 'focus-visible') ctx.doc.documentElement.dataset.nav = 'keys';
      control.dataset.look = look;
    }
  });
}
// Pin a gesture without performing the action. Persistent states come from
// the game, including replay locks, sound settings and toggle selection.
function buttonLooks(id, selector, state = '', prepare) {
  const preview = previewFor(id,prepare);
  const prefix = state ? state.toLowerCase() + '-' : '';
  const items = [
    preview(prefix + 'focus',state ? state + ' · focus' : 'Keyboard focus',selector,'focus-visible',
      'Check the focus ring in both layouts. Use Tab to move focus in either game.'),
    preview(prefix + 'press',state ? state + ' · pressed' : 'Pressed',selector,'active',
      'The preview shows the press before release. Activate the button to see what happens next.')
  ];
  if (!state) items.unshift(preview('hover','Hover',selector,'hover',
    'Desktop shows the pointer over the button. The phone keeps its resting state.'));
  return items;
}
const fineOn = ctx => ctx.click('#finepull');
// Opening Keys dismisses More. Reopen it in the standard phone layout to
// inspect the same disclosure button while its legend remains visible.
function showKeysButton(ctx) {
  if (ctx.phone) ctx.click('#morebtn');
}
// Label the control's actual state in the gallery without renaming the
// underlying game moment or altering its disabled attribute.
const disabledButtons = new Map([
  ['#shoot','power-empty'], ['#teststrike','view-muted'],
  ['#replaybtn','toolbar'], ['#undo','toolbar'], ['#redo','toolbar'],
  ['#restart','play-running'], ['#sharebtn','play-more']
]);
const buttonStates = new Map([
  ...[
    ['welcome','[data-ob=begin]'], ['welcome','#obwelcome [data-ob=skip]'],
    ['setup','[data-ob=start]'], ['setup','[data-ob=more]'],
    ['settings-play','#closesettings'], ['view-sound','#teststrike'],
    ['toolbar','#settingsbtn'], ['play-more','#restart'],
    ['lesson-angle','[data-ob=raise]'], ['power-medium','#shoot'],
    ['choice-hidden','#choiceshow'],
    ['choice','#choice button'], ['result','#endnext'], ['result','#endundo'], ['result','#endhide']
  ].map(([id,selector]) => [selector,buttonLooks(id,selector)]),
  ['#keysbtn', [
    previewFor('play-standard',showKeysButton)('collapsed','Collapsed','#keysbtn',null,
      'In the standard phone layout, open More to find Keys. Choose it to show the key legend.'),
    ...buttonLooks('play-standard','#keysbtn','',showKeysButton),
    previewFor('play-keys',showKeysButton)('expanded','Expanded','#keysbtn',null,
      'The key legend is visible. Choose Keys again to hide it.'),
    ...buttonLooks('play-keys','#keysbtn','Expanded',showKeysButton)
  ]],
  ['#placecue', [...buttonLooks('aim-place','#placecue'), ...buttonLooks('ref-scratch','#placecue','Selected',startPlacement)]],
  ['#spinbtn', [
    ...buttonLooks('toolbar','#spinbtn'),
    // The full-bleed phone closes its toolbar when the spin face opens.
    // The standard layout keeps the selected icon in view on both devices.
    previewFor('power-medium')('selected','Selected · Panel open','#spinbtn',null,
      'The standard phone layout keeps Spin visible alongside the open panel. Choose Spin again to close it.'),
    ...buttonLooks('power-medium','#spinbtn','Selected'),
    previewFor('replay-seek-500')('disabled','Disabled · Replay','#spinbtn',null,
      'Spin is unavailable during replay. Stop replay to adjust the tip again.')
  ]],
  ['#finepull', [
    ...buttonLooks('power-medium','#finepull'),
    previewFor('power-medium',fineOn)('selected','Selected · Fine pull on','#finepull',null,
      'Fine pull is on. Select Fine again to restore the normal pull distance.'),
    ...buttonLooks('power-medium','#finepull','Selected',fineOn)
  ]],
  ['#push', [...buttonLooks('push-available','#push'), ...buttonLooks('push-armed','#push','Selected')]]
]);
const opponentPreview = previewFor('setup');
const speedPreview = previewFor('replay-seek-500');
const tabPreview = previewFor('settings-play');
const toolbarPreview = previewFor('toolbar');
const overflowPreview = previewFor('play-more');
// Both landscape layouts already show the bar. The normal portrait recipe
// would wait for full bleed and an upright phone's Controls button.
const verticalBar = {...byId.get('toolbar'),landscape:true,run() {}};
const verticalPreview = previewFor(verticalBar);
// Inspect the unavailable direction at a limit. The game sets the disabled
// state, including the shelf's focusable aria-disabled buttons.
const longer = '[data-len="1"]', shorter = '[data-len="-1"]';
const stepLimits = new Map([
  ['setup-one',[shorter,'Open play · Shorter disabled']],
  ['setup-bank',[longer,'Race to 11 · Longer disabled']],
  ['spin-stop-1',['#lowercue','0° · Lower disabled','The cue is level. Use +1° to raise it one degree.']],
  ['spin-angle-limit',['#raisecue','80° · Raise disabled']],
  ['power-empty',['#lesspower','0% · Decrease disabled']],
  ['power-break',['#morepower','100% · Increase disabled']],
  ['replay-seek-0',['[data-skip=ArrowLeft]','First frame · Back disabled']],
  ['replay-seek-1000',['[data-skip=ArrowRight]','Last frame · Forward disabled']]
]);
const tray = previewFor('toolbar',ctx => { ctx.p.controller.setPower(.45); shotControls(ctx); });
// Compare the same 45% reading even when the phone uses the floating tray.
const powerTray = tray('bleed','Full bleed','#morepower',null,
  'The phone floats the power controls over the table. Desktop shows them beside the table once Spin is on.');
// At full desktop width the same controls live in the toolbar. Use a narrow
// window with a fine pointer to exercise the game's actual More popover.
function menuPreview(id, {closed, landscape, step} = {}) {
  const state = {...byId.get(id),desktopSize:[840,660],landscape};
  if (landscape) state.run = verticalBar.run;
  return previewFor(state,async ctx => {
    if (closed) return;
    if (!ctx.doc.querySelector('#moremenu:popover-open')) {
      await ctx.wait('#morebtn');
      ctx.click('#morebtn');
    }
    await ctx.wait('#moremenu:popover-open');
    if (step) await step(ctx);
  });
}
const menuTrigger = menuPreview('toolbar',{closed:true});
const menuRow = menuPreview('play-more');
const menuOpen = menuRow('open','Open · compact desktop','#moremenu',null,
  'At 840 px, the desktop folds six actions into More. The upright phone keeps the aim buttons outside the menu and moves player mode inside.');
const expandedKeys = menuPreview('play-standard',{step:async ctx => {
  ctx.click('#keysbtn');
  await ctx.wait('#legend.open');
  ctx.click('#morebtn');
}});
const menuSpeeds = [['real','1×'],['half','½×'],['quarter','¼×'],['tenth','⅒×']];
const menuStates = [
  menuTrigger('closed','Closed','#morebtn',null,'Choose More to reveal the actions that no longer fit in the toolbar.'),
  menuTrigger('hover','Trigger · hover','#morebtn','hover','Point to More to see its label. The touch layout stays at rest.'),
  menuTrigger('focus','Trigger · keyboard focus','#morebtn','focus-visible','Focus surrounds the toolbar until you move into the menu.'),
  menuTrigger('press','Trigger · pressed','#morebtn','active','Hold More to see the press before the menu opens.'),
  menuOpen,
  menuRow('trigger-focus','Expanded trigger · focus','#morebtn','focus-visible',
    'The toolbar retains its focus ring while More is open and the trigger has keyboard focus.'),
  menuRow('trigger-press','Expanded trigger · pressed','#morebtn','active',
    'Press the highlighted More button again to close the menu.'),
  menuRow('hover','Item · hover','#restart','hover','Hover highlights Restart match at 0–0 on desktop. The phone keeps the resting row.'),
  menuRow('focus','Item · keyboard focus','#restart','focus-visible','The ring surrounds the menu. The highlighted row shows which action has focus.'),
  menuRow('press','Item · pressed','#restart','active','Hold Restart match at 0–0 to see the press. Release to reset the score and match stats and close More.'),
  menuRow('disabled','Copy last shot link · disabled','#sharebtn',null,'Copy last shot link stays unavailable until the first shot settles.'),
  menuPreview('replay-ready')('enabled','Copy last shot link · available','#sharebtn',null,
    'A recorded break enables Copy last shot link. The preview keeps the copied link inside this game.'),
  menuPreview('play-running')('moving','Restart · disabled','#restart',null,
    'Restart becomes available again when the moving balls come to rest.'),
  ...menuSpeeds.map(([id,rate],steps) => menuPreview('play-more',{step:ctx => {
    for (let i = 0; i < steps; i++) ctx.click('#speedbtn');
  }})('speed-' + id,'Live speed · ' + rate,'#speedbtn',null,
    'Live speed reads ' + rate + '. Choose it again to cycle through the speeds without closing More.')),
  menuPreview('play-standard')('standard','Standard layout','#nudgel',null,
    'Outside player mode both menus include fine aim and Keys. Either aim button turns the cue and keeps the menu open.'),
  expandedKeys('keys','Keys · expanded','#keysbtn',null,
    'More has reopened after Keys displayed the legend. Choose Keys again to hide it.'),
  expandedKeys('keys-focus','Expanded Keys · focus','#keysbtn','focus-visible',
    'Focus surrounds the menu while Keys stays highlighted for the visible legend.'),
  expandedKeys('keys-press','Expanded Keys · pressed','#keysbtn','active',
    'Inspect the press on Keys before the legend and the menu close.'),
  {...menuRow('narrow','Narrow phone · 320 px','#moremenu',null,
    'The aim buttons move above the toolbar. More still opens above its trigger on the right.'),narrow:true},
  menuPreview('play-more',{landscape:true})('landscape','Landscape phone','#moremenu',null,
    'On a phone turned sideways, More opens beside the vertical toolbar. On desktop it opens above the horizontal toolbar.')
];
const toolbarStates = [
  {...previewFor('play-standard',ctx => { if (ctx.phone) ctx.click('#morebtn'); })(
    'compact','Compact desktop · standard phone','#gamebar',null,
    'A 940 px desktop keeps every action inline at 44 px. On a standard phone, More groups the aim buttons with Keys, Live speed, Copy last shot link and Restart match at 0–0.'),desktopSize:[940,650]},
  toolbarPreview('hover','Hover · Settings','#settingsbtn','hover',
    'Hover reveals the name above the icon. A touch screen keeps the resting face.'),
  toolbarPreview('focus','Keyboard focus · Settings','#settingsbtn','focus-visible',
    'The ring surrounds the toolbar. The highlighted icon and label show which action has focus.'),
  toolbarPreview('press','Pressed · Settings','#settingsbtn','active',
    'Inspect the held button before release. Activate it to open Settings.'),
  toolbarPreview('disabled','Disabled · Replay','#replaybtn',null,
    'The opening rack has no recorded shot. Replay keeps its place and stays unavailable.'),
  previewFor('power-medium')('selected','Selected · Spin','#spinbtn',null,
    'Both toolbars show Spin selected. The standard phone layout leaves the controls in view.'),
  ...buttonLooks('power-medium','#spinbtn','Selected'),
  overflowPreview('focus','More · keyboard focus','#restart','focus-visible',
    'The focus ring follows Restart into the open menu on the phone. Desktop keeps Restart in the row.'),
  overflowPreview('press','More · pressed','#restart','active',
    'Check the held Restart action in both layouts. Activate it to reset the match to 0–0.'),
  overflowPreview('disabled','More · disabled','#sharebtn',null,
    'Copy last shot link becomes available once a shot settles. The disabled action keeps its label in More.'),
  {...toolbarPreview('nudge','Raised aim buttons · 320 px','#nudgel',null,
    'The two aim buttons move above the bar at 320 px. Widen the phone to return them to the row.'),narrow:true},
  {...toolbarPreview('nudge-focus','Raised aim buttons · focus','#nudgel','focus-visible',
    'Compare the inline aim buttons on desktop with the raised pair on a 320 px phone.'),narrow:true},
  verticalPreview('vertical','Vertical · landscape phone','#gamebar',null,
    'The toolbar runs down the left edge of the phone. The desktop keeps a single row below the table.'),
  verticalPreview('vertical-focus','Vertical · keyboard focus','#settingsbtn','focus-visible',
    'Compare the focus ring and label on a horizontal row and a vertical column.'),
  previewFor(verticalBar,ctx => { if (ctx.phone) ctx.click('#morebtn'); })(
    'vertical-more','Vertical · More open','#moremenu',null,
    'More opens beside the vertical toolbar. The desktop keeps these actions inline.')
];
function keyboard(source, selector, note) {
  return previewFor(source)('focus','Keyboard focus',selector,'focus-visible',note);
}
function copyStates(id, selector) {
  return [
    previewFor(id)('hover','Hover',selector,'hover',
      'The desktop field highlights under the pointer. Both copies stay read only.'),
    keyboard(id,selector,'The field keeps its focus ring while you select and copy text.')
  ];
}
// Player mode hides the link, and in play it only shows on keyboard focus.
const articleLink = {
  ...byId.get('welcome'),standard:true,phoneNotice:absent['How to play'],
  note:'While the welcome card is open, the link at the foot of the desktop column leads to the page below the game.'
};
const linkPreview = previewFor(articleLink);
const scrubPreview = previewFor('replay-seek-500');
// Game and drill tiles share a selected-tile selector. Keep each preview
// on its own row of the shelf, including the unselected neighbour.
function tileStates(id, neighbour, selected) {
  return [
    ...buttonLooks(id,'[data-game="' + neighbour + '"]'),
    ...buttonLooks(id,'[data-game="' + selected + '"]','Selected')
  ];
}
const tiles = new Map([
  ['Game tiles',tileStates('setup','eight','nine')],
  ['Drill tiles',tileStates('setup-stop','drill:cut','drill:stop')]
]);
const narrow = (id, note) => ({
  ...byId.get(id), variant:'narrow', label:'Narrow phone · 320 px', narrow:true, note
});
const landscape = (id, label, note) => ({
  ...byId.get(id), variant:'landscape', landscape:true, phoneSize:[568,320], label, note
});
const lessonSpin = (id, label, note) => ({
  ...narrow(id,note), variant:'spin', label,
  async run(ctx) {
    await byId.get(id).run(ctx);
    await ctx.wait('#obcall');
    ctx.click('#spinbtn');
    await ctx.wait('#pad');
  }
});
const railShot = {
  ...byId.get('spin-angle-jump'), variant:'rail', label:'35° · Spin closed', target:'.cue-raised',
  note:'Close to the rail, the cue ball and 35° badge stay visible after Spin closes. Tap the cue ball on the phone to reopen Spin.',
  async run({p:{controller:c},click,wait}) {
    const shot = createController({game:'drill',seed:1}).snapshot();
    shot.balls.find(b => !b.id).x = .9 * c.model().params.L;
    c.restore(shot);
    c.setElevation(35);
    await wait('.cue-raised:not([hidden])');
    click('#spinbtn');
    await wait('#pad');
    click('#spinbtn');
  }
};
const extraStates = new Map([
  ['#obsetup',[narrow('setup-stop','Selecting a drill removes the opponent and match length rows. Scroll through the tiles with the footer in view.')]],
  ['#settings',[narrow('equipment','Compare the compact phone insets with the wider Equipment layout on desktop.')]],
  ['#keyhelp',[narrow('settings-keys','Descriptions stack below their keys on upright phones. Scroll up on the phone to see the touch gestures.')]],
  ['#cuecard tr.hand',[narrow('rack-game','Find the cue in hand and compare its measurements against the other rows at the narrowest width.')]],
  ['#obcall',[
    narrow('lesson-held','A connected keyboard shows the held arrow in both the lesson text and the input strip.'),
    lessonSpin('lesson-draw','Lesson 4 · Spin open','Choose Draw on the phone. Check that the lesson and Choose a game remain in view.'),
    lessonSpin('lesson-angle','Lesson 5 · Spin open','Use the dial or choose Raise to 40°. The lesson actions should stay clear of Spin.'),
    landscape('lesson-draw','Lesson 4 · landscape','Follow the touch instructions to set Draw. Widen the phone to compare the same lesson at 844 px.'),
    landscape('lesson-angle','Lesson 5 · landscape','Follow the touch instructions to raise the cue. Compare the dial with the desktop layout.')
  ]],
  ['#shot',[narrow('spin-angle-jump','At 35° the jump cue is active. Check that you can read the stop shot instructions and see the cue ball with the spin panel open.')]],
  ['#push',[
    {...narrow('push-available','On the phone, Push out sits above the toolbar while the controls show. Tap Push out to declare it.'),label:'Available · 320 px'},
    {...narrow('push-armed','Check the toolbar and Push out stay apart with the button on. Tap again to cancel.'),label:'Armed · 320 px'}
  ]],
  ['#replay',[narrow('replay-seek-500','Replay is paused halfway through a break. Compare the space on each side of the replay controls. Resize the phone to check both widths.')]],
  ['#scoreline',[narrow('score-trays','Seven balls sit under each player. The phone uses dots to fit both groups below the names.')]],
  ['#status',[{
    ...narrow('ref-scratch','With Controls open, the ruling sits below the score. Close Controls on the phone to see the ruling on its own.'),
    run:ctx => withControls(ctx,'ref-scratch')
  }]],
  ['#choicecard',[
    narrow('choice-straight','Check how the two-point penalty wraps above the actions in 14.1.'),
    landscape('choice-straight','14.1 · landscape','Compare the breaking violation at 568 and 844 px. Both decisions should stay in reach as you read the ruling.')
  ]],
  ['#endcard',[narrow('result-match','Compare the final score and match stats. Scroll the card to reach the remaining actions on a short phone.')]],
  ['.writeup-link', [
    linkPreview('hover','Hover','.writeup-link','hover','Hover thickens the underline on desktop.'),
    keyboard(articleLink,'.writeup-link','An amber underline marks keyboard focus on desktop.'),
    linkPreview('press','Pressed','.writeup-link','active','The text turns amber before the link moves to the page below the game on desktop.')
  ]],
  ['#sharelink',copyStates('replay-refused','#sharelink')],
  ['#logtext',copyStates('log-manual','#logtext')],
  ['#scrub',[
    scrubPreview('hover','Hover','#scrub','hover','The thumb and track brighten under the desktop pointer. The phone stays at rest.'),
    keyboard('replay-seek-500','#scrub','The ring follows the thumb. Use the arrow keys to seek.'),
    scrubPreview('drag','Dragging','#scrub','active','The thumb and elapsed part of the track turn amber during a drag. The clock reads halfway through the recording.')
  ]],
  ['#power',[keyboard('power-medium','#power','The ring follows the vertical track. Compare the power reading with the height of the fill.')]],
  ['#angle',[keyboard('spin-angle-jump','#angle','The focus arc follows the dial. The jump band stays visible.')]],
  ['#table',[
    keyboard('aim-straight','#table','The table takes keyboard focus. Use the arrow keys to aim and load power.'),
    {...narrow('aim-place','The cue ball sits low on the phone, with no button over the table. Tap the ball to open Spin.'),
      target:'#table', variant:'controls', label:'Break · cue ball low on the phone',
      run({p:{controller:c}}) {
        const {L,W} = c.model().params;
        c.beginPlace(...c.cuePos());
        c.dragCue(.09*L,.2*W);
        c.endPlace();
      }},
    railShot
  ]],
  ['#pad',[
    keyboard('spin-draw-2','#pad','The ring surrounds the cue ball while either tip control has focus.'),
    previewFor('spin-draw-2')('hover','Hover','#sbwrap','hover',
      'The pointer reveals the angle marks on desktop. Swipe with two fingers to reveal them on the phone.')
  ]],
  ['.pmark.on',[previewFor('aim-called')('hover','Hover','.pmark:not(.on)','hover',
    'Hover over a second pocket on desktop. The amber ring stays on the called pocket until the call changes.')]],
  ['#obcall kbd.hit',[
    previewFor('lesson',ctx => ctx.p.onboarding.view.setDevice('keys'))('released','Released','#obcall kbd',null,
      'Hold the left arrow and release it. The key changes in the lesson and the input strip together.')
  ]],
  [longer, [
    ...buttonLooks('setup',longer),
    previewFor('setup-straight',ctx => ctx.click(shorter))('minimum','14.1 · 25 points',shorter,null,
      'At 25 points Shorter is unavailable. Choose Longer to return to 50 points.'),
    previewFor('setup-straight',ctx => { ctx.click(longer); ctx.click(longer); })('maximum','14.1 · 150 points',longer,null,
      'At 150 points Longer is unavailable. Choose Shorter to return to 100 points.')
  ]],
  ['#raisecue',buttonLooks('spin-angle-jump','#raisecue')],
  ['#morepower',[
    ...buttonLooks('power-medium','#morepower'),
    previewFor('power-medium',fineOn)('fine','Fine pull on','#morepower',null,
      'The power reading includes the Fine pull multiplier. The buttons still change power in 10% steps.'),
    powerTray,
    {...tray('narrow','Narrow phone · 320 px','#morepower',null,
      'The power reading moves above the two columns of buttons on the narrow phone.'),narrow:true}
  ]],
  ['[data-skip=ArrowRight]',buttonLooks('replay-seek-500','[data-skip=ArrowRight]')],
  ['#moremenu',menuStates],
  ['#gamebar',toolbarStates],
  ['[data-opp] input:checked', [
    opponentPreview('hover','Hover','[data-opp=strong] input','hover','Strong shows hover on desktop. Club stays selected on both devices.'),
    opponentPreview('focus','Keyboard focus','[data-opp=club] input','focus-visible','The group has one keyboard stop. Use the arrow keys to change opponents.'),
    opponentPreview('press','Pressed','[data-opp=strong] input','active','Preview a press on Strong before the selection changes from Club.'),
    opponentPreview('selected-press','Selected · pressed','[data-opp=club] input','active','Pressing Club again keeps the same opponent.')
  ]],
  ['.rates [aria-pressed=true]', [
    speedPreview('hover','Hover','[data-rate="1"]','hover','Hover highlights 1× on desktop. The replay stays paused at ½×.'),
    speedPreview('focus','Keyboard focus','[data-rate="1"]','focus-visible','Focus can move to 1× while ½× stays selected. Enter or Space sets the speed.'),
    speedPreview('press','Pressed','[data-rate="1"]','active','Preview a press on 1× before the speed changes.'),
    speedPreview('selected-press','Selected · pressed','[data-rate="0.5"]','active','Pressing ½× again keeps the speed and the current frame.')
  ]],
  ['.settabs [aria-selected=true]', [
    tabPreview('hover','Hover','#tab-gear','hover','Equipment shows hover on desktop. Touch keeps the resting face.'),
    tabPreview('focus','Keyboard focus','#tab-play','focus-visible','The ring follows the track. Use the arrow keys to change the active panel.'),
    tabPreview('press','Pressed','#tab-gear','active','Preview the press on Equipment while Play is still open. Choose any tab to switch panels.'),
    tabPreview('selected-press','Selected · pressed','#tab-play','active','Holding Play keeps its panel open.')
  ]],
  ['#pockets', [tablet('equipment')]],
  ['#cloth', [tablet('equipment')]],
  ...['#cue-break','#cue-jump','#cue-game','#cue-straight'].map(q => [q,[tablet('cues')]]),
  ['#placecue', [
    {...placement, variant:'placing', label:'Free placement · full bleed'},
    {...placement, variant:'standard', label:'Free placement · standard', standard:true}
  ]],
  ['#choiceshow', [{
    ...byId.get('choice-hidden'), variant:'controls', label:'Choice hidden · Controls open',
    note:'Read both names and the score, then tap Show choices to bring the card back.',
    run:ctx => withControls(ctx,'choice-hidden')
  }]],
  ['#endundo', [{
    ...byId.get('result-restored'), variant:'controls', label:'Result reopened · Controls open',
    note:'Undo the winning shot. On a narrow phone the aim buttons stay out of the way until the result closes.',
    async run(ctx) {
      await withControls(ctx,'result-hidden');
      ctx.click('#endshow');
    }
  }]]
]);

// Long rows get the full width above their pair of native-size examples.
const wide = new Set(['Opponent','Tab strip','Game log','Welcome card','Input strip','Game selection dialog',
  'Settings dialog','Lessons dialog','Record dialog','Settings header','Log feedback','Aim key','Key list','Rails','Castings','Experience',
  'Cue metrics','Game controls','Key legend','Table','Aim lines','Score','Choice card','Result card']);

export function componentGallery(game) {
  const group = $('component-group'), search = $('component-search'), clear = $('component-clear');
  const gallery = $('by-control'), phone = $('component-phone'), devices = $('component-devices');
  const shortcuts = new Map(), rows = [];
  const index = $('component-index'), examples = $('component-examples');
  let selected = '';
  const types = new WeakMap();
  const families = new Map(Object.keys(componentIndex).map(name => ['#component-' + componentSlug(name),name]));
  function filterByName(name) {
    selected = name;
    search.value = group.value = '';
    filter();
    examples.focus({preventScroll:true});
    examples.scrollIntoView();
  }
  for (const name of Object.keys(componentIndex)) {
    const item = node('li'), button = node('button',name);
    button.setAttribute('aria-controls','by-control');
    button.onclick = () => {
      filterByName(selected === name ? '' : name);
      history.replaceState(null,'',selected ? '#component-' + componentSlug(selected) : '#component-examples');
    };
    item.append(button);
    index.append(item);
  }
  for (const [family,members] of components) {
    group.add(new Option(family,family));
    const block = node('div'), heading = node('h3',family);
    block.dataset.group = family;
    heading.append(node('span',members.length));
    block.append(heading);
    gallery.append(block);
    for (const [label,target,keys,specimen,phoneSource=false] of members) {
      const ids = keys.split(' '), card = node('article'), info = node('div');
      card.id = componentId(family, label);
      card.classList.toggle('wide',wide.has(label));
      info.className = 'component-info';
      const title = node('h4'), link = node('a',label);
      title.append(link);
      info.append(title);
      const note = guidance.get(label);
      if (note) info.append(node('p',note));
      const items = ids.map(id => {
        const state = byId.get(id);
        if (target === '.writeup-link') return articleLink;
        if (target === '#scrub' && id === 'replay-invalid') {
          return {...state,label:'Unavailable · unreadable link',note:'An unreadable link leaves replay closed. The game shows a message while the scrubber is hidden.'};
        }
        if (target === '#angle' && id === 'spin-stop-1') return {...state,label:'Lower limit',note:'At 0° the cue is level. Raise the cue to move the dial away from its lower limit.'};
        if (componentIndex.Stepper.includes(label) && stepLimits.has(id)) {
          const [selector,title,note = state.note] = stepLimits.get(id);
          return {...state,selector,label:title,note};
        }
        return disabledButtons.get(target) === id ? {...state,label:'Disabled · ' + state.label} : state;
      }).concat(extraStates.get(target) || [],buttonStates.get(target) || [],tiles.get(label) || []);
      const variants = node('details'), list = node('div');
      variants.append(node('summary',items.length === 1 ? '1 state' : items.length + ' states'),list);
      for (const item of items) {
        const a = node('a',item.label);
        a.href = '#state-' + item.id + '/' + componentSlug(label) + (item.variant ? '/' + item.variant : '');
        // Keep scripted focus out of the pair so only the keyboard preview
        // starts with a focus ring.
        shortcuts.set(a.hash,{...item,fixedSize:!!item.phoneSize,selector:item.selector || target,fragment:a.hash,component:label,
          card:card.id,keepFocus:item.keepFocus || target === '#gamebar' || label === 'Tab strip' || componentIndex['Segmented control'].includes(label)});
        list.append(a);
        if (item === items[0]) link.href = a.href;
      }
      info.append(variants);
      const cells = [node('div'),node('div')];
      for (const cell of cells) cell.className = 'sample';
      card.append(info,...cells);
      block.append(card);
      const selector = specimen || target;
      const example = target === '#moremenu' ? menuOpen : byId.get(ids[0]);
      const phoneExample = label === 'Power steps' ? powerTray : label === 'Score' ? byId.get('score-trays') : example;
      const row = {label,selector,target,example,phoneExample,phoneSource,cells};
      rows.push(row);
      const names = Object.keys(componentIndex).filter(name => componentIndex[name].includes(label));
      types.set(card,names);
      card.dataset.search = [family,label,...names,target,keys,note,controlNames(game,target),
        ...items.map(item=>item.label)].join(' ').toLowerCase();
      mountSample(cells[0],row,'desktop');
    }
  }
  phone.onchange = () => {
    for (const item of shortcuts.values()) {
      if (!item.fixedSize) item.phoneSize = phoneSize(item.narrow || phone.value === '320',item.landscape);
    }
    for (const row of rows) mountSample(row.cells[1],row,phone.value === '320' ? 'compact' : 'phone');
  };
  phone.onchange();
  for (const button of devices.children) button.onclick = () => {
    gallery.dataset.mode = button.dataset.mode;
    phone.disabled = button.dataset.mode === 'desktop';
    for (const item of devices.children) item.ariaPressed = String(item === button);
  };
  $('component-guides').onchange = e => gallery.classList.toggle('guides',e.target.checked);
  function filter() {
    const term = search.value.trim().toLowerCase();
    for (const button of index.querySelectorAll('button')) button.ariaPressed = String(selected === button.textContent);
    const heading = examples.querySelector('h3');
    heading.textContent = selected || 'Live examples';
    if (selected) heading.id = 'component-' + componentSlug(selected);
    else heading.removeAttribute('id');
    let shown = 0;
    for (const block of gallery.children) {
      const match = !group.value || group.value === block.dataset.group;
      let count = 0;
      for (const card of block.querySelectorAll('article')) {
        const included = !selected || types.get(card).includes(selected);
        card.hidden = !included || !match || !card.dataset.search.includes(term);
        if (!card.hidden) count++;
      }
      block.hidden = !count;
      block.querySelector('h3 span').textContent = count;
      shown += count;
    }
    clear.hidden = !selected && !term && !group.value;
    $('component-count').textContent = (clear.hidden ? shown : shown + ' of ' + rows.length) + ' examples';
  }
  search.oninput = group.onchange = filter;
  function reset() {
    selected = search.value = group.value = '';
    filter();
  }
  clear.onclick = () => {
    if (families.has(location.hash)) history.replaceState(null,'','#component-examples');
    reset();
    search.focus();
  };
  addEventListener('hashchange', () => {
    const name = families.get(location.hash);
    if (name) return filterByName(name);
    const card = $(location.hash.slice(1));
    if (card?.hidden && gallery.contains(card)) {
      reset();
      card.scrollIntoView();
    }
  });
  selected = families.get(location.hash) || '';
  filter();
  return shortcuts;
}
