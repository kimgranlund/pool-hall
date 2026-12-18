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
| Control height | 48 px | `--control-h` (new group `size`) | toolbar |
| Control inset, text inset | 9 px, 18 px | `--control-inset`, `--control-pad` | toolbar |
| Icon | 28 px (the calculator says 30; the toolbar thread picks one and says why) | `--icon` | toolbar |
| Toolbar padding, button gap | 4 px, 2 px | `--bar-pad`, `--bar-gap` | toolbar |
| Control corner | pill | `--radius-pill` (exists) | toolbar |
| Segmented inner padding | 4 px (inner buttons 48 − 8 − 2 = 38 px tall) | `--seg-pad` | shot panel |
| Row padding, row gap, group gap | 12 px, 18 px, 18 px | `--row-pad`, `--row-gap`, `--group-gap` | Settings |
| Caption gap, tab gap | 9 px, 6 px | `--caption-gap`, `--tab-gap` | Settings |
| Panel padding | 24 px | `--panel-pad` | Settings |
| Panel corner | 36 px | `--radius-l` (new step) | Settings |
| Content corner | 12 px (panel corner − panel padding) | `--radius-s`, retuned from 10 px | Settings |
| Body text | 17 px | `--text-body`, retuned from 16 px | toolbar |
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
- The 36 px panel corner is a new step above 16 px. It contradicts the brand's "small and few" corners
  (`docs/brand.md`, Corners), which was a recommendation applied without Kim's explicit yes (issue #68). The corner
  rows above wait for Kim's answer on that; the sizes and text do not.

## Open, for the view threads

- Which four buttons go behind More (Keys, Share shot, Speed and Foul is a proposal, not Kim's); its menu items are
  48 px rows.
- The 38 px inner buttons of a segmented control: give them a 44 px hit area or accept 38.
- Settings grows at 17 px text: check the short upright phone.
- Each surface reports frame cost with the profile-break skill and before and after screenshots.
