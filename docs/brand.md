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
carries meaning; the softer gold it replaced was 2.4:1 there, so neither passed. On the table it appears as the called
pocket's ring (on the dark pocket), the drill ring and the fine-aim line (on cloth), and the pod's held-tool ring
and fine badge. The held-tool ring sits against the ivory cue-ball face at 1.5:1 and reads only against its outer
edge.

## Open

- The corner scale: whether the 20 px sheets (`--radius-l`) stay.
- The grid as a layout rule.
- The Pocket icon's favicon cut and the wordmark lock-up; the game shows no wordmark yet.
- The voice lines and the platform; game text is unchanged.
- No check on a real phone screen.
