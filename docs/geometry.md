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
`index.html` in the same pull request as the restyle. All three surfaces live in the one stylesheet in `index.html`,
so the threads run one after another in this order: toolbar (with the More menu), shot panel, Settings.

## The values and their tokens

Computed by the ui-geometry calculator (ladder preset): base text n = 17 px, unit q = 6 px. Not yet seen in the game.

| Thumb | Value | Token | First surface |
|---|---|---|---|
| Control height | in `tokens.json` | `--control-h` (group `size`) | toolbar (landed) |
| Control inset, text inset | in `tokens.json` | `--control-inset`, `--control-pad` | toolbar (landed: the More menu rows) |
| Icon | in `tokens.json` (28 px, not the calculator's 30: the glyphs are drawn on a 24 grid, and 28 keeps their stroke near 2 px and leaves the speed badge its corner) | `--icon` | toolbar (landed) |
| Toolbar padding, button gap | in `tokens.json` | `--bar-pad`, `--bar-gap` | toolbar (landed) |
| Control corner | pill | `--radius-pill` (exists) | toolbar |
| Segmented inner padding | in `tokens.json` (inner buttons 48 − 8 − 2 = 38 px tall, 44 px hit area) | `--seg-pad` | shot panel (landed: the replay speeds) |
| Row padding, row gap, group gap | 12 px, 18 px, 18 px | `--row-pad`, `--row-gap`, `--group-gap` | Settings |
| Caption gap, tab gap | 9 px, 6 px | `--caption-gap`, `--tab-gap` | Settings |
| Panel padding | 24 px | `--panel-pad` | Settings |
| Panel corner | in `tokens.json` | `--radius-l` (new step) | shot panel (landed: the full-bleed panels) |
| Content corner | 12 px (panel corner − panel padding) | `--radius-s`, retuned from 10 px | Settings |
| Body text | in `tokens.json` (retuned from 16 px) | `--text-body` | toolbar (landed) |
| Hint, small | 14 px, 12 px | `--text-m`, `--text-s` (exist) | as used |
| Dialog title | 28 px, not the calculator's 26 | `--text-xl` (exists) | Settings |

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

- Seven buttons stay in the bar on a phone: Settings, Full screen | Spin, Replay | Undo, Redo, More. They are 48 px where
  the screen allows and never under 44 (a 360 px phone, a 375 px tall phone on its side).
- More shows where the bar cannot hold all ten (517 px): a landscape window under 870 px wide (its table column is
  too narrow), an upright screen under 540 px, and a phone on its side. It is a native popover (`popover`,
  `popovertarget`), anchored to the button with CSS anchor positioning and a fixed fallback; Speed keeps it open
  because it steps, the other rows close it.
- Full bleed adds the two aim-nudge buttons, so nine share the width there: 48 px tall and about 39 px wide on a 390 px
  phone (31 before). Keys hides there, since the key legend never shows in full bleed. Kim kept that width on
  2026-12-18 over giving the nudge pair its own pill (which would keep 48 px but cover more of the table).
- The bar is 58 px tall (48 + 2 × 4 padding + 2 border); `--bar-h` is computed from the tokens and registered with
  `@property` so it resolves to pixels.

## The shot panel as built

- The replay speeds are a segmented control: a 48 px pill track, `--seg-pad` inside and between, three 38 px pill
  segments with the pressed one in ivory. Each segment's hit area (`::before`) reaches into the track's padding and half
  the gap, so it is 44 px tall and its width plus 4. `#replay` is at least 138 px wide so that width is 44 too.
- On a phone on its side the right column stays 124 px, so the speeds' hit areas are 39 px wide there (35 before).
  Kim chose this on 2026-12-18 over widening the column, which would have narrowed the table about 3% on a 667 px phone.
- The scrub bar's box is 44 px tall; its track stays thin.
- The power bar is a 48 px pill (44 before). The named spins in the full-bleed spin face are 48 px pills.
- The full-bleed panels (the replay row and the spin face) take the 36 px panel corner. Their padding is that corner
  less half a control, 12 px, so a 48 px pill inside nests concentric; the spec's 24 px panel padding is left to Settings,
  where rows, not pills, sit inside.
- The spin ball, the dial and the readouts keep their sizes; the side column has no panel box, as before.

## Open, for the view threads

- Which four buttons go behind More: the toolbar thread built the explore thread's proposal, not Kim's pick. Its
  "Foul" was the restart button (the triangle) misnamed in the fixture, so the four are Keys, Speed, Share shot and
  Restart. Their menu items are 48 px rows (icon and name); a wide window shows them as a group in the bar instead.
- Settings grows at 17 px text: check the short upright phone.
- Each surface reports frame cost with the profile-break skill and before and after screenshots.
