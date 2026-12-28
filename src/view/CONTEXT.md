# src/view: working here

Read `.claude/rules/css-motion.md` before touching anything drawn per frame, and run the `profile-break` skill for any
rendering change (the pull request reports frame cost before and after). Colours, fonts, corner radii and font sizes
of the chrome come from `tokens.json` (AGENTS.md says how).

## Invariants

- The pro's shot (Ask a pro) is drawn once per answer in the accent, over the player's own guide, so the player can turn their
  ghost ball onto the pro's ring. The ring is where the aim line meets the ball (`aimQuery`, as the guide's ghost is), not
  where squirt and swerve bring the cue ball. The pots planned after it are fainter, with 2nd, 3rd and 4th where the cue
  ball is to lie: words, not numbers, because a yellow disc with a 3 on it reads as a ball. The words go to the status line, which says pockets as the table is turned.
- The view imports no other layer at runtime, only types (`tests/boundaries.test.js`). Everything it shows arrives in
  the `Model`; if something is missing, the controller adds it.
- The view writes text, attributes and styles only; input owns every event handler.
- Each part keeps its own dirty tracking and writes a style only when its drawn value changes. A ball redraws only when
  its state differs from what it last drew.
- The table is drawn from the same geometry the physics collides with (`src/physics/table.js`), so what a ball hits is
  what the player sees.
- A tray shows only what the `Model`'s `trays` says: a ball spotted again or undone leaves it.

## Decisions

- Keep the table inert behind Welcome and Resume. The exposed cloth otherwise accepts a stroke or a tap to aim. Restore table input as soon as the card closes.
- On Welcome and Resume, use aria-disabled during a shot so the focused action keeps keyboard focus. The status line explains the wait and input guards both actions.
- Leave the lesson instructions visible but inert during the example setup so the player can see the cue without changing the live lesson.

- Keep result actions on one line. The description above the actions explains who breaks and which score carries forward. Match stats use player and row headers. Use flat disclosures inside the result card so opening a section never turns its heading into a filled button. Keep the guide immediately below the table. Only short landscape screens fold the table itself.
- Disabling a focused picker drops keyboard focus. Move focus to the selected Settings tab first and leave it there when the shot ends.
- Use game.showRacks for game and rack units across setup, score and results. Format score signs only for display. Keep the game log description separate from the button name so the action stays in the accessible name.

- Aiming and calling are separate actions. Keep the Call goal and explicit picks visible together, including after a miss. Reserve enough cloth to select the ball on narrow screens.
- Result actions explain whether the next game keeps the score and who breaks. Only offer a second reset when it produces a different outcome. Match stats use credited balls, which can differ from the balls that fell.

- Render the race as text on both layouts. Use games for 14.1 totals and explain bank debt beside the score. The thinking indicator remains visible in full bleed. Only a returned ball listed by the referee receives a temporary outline. The next press removes it. The Equipment sample renders a static corner at the visible size of its container.

- Keep the full-bleed toolbar and score visibility selectors separate from the spin panel.
  An ID inside :is() gave the hidden toolbar state precedence over the open face. Its children still
  took taps at zero opacity. Reduced motion must also preserve the transform positioning that face.

- Centre the sights between the back of the cushion and the outside edge of the rail. [Scene geometry](scene.js)
  derives the rail width from those two landmarks. The casting sizes stay fixed across pocket presets, with enough
  metal for the widest liner. Judge these proportions on the whole table as well as at each opening.

- [Cut the bed](table.js) at the pocket facings. The centre of the circular slate arc sits one radius beyond
  the drop line. The arc meets that line on the pocket axis. Collision detection uses the shelf depth across
  the mouth. Extend the same facings into the casting for the liner and use the jaw centres from the physics
  table for both cushion surfaces. Keep the clips on static siblings so the moving balls stay independent.

- [Equipment paint](overlay.js) follows the model's cloth, shaft and tip. Update only changed attributes so a
  change of seat, jump cue or restored shot gets the right finish without rebuilding the table. The bed and
  cushions share one dye and a static grain tile. Tune its opacity in the SVG colour matrix to leave the
  weave scale, light map and wear alone. The pocket liner repeats that tile for a stronger texture.
- Keep the cushions' lower bevel a soft shade of the cloth, not a dark outline: its black overlay was halved at
  Kim's request for softer edges (23 Dec 2026). It still has to be darker than the lit top's edge, or the nose and jaws
  stop reading.
- The three [lamps](scene.js) light the cloth and set how bright a ball is (`--dim`). One separate `keyLight` casts the
  ball shadow and sets the ball's highlight, dark side and cloth-coloured far edge, so these always agree. Kim chose a
  sharp shadow over soft ones, a direction that swings with the ball, and shaded balls without shading between
  neighbours (28 Dec 2026, after the soft casts of 27 Dec). The light stands off the centre because a ball straight
  under it hides its own shadow; on an upright phone it moves so that it stays up and to the left on screen.
- Ball shadows go in `.casts`, after the cloth marks and before `.cushions`: Kim doesn't want them over the cushions.
  Its opacity is on the layer so overlapping shadows get no darker. The tray's fixed lighting stays separate.
- Both sets use the same plain number tile so the numeral has room at playing size.
  Keep the 6 and 9 underlines. Cue ball dots and high-speed trails are independent of the number tile.
- Keep the cue ball dots in 3D until the globe clips them. Their local Y axis must flip once to agree with
  `poseBall`'s world-to-screen rotation and its visibility check. A 45° turn about X shows two distinct dots.

- [Icon geometry](icons.js) belongs to the view so the standalone game and the design reference use the same drawings.
  [The HUD](hud.js) installs the fixed slots at startup, with CSS switching the groups on the full screen and replay
  buttons. Keep the pocket symbol in `renderBoard` so restoring a snapshot changes it along with the setting. The game
  tiles use the game keys directly. The coloured score dots in a full-bleed game still represent individual balls.

- Nothing on the table is a CSS animation: one `requestAnimationFrame` loop in `src/main.js` drives every frame.
- During unrestricted placement, use the observed table wrapper height to fit the full-bleed table above Cancel. The same size key controls the drawing and input mapping, and a held pointer defers resizing.
- On an upright screen the table turns on its side when that fits the box better; aiming maps through the same
  turn (`tests/browser/player-mode.test.js`). A phone 390 px wide or wider turns it even when that draws it up to 40%
  shorter, so that iPhones stand it upright in the Claude app's viewer (Kim, 2026-12-24, having seen it 36% shorter at
  393 px). The limits and sizes are at `ROTATE_GAIN_IPHONE` in `index.js`. A replay on an upright phone keeps the table
  the way it lay: its shorter controls make the column taller, which would otherwise turn the table and back.
- The jump cue in hand shows on the dial and the pod by colour (the accent) and by the zone band, never by a word added to a readout: " jump" changed the angle readout's width and spilled off the pod's 7-radius side box on a phone (PR 57 review). The dial's fixed "jump" label and `aria-valuetext` carry the word.

- In full bleed the referee's messages show as a pill: the view sets `data-say` on `.game` when a new message
  arrives and clears it when the balls run; a tap clears it in `src/input/controls.js`. No timer hides it, so a slow
  reader is not rushed (docs/mobile-full-bleed.md section 3). Use the score's observed height to place
  the message. Details and dots can wrap independently, so a fixed offset can cover a tray.

- In full bleed, reserve the cue ball's tap area even after Spin closes. Derive the clearance from the same
  turned table mapping as the badge. Move the whole action row together so Push out stays below First contact.
  On short landscape tables only the ruling scrolls inside the choice card. Hide identical feedback visually
  while that card is expanded so both decisions stay in reach.

- Rules and saved shots keep the original pocket numbers. Translate the names once for the current table
  orientation in the view, including the score, hints, keyboard feedback and choice labels. Refresh them
  on rotation even when the match is unchanged. Keep the focused button attached to its physical pocket.
- Next rack accepts Enter on focus, so the result is opaque from the first frame. Reserve the score's actual height for the collapsed phone result. Its return button names the winner and the ruling stays available to screen readers.
- In full bleed, reserve the measured copy panel height above the toolbar. Keep the score, ruling and decision in separate rows while the table spans all rows. Suppress the second visual copy of an identical choice prompt, keeping the live region and any distinct feedback. Read sizes on resize, never per frame.
- Create each choice as a shared outline Button in [hud.js](hud.js). Keep the existing node when only the label changes so keyboard focus survives rotation.
- A pending choice is a card over the table (`#choicecard`), not a row under it: the status line held the prompt, and a
  refused shot ("Choose an option first.") overwrote it, so the question got lost (Kim, 19 Dec 2026). The card does not
  take focus, so the game keys keep working (Space sets up a drill's next shot); a hide button and Escape fold it to a
  pill, as the end card does, so the player can look at the table.

- The table of the day's score is its visits, so its score line shows no points number and the visit takes that room (on a
  phone it was cut off beside one). Share is its end card's main button and Play again the second, since only the first
  clear counts. Pocket widths and Cloth are disabled while it is on, with the reason beside them: the controller holds
  both, and a picker that took a change and showed the old value back would look broken.

- The onboarding's screens show only when `view.onboarding.show()` names one. Which screen opens when (the spec's
  Entry) is input's and main's (`src/input/onboarding.js`), not the view's.
- Welcome and Resume keep the table and its sibling game controls inert. Leave the How to play link and the page below the game available, including direct section links. The entry dialog is nonmodal. The card shares the table frame, so making the entire frame inert would disable the card too. Keep the referee quiet while the card’s own status announces the wait. Restore those roots before opening setup or a lesson.
- Build the Settings lesson list when opened using the callout titles and order. Rebuilding every frame would lose keyboard focus.
- A lesson's callout rows and key strip come from a hint source input gives the view (`setHints`, built from
  `src/input/bindings.js`); the view holds no copy of a binding, only each lesson's title, instruction and recovery hint
  (`LESSON_COPY`). Without a source the callout shows its sentence alone and the strip stays hidden.
- A pressed cap (`.hit`) is state the view keeps (`held`), not only a class: the strip and the callout rows are rebuilt
  with `innerHTML` when the device changes, and the first shot key does change it (desk to keys), so a class set by
  `key()` alone was wiped by the next frame and the first press never showed (the flaky keyboard test, 19 Dec 2026).
  Every rebuild presses the held caps again; `release()` clears them when the window loses focus.
- The spotlight is a veil inside `.table` (rebuilt with it) that clips one big element with a radial-gradient hole,
  moved and sized by `transform` only: a mask or clip on `.table` would repaint every moving ball (css-motion.md). It
  follows every ball still on the table, the ring and the marked pocket, so a long or missed shot stays lit.
- Put the lesson callout under .center alongside #tablewrap. Standard phones use a separate row or column to keep the measured table clear. Return the page to the top when starting from a partly scrolled Welcome or Resume card. Reset the game scroll only on lesson changes so an updated hint cannot interrupt a stroke.
- On desktop and full bleed the callout is placed once per lesson, build and device, in the table's corner farthest from the lesson's target (or
  across the table's top or bottom edge on a table under 520 px), with one layout read then, never per frame.
  Use the intersection of the table and its wrapper. Full bleed can crop both sides and either end, taking the lesson
  name, counter or Choose a game action offscreen if the callout follows the outside rail.
- During a lesson the key strip takes the score line's row and the score line and trays hide: a lesson has no score.
- A lesson passed sets the drill's winner, but it is no finished drill: the end card does not show or take focus for
  it (`renderEnd`), and the callout counts the lesson's own place, not the record's step, which moves on at the pass.
  Both made the flow look as if it skipped ahead (Kim, 18 Dec 2026).

## Traps

- A changed gradient, custom property or text repaints its element; write at a step below what shows.
- A filter, blend, clip or mask on an ancestor of a moving ball repaints its whole box every frame.
- Browser tests cover this folder (`npm run test:browser`); `npm test` alone does not load it in a page.
