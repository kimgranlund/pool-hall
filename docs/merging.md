# Lanes and merging

Every change reaches `main` through a pull request from a `claude/<topic>` branch. The process is sized to the
change: each pull request declares a lane on a `Lane:` line at the top of its body (`.github/pull_request_template.md`),
and the merge gate (`tools/pr-gate.js`, run by `.github/workflows/pr-gate.yml`) decides from the lane, the changed
paths and the labels whether the pull request merges itself once CI is green.

## Lanes

| Lane | For | Before it merges |
|---|---|---|
| quick | copy, a value, a rename, a one-file fix | CI green; merges itself |
| standard | one module, view, input handler, test or doc | CI green; merges itself |
| deep | physics, the referee, shared types, CI's own checks, or anything you want a second reader on | a written plan in the PR, the independent review (the `reviewer` agent in `.claude/agents/reviewer.md`, given the diff, not your conclusions), findings fixed or answered, then the `reviewed` label; merges itself on green |

Pick the smallest lane that fits. The gate raises a lane, never lowers it: touching a path in `DEEP_PATHS` makes the
pull request deep whatever it declares.

## What only Kim merges

The gate labels a pull request `needs Kim` and leaves auto-merge off when it touches a path in `KIM_PATHS`:

- the gate, CI, rulesets and the agents' own rules (`.github/`, `.claude/`, `AGENTS.md`, `CLAUDE.md`, `tools/pr-gate.js`);
- dependencies (`package.json`, `package-lock.json`);
- anything that moves where saved shot links' balls stop (`tests/fixtures/`, `tests/golden.test.js`, `src/app/shotcode.js`).

Anyone can add `needs Kim` by hand to hold a pull request; only Kim removes it. Run the `reviewer` agent on these too
before asking Kim to merge.

## The gate

`node tools/pr-gate.js <pr.json> <files.txt> <rules.json>` prints one verdict:

- `auto`: enable auto-merge (squash); GitHub merges when `verify` and `browser` pass.
- `wait`: draft, deep without `reviewed`, or `main` does not yet require CI (then auto-merge would merge before CI ran).
- `kim`: a `KIM_PATHS` change or the `needs Kim` label.
- `error`: no `Lane:` line; the gate check fails until the body names one.

The workflow runs on `pull_request_target`, so it and the gate script always come from `main`, and it never runs the
pull request's code. It reads the pull request's live state, and runs again when CI finishes, so a pull request marked
ready right after a push is still judged on what it is now. `tests/pr-gate.test.js` plants each case.

## Pull requests

- One concern each, under about 300 changed lines of code (tests, fixtures, docs and the lockfile do not count).
- A pull request open 48 hours gets the `stale` label (`.github/workflows/stale.yml`): merge it, close it or split it.
- Don't stack dependent pull requests. Rebase on `main` before marking ready.
- The pull requests come from Kim's GitHub account, so a review request to Kim fails; assigning Kim is enough.

## Setup only Kim can do (needs Kim)

1. Settings, General, Pull Requests: tick **Allow auto-merge**, and **Automatically delete head branches**.
2. Settings, Rules, Rulesets, New ruleset, **Import a ruleset**: choose `.github/rulesets/main.json`. Check that
   Enforcement status reads **Active**, then press **Create**. Importing only fills in the form. The ruleset then
   appears in the Rulesets list.
3. Merge a throwaway quick pull request that merges itself, to prove the path end to end.

Until step 2 is done, the gate answers `wait` for every pull request, so nothing merges itself.
