// One finding can span several families. Sample keys are stable variant or
// family IDs. Game keys are exact shortcuts, including the starting state.
export const findings = [
  {
    id:'toolbar', title:'Toolbar hints cover the shot controls', scope:'Phone · game',
    families:['Toolbar'],
    note:'Focus Spin at 390 px. The hint covers the power labels. At 320 px hints can overlap the raised aim controls. The full-bleed bar also leaves only 0–3 px for a 5 px focus ring. Move hints clear of the controls and inset the ring at the screen edge.',
    game:[
      ['Spin','power-medium/game-controls/selected-focus'],
      ['Aim at 320 px','toolbar/game-controls/nudge-focus']
    ]
  },
  {
    id:'column', title:'The right column clips keyboard focus', scope:'Desktop · game',
    families:['Button','Stepper','Slider','Segmented control'],
    note:'Focus the replay speed or angle controls, or use Home and End on the scrubber. The scrolling column cuts off the 5 px outline and the 6 px thumb halo. Allow 6 px of clearance on both sides without shrinking the controls.',
    game:[
      ['Replay speed','replay-seek-500/speed-segments/focus'],
      ['Scrubber','replay-seek-500/scrubber/focus'],
      ['Start','replay-seek-0/scrubber'],
      ['End','replay-seek-1000/scrubber'],
      ['Replay steps','replay-seek-500/replay-steps/focus'],
      ['Angle steps','spin-angle-jump/angle-steps/focus'],
      ['Named spins','spin-draw-1/named-spins'],
      ['Pause and resume','replay-seek-500/pause-and-resume']
    ]
  },
  {
    id:'resize', title:'Text can disappear after resizing', scope:'Desktop · gallery and game',
    families:['Text area'],
    note:'Drag the bottom corner up in Chromium. Both editors can shrink to 26 px, leaving only padding and borders. Keep at least 48 px of height so one line stays visible.',
    samples:['text-area-editor','text-area-copy'],
    game:[['Game log','log-manual/game-log']]
  },
  {
    id:'actions', title:'Menu labels shift by 6 px', scope:'Desktop and phone · gallery',
    families:['Menu'],
    note:'In Actions, Zoom in and Zoom out start at 40 px. Reset zoom starts at 46 px. Centre the 22 and 28 px icons in one 28 px slot. The game’s More menu already uses equal slots.',
    samples:['menu-actions'], states:['Open','Hover','Focus','Pressed','Item disabled']
  },
  {
    id:'gap', title:'Focus rings touch the next action', scope:'Desktop and phone · gallery and game',
    families:['Stepper','Callout','Button'],
    note:'A 3 px outline with a 2 px offset crosses a 4 px gap. In the lesson at 320 px it also reaches the Skip row. Use a closer ring or a 6 px gap in tight groups. Keep the 44 px targets.',
    samples:['stepper-angle','stepper-time','stepper-percentage'], states:['Focus'],
    game:[
      ['Power steps','power-medium/power-steps/focus'],
      ['Lesson callout','lesson-call/lesson-callout'],
      ['Place and call','lesson-call/place-and-call']
    ]
  },
  {
    id:'inset', title:'Borders add 1 px to the content inset', scope:'Desktop and phone · gallery and game',
    families:['Card','Dialog','Panel'],
    note:'Content starts 25 px from the outer edge on regular surfaces and 13 px on compact ones. Count the 1 px border inside the 24 or 12 px inset so nested corners share a centre. Check the Settings side insets at 320 px too.',
    samples:['card','dialog-confirmation','panel-disclosure'],
    states:['Default','Choice','Summary','Open','Expanded','Collapsed'],
    game:[
      ['Choice card','choice/choice-card'],
      ['Welcome card','welcome/welcome-card'],
      ['Result card','result/result-card'],
      ['Settings','settings-play/settings-dialog'],
      ['Settings header','settings-play/settings-header'],
      ['Settings at 320 px','equipment/settings-dialog/narrow']
    ]
  }
];

export const gameFindings = new Map(findings.flatMap(issue =>
  (issue.game || []).map(([,path]) => ['#state-' + path,issue])));
