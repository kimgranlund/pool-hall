// Shared by the gallery, state shortcuts and guide search. Existing links
// include trailing punctuation converted to a hyphen (for example 40°).
// Keep both card and state links stable when a control gets a new label.
const controlSlugs = new Map([
  ['Choose a game', 'skip-to-a-game'],
  ['Copy game log', 'copy-log'],
  ['Shot prediction', 'aim-preview'],
  ['Pocket widths', 'pockets'],
  ['Copy shot link', 'share'],
  ['Hide choices', 'hide-choice'],
  ['Show choices', 'show-choice'],
  ['Result settings', 'change-game']
]);
export const componentSlug = text => controlSlugs.get(text) ?? text.toLowerCase().replace(/[^a-z0-9]+/g, '-');
export const componentId = (family, label) => 'component-' + componentSlug(family) + '-' + componentSlug(label);

// Label, inspection target, states (the first is the default), optional preview
// container and phone source. Keep the control itself selected inside a group.
export const components = [
  ['Buttons and fields', [
    ['Welcome action', '[data-ob=begin]', 'welcome welcome-back'],
    ['Choose a game', '#obwelcome [data-ob=skip]', 'welcome welcome-back'],
    ['Device hints', '[data-ob=device]', 'welcome welcome-keys', '.obdev'],
    ['Settings', '#settingsbtn', 'play-standard'],
    ['Game', '#game', 'settings-play play-drill play-goal'],
    ['Sound', '#sound', 'view-sound view-muted', '.ui-switch:has(#sound)'],
    ['Opponent', '[data-opp] input:checked', 'setup setup-eight setup-ten setup-bank', '.obseg', true],
    ['Match stepper', '[data-len="1"]', 'setup setup-one setup-bank setup-straight', '.obstepper'],
    ['Tab strip', '.settabs [aria-selected=true]', 'settings-play equipment settings settings-controls', '.settabs', true],
    ['Selected link', '#sharelink', 'replay-refused'],
    ['Game log', '#logtext', 'log-manual', '#logtext', true],
    ['Scrubber', '#scrub', 'replay-seek-500 replay-seek-0 replay-seek-1000 replay-playing replay-invalid']
  ]],
  ['Welcome and lessons', [
    ['Welcome card', '#obwelcome', 'welcome welcome-back welcome-keys'],
    ['Welcome full screen', '#obfull', 'welcome welcome-back', '.set:has(#obfull)'],
    ['Pool hall ambience', '#welcome-room', 'welcome welcome-back', '.set:has(#welcome-room)'],
    ['Lesson callout', '#obcall', 'lesson lesson-shoot lesson-power lesson-draw lesson-angle lesson-call lesson-held lesson-running lesson-miss lesson-done'],
    ['Input strip', '#obstrip', 'lesson lesson-held lesson-running', '#obstrip', true],
    ['Lesson keys', '#obcall kbd.hit', 'lesson-held', '#obcall .obrows'],
    ['Show me', '[data-ob=showme]', 'lesson-miss'],
    ['Raise to 40°', '[data-ob=raise]', 'lesson-angle'],
    ['Place and call', '[data-ob=place]', 'lesson-call', '.call-steps'],
    ['Skip lesson', '#obcall [data-ob=skip]', 'lesson lesson-shoot lesson-miss'],
    ['Target ring', '.drillring', 'lesson-power']
  ]],
  ['Game shelf', [
    ['Game selection dialog', '#obsetup', 'setup setup-eight setup-stop', '.obpanel'],
    ['Game tiles', '.tile[aria-pressed=true]', 'setup setup-eight setup-ten setup-straight setup-one setup-bank setup-daily setup-stop setup-cut setup-lineup'],
    ['Drill tiles', '.tile[aria-pressed=true]', 'setup-stop setup-cut setup-lineup'],
    ['Setup ambience', '#setup-room', 'setup', '.set:has(#setup-room)', true],
    ['Table size for the match', '#obsize', 'setup setup-eight', '#obsize'],
    ['More options', '[data-ob=more]', 'setup'],
    ['Back to table', '[data-ob=back]', 'setup'],
    ['Start', '[data-ob=start]', 'setup setup-stop']
  ]],
  ['Settings', [
    ['Settings dialog', '#settings', 'settings-play equipment settings settings-controls'],
    ['Settings header', '.sethead', 'settings-play equipment settings settings-controls', '.sethead', true],
    ['Done', '#closesettings', 'settings-play equipment settings settings-controls'],
    ['Race to', '#race', 'settings-play play-race play-goal'],
    ['Points', '#goal', 'play-goal'],
    ['Table size', '#tablesize', 'settings-play'],
    ['Your level in Settings', '#level', 'settings-play'],
    ['Player 2', '#p2', 'settings-play play-computer'],
    ['Table of the day', '#dailyrow', 'settings-play play-daily'],
    ['Play the day', '#dailybtn', 'settings-play play-daily'],
    ['Share from Settings', '#dailyshare', 'play-daily'],
    ['Day result to copy', '#dailytext', 'play-daily-copy', '#dailytext', true],
    ['Open lessons', '#lessonsbtn', 'settings-play'],
    ['Lessons dialog', '#lessonlist', 'lesson-list'],
    ['Back to Play', '#lessonsback', 'lesson-list'],
    ['Start all lessons', '#lessonsall', 'lesson-list'],
    ['Practice alone', '#drillsbtn', 'lesson-list', '.set:has(#drillsbtn)'],
    ['Start one lesson', '[data-start-lesson]', 'lesson-list', '.set:has([data-start-lesson])'],
    ['Open your record', '#recordbtn', 'settings-play'],
    ['Record dialog', '#recordpage', 'record-page'],
    ['Back from the record', '#recordback', 'record-page'],
    ['Record opponent', '#recordagainst', 'record-page'],
    ['Record results', '#recordsum', 'record-page'],
    ['Copy game log', '#logbtn', 'settings-play log-copied log-manual'],
    ['Log feedback', '#lognote', 'log-copied log-manual', '#lognote', true],
    ['Retry log', '#retrylog', 'log-manual'],
    ['Shot prediction', '#previewlen', 'settings view-off view-full'],
    ['Aim guide', '#guide', 'settings view-off', '.ui-switch:has(#guide)'],
    ['Aim key', '.aim-key', 'settings view-off view-full', '.aim-key', true],
    ['Trace', '#trace', 'view-trace settings', '.ui-switch:has(#trace)'],
    ['Dots', '#spots', 'settings view-full', '.ui-switch:has(#spots)'],
    ['Playback', '#speed', 'view-speed settings'],
    ['Pool hall ambience', '#room', 'view-muted view-sound', '.ui-switch:has(#room)'],
    ['Volume', '#volume', 'view-sound view-muted'],
    ['Test strike', '#teststrike', 'view-sound view-muted'],
    ['Phone layout', '#bleedset', 'settings view-bleed', '.ui-switch:has(#bleedset)', true],
    ['Full screen switch', '#playerset', 'view-menu', '.ui-switch:has(#playerset)', true],
    ['Key list', '#keyhelp', 'settings-controls settings-keys'],
    ['Touch help', '#touchhelp', 'settings-controls', '#touchhelp', true]
  ]],
  ['Equipment', [
    ['Pocket widths', '#pockets', 'equipment equipment-tight'],
    ['Cloth', '#cloth', 'equipment equipment-tight'],
    ['Finish sample', '.finish-sample', 'equipment equipment-rails equipment-metal'],
    ['Rails', '#railfin', 'equipment equipment-rails'],
    ['Castings', '#metal', 'equipment equipment-metal'],
    ['Ball set', '#set', 'equipment equipment-balls'],
    ['Cue rack', '#cueseat', 'cues cues-second'],
    ['Experience', '#xpline', 'cues cues-unlocked', '#xpline', true],
    ['Cue rating', '#rating-break', 'cues cues-unlocked'],
    ['Break cue', '#cue-break', 'cues cues-unlocked'],
    ['Jump cue', '#cue-jump', 'cues cues-jump'],
    ['Playing cue', '#cue-game', 'cues cues-game'],
    ['14.1 cue', '#cue-straight', 'cues cues-straight'],
    ['Cue metrics', '#cuecard tr.hand', 'rack-break rack-game rack-jump rack-straight', '#cuecard']
  ]],
  ['Toolbar', [
    ['Game controls', '#gamebar', 'toolbar play-ring play-menu play-standard play-more play-hidden play-running play-speed-05 replay-seek-500 replay-stopped'],
    ['Menu button', '#menubtn', 'play-ring', '#menubtn', true],
    ['Menu', '#gamemenu', 'play-menu', '#gamemenu', true],
    ['New game from the Menu', '[data-menu=new]', 'play-menu', '[data-menu=new]', true],
    ['Table of the day from the Menu', '[data-menu=daily]', 'play-menu', '[data-menu=daily]', true],
    ['Practice from the Menu', '[data-menu=practice]', 'play-menu', '[data-menu=practice]', true],
    ['Table photo from the Menu', '[data-menu=photo]', 'play-menu', '[data-menu=photo]', true],
    ['Record from the Menu', '[data-menu=record]', 'play-menu', '[data-menu=record]', true],
    ['Settings from the Menu', '[data-menu=settings]', 'play-menu', '[data-menu=settings]', true],
    ['Controls button', '#ctrlbtn', 'choice-hidden', '#ctrlbtn', true],
    ['Tap hint', '#taphint', 'play-hint', '#taphint', true],
    ['Full screen', '#fullbtn', 'play-standard'],
    ['More', '#morebtn', 'play-standard play-more', '#morebtn', true],
    ['More menu', '#moremenu', 'play-more'],
    ['Spin', '#spinbtn', 'toolbar spin-follow-1'],
    ['Nudge left / right', '#nudgel', 'toolbar aim-fine', '.nudge'],
    ['Ask a pro', '#askbtn', 'toolbar play-more play-running'],
    ['The pro\'s plays', '#proplays [aria-pressed=true]', 'play-pro', '#proplays'],
    ['Coach', '#coachbtn', 'coach'],
    ['Coach, top corner', '#coachtop', 'play-menu', '#coachtop', true],
    ['Coach from the Menu', '[data-menu=coach]', 'play-menu', '[data-menu=coach]', true],
    ['Coach’s chat', '#agent', 'coach'],
    ['Show the coach a table', '#agenttable', 'coach', '#agenttable', true],
    ['Your level, to the coach', '#agentlevel', 'coach', '#agentstart'],
    ['Pictures to send', '#agentpics', 'coach', '#agentform', true],
    ['Ask the coach', '#agentbox', 'coach', '#agentform'],
    ['Read a table photo', '#photobtn', 'photo-send', '#photobtn', true],
    ['Keys', '#keysbtn', 'play-more play-keys'],
    ['Key legend', '#legend', 'play-keys'],
    ['How to play', '.writeup-link', 'welcome'],
    ['Speed', '#speedbtn', 'play-speed-05 play-speed-1 play-speed-025 play-speed-01'],
    ['Copy shot link', '#sharebtn', 'replay-ready play-more'],
    ['Restart', '#restart', 'play-more play-running play-restart'],
    ['Undo', '#undo', 'play-both toolbar play-restart play-undo'],
    ['Redo', '#redo', 'play-both toolbar play-undo play-redo']
  ]],
  ['Photo layout', [
    ['Photo dialog', '#photosend', 'photo-send'],
    ['Photo message', '#photosay', 'photo-send'],
    ['Photo steps', '#photosteps', 'photo-steps'],
    ['Choose a photo', '#photopick', 'photo-send'],
    ['Photo file', '#photofile', 'photo-send', '#photosend'],
    ['Read the photo again', '#photoretry', 'photo-send', '#photosend'],
    ['Table size in a photo', '#photosize', 'photo-send', '#photosend'],
    ['No ball out of view', '#photoall', 'photo-send', '#photosend'],
    ['Add a ball out of view', '#photosome', 'photo-send', '#photosend'],
    ['Close photo dialog', '#photostop', 'photo-send'],
    ['Table photo', '#layoutphoto', 'photo-check', '#layoutstage'],
    ['Photo table', '#layoutstage', 'photo-check photo-pick'],
    ['Ball numbers', '#layoutnumbers', 'photo-pick photo-check'],
    ['Move picked ball', '[data-arrow=ArrowRight]', 'photo-pick', '#layoutnudge'],
    ['Approve ball', '#layoutok', 'photo-pick'],
    ['Remove ball', '#layoutremove', 'photo-pick'],
    ['Balls missing', '#layoutmissing', 'photo-check'],
    ['Add a ball', '#layoutadd', 'photo-check'],
    ['Photo table size', '#layoutsize', 'photo-check', '#layoutcheck'],
    ['Start over', '#layoutreset', 'photo-check'],
    ['Close photo layout', '#layoutclose', 'photo-check photo-pick'],
    ['Undo correction', '#layoutundo', 'photo-check photo-pick'],
    ['Confirm layout', '#layoutconfirm', 'photo-check photo-pick'],
    ['Photo layout message', '#layoutsay', 'photo-check photo-pick']
  ]],
  ['Photo page', [
    ['Photo page table', '#pagestage', 'page-check page-game'],
    ['Conversation line', '#pageline', 'page-check page-game'],
    ['Leave the photo', '#pageback', 'page-send page-check'],
    ['Likely balls', '#pagepop', 'page-check'],
    ['Photo page panel', '#pagefoot', 'page-game page-send page-balls'],
    ['Table advisor', '#pagechat', 'page-chat'],
    ['Table question', '#pagebox', 'page-chat', '#pageform'],
    ['Ask about the table', '#pagego', 'page-chat', '#pageform'],
    ['Enlarge the photo', '#pagephoto', 'page-check', '#pagestage'],
    ['Camera photo', '#pagetake', 'page-send', '#pagefoot'],
    ['Saved photo', '#pagechoose', 'page-send', '#pagefoot']
  ]],
  ['Plays', [
    ['Plays table', '#playsstage', 'plays-ask'],
    ['Plays message', '#playssay', 'plays-ask plays-wait'],
    ['Comparison steps', '#playssteps', 'plays-wait'],
    ['How this was worked out', '#playshow summary', 'plays-chat', '#playshow'],
    ['Watch shot by shot', '#watchstart', 'plays-chat', '#plays'],
    ['Watch the shot before', '#watchback', 'plays-chat', '#plays'],
    ['Watch it again', '#watchagain', 'plays-chat', '#plays'],
    ['Watch another shot', '#watchnext', 'plays-chat', '#plays'],
    ['Which game', '#playsgame', 'plays-fouls'],
    ['Your balls', '#playsgroup', 'plays-ask'],
    ['Your level', '#playsskill', 'plays-ask'],
    ['Cue ball in hand', '#playshand', 'plays-ask'],
    ['Your fouls', '#playsmine', 'plays-fouls'],
    ['Their fouls', '#playstheirs', 'plays-fouls'],
    ['Back to the balls', '#playsback', 'plays-ask plays-wait'],
    ['Compare, stop or play', '#playsgo', 'plays-ask plays-wait'],
    ['Questions to start with', '#playschatstart', 'plays-chat', '#playschat'],
    ['Your question', '#playschatbox', 'plays-chat', '#playschatform'],
    ['Ask or stop', '#playschatgo', 'plays-chat', '#playschatform'],
    ['Shoot or reset', '#photoshoot', 'plays-shot', '#photobar'],
    ['Other plays', '#photoplays', 'plays-shot', '#photobar'],
    ['Back to match', '#photoleave', 'plays-shot', '#photobar'],
    ['Leave the practice', '#practiceback', 'plays-try'],
    ['Practice line', '#practiceline', 'plays-try'],
    ['Practice buttons', '#practicefoot', 'plays-try']
  ]],
  ['Aim and stroke', [
    ['Table', '#table', 'aim-straight aim-cut aim-clean aim-preview-off aim-preview-short aim-preview-full aim-fine'],
    ['Aim lines', '.guide.nothrow', 'aim-cut aim-straight aim-rail aim-fine', '#table'],
    ['Ghost ball', '.ghost', 'aim-straight aim-cut aim-wrong aim-rail'],
    ['Place cue ball', '#placecue', 'aim-place ref-scratch ref-kitchen'],
    ['Call ball', '#callball', 'aim-call aim-called'],
    ['Call ring', '.callring', 'aim-called aim-call'],
    ['Pocket marker', '.pmark.on', 'aim-called choice-hidden'],
    ['Spin panel', '#shot', 'spin-draw-2 spin-angle-jump spin-offset'],
    ['Tip pad', '#pad', 'spin-draw-2 spin-stop-1 spin-draw-1 spin-offset spin-swipe', '#sbwrap'],
    ['Angle dial', '#angle', 'spin-angle-jump spin-angle-break spin-angle-low spin-angle-high spin-stop-1 spin-angle-limit', '#sbwrap'],
    ['Angle steps', '#raisecue', 'spin-angle-jump spin-stop-1 spin-angle-limit', '.angle-steps'],
    ['Named spins', '#quick [aria-pressed=true]', 'spin-draw-2 spin-stop-1 spin-draw-1 spin-follow-1 spin-follow-2 spin-left-1 spin-left-2 spin-right-1 spin-right-2', '#quick', true],
    ['Tip reading', '#tipv', 'spin-draw-2 spin-offset spin-stop-1'],
    ['On-table controls', '.pod', 'power-pod-spin power-pod-angle power-pod-power'],
    ['Power bar', '#power', 'power-medium power-empty power-soft power-firm power-power power-break', '.powrow'],
    ['Power steps', '#morepower', 'power-medium power-empty power-break', '#stroke-actions', true],
    ['Pull to shoot', '#pullbtn', 'play-ring', '#pullbtn', true],
    ['Shot ring', '#ringspin', 'play-ring play-ring-spin', '#shotring', true],
    ['Fine pull', '#finepull', 'power-medium power-empty'],
    ['Shoot', '#shoot', 'power-medium power-empty power-break']
  ]],
  ['Replay and sharing', [
    ['Replay', '#replaybtn', 'replay-ready toolbar replay-playing replay-stopped replay-trace'],
    ['Replay controls', '#replay', 'replay-seek-500 replay-playing replay-link replay-refused'],
    ['Pause and resume', '#replaypause', 'replay-seek-500 replay-playing'],
    ['Replay time', '#replaytime', 'replay-seek-500 replay-seek-0 replay-seek-1000', '.replay-time'],
    ['Replay steps', '[data-skip=ArrowRight]', 'replay-seek-500 replay-seek-0 replay-seek-1000 replay-playing', '.replay-steps'],
    ['Speed segments', '.rates [aria-pressed=true]', 'replay-seek-500 replay-seek-0 replay-seek-1000', '.rates'],
    ['Link feedback', '#sharenote', 'replay-refused replay-link replay-copy replay-invalid'],
    ['Copy shot link from Replay', '#replayshare', 'replay-playing', '#replayshare', true],
    ['Retry copy', '#retryshare', 'replay-refused'],
    ['Dismiss', '#dismissshare', 'replay-refused replay-copy replay-invalid']
  ]],
  ['Score and referee', [
    ['Score', '#scoreline', 'score-nine score-eight score-ten score-straight score-bank score-pocket score-winner score-stop score-cut score-lineup score-daily', '#scoreline', true],
    ['Player and turn dot', '#p0', 'score-nine score-groups score-bank score-pocket score-winner'],
    ['Trays and dots', '.gully', 'score-trays score-groups'],
    ['Potted balls', '#p0 .pot', 'score-trays score-groups', '#p0 .pot', true],
    ['Referee', '#status', 'ref-scratch ref-keep ref-pass ref-kitchen ref-wrong ref-no-hit ref-no-rail ref-jumped ref-illegal ref-rerack ref-dismissed'],
    ['Returned ball', '.ball[data-returned]', 'ref-jumped'],
    ['Computer thinking', '#thinking', 'ref-thinking']
  ]],
  ['Decisions and results', [
    ['Push out', '#push', 'push-available push-armed replay-refused'],
    ['Choice card', '#choicecard', 'choice choice-hidden choice-restored choice-rerack choice-push choice-call choice-straight choice-drill choice-run'],
    ['Choice buttons', '#choice button', 'choice choice-rerack choice-push choice-call choice-drill choice-run', '#choice'],
    ['Attempt count', '#attempt', 'choice-drill'],
    ['Hide choices', '#choicehide', 'choice choice-restored'],
    ['Show choices', '#choiceshow', 'choice-hidden'],
    ['Result card', '#endcard', 'result result-details result-match result-hidden result-restored result-drill result-lineup result-daily result-open result-fouls result-points-1 result-points-3'],
    ['Final score', '#endscore', 'result result-match result-open'],
    ['Match stats', '#endstats', 'result-details result result-match'],
    ['Experience earned', '#endxp', 'result-details'],
    ['Share result', '#endshare', 'result-daily'],
    ['Result to copy', '#endsharetext', 'result-daily-copy', '#endsharetext', true],
    ['Next action', '#endnext', 'result result-match result-drill result-points-3 after-undo after-next after-new after-rematch after-again after-match'],
    ['Undo shot', '#endundo', 'result result-match'],
    ['New match', '#endnew', 'result result-drill'],
    ['Result settings', '#endchange', 'result result-match'],
    ['Hide result', '#endhide', 'result result-restored'],
    ['Show result', '#endshow', 'result-hidden']
  ]]
];

// Index reusable components by their names in the live gallery. A single
// example can demonstrate more than one component.
const switches = ['Sound', 'Pool hall ambience', 'Setup ambience', 'Aim guide', 'Trace', 'Dots', 'Phone layout', 'Full screen switch'];
export const componentIndex = {
  Button: [
    'Welcome action', 'Choose a game', 'Device hints', 'Welcome full screen', 'Settings', 'Show me', 'Raise to 40°', 'Place and call',
    'Skip lesson', 'More options', 'Back to table', 'Start', 'Done', 'Copy game log', 'Retry log', 'Test strike',
    'Controls button', 'Menu button', 'New game from the Menu', 'Table of the day from the Menu', 'Practice from the Menu', 'Table photo from the Menu', 'Record from the Menu', 'Settings from the Menu', 'Copy shot link from Replay', 'Practice alone', 'Full screen', 'More', 'Spin', 'Nudge left / right', 'Ask a pro', 'Coach', 'Coach, top corner', 'Coach from the Menu', 'Show the coach a table', 'Your level, to the coach', 'Pictures to send', 'Read a table photo', 'Choose a photo', 'Photo file', 'Read the photo again', 'Table size in a photo', 'No ball out of view', 'Add a ball out of view', 'Close photo dialog', 'How this was worked out', 'Watch shot by shot', 'Watch the shot before', 'Watch it again', 'Watch another shot', 'Keys', 'Speed', 'Copy shot link',
    'Restart', 'Undo', 'Redo', 'Place cue ball', 'Call ball', 'Angle steps', 'Named spins', 'Power steps',
    'Pull to shoot', 'Shot ring', 'Fine pull', 'Shoot', 'Replay', 'Pause and resume', 'Replay steps', 'Retry copy', 'Dismiss', 'Push out',
    'Choice buttons', 'Hide choices', 'Show choices', 'Next action', 'Undo shot', 'New match', 'Result settings',
    'Hide result', 'Show result', 'Open lessons', 'Back to Play', 'Start all lessons', 'Start one lesson',
    'Open your record', 'Back from the record', 'Play the day', 'Share from Settings', 'Share result',
    'Ball numbers', 'Move picked ball', 'Approve ball', 'Remove ball', 'Add a ball', 'Photo table size', 'Start over', 'Close photo layout',
    'Undo correction', 'Confirm layout', 'Back to the balls', 'Compare, stop or play', 'Conversation line', 'Leave the photo', 'Likely balls', 'Ask about the table', 'Enlarge the photo', 'Camera photo', 'Saved photo', 'Questions to start with', 'Ask or stop', 'Shoot or reset', 'Other plays', 'Back to match', 'Leave the practice', 'Practice line'
  ],
  Callout: ['Lesson callout', 'Tap hint'],
  Card: ['Welcome card', 'Choice card', 'Result card'],
  Checkbox: switches,
  Dial: ['Angle dial'],
  Dialog: ['Menu', 'Coach’s chat', 'Game selection dialog', 'Settings dialog', 'Lessons dialog', 'Record dialog', 'Photo dialog', 'Choice card', 'Result card'],
  Indicator: ['Experience', 'Cue rating', 'Tip reading', 'Replay time', 'Player and turn dot', 'Trays and dots',
    'Potted balls', 'Computer thinking', 'Attempt count', 'Experience earned'],
  Input: ['Selected link', 'Game log', 'Your question', 'Table question', 'Ask the coach'],
  Keycap: ['Lesson keys', 'Key legend'],
  Link: ['How to play'],
  List: ['Key list', 'Touch help', 'Photo steps', 'Comparison steps'],
  Marker: ['Target ring', 'Aim lines', 'Ghost ball', 'Call ring', 'Pocket marker', 'Returned ball'],
  Menu: ['More menu'],
  Panel: ['Settings header', 'Table of the day', 'Aim key', 'Finish sample', 'Photo page panel', 'Practice buttons', 'Table advisor', 'Spin panel', 'Replay controls'],
  'Play area': ['Table', 'Tip pad', 'Photo table', 'Table photo', 'Plays table', 'Photo page table'],
  Radio: ['Opponent', 'Table size for the match', 'Which game', 'Your balls', 'Your level', 'Cue ball in hand', 'Your fouls', 'Their fouls'],
  Scoreboard: ['Score', 'Final score'],
  'Segmented control': ['Opponent', 'Table size for the match', 'Speed segments', 'The pro\'s plays'],
  Select: ['Game', 'Race to', 'Points', 'Table size', 'Your level in Settings', 'Player 2', 'Shot prediction', 'Playback', 'Volume', 'Pocket widths', 'Cloth',
    'Rails', 'Castings', 'Ball set', 'Cue rack', 'Break cue', 'Jump cue', 'Playing cue', '14.1 cue', 'Record opponent'],
  Slider: ['Scrubber', 'Power bar'],
  'Status message': ['Record results', 'Balls missing', 'Photo layout message', 'Photo message', 'Plays message', 'Log feedback', 'Link feedback', 'Referee', 'Computer thinking'],
  Stepper: ['Match stepper', 'Angle steps', 'Power steps', 'Replay steps'],
  Switch: switches,
  Table: ['Cue metrics', 'Match stats'],
  Tabs: ['Tab strip'],
  'Text area': ['Game log', 'Day result to copy', 'Result to copy'],
  Tile: ['Game tiles', 'Drill tiles'],
  Toolbar: ['Input strip', 'Game controls', 'On-table controls', 'Replay controls']
};

// Usage notes belong to the same control on both devices.
export const guidance = new Map();
function note(labels, text) {
  for (const label of labels) guidance.set(label,text);
}

note(['Lessons dialog','Open lessons','Back to Play'],
  'Open Lessons from Play. Back returns to the same tab without starting a lesson.');
note(['Start all lessons','Start one lesson'],
  'Start from Aim or choose a lesson by name. Keep progress beside the lesson title.');
note(['Record dialog','Open your record','Back from the record','Record opponent','Record results'],
  'Open the record from Play and pick an opponent to narrow it. Back returns to the same tab. A table with no results is hidden, and one sentence says so.');
note(['Read a table photo','Photo dialog','Photo message','Choose a photo','Photo file','Read the photo again','Table size in a photo','No ball out of view','Add a ball out of view','Close photo dialog'],
  'Show the button only where the page can ask Claude. A reading that is weak, or a table partly out of view, goes on after one question. Say after a failure what to do next.');
note(['Photo steps','Comparison steps','How this was worked out'],
  'Name every step from the photo to the best play. Score a step only from what it measured, and use a word where nothing was. The list under an answer says what each score counts.');
note(['Photo table','Table photo','Ball numbers','Move picked ball','Approve ball','Remove ball','Balls missing','Add a ball','Photo table size','Start over','Close photo layout','Undo correction','Confirm layout','Photo layout message'],
  'The main button steps through the balls in doubt and confirms only when none are left. On a phone the picked ball’s tools take the place of the table’s.');
note(['Plays table','Plays message','Which game','Your balls','Your level','Cue ball in hand','Your fouls','Their fouls','Back to the balls','Compare, stop or play','Shoot or reset','Other plays','Back to match'],
  'Ask only what the table cannot show. The main button compares, stops, then plays the shot shown on the photo’s table, where the bar shoots, sets the shot up again or goes back. The answer takes too long to show here: open the game with #photo to see it.');
note(['Watch shot by shot','Watch the shot before','Watch it again','Watch another shot'],
  'Play the plan on its own table, one shot at a time, from Previous, Again and Next shot. Show the aim before the cue ball leaves. Back to the plan ends it.');
note(['Coach','Coach, top corner','Coach from the Menu','Coach’s chat','Show the coach a table','Your level, to the coach','Pictures to send','Ask the coach'],
  'Show the coach only where the page can ask Claude. Opening it never touches the match. Put a photo first where there is a camera. A reply’s buttons press controls the page already has, and only the last reply’s can be pressed.');
note(['Questions to start with','Your question','Ask or stop'],
  'Show the chat only where the page can ask Claude. List the figures an answer rests on under it, with what each one counts. An answer that does not pass the check is never shown.');
note(['Photo page table','Leave the photo','Likely balls','Photo page panel','Enlarge the photo','Camera photo','Saved photo'],
  'An upright phone reads the photo, checks the balls and compares the plans on one table that fills the screen. Show a ball as its picture and name it for a screen reader. Keep the choices beside their ball, never over it. Panels with text are dark and only blurred.');
note(['Leave the practice','Practice line','Practice buttons'],
  'An upright phone practises a planned shot on the glass ring, one thing at a time. Give the player only what the step asks for and set the rest. After a try, say what was off. Never cover the ring or the cue ball.');
note(['Conversation line','Table advisor','Table question','Ask about the table'],
  'The line at the top always says the newest thing: the step under way, the question, or the plan and its rate. Tap it for the whole conversation, where the same buttons answer the same questions.');
note(['Table of the day', 'Play the day', 'Share from Settings', 'Share result', 'Day result to copy', 'Result to copy'],
  'Share is the main action once the table is cleared. Use the phone’s share sheet, then the clipboard, then a selected field to copy by hand.');
note(['Welcome action','Start'],
  'Use the ivory primary button for the next step. Keep the alternative visible beside it.');
note(['Choose a game','Back to table'],
  'A secondary button keeps the same height as the main action alongside it.');
note(['More options'],
  'The quiet button uses an underline. Start match or Start drill stays prominent.');
note(['Show me'],
  'After three misses, let the player watch an example and retry the same lesson.');
note(['Raise to 40°'],
  'The inverted button stands out against the light lesson card. Its focus ring uses the dark ink.');
note(['Settings'],
  'Use an accessible name for an icon button. Hover or keyboard focus reveals the label on desktop.');
note(['Spin'],
  'In the standard layout Spin stays selected while the panel is open. On a full-bleed phone the spin face replaces the toolbar.');
note(['Ask a pro'],
  'Available on a player’s turn in a game. It stays selected while the pro’s shot is on the table. On a phone, find it in More.');
note(['Keys'],
  'This disclosure toggles the key legend. Compare collapsed and expanded in the standard phone layout.');
note(['Restart'],
  'The toolbar and More distinguish Restart match at 0–0 from Restart drill. Wait for the balls to stop before restarting.');
note(['Replay'],
  'Replay is disabled until a shot finishes. Its icon changes to Stop while a recording plays.');
note(['Shoot'],
  'Load power to enable Shoot. At zero power the button stays in place and cannot fire.');
note(['Copy shot link'],
  'Copy last shot link uses the latest shot at the table. During playback, Copy replay link uses the open recording.');
note(['Match stats'],
  'Count balls credited to each player and shots with at least one credited ball. Show the best run in balls.');
note(['Next action'],
  'Keep the main result action full width. Show the score above it. The next breaker waits under Match details.');
note(['Opponent'],
  'Choose Person, Club, Strong or Pro. The arrow keys move the selection within the group. Each 40 px face has a 44 px target.');
note(['Match stepper'],
  'Each 40 px face has a 48 px target. At either limit the unavailable button keeps keyboard focus while the value stays put.');
note(['Tab strip'],
  'Use Left and Right to switch panels. The 48 px track keeps each target at least 44 px across, including at 320 px.');
note(['Selected link'],
  'The 48 px link field uses a 24 px corner. Text starts 18 px from its edge, including the border.');
note(['Game log'],
  'The log has 12 px of padding on every side and a 12 px corner.');
note(['Retry log'],
  'A 9 px gap separates Retry from the log and leaves space for the focus ring.');
note(['Welcome card'],
  'A 36 px corner around 24 px of padding leaves the same 12 px inner curve as Settings.');
note(['Lesson callout'],
  'A 4 px gap separates the lesson heading and instruction.');
note(['Game selection dialog'],
  'At 390 px the footer and tiles share a 24 px inset. The footer narrows its inset on smaller screens to keep three actions in reach.');
note(['Game tiles'],
  'The rack diagram identifies the game. The inset ring marks the selection while focus moves to another tile.');
note(['Drill tiles'],
  'Practice uses text alone. Selecting a drill hides the opponent and match length controls.');
note(['Done', 'Copy game log', 'Test strike'],
  'The 1 px border and 17 px padding put text on the same 18 px edge as the pickers.');
note(['Pocket widths'],
  'Keep both edges aligned with Cloth. Allow the pocket measurements to set the width of the shared column.');
note(['Cloth'],
  'Keep the cloth description with its label. When the field stacks, align its value with the label above.');
note(['Rails', 'Castings'],
  'The label starts 18 px inside the field edge, directly above the value.');
note(['Break cue', 'Jump cue', 'Playing cue', '14.1 cue'],
  'The longest cue option sets the column width for all four pickers. When stacked, the label and value share an 18 px inset.');
note(['More menu'],
  'The 840 px desktop window and upright phone both show More. On a wide desktop these actions sit directly in the toolbar. The 29 px menu corner follows the 24 px row corner, 4 px padding and 1 px border.');
note(['How to play'],
  'The text sits in a 48 px target at the bottom of the desktop column while the welcome card is open. In play it shows on keyboard focus only. The phone omits this column.');
note(['Place cue ball'],
  'The button comes with the other shot controls, so nothing sits on the table in play. Open Spin on desktop or tap bare cloth on the phone. Cancel placement stays in view until a spot is chosen.');
note(['Pocket marker'],
  'The call area extends at least 44 px across and moves inward at cropped edges. A ball directly under the press keeps priority in the extra area.');
note(['Angle dial'],
  'The focus arc follows the visible track. Tab to the dial to check clearance around the jump label.');
note(['Angle steps'],
  'Adjust the cue angle by one degree at a time. Lower stops at 0° and Raise stops at 80°.');
note(['Named spins'],
  'There are 9 px above the presets and 4 px between buttons.');
note(['Tip reading'],
  'The reading reserves three complete 14 px lines so the controls stay in place as text wraps.');
note(['Power steps'],
  'Adjust power in 10% steps. On desktop open Spin to show them. The phone tray wraps to two columns at 320 px and keeps the reading above both buttons.');
note(['Replay steps'],
  'Move a quarter second in either direction. Back stops at the first frame and Forward stops at the last.');
note(['Replay controls'],
  'The steps have 4 px of space above and below on both layouts.');
note(['Link feedback', 'Dismiss'],
  'A single 9 px gap separates the message, manual copy field and Dismiss.');
note(['Score', 'Referee'],
  'The message clears the measured score by 6 px. Tap the 8 in the full tray state and tap bare cloth to see both rows.');
note(['Push out'],
  'Leave 9 px above the copy panel. Open Copy unavailable and try Push out while the link is visible.');
note(['Show choices', 'Show result'],
  'Place the return button below the score when Controls are open. Start its text 18 px inside the edge, including the border.');
note(['Choice card'],
  'On phones, put the ruling in the prompt once. A 24 px corner and 12 px padding preserve the inner curve when the 14.1 penalty wraps.');
note(['Result card'],
  'Pair a 36 px corner with 24 px padding on desktop and 24 px with 12 px on phones. Let the card scroll on short screens.');
note(['Choice buttons'],
  'Outline buttons have a 9 px gap and 18 px text inset. The row can wrap at narrow widths.');
note(['Hide choices', 'Hide result'],
  'Close sits 7 px inside the desktop card and 6 px inside the phone card to clear the rounded corner when focused.');
note(['Undo shot'],
  'Keep the full 48 px row tappable. At 320 px, hide the raised aim buttons while the result is open.');
note(['New match', 'Result settings'],
  'Use single-line labels. New match resets the score. Settings opens the Play tab. Wrap whole buttons when space is tight.');

for (const [label,text] of Object.entries({
  'Scrubber': 'The thin track has a 44 px input box.',
  'Device hints': 'The inline Change hints action keeps a 44 px target inside the hint.',
  'The pro\'s plays': 'Best play is always first. Safety, Easier pot and Go for it show only when the pro found one. Picking one redraws the lines and changes the words.',
  'Speed segments': 'Switch between 1×, ½× and ¼× without moving the playhead. A 1 px border and 4 px inset leave 38 px faces and 44 px tall targets.',
  'Sound': 'A 30 px switch track is centred in a 48 px target.',
  'Game controls': 'Keep related actions together. On the edge-to-edge phone table a tap on bare cloth opens the shot’s ring around the finger, and the toolbar keeps to the match: Undo, Redo, Replay and Ask a pro. Opened from the Controls button, with no ring, it also has Spin and the aim pair, which sits above the row at 320 px. Turn the phone sideways for a vertical toolbar. More holds the actions that no longer fit.',
  'Game': 'The border counts toward the 18 px label edge. The 30 px caret slot leaves 9 px on each side.',
  'Settings dialog': 'The header and body provide the 24 px inset. At 370 px and below the side insets narrow to 12 px.',
  'Pull to shoot': 'Phone full bleed only. Drag from it in any direction. Its gauge fills and shows the cue ball’s speed as power loads. Desktop uses the power bar.',
  'Shot ring': 'Phone full bleed only. English, the aim arrows and speed stand round Pull to shoot, which answers whichever you use. Desktop has them in the shot controls and the toolbar.',
  'Fine pull': 'The toggle stays selected between pulls. The compact phone button reaches 44 px across and keeps its 48 px height.',
  'Table': 'The phone crops the outer rails to give the playing surface more room.',
  'Power bar': 'The desktop bar follows the cue ball centre at 55% of the column width.',
  'Potted balls': 'The dots are readouts. Their 13 px inset aligns them with the player name.',
  'Trays and dots': 'Desktop uses a tray. The phone puts dots under the player name.'
})) guidance.set(label,text);

export const absent = {
  'More': 'Desktop shows these actions directly in the toolbar.',
  'Controls button': 'Desktop keeps the toolbar in view.',
  'Tap hint': 'The hint belongs to the full-bleed phone layout.',
  'Touch help': 'The fine-pointer layout uses the key list.',
  'Keys': 'Full bleed hides Keys. Turn off Full screen in Settings, then open More.',
  'How to play': 'The upright phone hides the left column.',
  'Trays and dots': 'See Potted balls for the phone treatment.',
  'Potted balls': 'See Trays and dots for the desktop treatment.'
};
