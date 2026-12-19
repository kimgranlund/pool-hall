# src/view: working here

Read `.claude/rules/css-motion.md` before touching anything drawn per frame, and run the `profile-break` skill for any
rendering change (the pull request reports frame cost before and after). Colours, fonts, corner radii and font sizes
of the chrome come from `tokens.json` (AGENTS.md says how).

## Invariants

- The view imports no other layer at runtime, only types (`tests/boundaries.test.js`). Everything it shows arrives in
  the `Model`; if something is missing, the controller adds it.
- The view writes text, attributes and styles only; input owns every event handler.
- Each part keeps its own dirty tracking and writes a style only when its drawn value changes. A ball redraws only when
  its state differs from what it last drew.
- The table is drawn from the same geometry the physics collides with (`src/physics/table.js`), so what a ball hits is
  what the player sees.
- A tray shows only what the `Model`'s `trays` says: a ball spotted again or undone leaves it.

## Decisions

- Nothing on the table is a CSS animation: one `requestAnimationFrame` loop in `src/main.js` drives every frame.
- On an upright screen the table turns on its side when that fits the box better; aiming maps through the same
  turn (`tests/browser/player-mode.test.js`).
- The jump cue in hand shows on the dial and the pod by colour (the accent) and by the zone band, never by a word added to a readout: " jump" changed the angle readout's width and spilled off the pod's 7-radius side box on a phone (PR 57 review). The dial's fixed "jump" label and `aria-valuetext` carry the word.

- In full bleed the referee's messages show as a pill: the view sets `data-say` on `.game` when a new message
  arrives and clears it when the balls run; a tap clears it in `src/input/controls.js`. No timer hides it, so a slow
  reader is not rushed (docs/mobile-full-bleed.md section 3).

- A pending choice is a card over the table (`#choicecard`), not a row under it: the status line held the prompt, and a
  refused shot ("Choose an option first.") overwrote it, so the question got lost (Kim, 19 Dec 2026). The card does not
  take focus, so the game keys keep working (Space sets up a drill's next shot); a hide button and Escape fold it to a
  pill, as the end card does, so the player can look at the table.

- The onboarding's screens show only when `view.onboarding.show()` names one. Which screen opens when (the spec's
  Entry) is input's and main's (`src/input/onboarding.js`), not the view's.
- A lesson's callout rows and key strip come from a hint source input gives the view (`setHints`, built from
  `src/input/bindings.js`); the view holds no copy of a binding, only each lesson's title and one device-free sentence
  (`LESSON_COPY`). Without a source the callout shows its sentence alone and the strip stays hidden.
- A pressed cap (`.hit`) is state the view keeps (`held`), not only a class: the strip and the callout rows are rebuilt
  with `innerHTML` when the device changes, and the first shot key does change it (desk to keys), so a class set by
  `key()` alone was wiped by the next frame and the first press never showed (the flaky keyboard test, 19 Dec 2026).
  Every rebuild presses the held caps again; `release()` clears them when the window loses focus.
- The spotlight is a veil inside `.table` (rebuilt with it) that clips one big element with a radial-gradient hole,
  moved and sized by `transform` only: a mask or clip on `.table` would repaint every moving ball (css-motion.md). It
  follows every ball still on the table, the ring and the marked pocket, so a long or missed shot stays lit.
- The callout is placed once per lesson, build and device, in the table's corner farthest from the lesson's target (or
  across the table's top or bottom edge on a table under 520 px), with one layout read then, never per frame.
- During a lesson the key strip takes the score line's row and the score line and trays hide: a lesson has no score.
- A lesson passed sets the drill's winner, but it is no finished drill: the end card does not show or take focus for
  it (`renderEnd`), and the callout counts the lesson's own place, not the record's step, which moves on at the pass.
  Both made the flow look as if it skipped ahead (Kim, 18 Dec 2026).

## Traps

- A changed gradient, custom property or text repaints its element; write at a step below what shows.
- A filter, blend, clip or mask on an ancestor of a moving ball repaints its whole box every frame.
- Browser tests cover this folder (`npm run test:browser`); `npm test` alone does not load it in a page.
