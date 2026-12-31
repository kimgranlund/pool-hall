# Geometry: the Thumb system

Kim picked "Thumb" for the chrome's sizes on 2026-12-17, from round 1 of the geometry exploration (the project's shared
folder, `geometry-explore/round-1.html`; the other answers were Instrument at 26 px, Product at 32 px and Toy at 54 px).
No note came with the pick. What Thumb buys: every control is 48 px, so no finger target falls under the 44 px of WCAG
2.5.5, on a phone or on a desktop. Desktop takes Thumb too; letting the size follow the pointer was a recommendation
Kim did not pick. On 2026-12-18 Kim also chose an overflow More menu for the phone toolbar, since ten 48 px buttons
need about 508 px and an upright phone has about 352.

This page is the build contract for the view threads that move each surface to Thumb. The table and balls are out of
scope. Values move into `tokens.json` as their surfaces adopt them; then the table below keeps the name and the surface
and drops the number, so the number lives in one place.

## Tokens enter with their first use

`tests/tokens.test.js` fails a token that no rule, write-up or script uses, so the Thumb tokens cannot land ahead of
the chrome that uses them. Each view thread adds the tokens its surface needs to `tokens.json` and the `:root` rule of
`styles/foundations/tokens.css` in the same pull request as the restyle. Load `styles/shared.css` first.
The remaining rules in `styles/game.css` take precedence over normal layered declarations.

## The values and their tokens

Computed by the ui-geometry calculator (ladder preset): base text n = 17 px, unit q = 6 px. All three surfaces have adopted it: the toolbar (PR 94), the shot panel (PR 96) and Settings (PR 97).

| Thumb | Value | Token | First surface |
|---|---|---|---|
| Control height | in `tokens.json` | `--control-h` (group `size`) | toolbar (landed) |
| Control inset, text inset | in `tokens.json` | `--control-inset`, `--control-pad` | toolbar (landed: the More menu rows) |
| Icon | The toolbar uses a 32-unit grid, painted at half the control height, so a 2-unit stroke is 1.5 px (28 px and 1.75 px until 2026-12-27). The small controls have their own sizes in `src/view/icons.js`. | `--icon` | toolbar (landed) |
| Toolbar padding, button gap | in `tokens.json` | `--bar-pad`, `--bar-gap` | toolbar (landed) |
| Control corner | pill | `--radius-pill` (exists) | toolbar |
| Segmented inner padding | in `tokens.json` (inner buttons 48 − 8 − 2 = 38 px tall, 44 px hit area) | `--seg-pad` | shot panel (landed: the replay speeds) |
| Row padding, row gap, group gap | in `tokens.json` | `--row-pad`, `--row-gap`, `--group-gap` | Settings (landed) |
| Caption gap | in `tokens.json` | `--caption-gap` | Settings (landed) |
| Tab gap | 6 px, not used: the Settings tabs became a segmented control, which takes `--seg-pad` | none | |
| Panel padding | in `tokens.json` | `--panel-pad` | Settings (landed) |
| Panel corner | in `tokens.json` | `--radius-l` (new step) | shot panel (landed: the full-bleed panels) |
| Content corner | in `tokens.json` (panel corner − panel padding) | `--radius-s`, retuned from 10 px | Settings (landed) |
| Body label or select | in `tokens.json` | `--text-body` with `--reading-line` | toolbar and Settings |
| Button or hint | in `tokens.json` | `--text-m` with `--control-line` | toolbar and Settings |
| Caption or tooltip | in `tokens.json` | `--text-s` with `--caption-line` | toolbar |
| Dial label | in `tokens.json` | `--text-xs` with `--label-line` | shot panel |
| Dialog title | in `tokens.json` | `--text-xl` with `--title-line` | Settings |

## Where Thumb meets the scale rules

The text and corner groups are scales with minimum gaps (`tests/tokens.test.js`: text steps 8% apart, corners 25%).
Thumb fits them this way:

- 17 px text replaces the 16 px step instead of joining it (16 to 17 is 6%). So `--text-body` becomes 17 px and all
  page text, the write-up included, grows by 1 px when the toolbar thread lands.
- The 26 px dialog title takes the existing 28 px step (26 to 28 is 7.7%), as the scale's rule asks of a new size.
- The 12 px content corner replaces the 10 px control step (10 to 12 is 20%). Controls become pills, so the step is
  left to rows and inset lists, which is where Thumb puts 12.
- The 36 px panel corner is a new step above 16 px. It replaced the brand's "small and few" corners, which had been
  a recommendation applied without Kim's explicit yes (issue #68): Kim chose Thumb's corners in full on 2026-12-18,
  and `docs/brand.md` (Corners) now says so.

## The toolbar as built

- Seven buttons stay in the bar on a phone (the full-bleed layout has only the match's four, since 31 Dec 2026): Settings, Full screen | Spin, Replay | Undo, Redo, More. They are 48 px where
  the screen allows and never under 44 (a 360 px phone, a 375 px tall phone on its side).
- More shows where the bar cannot hold all thirteen: a landscape window under 900 px wide (its table column is
  too narrow), an upright screen up to 650 px, and a landscape window 520 px high or less. It is a native popover (`popover`,
  `popovertarget`), anchored to the button with CSS anchor positioning and a fixed fallback; Live speed and the two aim
  nudges keep it open because they step, the other rows close it.
- Full bleed drops Full screen from the bar and adds the two aim nudges, so eight share the width: 48 px tall and about
  45 px wide on a 390 px phone, never under 44. Under 390 px the nudge pair moves above the bar and the other six are
  48 px. Keys hides there, since the key legend never shows in full bleed. This replaced nine buttons about 39 px wide,
  the width Kim kept on 2026-12-18, when the shared Toolbar landed (#143).
- Each button nests three sizes: a 24 px icon, a 40 px round fill and a 48 px target. The fill (hover, pressed, focus) is
  clipped to the button's content box, so it stays a circle when the target narrows to 44 px. Rows in the More menu keep
  a full-width fill. Kim picked this on 2026-12-27, after the 28 px icons read as big and the fills as uneven.
- Groups sit 10 px apart, 8 px in the 900 to 980 px window and 6 px on a phone, against 2 px or none between buttons
  (`--bar-split` is half that space). A 1 px by 20 px divider in `--line` marks the middle. Bars at 355 px or less have
  no room for either.
- The bar is 58 px tall (48 + 2 × 4 padding + 2 border); `--bar-h` is computed from the tokens and registered with
  `@property` so it resolves to pixels.

## The shot panel as built

- The [shared Segmented control](../styles/components/segmented-control.css) uses a 48 px track. Match setup
  uses borderless 40 px faces with 44 px native radio targets. Replay uses `--seg-pad` inside and between three 38 px pill
  segments with the pressed one in ivory. Each segment's hit area (`::before`) reaches into the track's padding and half
  the gap, so it is 44 px tall and its width plus 4. `#replay` is at least 138 px wide so that width is 44 too.
- In landscape at 520 px high or less, the right column is 226 px wide. The three speed targets are about
  73 × 44 px each. The later landscape rule in [game.css](../styles/game.css) overrides the earlier 124 px limit.
- The scrub bar's box is 44 px tall; its track stays thin.
- The power bar is a 48 px pill (44 before). The named spins in the full-bleed spin face are 48 px pills.
- The full-bleed panels (the replay row and the spin face) take the 36 px panel corner. Their padding is that corner
  less half a control, 12 px, so a 48 px pill inside nests concentric; the spec's 24 px panel padding is left to Settings,
  where rows, not pills, sit inside.
- The spin ball, the dial and the readouts keep their sizes; the side column has no panel box, as before.

## Settings as built

- The dialog takes the 36 px panel corner and 24 px padding. Its rows sit in inset lists (a block per group on the page
  colour, ruled between rows) with the 12 px content corner, so they nest concentric; Controls' key lists are inset
  lists too. Row labels are 17 px body text, hints 14 px.
- Buttons and selects in the dialog are 48 px pills. The [shared Select](../styles/components/select.css)
  reserves a 30 px slot for the caret. Its centre sits 24 px from the end and follows text direction. The [shared Switch](../styles/components/switch.css) draws a 50 × 30 px track
  inside a 50 × 48 px label. Focus follows the track. The label and the row text both toggle the same setting.
- The [shared Tabs](../styles/components/tabs.css) in Settings have 38 px faces in a 48 px track with `--seg-pad`. Each
  hit area is 44 px tall. Reserve the width of each label before sharing the remaining room. The separate chip variant
  uses 40 px faces with no surrounding track.
- On a phone (600 px and under) the dialog is the screen's width less 8 px each side (the browser's own limit left
  about 2em), and a select with a hint goes under its label: beside it, a 17 px label and its hint got about 110 px and
  wrapped a word a line. A select with no hint (Rails, Castings, Ball set, Playback speed) stays beside its label.
- Settings grew, as the spec expected: Play on a 375 × 667 phone scrolls 768 px in a 587 px dialog (513 px before, no
  scroll); Equipment 2717 px (2775). Nothing was moved or cut to make it fit.

## Open, for the view threads

- Which four buttons go behind More: the toolbar thread built the explore thread's proposal, not Kim's pick. Its
  "Foul" was the restart button (the triangle) misnamed in the fixture, so the four are Keys, Speed, Share shot and
  Restart. Their menu items are 48 px rows (icon and name); a wide window shows them as a group in the bar instead.
- Each surface reports frame cost with the profile-break skill and before and after screenshots.
