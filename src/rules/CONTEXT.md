# src/rules: working here

`docs/add-a-game.md` is the checklist for a new game; AGENTS.md says what a new foul needs. This file holds the rest.

## Invariants

- The reducer is pure at its edge: every public function of `src/rules/match.js` takes plain data and returns new plain data,
  and never mutates its inputs. Undo is a stored value, and the state can cross to a worker. Inside, the games and
  `src/rules/outcome.js` mutate the reducer's private copy only.
- Rules import physics only for balls: `makeBall` and `randomOrientation` (`src/rules/layout.js`,
  `src/rules/drills.js`) and `cloneBall` (`src/rules/match.js`). The referee reads the event log the physics produced
  and never runs physics itself (`tests/boundaries.test.js` holds the import direction).
- Randomness comes from the caller's `Rng` (`src/rng.js`), never `Math.random`, so a seeded test replays exactly.
- Positions come from the params' table size (`src/rules/layout.js`), so a rack fits any table the physics builds.
- The call is fixed at the stroke (`buildCall`), from what the cue points at on the resting balls, not from what was
  last drawn. A stale called ball was a real bug (`tests/controller.test.js`, `tests/browser/stale-call.test.js`).

## Decisions

- Record the IDs actually spotted after a ball leaves the table in MatchState.returned. Describe their final positions after resolving the shot because the foot spot can already be occupied. Clear the list on the next shot.

- Drills are not games: they share the `drill` `GameKey`, so there are seven keys and six games.
- The first-run lessons are drills of one attempt (`LessonKey`, a subset of `DrillKey`), not a new `GameKey`: they
  reuse the drill's fixed layout, target ring, Same shot again and end card. A pass sets `winner` 0; a miss offers only
  Try again. Aim and cue angle pass before any stroke, on state the rules never see (the aim, the cue angle), so the
  controller judges those two; a stroke in them is judged as a pot (aim) or never passes (cue angle). Spec: the
  onboarding Claude Doc linked from the onboarding pull request (Kim, 2026-12-18).
- The aim and shoot lessons are a 12° cut, not straight in: a straight-in shot hit in the middle follows the 1 into
  the corner at ordinary speeds (measured in `tests/match.test.js`, lessons with real physics), and a first shot should
  not teach a scratch.
- In the Call lesson, `shoot` in `src/app/controller.js` requires both explicit picks in either order before
  `buildCall` runs. Only the controller can tell which picks the player made. The reducer receives the completed
  call and checks the shot. Ordinary games can still infer a call from the aim.
- In `src/rules/outcome.js`, capture the previous shooter before `choose` changes the turn. The prompt names
  the player who decides, and the action names the player who would shoot. Keep the option IDs stable because
  `applyChoice` in `src/rules/match.js` resolves the decision by ID.
- Every foul has one wording, in `FOUL_TEXT`; a game names the `FoulKind`, never its own text.
- New or rewritten status lines follow the voice in `docs/brand.md`. The foul wording above is not part of that
  rewrite; the rules tests own it.

## Traps

- `keep()` and `pass()` reset `st.inHand` and `st.msg`, so a helper that sets either before them is silently
  overwritten. The 14.1 rerack lost both its line and its ball in hand that way; `rerack14` now returns whether it
  racked, and `straight.js` reads `inHand` before `keep()` and sets it again after.
- `tests/rules.test.js` runs a real break for every key of `GAMES`, so a game that registers but racks wrongly fails
  there, not in its own scripted cases.
- A wrong default race or points goal (`goalFor`, `raceFor` in `src/rules/match.js`) is barely tested;
  `docs/add-a-game.md` says what does and does not catch it.
