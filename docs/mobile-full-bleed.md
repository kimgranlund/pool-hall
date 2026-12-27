# Plan: full-bleed upright phone UI

Status: Kim approved the plan on 16 Dec 2026. Steps 1 to 4 are built with the decisions in #51. Upright touch phones use full bleed by default in player mode. Home-screen launches request a standalone window and open in player mode through `#play`. The remaining iPhone checks are in #52 and #6. The sections below are the plan as written, so "today" in them means before the build; the code's own record is in `src/view/CONTEXT.md` and `src/input/CONTEXT.md`. Kim's mockup of 16 Dec 2026 is the source: two Pro Max frames,
one with a bare table and one with the score line and toolbar shown. Tracking is issue #50, Kim's decisions are #51 and the device
check is #52. "Controls layer" below means the layer that a tap shows and hides. The word overlay already names the on-table guides
in `src/view/overlay.js`.

## What the mockup asks for

1. **Table:** upright and filling the screen. The left and right screen edges cut the table at the back of the cushions, so the side
   wood is off screen and the pockets are cut by the edges. The wood at the two ends shows, under the Dynamic Island and the home indicator.
2. **A bare table by default:** cloth, balls and cue, with no chrome.
3. **A tap without a drag** anywhere on the table shows or hides the controls layer. That includes a tap on a ball, because a touch
   screen gives a tap on a ball no meaning today; calling a ball needs the C key. Pocket marks keep their meaning (see section 2).
   The layer has two parts:
   - At the top, the score line ("Player 4 (11) 3 Computer"), with each player's potted balls as dots under the name.
   - At the bottom, one rounded toolbar: settings and full screen | rules text, spin, replay | restart, undo, redo.

## 1. Crop geometry

### The rule

The table is turned, with the head string at the bottom as in PR 40. On screen x is world y and screen y is world x.
`src/view/index.js:107` applies `translateY(Wt) rotate(-90deg)` and `Mapping.Y` is in `src/view/scene.js`, which give
screen x = (W − y + B)·k and screen y = (L + B − x)·k. The cloth element (`.cloth`, `src/view/table.js`) already spans the cushion back
lines, x ∈ [−CUSH, L + CUSH] and y ∈ [−CUSH, W + CUSH], with `CUSH = 0.05 m`. The total rail width `B` is 0.1374 m.

```
k   = min( vw / (W + 2·CUSH),  vh / (L + 2·CUSH) )     px per metre; W + 2·CUSH = 1.37 m, L + 2·CUSH = 2.64 m on the 9 ft table
box = the turned table element, (W + 2B)·k wide and (L + 2B)·k tall, centred on the viewport (its left and top may be negative)
```

- **The screen's left edge is world y = W + CUSH**, the side with the top side pocket. **The right edge is y = −CUSH.** The foot end is
  at the top of the screen. This holds whenever width is the limit, that is when `vh/vw ≥ 2.64/1.37 = 1.927`.
- The table is centred vertically. It shows all of the end wood when `vh/vw ≥ 2.8148/1.37 = 2.055` and less of it below that, but
  never crops past the end cushions' back lines.
- When height is the limit (`vh/vw < 1.927`), the end cushions' back lines meet the top and bottom edges and an even strip of side wood
  shows. The rule never cuts the cushions or the cloth.
- `vw` and `vh` are the viewport (`innerWidth` and `innerHeight`), not the column and not inset by the safe area. The safe area is used
  only to check that the cushion noses, where the balls play, sit inside it.

**Pockets (physics geometry, `src/physics/table.js`).** A corner pocket's centre is 30 mm outside both noses, with r 62 mm. About 70% of
its circle shows on screen. A side pocket's centre is 69 mm outside its nose, which puts it 19 mm beyond the cut, with r 64 mm. Only
45 mm of its 128 mm width shows, about 32% of its area. The mockup agrees.

### Numbers per phone (computed from `DEFAULT_PARAMS` and `buildTable`; the script is in the PR description)

| phone (viewport, CSS px) | h/w | k px/m | limited by | ball Ø px | table length on screen | top cushion nose from the top edge |
|---|---|---|---|---|---|---|
| iPhone 17 Pro Max, 16 Pro Max (440 × 956) | 2.173 | 321 | width | 18.4 | 904 px, 52 px spare | 70 px |
| iPhone Air (420 × 912) | 2.171 | 307 | width | 17.5 | 863 | 67 |
| iPhone 17 Pro, 16 Pro (402 × 874) | 2.174 | 293 | width | 16.8 | 826 | 64 |
| iPhone 16 Plus, 15 Pro Max (430 × 932) | 2.167 | 314 | width | 17.9 | 883 | 67 |
| iPhone 16, 15 Pro, 15 (393 × 852) | 2.168 | 287 | width | 16.4 | 807 | 62 |
| iPhone 16e, 14, 13 (390 × 844) | 2.164 | 285 | width | 16.3 | 801 | 60 |
| iPhone 13 mini (375 × 812) | 2.165 | 274 | width | 15.6 | 770 | 58 |
| iPhone SE 2nd and 3rd gen (375 × 667) | 1.779 | 253 | height | 14.4 | 667, end wood cropped | 13 |
| Pro Max in Claude's viewer (about 440 × 780) | 1.773 | 296 | height | 16.9 | 780, end wood cropped | 15 |
| 16:9 Android (360 × 640) | 1.778 | 242 | height | 13.9 | 640, end wood cropped | 13 |

Every Face ID iPhone has an aspect ratio of about 2.17. On each of them the mockup's crop is exact and the whole table length fits.
The top cushion nose then sits at 58 to 70 px. The top safe-area insets are about 47 to 62 px, but those are from memory and
unverified (#52). On the 16 and 17 Pro the margin is only 2 to 3 px, and the corner pocket centres at the foot end lie inside the inset band.

The SE, the Claude viewer and 16:9 phones are height-limited: about 6 cm of side wood shows on each side. Even so, the table is about
twice the size of today's flat table on those screens. On a 360 × 640 phone the ball grows from about 7 px to 14 px.

The project folder `mobile-full-bleed/` holds two screenshots of this rule applied to today's table with a CSS override (not a build,
and not in the repo). `crop-promax.png` is 440 × 956, with dashed lines at the assumed 62 px and 34 px insets. `crop-short-viewport.png` is 440 × 780.

### When the layout applies

The bleed layout applies when **player mode is on and the phone is a touch screen held upright**: `(orientation: portrait) and
(pointer: coarse)`, viewport width ≤ 480 px and `vh/vw ≥ 1.6`. The entire rail width fits up to an aspect ratio of 2.64/1.5448 ≈ 1.709.

It is limited to player mode because `.table` has `touch-action: none` and `.game` is `100dvh` with the write-up below it. A table that
covers the whole viewport leaves no place to start a scroll down to the write-up. Player mode hides the write-up already (`styles/game.css`,
`[data-player]`). Kim to confirm (#51). The proposal is also that an upright touch phone opens in player mode, as `#play` does today.

Outside player mode, and on narrow windows without touch, PR 40's rule (`ROTATE_GAIN_PHONE`) stays as it is.

### Code changes

- In `src/view/index.js`, `fit()` takes the **viewport** size as well as the column `box`, because the bleed decision cannot depend on
  a column whose padding the decision itself removes. It returns a third result, `{ mode: 'bleed', k }`. `buildKey` includes the mode
  and the viewport size. `build()` sizes the table from `k`, centres it on the viewport, and sets `data-bleed` on `.game`.
- `build()` also writes `--nose-top` and `--nose-bottom`, computed from `k` and the box (no layout read).
- `toWorld()` maps through `getBoundingClientRect`, so it still works when the box is wider than the screen. The override confirmed
  this: the cloth rect runs from 0 to 440.
- A rebuild clears the table (`root.innerHTML = ''`). iOS collapsing its toolbar, or turning the phone, must not rebuild mid-drag, so
  `resize()` holds a rebuild until the pointer lifts.
- The view adds `viewport-fit=cover` to the viewport meta while the bleed layout shows, and takes it out again when the
  layout ends. Without it `env(safe-area-inset-*)` reads 0 and Safari keeps the page clear of the island. Turning it on for every
  layout would put the write-up and the desktop layout under a notch. A home-screen launch that draws under the status bar needs
  `apple-mobile-web-app-capable` and `apple-mobile-web-app-status-bar-style: black-translucent`. Those tags are read once at launch
  and affect every layout, so they wait for step 4. None of this applies inside the Claude viewer's frame.
- `.game[data-bleed]` gets `padding: 0`, the `.center` padding and `--lift` set to 0, and `overflow: clip`. The trays are not
  built; potted balls move to the score line. The cue may run off the bottom edge.

### Browser full screen on iPhone

iPhone Safari still has no element full screen; only `<video>` can go full screen
([WebKit bug 206854](https://bugs.webkit.org/show_bug.cgi?id=206854), still open in the iOS 27 betas according to caniuse and a June
2026 comment). On an iPhone the full-screen button therefore gives player mode only.

The screen is truly edge to edge only when the game is launched from the home screen. In a Safari tab the address bar takes height and
the end wood is cropped. Because nothing scrolls, the bar will probably not collapse; that is inferred and needs a check (#52). Whether
the button should mention Add to Home Screen is for Kim (#51).

## 2. Tap versus drag

Today, in `src/input/table.js`:

- One `drag` variable holds the press. A second finger overwrites it, and any `pointerup` ends it.
- A press outside the `aim` mode returns early. With a referee choice pending, a press prints "Choose an option under the table first."
- With the aim tool, a press on a pocket mark calls that pocket.
- With ball in hand, a press on the cue ball starts a placement.
- Any other press starts an aim drag, which arms after `DRAG_PX = 4` px of travel.

The new rules:

- **Pointer ids.** A tap is tracked per `pointerId`, in its own listener on the table, registered before the existing one and
  independent of `drag`. A tap needs to be the only pointer active on the page for its whole life. That count includes fingers on the
  spin pad and the power bar, kept in a page-wide set updated on `pointerdown` and on `pointerup`/`pointercancel` in the capture phase.
  The existing handlers also learn to ignore a second pointer on the table instead of restarting the aim, which fixes a bug that exists today.
- **A tap** is a `pointerup` with:

| condition | value | why |
|---|---|---|
| travel from down to up | < `TAP_PX = 10` px | finger jitter. Android's default touch slop is 8 dp; 10 px gives a little more (inferred, to tune on a device) |
| press time | < `TAP_MS = 300` ms | a longer press is deliberate, not a tap |
| pointers | the only one active, as above | a second finger means a gesture |
| target | not a `.pmark` (tested on the target, whatever the tool) | a pocket mark calls its pocket |
| result | no aim drag armed, no placement started, no stroke started | a press that did something never toggles |
| mode | any but `pull` (`aim`, `adjust`, `place`, `run`) | a tap while the balls run should show the score |

- With a referee choice pending, a tap toggles the controls layer as usual. The choice buttons show anyway (section 3), and the message
  becomes "Choose an option first." in `table.js` and `keys.js`.
- On a touch pointer the aim drag **arms at `TAP_PX`**, not at 4 px, so finger wobble during a tap does not re-aim the cue. A mouse keeps 4 px.
- `src/input/gestures.js` gets `TAP_PX`, `TAP_MS` and a pure `isTap({ travel, ms, others, didSomething })`, with tests in `tests/input.test.js`.
- `.table` has `touch-action: none`, so double-tap zoom is off and iOS adds no tap delay.

**Side pocket marks.** A `.pmark` is centred on its pocket, so the cut puts a side pocket's mark about 6 px off screen and leaves a
strip about 15 px wide. That is under WCAG 2.5.8's 24 px, and pocket marks are the only way to call a pocket by touch. In the bleed
layout every pocket mark cut by a screen edge is moved in just far enough to keep 28 px on screen in both directions (`MARK_SHOW`).
That moves the side marks about 9 px. On a 13 mini it moves the corner marks about 5 px, where they would otherwise show 23 px. On
height-limited screens such as the SE it moves the corner marks off the top and bottom edges.

Safari's edge swipe for going back may compete with presses and drags that start near a side cushion. This is suspected and needs a
device check (#52); a home-screen launch has no back swipe.

## 3. The controls layer: what it shows and hides

Its state is `data-controls="shown" | "hidden"` on `.game`. It starts hidden in the bleed layout, and other layouts ignore it.

Today these parts live in four places: `#scoreline` in `#tablewrap`; `.info` (status, choice, push, hint, thinking); `.right` (spin,
power, replay); and the toolbar `<nav>`. In the bleed layout they are positioned with CSS from the same elements, not re-parented, so
the other layouts are unchanged. They show and hide by the selectors below, and the same toolbar `<nav>` is restyled with no second
copy. Because there is no single container, there is also no single `aria-controls` target; see section 4.

| part | hidden | shown |
|---|---|---|
| score line (names, scores, race) and potted-ball dots | hidden | top, below `max(safe top + 8 px, --nose-top + 8 px)` |
| toolbar: 8 buttons (settings, full screen \| rules text, spin, replay \| restart, undo, redo) | hidden | bottom, its lower edge 12 px above `--nose-bottom` and never inside the bottom safe area. Buttons are 44 px, or 40 px when the viewport is ≤ 375 px wide (eight 44 px buttons are 352 px) |
| top and bottom scrims | hidden | static gradients, opacity only |
| spin and cue-angle panel, power bar | hidden | a sheet above the toolbar while Spin is pressed |
| replay scrub bar and speeds | hidden | a sheet above the toolbar while a replay runs |
| rules text (`#status`, `#hint`) | clipped (screen readers still hear it) | a pill under the score line while Rules text is pressed |
| referee choice (`#choice`, `#push`) | **always shown when a choice is pending** | the same |
| `#thinking` | a small pill under the top cushion while the computer thinks | the same |
| end card | as today | the same |
| `#endshow` | placed below `--nose-top`, not 10 px from the top of the box (which is under the island) | the same |
| `#legend` | not shown: its Keys button is gone and a touch phone has no keys | the same |

The view sets the score line's position from the tray layout today and hides it when there are no trays (`build()` in
`src/view/index.js`). In the bleed layout it uses the nose variables instead.

**Toolbar.** The mockup has 8 buttons where today's toolbar has 10. **Keys** becomes **Rules text**. **Speed** and **Copy shot link** move
into Settings and the replay sheet. The mockup's first icon in the third group (two circling arrows) is read here as Restart rack;
Kim to confirm (#51).

**Hiding.**

- The layer hides when an aim drag arms, a stroke starts or a placement starts. Any open sheet closes then too, and the spin pad's
  touch map is cleared, so the table is bare while you play.
- While the layer shows, only its own controls take pointer events. A drag that starts on the cloth goes to the table, even in the band
  where the toolbar sits.
- No timer hides it while it is your turn, so you can read the score while you think.
- A new referee message while the layer is hidden shows the rules-text pill alone. It stays until the next tap, stroke or message, not
  on a timer, so slow readers are not rushed. Kim to confirm (#51).

**First run.** The first time the bleed layout opens, a one-line hint, "Tap the table for controls", stays until the first tap. A flag
in `localStorage` keeps it from showing again.

## 4. Accessibility and keyboard

- The hidden parts are `visibility: hidden`, so they are out of the tab order and the accessibility tree. `#status` is clipped
  instead (the `.vh` pattern), because a hidden live region stops announcing. `inert` is not used, so focus can still reach the
  Show controls button.
- **Show controls button.** It comes first in the tab order with `aria-expanded`. It is visually hidden until it has focus, and then it
  shows (the skip-link pattern), so sighted keyboard, Switch Control and Voice Control users can see what they are activating. It also
  carries the accessible name for VoiceOver users, for whom a tap on the table is not discoverable.
- **Key H** toggles the layer. It needs a new binding context, `'controls'`, not `'player'`: `player.js` builds `PLAYER_KEYS` from every
  `player` row and would make H toggle full screen. The context is added to the `Binding` typedef in `src/input/bindings.js`, covered by
  the "no key claimed by two contexts" test in `tests/bindings.test.js`, and read with `keyAt` (by position), as the shot keys are.
  H is unbound today.
- The help text changes in `bindings.js` (the pointer, player and Keys rows) to say what a tap does on a phone.
- The toggle needs no drag, and every toolbar target is at least 40 × 40 px.
- Under `prefers-reduced-motion`, the layer fades without sliding.

## 5. CSS motion and design tokens (`.claude/rules/css-motion.md`)

- The layer's parts sit **above** `.table` as siblings, never as ancestors of the balls. The top part and the bottom part each get
  their own layer. They animate `opacity` and `transform` only, about 160 ms with an 8 px slide.
- To end a fade, `visibility` switches with a step at the end of the transition (`transition: opacity .16s, transform .16s, visibility 0s .16s`).
  It is discrete, not animated, so it keeps to the transform-and-opacity rule. `will-change` is set only while the layer animates.
- **No `backdrop-filter`** on the toolbar or the score line, because over moving balls the backdrop is re-filtered every frame. They use
  `--glass-card` or `--glass-legend` plus a static scrim. One perf variant with blur puts a number on that choice.
- The potted-ball dots are written only when the potted set changes. The nose variables are computed, not read from layout.
- Tokens come from `tokens.json` (`--radius-pill`, `--glass-*`, `--text-*`). `--scrim` is documented as the settings dialog backdrop,
  so its role is widened in `tokens.json`, or a new `--scrim-table` token goes into `tokens.json` and `:root` together.

## 6. Frame-cost measurement

- Add a `promax` size to `tools/perf-break.js` (440 × 956, DPR 3, touch, player mode). Today an unknown size name silently falls back
  to desktop; make that throw.
- Variants today are CSS strings only, so add a state hook (a `setup` script per variant) for `controls` (the layer shown) and
  `controlsblur` (shown, with `backdrop-filter`).
- Report fps, main-thread and compositor ms per frame, paint ms and layer count. Compare before (today's upright layout at 440 × 956)
  with after, for hidden, shown and blur.
- The table area and the light map's blend groups grow about 1.9×, so the hidden case may cost more than today. That is a reason to
  measure, not a prediction.
- `node tools/perf-paints.js` must show that toggling the layer repaints nothing in `.table`.
- The existing `phone` (390 × 664, h/w 1.70) and `viewer` sizes enter the bleed layout once they run in player mode, so their
  baselines change. The PR will say so and keep a non-player run for comparison.

## 7. Tests

- A new browser test, `bleed.test.js`, at 440 × 956, 393 × 852, 375 × 812, 375 × 667 and 440 × 780, each with `hasTouch` and player mode:
  - The cloth rect's sides sit at 0 and `vw` (±1 px) when width-limited, and its ends at 0 and `vh` when height-limited.
  - The noses are inside the viewport.
  - A tap toggles `data-controls`. A 12 px drag aims and does not toggle. A tap on a side pocket mark calls the pocket and does not toggle.
  - A two-finger press does not toggle. H toggles. The Show controls button shows on focus.
- `tests/input.test.js`: table cases for `isTap`.
- `tests/browser/toolbar.test.js` opens 390 × 844 with touch and asserts ten 44 px buttons. It stays outside player mode (today's
  layout) and gains a bleed case with 8 buttons.
- `tests/browser/trays.test.js` and `tests/browser/player-mode.test.js` run without touch, so they never reach bleed. That is unchanged,
  and the PR says so.
- `tools/style-diff.js` (`phone` size): rerun it to confirm that outside player mode nothing moves.
- Docs: `doc.html` (the trays under the table) gets a sentence on the phone layout. `vocabulary.json` gains "controls layer" with
  evidence, and the `tray` concept notes the potted-ball dots. The doc keeps "cushion" for the rubber and calls the frame "wood", so
  it does not clash with `rail`, which is an altLabel of cushion.
- CI must be green on `npm run verify` and `npm run test:browser`.

## 8. What cannot be checked without a real device (#52)

- The real safe-area insets, whether the island covers only wood, and the 2 to 3 px nose margin on the 16 and 17 Pro.
- A Safari tab against a home-screen launch: the viewport height with iOS 26's toolbar, whether the bar ever collapses, and the edge swipe for going back.
- Whether 10 px and 300 ms feel right for a thumb, and how often a tap and an aim are mistaken for each other.
- VoiceOver: the Show controls button, and announcements while the layer is hidden.
- Frame cost on an A-series GPU. Headless Chromium composites in software and only ranks the variants.
- The Claude app's viewer (#42).

## 9. Open decisions for Kim (#51)

1. **How to shoot on a touch phone with the layer hidden.** Decided (Kim, 16 Dec 2026): **pull back on the cue stick.** A drag that
   starts on the drawn cue loads power along it (`pullDelta`; a Cmd-drag now loads by distance in any direction, `radialPull`), and letting go shoots. It is step 4 below.
2. Is the bleed layout player-mode only, and does an upright touch phone open in player mode?
3. What the first icon of the third toolbar group is.
4. Does a referee message show the rules text while the layer is hidden?
5. Should the iPhone full-screen button mention Add to Home Screen? Still open. The welcome card's Full screen button says only that
   the bars around the game stay (`fullNote` in `src/view/onboarding.js`).
6. Should 16:9 phones also stand upright full-bleed? Proposed: yes.

## 10. Phone controls chosen (explore-variants round 1, Kim, 16 Dec 2026)

Kim judged 19 working mocks (the page "Pool Hall phone controls"; round 1 file and the saved verdicts in the project files,
mobile-full-bleed/explore-round-1.html and feedback.round-1.json there) and chose to build. No notes came with the verdicts, so
every starting value below is unconfirmed until Kim tries it on a phone.

| Part of a shot | Chosen | Kept in part | Dropped |
|---|---|---|---|
| Aim | Tap a ball, then a pocket: the aim goes full-ball on the ball, then to the ghost ball that pots it in the tapped pocket. A drag turns the aim (never points it; PR 75) | | Point at the target; a sideways dial |
| Fine aim | The lever: a sideways drag turns finer the farther the finger is from the cue ball (0.2° a point near it, 0.02° at the far end) | Nudge buttons: 0.05° steps, as a fallback | A thumb wheel on the edge; a hold-to-magnify loupe |
| Stroke | Pull back on the cue stick, measured along the line wherever the finger is; 120 points is full power; back to the start calls it off | | The edge power bar; hold to charge; a flick |
| Spin | Tap the cue ball for a large face beside it; drag the tip; a tap outside closes it | Named shots (Stop, Follow, Draw, Left, Right) as quick picks around the open face | A corner chip and sheet; steering during the pull |
| Score and controls | Tap the table to show them (built in step 2) | | The score in the end rail; a bottom sheet; a corner button |

Standing rules heard: Settings opens from a gear icon; on desktop a drag never points the cue at the pointer, it turns the aim,
and a Cmd/Ctrl drag loads power by its distance from the press in any direction.

**One tap, four meanings.** A tap on the table now means different things by what is under it, checked in this order:
a pocket mark (call it), the cue ball (open the spin face; with ball in hand, a press that moves places the ball instead), an object
ball (aim at it full-ball), a pocket after a ball was tapped (cut to pot it), and bare cloth (show or hide the controls). The order
and the hit radii (12 points for a ball, 16 for a pocket, as in the mocks) are starting values.

**Accepted risk.** Tap-a-ball-then-pocket finds the cut for the player, which takes away a skill. Fallback: make it a setting ("Aim
assist"), on by default on phones, if Kim wants practice without it.

**Build order** (each one PR, standard lane unless it touches a deep path):
4a. **Built.** The pull-back stroke (`pullDelta` along the line, from a press within 14 points of the drawn cue behind the ball), with the
    shot-controls panel still in the controls.
4b. **Built.** The spin face: a tap on the cue ball opens the spin control (tip and cue-angle dial) beside the ball, above it when the
    ball is in the lower half of the screen, else below, never over it; Stop, Follow, Draw, Left and Right under it (0.25 R, a second
    tap 0.45 R; unconfirmed); a tap elsewhere or Escape closes it. The dial on the face shows the jump cue's zone (built in #57, Kim's "cue
    zone" note). With ball in hand a press on the cue ball moves it only once the finger moves, so a tap opens the face instead.
4c. **Built.** A tap on an object ball aims full ball at it; a tap on a pocket's mouth (within 16 points) then aims the ghost ball that
    pots it (geometry only, no throw). A finger drag is the lever: 0.2° a point within 30 points of the cue ball, 0.02° from 300 points.
    The ‹ › nudge buttons (0.05° a tap, repeating when held) show in the toolbar in this layout only. All values unconfirmed.
4d. **Built.** The shot-controls panel leaves the controls: they bring the score line and toolbar only, the toolbar's spin button
    opens the spin face, and the right column shows only while a replay is open. Step 3 was built after it, in part (below).
4e. **Built** (Kim, 27 Dec 2026: no way to load power with the cue ball on a cushion). The Pull to shoot button, bottom centre: press it,
    drag in any direction, let go to shoot. 120 points is full power, the first 10 load nothing, and back at the button calls it off. It
    fills and shows the percentage as it loads. The pull on the cue stays.
4f. **Built** (Kim, 27 Dec 2026: the controls appear around the tap, and two fingers are the fine adjust). A tap on bare cloth opens the
    toolbar as a ring round the finger, kept on screen, with Pull to shoot in its middle and the power steps beside it. The Controls
    button and H still open the bar. Two fingers dragged together turn the aim 0.01° a point (unconfirmed), at any distance.
4g. **Built** (Kim, 27 Dec 2026: hide the controls while I play). Nothing sits on the table during play. Pull to shoot, Push out,
    Place cue ball and Call come with the controls; the Controls button stays for a keyboard and a screen reader, and shows beside
    a replay or a hidden result or choice. The First contact label is spoken only: the ghost ball is red and dashed over a wrong ball.
4h. **Built** (Kim, 27 Dec 2026: slow when the angle changes a lot). The lever turns faster in a quick swipe: unchanged up to 150 points a
    second, then up to 0.5° a point at 900, at every distance from the cue ball. Slowing down brings the fine rate back. Unconfirmed values.

**Test cases** (the round's fixture, as browser tests at 440 × 956 with a touch screen): an open shot; the cue ball frozen to a side
cushion (the cue is off screen, so the stroke comes from Pull to shoot); a long thin cut (the lever reaches within 0.05° of the potting
line); the cue ball by the near end (a pull toward the thumb still loads, and the controls do not cover the cue ball).

## Order of work (each step one PR)

The bleed layout is on by default on phones (Kim, 16 Dec 2026). Settings > View > "Table fills a phone screen" turns it off,
and the device remembers that (`localStorage` key `pool.bleed`); `?bleed` still turns it on. The phone aims by
tapping a ball and a pocket and with the lever, sets spin on the cue ball, and shoots by pulling back on the cue (steps 4a to 4c); since
step 4d the controls bring only the score line and the toolbar.

1. **Built.** Crop geometry: `fit()` with the viewport size, `viewport-fit=cover` while it shows, the bleed layout with the layer hidden, the pocket
   mark clamp, and the geometry part of `bleed.test.js`.
2. **Built** (the button is named Score and toolbar; in this step the controls are today's score line and toolbar). Tap detection with pointer ids, the toggle, the H key and its binding context, the Score and toolbar button, hiding rules and the first-run hint.
3. The layer's content. **Built with the revised controls approved in #51.** The score line shows each player's potted balls as dots under the name (stripes
   banded), and a static shade (`--scrim-table`) sits behind the score line and toolbar while the controls show. The
   toolbar took the Thumb geometry in PRs 94 and 95 (a More menu where the bar has no room) instead of the 8 buttons, and
   the spin and replay sheets came with step 4. The referee's message shows as a pill under the score line while the
   controls show, and alone after a new message until the next tap or stroke (section 3, Hiding; the view sets
   `data-say`, a tap clears it). There is no Rules text button: the pill comes with the controls instead.
4. **Built.** The phone controls chosen in section 10, in the order 4a to 4d there; the shot-controls panel has left the controls.
5. A device check on an iPhone by Kim (#52).
