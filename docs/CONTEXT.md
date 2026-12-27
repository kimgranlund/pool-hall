# docs: working here

## Invariants

- A guide here is routed from `AGENTS.md` (`tools/check-context.js` fails a guide it does not name), and every repo
  path and `npm run` script it names in backticks is checked by `tools/check-context.js`. A guide nothing routes to is dead weight: route it or fold it into the guide that owns
  the topic.
- One home per fact: a guide says where a fact is defined and how it is checked, and links there rather than copying
  it. The physics and rules write-up is `doc.html`, not a guide here.
- Pool terms use the preferred label in `vocabulary.json`.

## Decisions

- Open work, device checks and decisions are GitHub issues, not files; `docs/issues/README.md` only points there.
  The numbered files were moved to issues on 2026-12-15.
- The write-up (`doc.html`) is being restructured in place, one section per pull request (Kim, 2026-12-18, option A
  of the redesign plan). Every subsection takes one shape: a heading that states its point, a one-sentence takeaway
  (`.take`), a figure or key figures (`.glance`), at most three short paragraphs, an evidence table (`.evidence`:
  claim, how sure, source, checked by; a table of plain facts, such as which cue a stroke gets, is `.facts`), and an "Edge cases and limits" note (`details.notes`). Confidence marks go in
  the table's column rather than mid-sentence. The write-up says how the game works today: no history of fixes and no
  list of next steps (Kim, 2026-12-27), because git and GitHub issues hold those. A rejected approach stays only as the reason
  for the one in use. Where sources
  disagree, the disagreement stays visible in a `.callout`. The components are styled in `styles/game.css` with tokens only.
  Charts are drawn from engine series and checked like the figures (`tools/charts.js`, `tools/CONTEXT.md`).
  Section order follows the reader: what the game does (physics, numbers, rendering, table and rules, the computer
  opponent), then how we know (validation), then how the code is built (architecture), because a player reads from the
  top and the architecture is for contributors (Kim, 2026-12-18, option A).
- Below the game is a short page for players (`#writeup` in `index.html`), and the write-up is a page of its own,
  `doc.html` (Kim, 2026-12-27): most visitors want to play, and the write-up is for the curious. The short page keeps
  to about 600 words in this order: today's table, the games, how to shoot, why it feels real, how we know, the link. Its engine
  numbers are checked like the write-up's, its real-table numbers must be the write-up's (`tests/page.test.js`), and
  old links to a write-up section on the game's address go on to `doc.html`.
- Settled decisions go into the repo with their reason (here, `AGENTS.md` or a folder's `CONTEXT.md`), because the
  project keeps no memory between threads.

## Traps

- A token cannot land before its first use: `tests/tokens.test.js` fails an unused token. A design system picked
  ahead of the restyle (the Thumb geometry, 2026-12-18) is recorded as a contract in `docs/geometry.md`, and each
  surface's pull request adds its own tokens. Loosening the check to let tokens wait would weaken a test.

- `docs/merging.md` describes the gate in `tools/pr-gate.js`; change both in one pull request. The gate script is a
  Kim path, so that pull request waits for Kim.
