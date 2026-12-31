// The 27 drawings without a game placement stay out of the game bundle.
import { icon, icons } from '../src/view/icons.js';

// Local coordinates along and across a shaft. At a right-angle
// crossing the front cue's width sets the break in the back cue.
function shaft(from,to,back=false) {
  const edge = (t,side) => {
    const width = side*(1.625-t/26);
    return [15+((back ? -t : t)+width)*Math.SQRT1_2,16+(-t+(back ? -width : width))*Math.SQRT1_2];
  };
  return [edge(from,-1),edge(to,-1),edge(to,1),edge(from,1)];
}
const collection = {
  ...icons,
  sevenFoot: icon('7-foot', 'wide', {
    lines:[[[3.75,9],[11,9]],
      [[21,9],[28.25,9]],
      [[3.75,23],[11,23]],
      [[21,23],[28.25,23]],
      [[2.5,10.25],[2.5,21.75]],
      [[29.5,10.25],[29.5,21.75]],
      [[13.25,12],[18.75,12],[15,20.5]]],
    dots:[[3.75,10.25,2.25],[28.25,10.25,2.25],[3.75,21.75,2.25],[28.25,21.75,2.25]]
  }),
  eightFoot: icon('8-foot', 'wide', {
    lines:[[[3.75,9],[11,9]],
      [[21,9],[28.25,9]],
      [[3.75,23],[11,23]],
      [[21,23],[28.25,23]],
      [[2.5,10.25],[2.5,21.75]],
      [[29.5,10.25],[29.5,21.75]],
      [[16,15.8],[14.4,16.28,13.1,16.85,13.1,18.35],[13.1,19.7,14.4,20.7,16,20.7],[17.6,20.7,18.9,19.7,18.9,18.35],[18.9,16.85,17.6,16.28,16,15.8],[14.6,15.38,13.5,14.85,13.5,13.5],[13.5,12.25,14.6,11.3,16,11.3],[17.4,11.3,18.5,12.25,18.5,13.5],[18.5,14.85,17.4,15.38,16,15.8]]],
    dots:[[3.75,10.25,2.25],[28.25,10.25,2.25],[3.75,21.75,2.25],[28.25,21.75,2.25]]
  }),
  nineFoot: icon('9-foot', 'wide', {
    lines:[[[3.75,9],[11,9]],
      [[21,9],[28.25,9]],
      [[3.75,23],[11,23]],
      [[21,23],[28.25,23]],
      [[2.5,10.25],[2.5,21.75]],
      [[29.5,10.25],[29.5,21.75]],
      [[18.9,14.5],[18.9,17.5,17.6,19.3,14.9,20.5]]],
    rings:[[16,14.5,2.9]],
    dots:[[3.75,10.25,2.25],[28.25,10.25,2.25],[3.75,21.75,2.25],[28.25,21.75,2.25]]
  }),
  lamp: icon('Three-shade billiard light', 'wide', {
    lines:[[[6,10],[26,10]],
      [[10,5],[10,10]],
      [[22,5],[22,10]],
      [[6,10],[6,15]],
      [[5,24],[7,24]],
      [[16,10],[16,15]],
      [[15,24],[17,24]],
      [[26,10],[26,15]],
      [[25,24],[27,24]]],
    fill:[[[2,20],[3,16,3.5,13,6,13],[8.5,13,9,16,10,20]],
      [[12,20],[13,16,13.5,13,16,13],[18.5,13,19,16,20,20]],
      [[22,20],[23,16,23.5,13,26,13],[28.5,13,29,16,30,20]]]
  }),
  cues: icon('Crossed cues', 'square', {
    fill:[shaft(-16.5,16.5),shaft(-16.5,-3.5,true),shaft(3.5,16.5,true)],
    dots:[[26,16,3.25]]
  }),
  chalk: icon('Chalk cube', 'square', {
    lines:[[[4,9],[19,2.5],[28,9],[28,22],[13,28.5],[4,22],[4,9]],
      [[4,9],[13,15.5],[28,9]],
      [[13,15.5],[13,28.5]],
      [[4,17],[13,23.5],[28,17]]],
    fill:[[[13,9],[13,8.172,14.343,7.5,16,7.5],[17.657,7.5,19,8.172,19,9],[19,9.828,17.657,10.5,16,10.5],[14.343,10.5,13,9.828,13,9]]]
  }),
  triangle: icon('Triangle rack', 'square', {
    lines:[[[13.75,5.9],[14.75,4.167,17.25,4.167,18.25,5.9],[27.75,22.35],[28.75,24.083,27.5,26.25,25.5,26.25],[6.5,26.25],[4.5,26.25,3.25,24.083,4.25,22.35],[13.75,5.9]],
      [[14.875,11.95],[15.375,11.084,16.625,11.084,17.125,11.95],[21.947,20.3],[22.447,21.166,21.822,22.25,20.822,22.25],[11.178,22.25],[10.178,22.25,9.553,21.166,10.053,20.3],[14.875,11.95]]]
  }),
  beads: icon('Scoring beads', 'wide', {
    lines:[[[3,10],[29,10]],[[3,22],[29,22]]],
    fill:[[[4,8],[4,6.895,4.895,6,6,6],[7.105,6,8,6.895,8,8],[8,12],[8,13.105,7.105,14,6,14],[4.895,14,4,13.105,4,12]],
      [[10,8],[10,6.895,10.895,6,12,6],[13.105,6,14,6.895,14,8],[14,12],[14,13.105,13.105,14,12,14],[10.895,14,10,13.105,10,12]],
      [[24,8],[24,6.895,24.895,6,26,6],[27.105,6,28,6.895,28,8],[28,12],[28,13.105,27.105,14,26,14],[24.895,14,24,13.105,24,12]],
      [[4,20],[4,18.895,4.895,18,6,18],[7.105,18,8,18.895,8,20],[8,24],[8,25.105,7.105,26,6,26],[4.895,26,4,25.105,4,24]],
      [[18,20],[18,18.895,18.895,18,20,18],[21.105,18,22,18.895,22,20],[22,24],[22,25.105,21.105,26,20,26],[18.895,26,18,25.105,18,24]],
      [[24,20],[24,18.895,24.895,18,26,18],[27.105,18,28,18.895,28,20],[28,24],[28,25.105,27.105,26,26,26],[24.895,26,24,25.105,24,24]]]
  }),
  trophy: icon('Trophy', 'square', {
    lines:[[[8,4],[24,4],[24,11],[24,15.418,20.418,19,16,19],[11.582,19,8,15.418,8,11],[8,4]],
      [[8,7],[3,7],[3,12,5,15,9.07,15]],
      [[24,7],[29,7],[29,12,27,15,22.93,15]],
      [[16,19],[16,25]],
      [[9,28],[23,28]]],
    fill:[[[10,28],[10,27],[13,27,15,25,15,23],[17,23],[17,25,19,27,22,27],[22,28]]],
    dots:[[16,11,3]]
  }),
  cards: icon('Playing cards', 'tall', {
    lines:[[[13.191,6.464],[13.383,5.097,14.647,4.145,16.015,4.337],[26.908,5.868],[28.275,6.06,29.228,7.324,29.036,8.691],[26.809,24.536],[26.617,25.903,25.353,26.855,23.985,26.663],[13.092,25.132],[11.725,24.94,10.772,23.676,10.964,22.309],[13.191,6.464]],
      [[13.167,6.637],[5.123,8.642],[3.783,8.977,2.968,10.333,3.302,11.673],[7.173,27.198],[7.507,28.538,8.864,29.353,10.204,29.019],[21.213,26.274]]],
    fill:[[[19.304,20.451],[17.176,17.628,14.979,15.299,15.292,13.071],[15.731,9.952,19.266,9.944,20.418,12.529],[22.237,10.361,25.633,11.344,25.195,14.463],[24.882,16.691,22.128,18.324,19.304,20.451]]]
  }),
  chips: icon('Poker chips', 'round', {
    fill:[[[16,10],[20.5,16],[16,22],[11.5,16]],
      [[14,4],[18,4],[17.5,7.5],[14.5,7.5]],
      [[23.071,6.101],[25.899,8.929],[23.071,11.05],[20.95,8.929]],
      [[28,14],[28,18],[24.5,17.5],[24.5,14.5]],
      [[25.899,23.071],[23.071,25.899],[20.95,23.071],[23.071,20.95]],
      [[18,28],[14,28],[14.5,24.5],[17.5,24.5]],
      [[8.929,25.899],[6.101,23.071],[8.929,20.95],[11.05,23.071]],
      [[4,18],[4,14],[7.5,14.5],[7.5,17.5]],
      [[6.101,8.929],[8.929,6.101],[11.05,8.929],[8.929,11.05]]],
    rings:[[16,16,12]]
  }),
  dice: icon('Dice', 'square', {
    lines:[[[13,15.5],[13,13.843,14.343,12.5,16,12.5],[27,12.5],[28.657,12.5,30,13.843,30,15.5],[30,26.5],[30,28.157,28.657,29.5,27,29.5],[16,29.5],[14.343,29.5,13,28.157,13,26.5],[13,15.5]],
      [[20.562,12.5],[18.641,5.798],[18.184,4.205,16.523,3.284,14.93,3.741],[4.837,6.635],[3.244,7.092,2.323,8.753,2.78,10.346],[5.398,19.478],[5.855,21.071,7.516,21.991,9.109,21.535],[12.999,20.419]]],
    dots:[[17.5,17,1.5],[25.5,17,1.5],[21.5,21,1.5],[17.5,25,1.5],[25.5,25,1.5],[6.9,10.205,1.35],[15.071,7.862,1.35],[8.968,17.414,1.35]]
  }),
  dominoes: icon('Dominoes', 'tall', {
    lines:[[[13.073,3.223],[13.59,1.943,15.047,1.324,16.328,1.842],[25.599,5.588],[26.88,6.105,27.498,7.562,26.981,8.842],[18.927,28.777],[18.41,30.057,16.953,30.676,15.672,30.158],[6.401,26.412],[5.12,25.895,4.502,24.438,5.019,23.158],[13.073,3.223]],
      [[9.046,13.19],[22.954,18.81]]],
    dots:[[18.482,9.857,1.4],[11.673,18.701,1.4],[17.236,20.948,1.4],[9.8,23.337,1.4],[15.363,25.584,1.4]]
  }),
  dartboard: icon('Dartboard', 'round', {
    lines:[[[14.5,5.5],[7.873,5.5,2.5,10.873,2.5,17.5],[2.5,24.127,7.873,29.5,14.5,29.5],[21.127,29.5,26.5,24.127,26.5,17.5]],
      [[14.5,11],[10.91,11,8,13.91,8,17.5],[8,21.09,10.91,24,14.5,24],[18.09,24,21,21.09,21,17.5]],
      [[14.5,17.5],[24,8]]],
    fill:[[[20,12],[20,7],[25,2],[25,7],[30,7],[25,12]]],
    dots:[[14.5,17.5,2.25]]
  }),
  foosball: icon('Foosball player', 'tall', {
    lines:[[[2,14],[8,14]],
      [[18,14],[30,14]],
      [[8,13],[8,11.895,8.895,11,10,11],[16,11],[17.105,11,18,11.895,18,13],[18,17],[16,19],[21,26],[16,29.5],[10,19],[8,17],[8,13]]],
    dots:[[13,5,3.25],[26,22,3]]
  }),
  pinball: icon('Pinball machine', 'tall', {
    lines:[[[6,8],[6,3],[26,3],[26,8],[6,8],[3,25],[29,25],[26,8]],[[7,25],[6,29]],[[25,25],[26,29]]],
    fill:[[[8.128,17.407],[12.109,14.082],[12.49,13.764,13.048,13.774,13.418,14.106],[13.788,14.438,13.858,14.991,13.582,15.405],[10.706,19.72],[10.115,20.608,8.875,20.765,8.081,20.052],[7.288,19.34,7.31,18.09,8.128,17.407]],
      [[23.266,20.422],[18.295,21.956],[17.82,22.102,17.309,21.877,17.096,21.428],[16.883,20.979,17.033,20.441,17.447,20.167],[21.783,17.292],[22.671,16.702,23.875,17.038,24.332,18.001],[24.788,18.964,24.284,20.108,23.266,20.422]]],
    dots:[[20,12.75,2]]
  }),
  cabinet: icon('Arcade cabinet', 'tall', {
    lines:[[[6,3],[26,3],[26,17],[29,22],[3,22],[6,17],[6,3]],
      [[6,8],[26,8]],
      [[6,22],[6,29],[26,29],[26,22]],
      [[14,22],[12,14]],
      [[19,17.5],[22,17.5]]],
    dots:[[12,14,2.75]]
  }),
  jukebox: icon('Jukebox', 'tall', {
    lines:[[[5,29],[5,14],[5,7.925,9.925,3,16,3],[22.075,3,27,7.925,27,14],[27,29],[5,29]],
      [[5,20],[27,20]],
      [[10,20],[13,29]],
      [[22,20],[19,29]],
      [[16,13.75],[16,8],[20,9.5]]],
    dots:[[14.25,13.75,2.75]]
  }),
  slot: icon('Slot machine', 'wide', {
    lines:[[[1.75,8],[24.25,8],[24.25,21],[22,27],[4,27],[1.75,21],[1.75,8]],
      [[5,8],[8,4],[18,4],[21,8]],
      [[1.75,21],[24.25,21]],
      [[24.25,19],[28,19],[29,9]],
      [[5.5,12],[8,12],[6,17]],
      [[11.75,12],[14.25,12],[12.25,17]],
      [[18,12],[20.5,12],[18.5,17]]],
    dots:[[29,9,2]]
  }),
  claw: icon('Claw machine', 'square', {
    lines:[[[5,3],[27,3]],
      [[16,3],[16,9]],
      [[4,29],[28,29]],
      [[16,9],[11,12],[5,15.6,6,21,11,24]],
      [[16,9],[21,12],[27,15.6,26,21,21,24]]],
    dots:[[16,18.5,4.25]]
  }),
  change: icon('Change machine', 'square', {
    lines:[[[7,15],[25,15]],
      [[9.25,15],[7.25,4.75],[20.25,2.25],[22.75,15]],
      [[2.5,10],[2.5,23],[5,23]],
      [[29.5,10],[29.5,23],[27,23]]],
    rings:[[20.5,25.5,3.25]],
    dots:[[15,9.25,2.5],[11.25,21.5,2.5]]
  }),
  beer: icon('Beer mug', 'square', {
    lines:[[[5,12],[3.8,12,3,11,3,9.5],[3,7,5,5,8,6],[9.5,2,15.5,2,17,6],[20,5,22,7,22,9.5],[22,12],[14,12],[14,16],[14,20,8,20,8,16],[8,12],[5,12]],
      [[4,11.75],[4,26],[4,27.66,5.34,29,7,29],[19,29],[20.66,29,22,27.66,22,26],[22,12]],
      [[22,12],[26,12],[28,12,29,13.5,29,16],[29,20.5,26.5,24,22,24]]]
  }),
  whiskey: icon('Whiskey tumbler', 'wide', {
    lines:[[[3,6],[29,6],[26.3,24],[26.1,25.3,25.25,26,24,26],[8,26],[6.75,26,5.9,25.3,5.7,24],[3,6]],
      [[13.5,10],[21.5,13],[18.5,21],[10.5,18],[13.5,10]],
      [[4.8,18],[10.5,18]],
      [[19.625,18],[27.2,18]]]
  }),
  stool: icon('Bar stool', 'tall', {
    lines:[[[6,7],[6,4.79,10.48,3,16,3],[21.52,3,26,4.79,26,7],[26,9.21,21.52,11,16,11],[10.48,11,6,9.21,6,7]],
      [[11,10.46],[6,29]],
      [[21,10.46],[26,29]],
      [[8.43,20],[11,23.5,21,23.5,23.57,20]]]
  }),
  lighter: icon('Zippo lighter', 'square', {
    lines:[[[3,17],[19,17],[19,26],[19,27.66,17.66,29,16,29],[6,29],[4.34,29,3,27.66,3,26],[3,17]],
      [[6,17],[6,12],[15,12],[15,17]],
      [[19,17],[23,5],[27.5,6.5],[29,7,29.5,8.25,29,9.75],[25.9,19.3],[19,17]]],
    fill:[[[11.5,2],[11.5,4.5,14,4.75,14,6.75],[14,8.75,12.2,9,10.5,9],[8.5,9,7,7.8,7,6.25],[7,4.5,9.5,3,11.5,2]]]
  }),
  ashtray: icon('Ashtray', 'wide', {
    lines:[[[6,12],[4,12.75,3,13.5,3,15],[3,17.5,9,19.5,16,19.5],[23,19.5,29,17.5,29,15],[29,13.75,28,13,26,12.25]],
      [[3,15],[4,21.5],[4.4,24.1,9.5,25.5,16,25.5],[22.5,25.5,27.6,24.1,28,21.5],[29,15]],
      [[11,14],[29,6.5]],
      [[11,9],[14.5,6,7.5,5.5,11,2.5]]],
    dots:[[11,14,2]]
  }),
  neon: icon('Neon beer sign', 'wide', {
    lines:[[[5,7],[11,3,21,3,27,7]],
      [[5,25],[11,29,21,29,27,25]],
      [[2,11],[4.5,11],[7.83,11,7.83,16,4.5,16],[2,16]],
      [[4.5,16],[7.83,16,7.83,21,4.5,21],[2,21],[2,11]],
      [[14,11],[10.5,11],[10.5,21],[14,21]],
      [[10.5,16],[13.5,16]],
      [[21,11],[17.5,11],[17.5,21],[21,21]],
      [[17.5,16],[20.5,16]],
      [[24.5,21],[24.5,11],[27,11],[30.33,11,30.33,16,27,16],[24.5,16],[29.5,21]]]
  }),
};

// Reading order and placement. A live link opens the actual game in States.
export const library = [
  // Controls
  ['settings', 'Controls', 'play-standard',
    'Open Settings. Keep all three stops centred on their rails.'],
  ['enter', 'Controls', 'play-standard',
    'Enter full screen. Pair with Exit full screen on the same button.'],
  ['leave', 'Controls', 'toolbar',
    'Exit full screen. Reverse the arrows without moving the diagonal axis.'],
  ['spin', 'Controls', 'toolbar',
    'Open the spin controls. Centre the rim in the slot and leave the contact point high and right.'],
  ['replay', 'Controls', 'replay-ready',
    'Replay the last shot. Dim the whole symbol when there is no recording.'],
  ['stop', 'Controls', 'replay-seek-500',
    'Stop playback. Swap the triangle for a square and keep the return arrow fixed.'],
  ['left', 'Controls', 'toolbar',
    'Nudge the aim to the left on a phone. Use a short chevron to distinguish this from Undo.'],
  ['right', 'Controls', 'toolbar',
    'Nudge the aim to the right on a phone. Mirror Aim left, including the position of the ball.'],
  ['keys', 'Controls', 'play-keys',
    'Show keyboard controls. Keep the space bar separate from the rows of keys.'],
  ['ask', 'Controls', 'play-more',
    'Ask a pro for a shot. Centre the ball in the speech bubble and keep the tail at the lower left.'],
  ['chat', 'Controls', 'coach',
    'Open the coach’s chat. Two lines of text tell it from Ask a pro, whose bubble holds a ball.'],
  ['photo', 'Controls', 'photo-send',
    'Send a photo of a real table to be read. Keep the lens inside the body, a little below its middle.'],
  ['stepTable', 'Controls', 'photo-steps',
    'Step 2 of a photo reading. Six dots stand for the pockets, inside the rail.'],
  ['stepBalls', 'Controls', 'photo-steps',
    'Step 3. Keep one ball filled so the group does not read as rings.'],
  ['stepNumber', 'Controls', 'photo-steps',
    'Step 4. Centre the numeral in the ball.'],
  ['stepSight', 'Controls', 'photo-steps',
    'Step 5. Keep the middle diamond the largest, above the rail line.'],
  ['stepAngle', 'Controls', 'photo-steps',
    'Step 6. The arc joins both arms of the angle.'],
  ['stepSize', 'Controls', 'photo-steps',
    'Step 7. Keep the ruler’s marks clear of its lower edge.'],
  ['stepPlace', 'Controls', 'photo-steps',
    'Step 8. Leave a gap between the ball and the four marks.'],
  ['stepShot', 'Controls', 'photo-steps',
    'Step 10. The line leaves the cue ball at its rim.'],
  ['stepRepeat', 'Controls', 'photo-steps',
    'Step 11. Two arrows chase each other, unlike the single arrow of Replay.'],
  ['stepBest', 'Controls', 'photo-steps',
    'Step 12. Keep the notch in the flag open.'],
  ['speed', 'Controls', 'play-speed-01',
    'Change playback speed. Leave room for the fraction at the lower right of the dial.'],
  ['share', 'Controls', 'replay-ready',
    'Copy a replay link. Keep both hooks open when the control is dimmed.'],
  ['restart', 'Controls', 'play-more',
    'During a match, restart at 0–0 and clear the match stats. Three balls distinguish this action from the empty rack.'],
  ['undo', 'Controls', 'play-both',
    'Undo an action. The long curved tail distinguishes it from a small aim adjustment.'],
  ['redo', 'Controls', 'play-both',
    'Redo an action. Keep the arrow on the same baseline as Undo.'],
  ['menu', 'Controls', 'play-ring',
    'Open the phone’s Menu. Three plain rails, without the stops that Settings has.'],
  ['more', 'Controls', 'play-more',
    'Open the phone overflow menu. Use three round dots with equal spacing.'],
  ['close', 'Controls', 'choice',
    'Hide a choice or result card to see the table. Centre the original 24-unit X in its 20 px slot.'],
  ['minus', 'Controls', 'setup',
    'Shorten a match. Align this bar with the horizontal arm of Longer.'],
  ['plus', 'Controls', 'setup',
    'Lengthen a match. Keep the horizontal stroke level with Shorter across the value.'],
  ['caret', 'Controls', 'settings',
    'Reserve 30 px at the trailing edge of the select. Let clicks reach the field. Use the system arrow in forced colours.'],
  ['pass', 'Controls', 'lesson-done',
    'Mark a completed lesson beside its heading. The long rising arm separates the check from the select caret.'],
  // Tables
  ['sevenFoot', 'Tables', null,
    'Identify a 7-foot table. Keep the size in the label and leave space above the digit.'],
  ['eightFoot', 'Tables', null,
    'Identify an 8-foot table. Both counters need the full 28 px. The rails distinguish this from 8-ball.'],
  ['nineFoot', 'Tables', null,
    'Identify a 9-foot table. Keep the rails fixed across all three table sizes.'],
  ['tight', 'Tables', 'equipment-tight',
    'Identify a narrower pocket setting. Pair it with the setting name because the shoulders differ only slightly.'],
  ['regular', 'Tables', 'equipment',
    'Identify regulation pockets. Keep the approach ball fixed as the mouth widens.'],
  // Pool games
  ['eight', 'Pool games', 'setup-eight',
    'Show the full 15-ball rack with a five-ball base. Include the game name to distinguish it from 10-ball.'],
  ['nine', 'Pool games', 'setup',
    'Show the nine-ball diamond. Centre its two points on the same vertical axis.'],
  ['ten', 'Pool games', 'setup-ten',
    'Show four rows with four balls at the base. Pair the triangle with the game name.'],
  ['straight', 'Pool games', 'setup-straight',
    'Show the 14.1 re-rack. Keep the apex empty and the separate break ball hollow.'],
  ['onepocket', 'Pool games', 'setup-one',
    'Show one target pocket. Keep a gap at both ends of the aim line.'],
  ['bank', 'Pool games', 'setup-bank',
    'Show a bank off the cushion. The path meets it at equal angles and stops short of the two circles.'],
  // Billiards
  ['lamp', 'Billiards', null,
    'Represent overhead table lighting. Keep a separate glint below each shade.'],
  ['cues', 'Billiards', null,
    'Represent cue sports or equipment. Both pieces of the rear shaft follow one taper through the crossing.'],
  ['chalk', 'Billiards', null,
    'Identify cue chalk. The dimple above the wrapper distinguishes it from a die.'],
  ['triangle', 'Billiards', null,
    'Identify the empty rack. Keep the centre open to distinguish it from the three balls in the Restart match icon.'],
  ['beads', 'Billiards', null,
    'Represent manual scoring. Use flat-sided counters to keep the strings distinct from Settings.'],
  ['trophy', 'Billiards', null,
    'Mark a win or tournament. Keep both handles clear of the central ball.'],
  // Other games
  ['cards', 'Other games', null,
    'Represent card games. Leave the back card visible along two edges.'],
  ['chips', 'Other games', null,
    'Represent poker. The diamond and solid rim distinguish a chip from the dartboard.'],
  ['dice', 'Other games', null,
    'Represent dice games. Leave the pips clear of the tilted rear rim.'],
  ['dominoes', 'Other games', null,
    'Represent dominoes. Keep the lower pips clear of both the divider and the edge.'],
  ['dartboard', 'Other games', null,
    'Represent darts. Keep the flight in the opening between the rings and end the shaft inside the bull.'],
  ['foosball', 'Other games', null,
    'Represent table football. Leave a gap between the boot and the ball.'],
  // Arcade
  ['pinball', 'Arcade', null,
    'Identify pinball. Offset the flippers and keep the ball above the resting flipper.'],
  ['cabinet', 'Arcade', null,
    'Identify a video arcade cabinet. End the joystick shaft inside its round knob.'],
  ['jukebox', 'Arcade', null,
    'Identify the jukebox. Bury the full round cap of the stem in the notehead.'],
  ['slot', 'Arcade', null,
    'Identify a slot machine. Use at 28 px or larger so all three sevens stay separate.'],
  ['claw', 'Arcade', null,
    'Identify the prize machine. Keep the claw suspended above the floor.'],
  ['change', 'Arcade', null,
    'Identify a change machine. Show a tilted bill entering the slot and two coins dropping below it.'],
  // Bar & atmosphere
  ['beer', 'Bar & atmosphere', null,
    'Represent draught beer. Keep the handle and the foam spill open.'],
  ['whiskey', 'Bar & atmosphere', null,
    'Represent spirits. Stop the liquid line where it meets the ice.'],
  ['stool', 'Bar & atmosphere', null,
    'Identify bar seating. Both legs meet the seat and extend below the brace.'],
  ['lighter', 'Bar & atmosphere', null,
    'Represent a flip-top lighter. Leave a gap between the flame and the chimney.'],
  ['ashtray', 'Bar & atmosphere', null,
    'Pair with a label to distinguish the bowl from a dish. The cigarette ends inside the ember.'],
  ['neon', 'Bar & atmosphere', null,
    'Represent a neon beer sign. Keep it at 28 px or larger so the B and R stay open.'],
].map(([id,family,state,usage]) => ({id,family,state,usage,spec:collection[id]}));
