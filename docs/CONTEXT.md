# docs: working here

## Invariants

- A guide here is routed from `AGENTS.md`, and every repo path and `npm run` script it names in backticks is checked
  by `tools/check-context.js`. A guide nothing routes to is dead weight: route it or fold it into the guide that owns
  the topic.
- One home per fact: a guide says where a fact is defined and how it is checked, and links there rather than copying
  it. The physics and rules write-up is `doc.html`, not a guide here.
- Pool terms use the preferred label in `vocabulary.json`.

## Decisions

- Open work, device checks and decisions are GitHub issues, not files; `docs/issues/README.md` only points there.
  The numbered files were moved to issues on 2026-12-15.
- Settled decisions go into the repo with their reason (here, `AGENTS.md` or a folder's `CONTEXT.md`), because the
  project keeps no memory between threads.

## Traps

- A token cannot land before its first use: `tests/tokens.test.js` fails an unused token. A design system picked
  ahead of the restyle (the Thumb geometry, 2026-12-18) is recorded as a contract in `docs/geometry.md`, and each
  surface's pull request adds its own tokens. Loosening the check to let tokens wait would weaken a test.

- `docs/merging.md` describes the gate in `tools/pr-gate.js`; change both in one pull request. The gate script is a
  Kim path, so that pull request waits for Kim.
