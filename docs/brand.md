# Brand rulebook

The game's look, from the brand foundation (first draft, 15 December 2026, kept in the project's shared folder as
`brand-foundation/index.html`). This page holds the rules that are decided and says where each is set and checked.
Values live in `tokens.json`; nothing here repeats them.

| Element | Rule | Set in | Checked by |
|---|---|---|---|
| Fields | Cloth (`--felt`), ink (`--bg`, `--bg2`) and ivory (`--ivory`, the cue ball's ivory). | `tokens.json` | `tests/tokens.test.js` (`--ivory` must equal the Aramith cue ball in `src/view/scene.js`) |
| Accent | One: the 1-ball yellow (`--accent`). It marks the shooter, the call and the win, and what is live now: the tool a held key picks, fine aim, the armed push-out, the cue rack's rating. It sits on ink or cloth, never under ivory text. | `tokens.json` | `tests/tokens.test.js` (`--accent` must equal the 1 ball); the ground is review only |
| Ball colours | For balls, players and data only. No chrome token takes a ball's colour, the accent apart. | `src/view/scene.js` (`SETS`) | `tests/tokens.test.js` ("borrows no other ball colour") |
| Typefaces | Archivo for display and every number, Inter for reading. JetBrains Mono only inside code (`pre`, `code`). | `--font-display`, `--font-ui`, `--font-body`, `--font-mono` | Review only |
| Figures | Numbers in Archivo, narrowed and tabular: 72% width at weight 800 for scores, the end-card score and the cue rack's rating, 88% at 600 or 700 for readouts, dial labels, badges and number columns. The cue rack's other cells stay in Inter for now. | `index.html` (score line, end card, pod, spin, angle and power readouts, speed badge, write-up tables) | Review only |
| Corners | Small and few, from the corner scale. | `--radius-*` | `tests/tokens.test.js` (scale gaps) |
| Grid | The diamonds cut the bed into 8 by 4 squares; one square is the layout module. | Not applied yet | None |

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
ink keyline: `--keyline` (1 px of `--bg` outside and inside) on the call ring and the drill ring, and a 1 px ink
shadow on the fine-aim line. Their long edges then meet ink at 10.6:1; the drill ring is dashed, so its dash ends
still meet cloth. The called pocket's ring sits on the dark
pocket and needs none. The pod's held-tool ring sits against the ivory cue-ball face at 1.5:1 and reads against its
outer edge, which is ink.

## Marks

| Mark | Rule | Set in |
|---|---|---|
| Favicon | The Pocket cut for small sizes: an ink tile, the ivory bed with one jaw cut away, the 1 ball inside the jaw, larger than in the icon so it stays a ball at 16 px. | `icon.svg`, linked from `index.html`; `tests/tokens.test.js` ties its colours to `--bg`, `--ivory` and `--accent` |
| Lock-up | The Pocket icon, then the wordmark (Archivo 800, 80% width, the name as written). One yellow ball per lock-up: the icon keeps it, so the words carry none. | `.lockup` and `.wordmark` in `index.html`, at the head of the write-up in `doc.html` |

The play screen shows no wordmark: every pixel there goes to the table.

## Voice

A knowing regular at the rail: quiet, exact, dry. Status lines say what happened in as few words as the table needs,
and never shout, count points or sell ("EPIC SHOT!!!" and "Unlock the Golden Cue" are what it won't say). Lines in
the game now: "Racking." when 14.1 reracks, "Break and run." before the win line when the breaker never gave up the
table, and "Same shot tomorrow." at the end of a drill set. The foul wording stays in `FOUL_TEXT`
(`src/rules/outcome.js`), guarded by `tests/rules.test.js`.

## Open

- Corners, grid and voice: recommendations in issue #68, waiting for Kim.
- No check on a real phone screen.
