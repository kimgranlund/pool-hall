// A lesson hint source for the onboarding browser test: the spec's Lesson catalogue (desk and touch columns), standing
// in for the one input builds from src/input/bindings.js. Test data only: the game never loads it.
/** @typedef {import('../../src/view/onboarding.js').LessonHints} LessonHints */
/** @type {Record<'desk' | 'keys' | 'touch', LessonHints>} */
export const HINTS = {
  desk: {
    rows: {
      'lesson-aim': [{ gesture: 'Drag on the table', what: 'turns the cue round the cue ball' }, { keys: ['←', '→'], what: 'turn it 0.2° a press' }, { keys: ['Shift'], gesture: 'drag or arrows', what: 'one tenth as far' }],
      'lesson-shoot': [{ keys: ['Ctrl'], gesture: 'drag away', what: 'the distance is the power; let go to shoot' }, { keys: ['↑', '↓'], what: 'load more or less power' }, { keys: ['Space'], what: 'shoot' }],
      'lesson-power': [{ keys: ['Ctrl'], gesture: 'drag away', what: 'a short pull for a soft stroke' }, { keys: ['↓'], what: 'less power' }, { keys: ['Space'], what: 'shoot' }],
      'lesson-draw': [{ keys: ['Ctrl', 'Shift'], chord: true, gesture: 'drag down', what: 'moves the tip low for draw' }, { keys: ['S'], what: 'tip down' }, { keys: ['Space'], what: 'shoot' }],
      'lesson-angle': [{ keys: ['V'], gesture: 'drag up', what: 'raises the butt' }, { keys: ['E', 'Q'], what: 'raise or lower 1° a press' }],
      'lesson-call': [{ gesture: 'Drag the cue ball', what: 'place it' }, { keys: ['C'], gesture: 'click a ball', what: 'call it' }, { gesture: 'Click a pocket ring', what: 'call the pocket' }],
    },
    strip: [
      { cap: '←', label: 'aim', lessons: ['lesson-aim'] }, { cap: '→', label: 'aim', lessons: ['lesson-aim'] },
      { cap: 'Shift', label: 'fine', lessons: ['lesson-aim', 'lesson-draw'] }, { cap: 'Ctrl', label: 'stroke', lessons: ['lesson-shoot', 'lesson-power', 'lesson-draw'] },
      { cap: '↑', label: 'power', lessons: ['lesson-shoot', 'lesson-power'] }, { cap: '↓', label: 'power', lessons: ['lesson-shoot', 'lesson-power'] },
      { cap: 'Space', label: 'shoot', lessons: ['lesson-shoot', 'lesson-power', 'lesson-draw'] }, { cap: 'S', label: 'draw', lessons: ['lesson-draw'] },
      { cap: 'E', label: 'raise', lessons: ['lesson-angle'] }, { cap: 'C', label: 'call', lessons: ['lesson-call'] },
    ],
  },
  keys: { rows: /** @type {any} */ ({}), strip: [] },
  touch: {
    rows: {
      'lesson-aim': [{ gesture: 'Tap the 1 ball', what: 'aims straight at it' }, { gesture: 'Then tap the pocket', what: 'cuts it in there' }],
      'lesson-shoot': [{ gesture: 'Pull back on the cue', what: 'the pull is the power; let go' }],
      'lesson-power': [{ gesture: 'A short pull', what: 'a soft stroke' }],
      'lesson-draw': [{ gesture: 'Tap the cue ball', what: 'then Draw' }, { gesture: 'Pull back on the cue', what: 'shoot' }],
      'lesson-angle': [{ gesture: 'The knob on the rim', what: 'raises the cue' }],
      'lesson-call': [{ gesture: 'Drag the cue ball', what: 'place it' }, { gesture: 'Tap a pocket mark', what: 'call it' }],
    },
    strip: [
      { cap: 'Tap a ball', gesture: true, label: 'aim', lessons: ['lesson-aim'] }, { cap: 'Pull back', gesture: true, label: 'stroke', lessons: ['lesson-shoot', 'lesson-power', 'lesson-draw'] },
      { cap: 'Tap the cue ball', gesture: true, label: 'spin', lessons: ['lesson-draw'] }, { cap: 'Drag the cue ball', gesture: true, label: 'place', lessons: ['lesson-call'] },
    ],
  },
};
