// One geometry check can span several families. Sample keys are stable variant or
// family IDs. Game keys are exact shortcuts, including the starting state.
export const findings = [
  {
    id:'toolbar', title:'Toolbar hints and focus', scope:'Phone · game',
    families:['Toolbar'],
    note:'Focus Spin with the power controls visible at 390 px. At 320 px, check the raised aim controls too. The hint should leave every label readable and the full focus ring should stay on screen.',
    game:[
      ['Spin','power-medium/game-controls/selected-focus'],
      ['Aim at 320 px','toolbar/game-controls/nudge-focus']
    ]
  },
  {
    id:'column', title:'Focus clearance in the shot and replay column', scope:'Desktop · game',
    families:['Button','Stepper','Slider','Segmented control'],
    note:'Use Home and End on the focused scrubber. Its 6 px halo should stay visible at either end. Check the outer edges of the replay speed and angle controls too. The scroll area extends into the gutter so the buttons keep their width.',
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
    id:'resize', title:'Minimum text area height', scope:'Desktop · gallery and game',
    families:['Text area'],
    note:'Drag the bottom corner of either text area or the game log upwards. The field stops at 48 px, leaving room for one line of text.',
    samples:['text-area-editor','text-area-copy'],
    game:[['Game log','log-manual/game-log']]
  },
  {
    id:'actions', title:'Aligned action labels', scope:'Desktop and phone · gallery and game',
    families:['Menu'],
    note:'Compare Zoom in, Zoom out and Reset zoom. The 22 and 28 px icons share a 28 px slot. Every label starts 46 px from the row edge. Open More to check the same alignment in the game.',
    samples:['menu-actions'], states:['Open','Hover','Focus','Pressed','Item disabled'],
    game:[['More menu','play-more/more-menu/open']]
  },
  {
    id:'gap', title:'Focus in tight groups', scope:'Desktop and phone · gallery and game',
    families:['Stepper','Callout','Button'],
    note:'Focus a stepper button. The 3 px ring leaves 1 px clear of its neighbour. In the lesson, focus each choice and Skip. The rings sit inside their buttons, keeping the full 44 px targets.',
    samples:['stepper-angle','stepper-time','stepper-percentage','callout-steps'], states:['Focus','Start','In progress','Complete'],
    game:[
      ['Power steps','power-medium/power-steps/focus'],
      ['Lesson callout','lesson-call/lesson-callout'],
      ['Place and call','lesson-call/place-and-call']
    ]
  },
  {
    id:'inset', title:'Content insets include the border', scope:'Desktop and phone · gallery and game',
    families:['Card','Dialog','Panel'],
    note:'Measure from the outer edge to the content. The 1 px border counts towards the 24 px regular inset or 12 px compact inset. Check the narrower side insets in Settings at 320 px.',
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
