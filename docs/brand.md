# Brand rulebook

The game's look, from the brand foundation (first draft, 15 December 2026, kept in the project's shared folder as
`brand-foundation/index.html`). This page holds the rules that are decided and says where each is set and checked.
Values live in `tokens.json`; nothing here repeats them.

| Element | Rule | Set in | Checked by |
|---|---|---|---|
| Fields | Cloth (`--felt`), ink (`--bg`, `--bg2`) and ivory (`--ivory`, the cue ball's ivory). | `tokens.json` | `tests/tokens.test.js` (`--ivory` must equal the Aramith cue ball in `src/view/scene.js`) |
| Accent | One: the 1-ball yellow (`--accent`). It marks the shooter, the call and the win, and what is live now: the tool a held key picks, fine aim, the armed push-out, the cue rack's rating, the jump cue picked up in the jump zone. It sits on ink or cloth, never under ivory text. | `tokens.json` | `tests/tokens.test.js` (`--accent` must equal the 1 ball); the ground is review only |
| Jump zone | A grey band in `--mute` marks the range of cue angles that picks up the jump cue, on the angle dial and the pod's rim, labelled "jump". While the cue is in the range and the jump cue is in hand, the band, its label, the dial's fill and knob and the readout turn the accent, as anything live does. No colour of its own: Kim chose this over the chrome blue of PR 57 (issue 79, 2026-12-17). | `index.html` (`#angle .track`, `.pod .face::before`, `.jz`) | review only |
| Ball colours | For balls, players and data only. No chrome token takes a ball's colour, the accent apart. | `src/view/scene.js` (`SETS`) | `tests/tokens.test.js` ("borrows no other ball colour") |
| Typefaces | Archivo for display and every number, Inter for reading. JetBrains Mono only inside code (`pre`, `code`). | `--font-display`, `--font-ui`, `--font-body`, `--font-mono` | Review only |
| Figures | Numbers in Archivo, narrowed and tabular: 72% width at weight 800 for scores, the end-card score and the cue rack's rating, 88% at 600 or 700 for readouts, dial labels, badges and number columns. The cue rack's other cells stay in Inter for now. | `index.html` (score line, end card, pod, spin, angle and power readouts, speed badge, write-up tables) | Review only |
| Corners | Thumb corners (Kim, 2026-12-18, replacing "small and few"): 6 px marks, 12 px rows and inset lists, 36 px panels, pill controls. Until each surface moves to Thumb (`docs/geometry.md`), the tokens still hold 10 px controls and 16 px panels and sheets. No 20 px step. | `--radius-*` | `tests/tokens.test.js` (scale gaps) |
| Geometry | Thumb: 48 px controls, 17 px text, pill buttons (Kim, 2026-12-17). Its corners are the rule above. The build contract and each value's token are in `docs/geometry.md`. | `tokens.json`, as each surface adopts it | `tests/tokens.test.js` (scale gaps, unused tokens) |
| Grid | The diamonds cut the bed into 8 by 4 squares; one square is the sizing module for a new screen. A guide, not a CSS rule: the table sets the page, and `docs/mobile-full-bleed.md` sets the phone. | Review | None |

## Contrast of the accent

Measured with the WCAG 2 ratio and APCA (text on ground), `#f6b40e`:

| Ground | WCAG | APCA Lc |
|---|---|---|
| ink `--bg` | 10.6 | 68 |
| `--bg2` | 9.9 | 68 |
| control face `--face` | 8.9 | 66 |
| cloth `--felt` | 1.7 | 23 |
| ivory `--ivory` | 1.5 | 22 |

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
| Favicon | The Pocket cut for small sizes, on a 16-unit grid so every edge lands on whole pixels at 16, 32 and 48 px: an ink tile, a 12-unit ivory bed with a 7-unit jaw cut away, the 1 ball (5 units) in the jaw, flush with the bed's outer edges. | `icon.svg`, linked from `index.html`; `tests/tokens.test.js` ties its colours to `--bg`, `--ivory` and `--accent` |
| Link preview | `social-preview.png`, 1280 by 640: a real 9-ball break on the CSS table, frozen 0.11 s after the stroke, beside the lock-up and "A pool table drawn in CSS. The physics is real." (headline in Archivo 800 at 80% width, the second sentence in `--mute`; the line under it in Inter). Text stays 72 px inside the edge, past GitHub's 40 px safe margin. The page's `og:image` and `twitter:image`, and the repo's Social preview (uploaded by hand in the repo's settings). Redraw with `node tools/social-preview.js` after the table's look changes. | `tools/social-preview.js` (colours from `tokens.json`); `tests/social-preview.test.js` ties the file to the tags and the Pages workflow |
| Lock-up | The bare Pocket mark, then the wordmark (Archivo 800, 80% width, the name as written). The bed is the cap height plus the ball (26 px at a 28 px wordmark), the gap one ball (7 px), the bed on the baseline. The tile is for the favicon and app icon only. One yellow ball per lock-up: the mark keeps it, so the words carry none. | `.lockup` and `.wordmark` in `index.html`, at the head of the write-up in `doc.html` |

The play screen shows no wordmark: every pixel there goes to the table.

## Voice

Recommended in issue #68 and applied; Kim may reverse it. A knowing regular at the rail: quiet, exact, dry. A status
line says what happened in as few words as the table needs, and never shouts or sells ("EPIC SHOT!!!" and "Unlock
the Golden Cue" are what it won't say). The first lines rewritten are the 14.1 rerack and the break and run in
`src/rules/`, checked in `tests/rules.test.js` and `tests/match.test.js`; other lines ("Bank!", "Good shot.") have
not been reviewed yet. The foul wording stays in `FOUL_TEXT` (`src/rules/outcome.js`), guarded by
`tests/rules.test.js`.

## Open

- Voice: the rest of the status lines (issue #68).
- No check on a real phone screen.
