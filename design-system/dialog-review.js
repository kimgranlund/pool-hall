// Each change links to one example and follows the shared control into every
// other affected moment. The game state recipes still own the live examples.
const play = 'settings-play play-race play-goal play-drill play-computer log-copied';
const equipment = 'cues-jump cues cues-unlocked cues-second cues-game cues-straight rack-break rack-game rack-straight rack-jump equipment equipment-tight equipment-rails equipment-metal equipment-balls';
const xp = 'result score-winner result-restored result-match result-open result-fouls';
const competitiveResults = xp + ' result-points-1 result-points-3';

export const changes = [
  {
    ids: 'lesson-call', title: 'Call a ball and a pocket',
    check: 'Aim at the 1. Choose a pocket first, then select Next ball. Check the call on the card and in the hint. Reverse the order. Aiming alone never calls the shot.'
  },
  {
    ids: competitiveResults + ' result-drill result-lineup', title: 'Restore a result with Undo',
    check: 'Read the deciding event. Choose the primary action, then select Undo on the toolbar. The original score and ruling return. Undo shot on the result card reverses the deciding shot.'
  },
  {
    ids: 'log-manual ' + play, title: 'Copy a game log',
    check: 'Check the accessible name “Copy game log”. The 500-shot limit and replay details belong to the description. On clipboard refusal, use Retry.'
  },
  {
    ids: 'lesson-draw', device: 'Desktop', title: 'Set power before shooting',
    check: 'Press S to lower the tip. Use ↑ to set power. Press Space to shoot. On a phone, pull back on the cue and release.'
  },
  {
    ids: play + ' log-manual', title: 'Reverse a restart',
    check: 'Change the race, then change Player 2. Close Settings and select Undo. The previous match returns with the new opponent still selected.'
  },
  {
    ids: 'lesson-done', title: 'Advance from Cue angle to Call',
    check: 'Check the confirmation and accessible hint before Call opens automatically. Restart the pair to repeat the transition.'
  },
  {
    ids: 'setup-one setup-bank choice choice-restored', title: 'Count games in One-pocket and Bank pool',
    check: 'Compare Games to win in Choose a game and More options. Check that the scoreboard counts games after the first win.'
  },
  {
    ids: 'settings-controls settings-keys view-bleed', device: 'Phone', title: 'Find the spin control',
    check: 'In portrait Player mode, turn on Phone layout and tap the cue ball. With Phone layout off, use Show spin, cue angle and power on the toolbar.'
  },
  {
    ids: competitiveResults + ' result-details', title: 'Read match stats by player',
    check: 'Open Match details and find Player 2’s fouls. Stats guide explains the rows. Select Rotate phone to see the same values in landscape.'
  },
  {
    ids: 'play-goal', title: 'Read the 14.1 target',
    check: 'Games to win appears once. The hint explains Open play. The points target applies to each game.'
  },
  {
    ids: 'choice-straight', title: 'Read a negative score',
    check: 'Inspect the 14.1 penalty on the scoreboard. The score and progress read “−2” and “−2 of 50”.'
  },
  {
    ids: xp + ' result-details', title: 'Keep XP with the amount',
    check: 'Open Match details. Narrow the result and check that the gain, total and next unlock each wrap with their XP unit.'
  },
  {
    ids: equipment, title: 'Compare cue ratings',
    check: 'Change the break and jump cues in Equipment. The digits have equal widths and the denominator stays in place.'
  }
];

export const forMoment = id => changes.filter(change => change.ids.split(' ').includes(id));
