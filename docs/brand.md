# Brand rulebook

The game's look, from the brand foundation (first draft, 15 December 2026, kept in the project's shared folder as
`brand-foundation/index.html`). This page holds the rules that are decided and says where each is set and checked.
Values live in `tokens.json`; nothing here repeats them.

| Element | Rule | Set in | Checked by |
|---|---|---|---|
| Fields | Cloth (`--felt`), ink (`--bg`, `--bg2`) and ivory (`--ivory`, the cue ball's ivory). | `tokens.json` | `tests/tokens.test.js` (`--ivory` must equal the Aramith cue ball in `src/view/scene.js`) |
| Selection and focus | Outline the selected game or drill in ivory. Fill the selected opponent, Settings tab and replay speed with ivory. Use page ink on those fills. Keep the keyboard focus ring outside the control so it remains visible around a selection. | `--selection`, `--segment`, `--inverse`, `--focus` | `tests/tokens.test.js` and the [colour guide](../design-system/#colours) |
| Controls | Use brighter ink for enabled tools and game descriptions than for hints. Keep switch tracks distinct from field borders. Use `--line` for dividers and the quieter `--fine-line` for chart grids and potted-ball outlines. | `tokens.json` and `styles/game.css` | [Colour examples](../design-system/#colours) |
| Accent | One: the 1-ball yellow (`--accent`). It marks the shooter, the call and the win, and what is live now: the tool a held key picks, fine aim, the armed push-out, the cue rack's rating, the jump cue picked up in the jump zone, the pro's shot when asked for. It sits on ink or cloth, never under ivory text. | `tokens.json` | `tests/tokens.test.js` (`--accent` must equal the 1 ball); the ground is review only |
| Jump zone | A grey band in `--mute` marks the range of cue angles that picks up the jump cue, on the angle dial and the pod's rim, labelled "jump". While the cue is in the range and the jump cue is in hand, the band, its label, the dial's fill and knob and the readout turn the accent, as anything live does. No colour of its own: Kim chose this over the chrome blue of PR 57 (issue 79, 2026-12-17). | `styles/game.css` (`#angle .track`, `.pod .face::before`, `.jz`) | review only |
| Ball colours | For balls, players and data only. No chrome token takes a ball's colour, the accent apart. Exception, marketing art only: the link preview may show white and all eight ball colours as the speed-gram run (Kim, 2026-12-20, preview-and-icon exploration: the palette is what says billiards without drawing a table). The icon and lock-up keep to white and the accent. The game's own chrome is unchanged. | `src/view/scene.js` (`SETS`); the preview's colours come from `SETS.aramith` in `tools/social-preview.js` | `tests/tokens.test.js` ("borrows no other ball colour") |
| Interface icons | Draw in the control’s text colour. Keep the game name beside each rack and the pocket width beside its symbol. The control supplies the accessible name. | `src/view/icons.js` and the [design reference](../design-system/#iconography) | `tests/browser/toolbar.test.js`, `tests/browser/onboarding.test.js`, `tests/browser/settings-tabs.test.js` |
| Typefaces | Use Archivo for display, with compact titles at 80% width. Inter sets instructions at 400 and actions at 600. [Paper Mono](https://github.com/paper-design/paper-mono) sets code and the game log at 400. Load the variable WOFF2 from jsDelivr at v1.000. | `--font-display`, `--font-ui`, `--font-body`, `--font-mono` | [Type examples](../design-system/#typography) and `design-system/check.js` |
| Spacing | Pair each interface size with its line height. Use the shared uppercase tracking for group headings in Settings and the game and race on the result card. Keep the wordmark and ball numbers at their own tighter spacing. | `tokens.json` (type-spacing) and `styles/game.css` | `tests/tokens.test.js` and `design-system/check.js` |
| Figures | Set scores and cue ratings in tabular Archivo at 72% width and weight 800. Use 88% at 600 or 700 for readouts, dial labels, badges and number columns. The cue rack uses Inter for measurements and notes. | `styles/game.css` (score line, end card, pod, spin, angle and power readouts, speed badge, write-up tables) | [Type examples](../design-system/#typography) |
| Corners | Thumb corners (Kim, 2026-12-18, replacing "small and few"): 6 px marks, 12 px rows and inset lists, 36 px panels, pill controls. Until each surface moves to Thumb (`docs/geometry.md`), the tokens still hold 10 px controls and 16 px panels and sheets. No 20 px step. | `--radius-*` | `tests/tokens.test.js` (scale gaps) |
| Geometry | Thumb: 48 px controls, 17 px text, pill buttons (Kim, 2026-12-17). Its corners are the rule above. The build contract and each value's token are in `docs/geometry.md`. | `tokens.json`, as each surface adopts it | `tests/tokens.test.js` (scale gaps, unused tokens) |
| Grid | The diamonds cut the bed into 8 by 4 squares; one square is the sizing module for a new screen. A guide, not a CSS rule: the table sets the page, and `docs/mobile-full-bleed.md` sets the phone. | Review | None |

## Contrast of the accent

The table gives WCAG 2 ratios for the 1-ball yellow against solid sRGB colours, rounded to one decimal place.
See [APCA readings](../design-system/#ui-readings) for text, icons and edges in the game.

| Ground | WCAG ratio |
|---|---|
| ink `--bg` | 10.6 |
| panel `--bg2` | 8.8 |
| control face `--face` | 6.6 |
| cloth `--felt` | 1.7 |
| ivory `--ivory` | 1.5 |

On ink the accent passes for text at any size. On cloth it is below the 3:1 that WCAG 1.4.11 asks of a graphic that
carries meaning (the softer gold it replaced was 2.4:1 there). So wherever the accent lies on the cloth it carries an
ink keyline: `--keyline` (1 px of `--bg` outside and inside) on the call ring and the drill ring, and a 0.5 px ink
shadow on the fine-aim line (1 device pixel at 2×, 1.5 at 3×, antialiased at 1×). Their long edges then meet ink at 10.6:1; the drill ring is dashed, so its dash ends
still meet cloth. The call ring is at least 2r + 12 px across (its outer keyline draws 1 px beyond), so on a phone, where the ball
measures 4.5 to 4.7 px in radius, its strokes still leave a 3 px gap.
The called pocket's ring sits on the dark pocket and needs none. The pod's held-tool ring sits against the ivory cue-ball face at 1.5:1 and reads against its
outer edge, which is ink.

## Marks

| Mark | Rule | Set in |
|---|---|---|
| Favicon | Two discs of the speed-gram run, the yellow 1 behind and the ivory cue disc in front, offset up and right by the run's own step (82 by 40 at a 118 radius), on an ink tile; each disc carries an ink keyline where they overlap. Fitted so the pair reaches 6.2 of 8 units from the centre, inside the 40% maskable safe zone. Chosen over the Pocket (Kim, 2026-12-20, preview-and-icon exploration round 6: nine discs too granular, three discs right in scale, white and yellow only). Circles cannot put every edge on whole pixels; at 16 px each disc is about 9 px across. | `icon.svg`, linked from `index.html`; `tests/tokens.test.js` ties its colours to `--bg`, `--accent` and `--ivory` |
| Link preview | `social-preview.png`, 1280 by 640, on ink: the speed-gram, white then the 1 to 8 in an even diagonal run, discs 47% of the card's height, leaving the card at the top right; the lock-up at the top left and the line "Church of the Good Hustle." (Archivo 800 at 80% width) under it. Kim chose the run, its size and the line over the earlier frozen break (2026-12-20, preview-and-icon exploration rounds 2 to 6); the line nods to Fast Eddie Felson. The name is lost when an app crops the card square (measured in the exploration). The page's `og:image` and `twitter:image`, and the repo's Social preview (uploaded by hand in the repo's settings). Redraw with `node tools/social-preview.js`. | `tools/social-preview.js` (colours from `tokens.json` and `SETS.aramith`); `tests/social-preview.test.js` ties the file to the tags and the Pages workflow |
| claude.ai thumbnail | `thumbnail.jpg`, 2000 by 1050: a 9-ball break just after contact, close up on the game's own table, all nine numbers facing up, turned 14 degrees. No words: claude.ai prints the name beside it. It replaces the automatic screenshot, which showed the toolbar and an empty right-hand side. Publish the file with the artifact; GitHub Pages does not use it. Redraw with `node tools/thumbnail.js` after a change to the look of the balls or cloth. | `tools/thumbnail.js`; `index.html` (`artifact-thumbnail`); `tests/social-preview.test.js` |
| Lock-up | The two-disc mark, then the wordmark (Archivo 800, 80% width, the name as written). Lock-up C (Kim, 2026-12-20, exploration round 7): the mark is 1.5 cap heights tall (cap 0.685 em), its centre on the middle of the capitals, so it hangs equally above the cap line and below the baseline; the gap is one disc radius (0.439 em). The tile is for the favicon and app icon only. One yellow ball per lock-up: the mark keeps it, so the words carry none. The discs are classed `white` and `yellow`, never `cue`: the cue stick's `.cue` rule clips anything with that class to a polygon. | `.lockup` and `.wordmark` in `styles/foundations/base.css` for the welcome screen, guide and write-up |

The play screen shows no wordmark: every pixel there goes to the table.

## Voice

Recommended in issue #68 and applied; Kim may reverse it. A knowing regular at the rail: quiet, exact, dry. A status
line says what happened in as few words as the table needs, and never shouts or sells ("EPIC SHOT!!!" and "Unlock
the Golden Cue" are what it won't say). The first lines rewritten are the 14.1 rerack and the break and run in
`src/rules/`, checked in `tests/rules.test.js` and `tests/match.test.js`; other lines ("Bank!", "Good shot.") have
not been reviewed yet. The foul wording stays in `FOUL_TEXT` (`src/rules/outcome.js`), guarded by
`tests/rules.test.js`.

## Open

- The preview-and-icon exploration (link card, icon, lock-up; seven rounds) is kept in the project's shared folder as `explore/preview-and-icon/`, with each round's page and feedback. Not checked on a phone or in a real chat app's unfurl.

- Voice: the rest of the status lines (issue #68).
- No check on a real phone screen.
