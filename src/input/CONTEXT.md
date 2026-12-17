# src/input: working here

## Invariants

- Input imports no other layer at runtime (`tests/boundaries.test.js`); it calls controller and view commands handed
  to it by `src/main.js`.
- `src/input/bindings.js` is the one table of keys. A new key goes there, and the keyboard, the help list and the legend follow;
  `tests/bindings.test.js` fails when two contexts claim one key or a key handled elsewhere is missing from it.
- Step sizes live in `src/input/gestures.js`, and the help prints them from the same constants the keys use.
- The held modifiers live once in `src/input/index.js`, so the table, the keys and the on-table mini controls agree on what a
  drag does now.

## Decisions

- A plain drag turns the aim by the pointer's turn around the cue ball and never points the cue at the pointer; a stroke
  drag loads power by its distance from the press, in any direction (Kim, 16 Dec 2026: the player drags whichever way
  suits the hand). On a touch screen a press on the drawn cue behind the cue ball pulls it back along the line
  (`onCueStick`, `pullDelta`; docs/mobile-full-bleed.md section 10). A modifier picks another tool for the drag (`toolOf` in `src/input/gestures.js`); Shift makes a step a tenth.
- On a phone in the full-bleed layout a tap on the cue ball opens the spin control beside the ball, with the named spins
  (`quickTip`, `facePlace`; docs/mobile-full-bleed.md section 10, step 4b). So with ball in hand a press on the cue ball
  holds it and only a move past the tap distance places it: a tap must not jump the ball toward the finger.
- In the full-bleed layout a tap on an object ball aims at it full, and a tap on a pocket's mouth after that aims the cut
  (`fullAim`, `cutAim`: geometry only, no throw or squirt, so a cut aimed this way can still miss by the throw). A finger
  drag there is the lever (`leverTurn`): the drag's turn around the cue ball at 0.2° to 0.02° a point by its distance,
  so coarse aim comes from tapping a ball, not from the drag (step 4c).
- Settings has four tabs by how often each is opened: Play (game, race, Player 2, the game log), Equipment (table,
  cues, balls, set once), Aim & view (aim aids, dotted cue ball, playback speed, the phone layout) and Controls (touch
  gestures on a touch screen, then the keys). The dotted cue ball is an aid to reading spin, so it sits with the aim
  aids, not the ball set. A caller that opens Settings for one setting shows its tab first (`showTab`), since
  a control in a hidden tab cannot take focus (17 Dec 2026, from a request by Kim to separate the settings by concept).
- Letter keys are ignored while Cmd or Ctrl is held, and Alt or Cmd with an arrow is left alone, so browser shortcuts
  keep working.
- Every shot control is reachable without a modifier key: the toolbar's spin button shows the spin control, the
  cue-angle dial and the power bar (`tests/browser/toolbar.test.js`). In the full-bleed phone layout it opens the spin face
  instead (`controls.js` takes the click first), and power is the pull back on the cue (step 4d).

## Traps

- The stroke key is Cmd on a Mac and Ctrl elsewhere (`isMac` in `src/input/gestures.js`); the browser tests run on Linux, so they
  drag with Ctrl.
- Browser tests cover this folder (`npm run test:browser`); `tests/input.test.js` covers only the pure rules.
- A touch screen may retarget a finger on a side pocket's cut mark to the cushion under it, so find pocket marks with
  `markAt` in `src/input/controls.js` (by position), not `e.target`. A drag follows one pointer id; a second finger
  neither moves it nor ends it.
