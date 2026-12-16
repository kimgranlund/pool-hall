# Plan: full-bleed upright phone UI

Status: plan only, waiting for Kim's go-ahead. Nothing here is built yet.
Source: Kim's mockup of 16 Dec 2026 (two Pro Max frames: a bare table, and the same table with the score line and toolbar shown).

## What the mockup asks for

1. **Table:** upright, filling the screen. The left and right screen edges cut the table at the **back edge of the cushions**. The wood
   and the outer halves of the pockets are off screen. The top and bottom rails show, under the Dynamic Island and the home indicator.
2. **Bare table by default:** no score line, toolbar, shot controls or rules text. Only the cloth, the balls and the cue.
3. **Tap without a drag** (on the table, not on a ball or a pocket mark) shows or hides an overlay:
   - Top: the score line ("Player 4 (11) 3 Computer"), with each player's potted balls as small dots under their name. These replace the trays.
   - Bottom: one rounded toolbar with three groups, settings and full screen | rules text, spin, replay | restart, undo, redo.

## 1. Crop geometry

### The rule

The table is turned (head string at the bottom, as in PR 40). In world metres the screen's horizontal axis is world *y* and the
vertical axis is world *x*. The cloth element (`.cloth` in `src/view/table.js`) already spans the cushion back lines,
`x ∈ [−CUSH, L + CUSH]` and `y ∈ [−CUSH, W + CUSH]`, with `CUSH = 0.05 m` (`src/view/scene.js`).

```
k   = min( vw / (W + 2·CUSH),  vh / (L + 2·CUSH) )      px per metre; W + 2·CUSH = 1.37 m, L + 2·CUSH = 2.64 m (9 ft table)
box = the turned table element, (W + 2B)·k wide and (L + 2B)·k tall, centred in the viewport (left and top may be negative)
```

- **Screen left edge = world y = W + CUSH** (the cushion back line on the top-side-pocket side).
  **Screen right edge = world y = −CUSH.** This holds whenever width is the limit (`vh/vw ≥ 2.64/1.37 = 1.927`).
- Vertically the table is centred. It shows as much of the end rails as fits: all of them when `vh/vw ≥ 2.912/1.37 = 2.126`, less below that.
  It never crops past the end cushions' back lines.
- When height is the limit (`vh/vw < 1.927`), the cushion back lines meet the top and bottom edges instead, and an even strip of side rail shows left and right.
  The rule never cuts into the cushions or the cloth.
- `vw` and `vh` are the layout viewport (`innerWidth`, and `innerHeight` or `100dvh`), *not* inset by the safe area. The safe area
  is used only to check that the cushion noses (where balls play) sit inside it. The rails under the island are wanted.

The pockets follow the physics geometry. On the cut line, a corner pocket (centre 30 mm outside both noses, r 62 mm) shows about 70%
of its circle. A side pocket (centre 69 mm outside the nose, r 64 mm) shows its inner 37% or so, cut through its middle. This matches the mockup.

### Numbers per iPhone (computed from `DEFAULT_PARAMS` and `buildTable`; the script is in the PR description)

| iPhone (viewport, CSS px) | h/w | k px/m | limited by | ball Ø px | table length on screen | nose from top edge |
|---|---|---|---|---|---|---|
| 17 Pro Max, 16 Pro Max (440 × 956) | 2.173 | 321 | width | 18.4 | 935, 21 px spare | 70 px |
| Air (420 × 912) | 2.171 | 307 | width | 17.5 | 893 | 67 |
| 17 Pro, 16 Pro (402 × 874) | 2.174 | 293 | width | 16.8 | 854 | 64 |
| 16 Plus, 15 Pro Max (430 × 932) | 2.167 | 314 | width | 17.9 | 914 | 67 |
| 16, 15 Pro, 15 (393 × 852) | 2.168 | 287 | width | 16.4 | 835 | 62 |
| 16e, 14, 13 (390 × 844) | 2.164 | 285 | width | 16.3 | 829 | 60 |
| 13 mini (375 × 812) | 2.165 | 274 | width | 15.6 | 797 | 58 |
| SE 2nd/3rd gen (375 × 667) | 1.779 | 253 | height | 14.4 | 667 (rails cropped) | 13 |
| Pro Max in Claude's viewer (about 440 × 780) | 1.773 | 296 | height | 16.9 | 780 (rails cropped) | 15 |
| 16:9 Android (360 × 640) | 1.778 | 242 | height | 13.8 | 640 (rails cropped) | 13 |

Every Face ID iPhone is about 2.17:1. On each one the mockup's crop fits exactly: the cushion back lines are at the side edges, and the
whole table length fits with 15 to 21 px to spare. On a Pro Max the top cushion nose is 70 px down, below a 62 px top
inset (that inset is from memory, not checked). The SE, the Claude viewer and 16:9 phones are height-limited. There about 6 cm of
side rail shows each side and the end rails are cropped. The table is still about twice the size it is when it lies flat in today's
upright layout. For example, a 360 × 640 phone today lies flat with about a 7 px ball, and gets 13.8 px.

Screenshots of the rule applied to today's table (CSS override, not the build): `crop-promax.png` (440 × 956, dashed lines at the
assumed 62 / 34 px insets) and `crop-short-viewport.png` (440 × 780), in the project's `mobile-full-bleed/` folder.

### When the layout applies

The full-bleed layout applies on a **touch phone held upright**: `(orientation: portrait) and (pointer: coarse)`, width ≤ 480 px (`PHONE_COLUMN`),
and `vh/vw ≥ 1.6`. This replaces PR 40's `ROTATE_GAIN_PHONE` rule for that case. Today's 16:9 phones, which PR 40 keeps flat, stand
upright too, because the full-bleed table is about twice as large. Tablets, desktop and phones on their side keep today's layouts.

### Code changes

- `src/view/index.js` `fit()`: a third result, `{ mode: 'bleed', k }`. `build()` sizes the table from `k` instead of the column's width,
  and centres it on the viewport. `.game` gets `data-layout="bleed"` so the CSS can drop the grid rows. `toWorld()` already maps
  through `getBoundingClientRect`, so it works when the box is wider than the screen (checked in the override: the cloth rect is 0 to 440).
- `index.html` viewport meta: add `viewport-fit=cover`. Without it `env(safe-area-inset-*)` reads 0 and Safari keeps the page
  out of the island and home indicator areas. Add a web app manifest (`display: standalone` or `fullscreen`) and
  `apple-mobile-web-app-status-bar-style: black-translucent`, so a home-screen launch draws under the status bar.
- `.game[data-layout=bleed]`: `padding: 0`, `overflow: clip` on both axes. The trays are not built: potted balls move to the score line.
- The cue may run off the bottom edge, as in the mockup. That is already allowed by `.center`'s overflow rules.

### Browser full screen on iPhone

iPhone Safari still has no element full screen: only `<video>` can go full screen there. This is
[WebKit bug 206854](https://bugs.webkit.org/show_bug.cgi?id=206854), and per caniuse and a comment of June 2026 it was still open in
the iOS 27 betas. So on an iPhone the full-screen button gives player mode only, and the screen is true edge to edge only when the
game is launched from the home screen. In a Safari tab the address bar takes height, so the viewport is height-limited and the
end rails are cropped. On iPhone the full-screen button's tooltip can suggest Add to Home Screen. Kim to decide.

## 2. Tap versus drag

Today a press on the table in aim mode starts an `aim` drag. It arms after `DRAG_PX = 4` px of travel, and a press that never arms does nothing.
A pocket mark calls a pocket. A press on the cue ball with ball in hand starts a placement. The C key plus a click calls a ball.

The overlay toggles on a **tap**, which is a pointer-up that meets all of these:

| condition | value | why |
|---|---|---|
| pointer type | `touch` or `pen` (in the bleed layout, a mouse click counts too) | the layout only exists on touch phones |
| travel from down to up | < `TAP_PX = 10` px | finger jitter. Android's default touch slop is 8 dp; 10 px gives a little more (inferred, to tune on a device) |
| press time | < `TAP_MS = 300` ms | longer presses are a deliberate hold, not a tap |
| pointers | the only active pointer for its whole life | a second finger means a gesture, never a tap |
| started on | the cloth or rails, not a `.pmark`, not the cue ball while placing, not with the call tool | those presses already mean something |
| drag state | the aim drag never armed | an aim, stroke or placement never toggles |
| mode | `aim` or `run` (never during `pull`) | a tap while balls run should show the score |

Changes:

- `src/input/gestures.js`: `TAP_PX`, `TAP_MS`, and a pure `isTap({ travel, ms, pointers, armed })` with unit tests in `tests/input.test.js`.
- On a touch pointer, **arm the aim drag at `TAP_PX`**, not `DRAG_PX`. Otherwise a 5 px finger wobble during a tap re-aims the cue. A mouse keeps 4 px.
- `src/input/table.js`: start tracking the tap in `pointerdown` *before* the `m.mode !== 'aim'` early return, so a tap while balls run still counts.
  Decide in `pointerup`, and drop the tap on `pointercancel` or on a second `pointerdown`.
- Double-tap zoom is already off: `.table` has `touch-action: none`. That also keeps iOS from delaying the tap.

## 3. What the overlay shows and hides

State: `data-hud="shown" | "hidden"` on `.game`, starting `hidden` in the bleed layout. Every other layout ignores it.

| part | hidden | shown |
|---|---|---|
| score line (names, scores, race) and potted-ball dots | hidden | top, below `max(safe top + 8 px, top cushion nose + 8 px)` |
| toolbar, 8 buttons at 44 px (settings, full screen \| rules text, spin, replay \| restart, undo, redo) | hidden | bottom, its lower edge 12 px above the bottom cushion nose and never inside the bottom safe area |
| top and bottom scrims (the darkening in the mockup) | hidden | static gradients, opacity only |
| spin and cue-angle panel, power bar | hidden | as a sheet above the toolbar, while Spin is pressed |
| replay scrub bar and speeds | hidden | as a sheet above the toolbar, while a replay runs |
| rules text (status, hint) | hidden, still announced | a pill under the score line, while Rules text is pressed |
| referee choice buttons (push out, take or pass back) | **always shown when a choice is pending** | same | 
| end card | always, as today | same |

The view writes the nose positions as `--nose-top` and `--nose-bottom` when it builds, so the overlay lines up with the cushions on every phone.

Today's toolbar has 10 buttons. The mockup's has 8: **Keys** becomes **Rules text** (a phone has no keyboard), and **Speed** and **Copy shot
link** move into Settings and the replay sheet. The mockup's first icon in the third group (two circling arrows) is read here as Restart rack.
That reading is Kim's to confirm.

**Auto-hide**

- Hide when an aim drag arms, a stroke starts or a placement starts, so the table is bare while you play. Showing the overlay never
  blocks aiming: a drag that starts on the cloth goes to the table, and only the overlay's own controls take pointer events.
- No timer while it is your turn: you may be reading the score while you think.
- Stay shown while a sheet (spin, replay, rules text) or Settings is open, or while focus is inside the overlay.
- A new referee message with the overlay hidden shows the rules-text pill alone for 3 s (opacity only). That is a proposal for Kim to decide.

## 4. Accessibility and keyboard

- The hidden overlay is `visibility: hidden` plus `inert`, so it is out of the tab order and the accessibility tree. `#status` stays a
  live region outside the overlay, visually hidden when the overlay is hidden, so VoiceOver still reads fouls and turns.
- A visually hidden **"Show controls"** button comes first in the tab order (`aria-expanded`, `aria-controls` = the overlay). It is how
  VoiceOver users and keyboard users toggle the overlay. Focus moving into the overlay shows it.
- Key **H** toggles the overlay. It is a new `BINDINGS` row (ctx `player`), so the help list and `tests/bindings.test.js` pick it up. H is free today.
- The toggle needs no drag, and every toolbar target is 44 × 44 px (WCAG 2.5.8 asks for at least 24).
- Under `prefers-reduced-motion`, the overlay fades with no slide.

## 5. CSS motion and design tokens (`.claude/rules/css-motion.md`)

- The overlay is a **sibling above** `.table`, never an ancestor of the balls. The top and bottom parts each sit on their own layer.
  They animate `opacity` and `transform` only (about 160 ms, slide 8 px), and set `will-change` only while they animate.
- **No `backdrop-filter`** on the toolbar or the score line. Over moving balls the backdrop has to be blurred again every frame. Use
  `--glass-card` or `--glass-legend` plus a static scrim instead. Measure one variant with blur to put a number on that choice.
- The potted-ball dots are written only when the potted set changes, not every frame.
- Colours, radii, fonts and sizes come from `tokens.json` (`--radius-pill`, `--glass-*`, `--scrim`, `--text-*`). A new token goes into
  `tokens.json` and `:root` together. The scrim gradients use `--scrim`.
- Reading the nose positions is a layout read, done once per build, not per frame.

## 6. Frame-cost measurement

- `tools/perf-break.js`: add a `promax` size, 440 × 956 at DPR 3 with touch. Run `node tools/perf-break.js base 3 promax` before
  (today's upright layout) and after (bleed with the overlay hidden). Report fps, main-thread and compositor ms per frame, paint ms and layer count.
- Extra variants: `hud` (break with the overlay shown) and `hudblur` (shown with `backdrop-filter`). The expected result, which still has to be checked:
  hidden costs about the same as today because the table is bigger but there is less chrome, `hud` adds about 2 layers, and `hudblur` costs clearly more compositor time.
- `node tools/perf-paints.js`: toggling the overlay must not repaint `.table` or its children.

## 7. Tests

- A new browser test, `bleed.test.js`, at 440 × 956, 393 × 852, 375 × 812, 375 × 667 and 440 × 780:
  - The cloth rect's left and right edges sit at 0 and `vw` (±1 px) when width-limited, and its top and bottom at 0 and `vh` when height-limited.
  - The cushion noses fall inside the viewport.
  - A tap toggles `data-hud`. A 12 px drag aims and does not toggle. A tap on a pocket mark calls the pocket and does not toggle.
  - H toggles the overlay, and the Show controls button exists.
- `tests/input.test.js`: `isTap` table cases.
- `tests/browser/trays.test.js` and `tests/browser/player-mode.test.js`: update for the bleed layout.
- `npm run verify` and `npm run test:browser` green in CI.

## 8. What cannot be checked without a real device (a `needs Kim` issue)

- The real safe-area insets, and whether the island covers only rail. The 62 / 34 px used here are from memory.
- Safari tab versus home-screen launch: the actual viewport heights with iOS 26's toolbar, and how `100dvh` and `innerHeight` behave as it collapses.
- Whether 10 px / 300 ms feels right for a thumb, and how often a tap is mistaken for an aim or an aim for a tap.
- VoiceOver: the Show controls button, and the announcements while hidden.
- Frame cost on an A-series GPU. Headless Chromium composites in software, so its numbers only rank variants.
- The Claude app's viewer, which ties to issue #42.

## 9. Open decisions for Kim

1. **How to shoot with the overlay hidden** (asked separately on a card). The mockup has no power bar, and a touch screen has no Cmd key.
   Options: pull back on the cue stick; a slim power strip at one edge; or the power bar only in the overlay's spin sheet.
2. What the first icon of the third toolbar group is: Restart rack or something else.
3. Whether a new referee message flashes the rules text for 3 s while the overlay is hidden.
4. On iPhone, whether the full-screen button should point people to Add to Home Screen.
5. Whether 16:9 phones should also stand upright full-bleed (proposed: yes).

## Order of work (each step one PR)

1. Crop geometry, viewport meta and manifest, the bleed layout with the overlay always hidden, and the geometry browser test.
2. Tap detection, the toggle, the H key, the Show controls button and auto-hide.
3. The overlay content: the score line with potted dots, the 8-button toolbar, the sheets, scrims and motion, with frame costs before and after.
4. The touch stroke gesture, as Kim decides.
5. A device check on an iPhone, by Kim.
