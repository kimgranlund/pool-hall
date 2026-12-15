# Agent entry

`CLAUDE.md` loads this file; keep the project's guidance here, not there.

Read this first, then only the file the task needs. README.md has the layout and the commands; this file says where each kind of fact is defined, so nothing here repeats it.

| To find | Read | Checked by |
|---|---|---|
| A type that crosses a module boundary (stroke, shot record, match state, sim port) | `src/contracts.d.ts` | `npm run check` (tsc, strict) |
| What a pool term means and which word to use (cue angle or elevation, cushion or rail, stroke or shot) | `vocabulary.json` | `node tools/check-context.js` |
| Which fouls exist and how each is worded | `FoulKind` in `src/contracts.d.ts`, `FOUL_TEXT` in `src/rules/outcome.js` | `npm run check`, `tests/rules.test.js` |
| What each key and drag modifier does | `src/input/bindings.js` (the one table: keys dispatch from it, the help list and legend are generated from it); step sizes in `src/input/gestures.js` | `tests/bindings.test.js` |
| A number the write-up quotes | `tools/figures.js` | `node tools/doc-figures.js` |
| Which layer may import which | README.md, Layout | `tests/boundaries.test.js` |
| How the physics and rules work, and how sure we are of each claim | `doc.html` | `npm run verify` |
| How to animate and render the table without wasted layout, paint or compositing (CSS, `src/view/`) | `.claude/rules/css-motion.md` | `tests/css-motion.test.js` |

Rules for changes:

- Use the vocabulary's preferred label in new UI text, comments and docs. A new term enters `vocabulary.json` with evidence (where it is used) in the same change. A code identifier named in a concept's evidence as `path#identifier` must still exist, or the check fails.
- A new foul is a new `FoulKind` member plus its `FOUL_TEXT` entry plus a case in the foul taxonomy block of `tests/rules.test.js`.
- `npm run verify` runs every check above. Run it before calling work done.
