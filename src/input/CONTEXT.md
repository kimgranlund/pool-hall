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

- Sound is on by default at full volume (the audio layer's master level is 0.6), and M turns it on or off (the sound
  plan, Kim 2026-12-19). Volume is a three-step select, not a slider: a range input would need new chrome CSS for a
  control the Settings rows have no other use for. Input reaches the audio only through the port `main.js` passes
  (`bindSound`), and wakes it on the first pointerdown or keydown anywhere, since browsers keep audio suspended until
  a gesture.

- A plain drag turns the aim by the pointer's turn around the cue ball and never points the cue at the pointer; a stroke
  drag loads power by its distance from the press, in any direction (Kim, 16 Dec 2026: the player drags whichever way
  suits the hand). On a touch screen a press on the drawn cue behind the cue ball pulls it back along the line
  (`onCueStick`, `pullDelta`; docs/mobile-full-bleed.md section 10). A modifier picks another tool for the drag (`toolOf` in `src/input/gestures.js`); Shift makes a step a tenth.
- Letting go of the stroke key (Cmd or Ctrl) during a stroke drag, before the button, calls the stroke off and drops
  the power to nothing, as Esc does: the player has changed their mind (Kim, 19 Dec 2026). The touch pull on the cue
  holds no key, so it is left alone. `table.js` hears the keyup, and a move that arrives without the key held covers a
  keyup the page missed.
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
  a control in a hidden tab cannot take focus (Kim chose these four tabs, 17 Dec 2026).
- Letter keys are ignored while Cmd or Ctrl is held, and Alt or Cmd with an arrow is left alone, so browser shortcuts
  keep working.
- Every shot control is reachable without a modifier key: the toolbar's spin button shows the spin control, the
  cue-angle dial and the power bar (`tests/browser/toolbar.test.js`). In the full-bleed phone layout it opens the spin face
  instead (`controls.js` takes the click first), and power is the pull back on the cue (step 4d).
- The first-run flow's hints name keys only through `bindings.js` (`lessons.js` looks each up by the action it does),
  so a rebinding changes the lessons; only the words for what a row does and the touch gestures are the lessons' own.
  `tests/lessons.test.js` checks every key named is bound to what it teaches and a touch screen is shown no key.
- The device the hints are for: the view starts from `(pointer: coarse)`; a mouse press makes it the desk, a finger the
  touch screen, and a shot key makes it the keyboard alone only while no mouse has been used this visit, since the desk's
  hints already list the keys and a desk player who presses an arrow should not lose the drag rows (spec, Device by evidence).
- A lesson missed is laid out again at once (the rules offer Try again; `onboarding.js` takes it), and a pass shows
  Done for a second before the next lesson opens; after the last, or on Skip, the setup shelf. Esc in a lesson first
  does what it always does; a second Esc puts focus on Skip, so Esc never skips by itself (spec, Rules for every step).
  The next lesson opens only if the passed lesson still shows Done then: a game started inside that second stays.
- The flow never opens by itself under automation (`navigator.webdriver`, in `src/main.js`): every browser test and tool
  opens a fresh page, and a welcome holding focus would take their keys. `tests/browser/onboarding.test.js` turns the
  flag off to see the first visit.
- Start on the setup shelf writes Player 2 into Settings' picker itself; the view keeps the game, race and goal pickers
  in step with the model.

## Traps

- The lesson's end is read by polling the model (every 100 ms), as the computer's thinking light is: input has no frame
  hook. A test that passes a lesson waits for the next lesson's drill, not for the next frame.

- The stroke key is Cmd on a Mac and Ctrl elsewhere (`isMac` in `src/input/gestures.js`); the browser tests run on Linux, so they
  drag with Ctrl.
- Browser tests cover this folder (`npm run test:browser`); `tests/input.test.js` covers only the pure rules.
- A touch screen may retarget a finger on a side pocket's cut mark to the cushion under it, so find pocket marks with
  `markAt` in `src/input/controls.js` (by position), not `e.target`. A drag follows one pointer id; a second finger
  neither moves it nor ends it.
