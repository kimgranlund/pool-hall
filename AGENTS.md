# Agent entry

`CLAUDE.md` loads this file; keep the project's guidance here, not there.

Read this first, then only the file the task needs. README.md has the layout and the commands; this file says where each kind of fact is defined, so nothing here repeats it.

[`HANDOFF.md`](HANDOFF.md) is a dated closeout of one past session, kept for background. When you resume an issue or pull request, take its current state from GitHub: the discussion, the branch's head commit and the CI runs. Open work stays in issues, not in that file.

## Working together

Confirm the assigned checkout, branch and task before editing. Check for concurrent work and preserve other sessions’ changes. A branch prefix alone grants no ownership.

- Codex handles the design system, shared styles, website presentation, accessibility and front-end interactions, including their tests and guidance.
- Claude handles the engine, rules, controller, AI, audio engine, persistence, replay data, infrastructure and other work outside that scope.
- Coordinate before changing input semantics, controller contracts, shared scripts or repository-wide instructions. For example, Codex can block a pointer reaching the table behind a dialog. A change to how the controller interprets a shot goes to Claude. Hand over the reproduction, expected and observed behavior, affected interface and checks already run. Stop at the disputed boundary until ownership is clear.

## Where to look

| To find | Read | Checked by |
|---|---|---|
| What each file in a folder holds; the invariants, decisions and traps for working there | that folder's `INDEX.md` (file map) and `CONTEXT.md` (why and how), in `src/`, `src/physics/`, `src/rules/`, `src/app/`, `src/view/`, `src/input/`, `src/audio/`, `tests/`, `tools/` and `docs/` (`src/app/ai/`, `src/rules/games/` and `tests/browser/` have an `INDEX.md` too) | `node tools/check-context.js` (each `INDEX.md` lists exactly its folder; those folders must have both files) |
| Which lint rules run, and where `any` may not be used | `.oxlintrc.json`; why these and no style rules in `tools/CONTEXT.md` | `npm run lint` |
| A type that crosses a module boundary (stroke, shot record, match state, sim port) | `src/contracts.d.ts` | `npm run check` (tsc, strict) |
| What a pool term means and which word to use (cue angle or elevation, cushion or rail, stroke or shot) | `vocabulary.json` | `node tools/check-context.js` |
| Which fouls exist and how each is worded | `FoulKind` in `src/contracts.d.ts`, `FOUL_TEXT` in `src/rules/outcome.js` | `npm run check`, `tests/rules.test.js` |
| What each key and drag modifier does | `src/input/bindings.js` (the one table: keys dispatch from it, the help list and legend are generated from it); step sizes in `src/input/gestures.js` | `tests/bindings.test.js` |
| What a new game needs (types, rules module, rack, menu, tests, write-up) | `docs/add-a-game.md` | `npm run check`, the real-break loop in `tests/rules.test.js`, `tests/browser/smoke.test.js` |
| A number the write-up quotes | `tools/figures.js` | `node tools/doc-figures.js` |
| Which layer may import which | README.md, Layout | `tests/boundaries.test.js` |
| How the physics and rules work, and how sure we are of each claim | `doc.html` | `npm run verify` |
| A colour, font, corner radius, font size or shadow of the page chrome (design tokens) | `tokens.json`, declared in the `:root` rule of `styles/foundations/tokens.css` | `tests/tokens.test.js`; `node tools/style-diff.js <before> <after>` for a change meant to look the same |
| Which colour is the accent, which ball colours chrome may use, which typeface sets a number (the brand rules) | `docs/brand.md` | `tests/tokens.test.js` |
| The chrome's sizes (the Thumb geometry: 48 px controls, 17 px text) and how each surface took them | `docs/geometry.md`; the values in `tokens.json` | `tests/tokens.test.js` |
| The full-bleed phone layout: its crop rule, the touch controls and why each was chosen | `docs/mobile-full-bleed.md`; the built record in `src/view/CONTEXT.md` and `src/input/CONTEXT.md` | `tests/browser/bleed.test.js` |
| Which lane a pull request is in, what merges itself and what waits for Kim | `docs/merging.md`; the gate is `tools/pr-gate.js` | `tests/pr-gate.test.js` |
| What a physics change owes: the source it is compared with, the golden fixture, the shot-link version | `.claude/rules/physics.md` | `tests/golden.test.js` and `tests/shotcode.test.js` (a changed fixture needs a new shot-link version; presets the golden scenarios skip are not covered); the source is checked in review |
| How to animate and render the table without wasted layout, paint or compositing (CSS, `src/view/`) | `.claude/rules/css-motion.md` | `tests/css-motion.test.js` |

Rules for changes:

- Before editing in a folder, read its `INDEX.md` and `CONTEXT.md` (or the nearest ones above it). A file added,
  removed or renamed gets its `INDEX.md` row in the same change. A decision settled or a trap found while working there
  goes into that folder's `CONTEXT.md` with its reason; a fact another file already owns gets a pointer, not a copy.
- Use the vocabulary's preferred label in new UI text, comments and docs. A new term enters `vocabulary.json` with evidence (where it is used) in the same change. A code identifier named in a concept's evidence as `path#identifier` must still exist, or the check fails.
- New chrome CSS uses a token from `tokens.json` (`var(--name)`) for colours, fonts, corner radii and font sizes. A new
  token goes into `tokens.json` and the `:root` rule together; a rule that draws the table itself (wood, cloth, metal,
  balls) may keep literal values only if its selector is listed under `material`.
- A new foul is a new `FoulKind` member plus its `FOUL_TEXT` entry plus a case in the foul taxonomy block of `tests/rules.test.js`.
- Before calling work done, run `npm run verify` and follow the browser and reporting requirements in `.claude/skills/verify/SKILL.md`. For guide changes also follow [guide checks](design-system/CONTEXT.md#checks).

## Starting work and running CI

- For Codex design and front-end tasks, follow [front-end startup](design-system/TESTING.md#start-a-session). Start with readiness and the affected case. Reserve full verification for completion.
- For other cloud tasks, run `tools/start-check.sh` by hand at startup. Project threads skip repo hooks. Report any FAILED line before continuing.
- Use the preinstalled Chromium; never run `playwright install`.
- CI (`.github/workflows/ci.yml`) runs `npm run verify`, `npm run test:browser` and `node design-system/check.js` on
  every pull request; only the GitHub runner installs its own Chromium. Open work and device checks are GitHub issues,
  not files; label an issue `needs Kim` when only Kim can do it (a check on a real device, a decision, a GitHub setting).
- This repository is the source of truth. The project's shared folder `/mnt/project-files/css-pool/` is a stale copy
  from before the repo existed; do not edit it.
- Push rule (2026-12-16, replaces the 2026-12-15 rule): push work to a `claude/<topic>` branch and open a pull request
  whose body carries a `Lane:` line (quick, standard or deep; `docs/merging.md`). Never push to `main`, never
  `--no-verify`, never merge by hand. Quick and standard pull requests merge themselves when CI is green. A deep one
  gets the independent review first: the `reviewer` agent (`.claude/agents/reviewer.md`, Fable, read-only) given the
  diff and not your conclusions; fix or answer what it finds, then add the `reviewed` label (a later push takes it off). The gate holds anything
  under its Kim paths (CI, the agents' rules, dependencies, the golden fixture and shot-link version) as `needs Kim`;
  review those the same way and add `reviewed`. Then it needs Kim's approval in the project: an option Kim picked on a
  decision card, or Kim's own message for that pull request, held by the thread itself (a relay's summary does not
  count). Once Kim approves, that Claude project thread adds `kim-approved` and comments with the head and a link to
  Kim's card or message, and it merges itself on green. Codex and other agents never add `kim-approved`; no one adds
  it without that approval, and a thread re-adds it after a push only for changes inside what Kim approved. Any agent
  may take it off to stop an unsafe merge, saying why (docs/merging.md, Kim's approval). Commit and push work in progress on long tasks, as a draft.
- Never use a `*_API_KEY` environment variable to call a model (Fable included) for reviews or development work. Those keys
  are for the game's runtime only (Kim, 2026-12-15).
- Skills: `.claude/skills/verify` before calling work done; `.claude/skills/profile-break` for any rendering change.
