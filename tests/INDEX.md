# tests: what each suite holds

The why and the traps are in `CONTEXT.md` beside this file. `node tools/check-context.js` fails when this list and the
folder disagree. `npm test` runs every `*.test.js` here; `npm run test:browser` runs `browser/`.

Physics
- `glass.test.js`: the bend of liquid glass at a pane's edge, and that its filter has no length in pixels.
- `physics.test.js`: the engine against textbook results and reference data; each check names its source.
- `rail.test.js`: the rail against OpenBilliards' measured angled-rail matrix, each finding with a control; its own file so the slowest physics runs beside the rest.
- `golden.test.js`: the bit-for-bit lock on the physics against `fixtures/`, with a rounding tolerance on ball orientation only (a Kim path).
- `events.test.js`: the event solver against the fixed-substep stepper, and its root finder.
- `pockets.test.js`: pocket presets: straight shots drop, a ball at a jaw point rattles out.
- `table-size.test.js`: the 7, 8 and 9 ft beds against their published lengths, the same pockets on each, and every game's rack set and broken inside the bed.
- `table-size-game.test.js`: matches on a smaller table: a new game, undo, the table of the day, the saved game, drills and lessons, and the computer player.
- `shot.test.js`: a shot simulated ahead and played back through the worker port ends bit for bit as in-thread.

Rules and matches
- `gamelog.test.js`: the game log: one entry per shot, replay links matched before or after the shot settles, text that parses back, the oldest shots dropped past the limit.
- `progress.test.js`: experience points and cue unlocks: each feat, wins and who earns, the saved profile, undo and redo, two tabs, the controller refusing a locked cue, a real jump through the controller.
- `rules.test.js`: scripted shot records for each game, the foul taxonomy, then real breaks for every game.
- `match.test.js`: races, match stats, the drills and the first-run lessons, scripted and with real physics.
- `daily.test.js`: the table of the day: two days pinned to the bit, ten years of fair layouts, each kind of unfair one refused, and the rules for clearing it in visits.

App
- `daily-app.test.js`: the table of the day in the app: the first try cannot be undone, restarted or started afresh, the first result stays, the same pockets and cloth for everyone, the day link and the text to share.
- `onboarding.test.js`: the first-run onboarding: the saved record, where the page opens, skip and resume, and the controller's aim and cue angle pass tests, the hand-made call, lesson feedback, Show me examples and Undo after leaving lessons.
- `level.test.js`: the player's own level: kept, bad values passed over, one level for Settings and the plays.
- `tablerun.test.js`: a picture to a planned run: what is settled and what is asked, putting a ball right, pocket names from each rail, words by level.
- `coachserver.test.js`: the coach’s server and the page’s way to it, against a stand-in for Anthropic: who is answered, what a page may ask, spending limits, rounds of tools.
- `record.test.js`: Player 1's record: what a shot adds, by opponent, undo and redo, two tabs, unreadable saves.
- `photolayout.test.js`: the layout read from a photo: what is flagged and why, corrections that keep every ball resting and apart, swapped numbers, undo, another table size, and no confirmed layout while a ball needs a look.
- `photoflow.test.js`: the phone's photo page as a sequence: the scenes in order, the balls one in doubt may be, the answers kept from last time, an action asked for early.
- `photoread.test.js`: reading a photo with a stand-in for Claude: places back in the photo's own pixels, balls without a clear answer flagged, a far table looked at twice, and what each bad answer is called.
- `photoscene.js`: a made-up photo of a table for the photo tests: the marks a camera would give and a plain picture of them.
- `playwatch.test.js`: watching a plan: every stroke starts and ends where the plan has it; again, half way, and the ends of the plan; the whole plan as one film: dragged, held, slowed, its last frame.
- `photosteps.test.js`: the twelve steps' order, giving a reading up, and what each score follows.
- `photosolve.test.js`: exact marks from four views on two table sizes give the balls' places; marks a little out, an invented sight and a missing pocket; the sights and the table's size found in a drawn picture; what is refused; which way round the table lies; the photo worker's replies, with how much of the table is out of the photo.
- `plays.test.js`: the plays screen's session: what is asked, the same comparison in small lots, stopping it, and that the shot drawn is the plan's own.
- `phototable.test.js`: a suggested shot plays out as its plan says on every fixed layout, can be set up again, and leaves the match as it was, a shot still rolling included.
- `playtext.test.js`: the plays screen's words: no digit outside a value from the answer, and each sentence uses the rate it names.
- `savedgame.test.js`: the game kept between visits: what is saved and when, every game back exactly, and bad saves refused.
- `controller.test.js`: the shot lifecycle without a DOM, the stale called ball, the cue rack.
- `preview.test.js`: the aim preview ends where the shot ends.
- `playback.test.js`: a frame shows the balls between two samples, so a rolling ball moves evenly at 60 and 120 Hz and in slow motion.
- `replay.test.js`: a replay shows what live play showed, at any rate.
- `audio.test.js`: the audio layer against a recording fake context: nothing before the first gesture, each sound at its time inside the frame, the voice cap, off and hidden, the pulse spectrum, replay repeatability, attack levels, pocket decay, and where contacts and rolling sit from left to right.
- `sound-tools.test.js`: the sound tools: a rendered voice reads back through the analyser with its modes and decays, and the voice sheet and the break render.
- `sound.test.js`: sound events: a contact's speed against the speed the shot was set up with, through both ports; the break the same through each, under the cap; a replay sounds what live play did, at any rate.
- `shotcode.test.js`: shot links round-trip exactly and replay the shot; `VERSION` agrees with the fixture (a Kim path).
- `advisor.test.js`: Ask a pro (`src/app/ai/advisor.js`): the answer pots the called ball, leaves the stroke alone, and drops when the table changes.
- `playahead.test.js`: play-outs: the same from a seed on any thread, better players make more, and a stroke is aimed again when its ball moves.
- `compare-plays.test.js`: the play comparison: four fixed layouts against answers written beforehand, and every number traced to a simulation, with made-up ones caught.
- `whatif.test.js`: a play the player asks about after the comparison: simulated as asked, refused with a reason, its numbers proved.
- `agent.test.js`: the agent chat: answers appear in whole sentences, odds nobody worked out are left out, tools draw and carry nothing out, pictures go along with later questions, stop, failure and starting afresh.
- `playchat.test.js`: the chat about the plays: a made-up number is caught however it is written, unsimulated plays are simulated first, and what fails is not shown.
- `compare-plays-pots.test.js`: the play comparison on two slower layouts, one a hook and one next shots.
- `runout.test.js`: the run-out planner on a made-up open rack: every shot played again lands as the plan says, a wish is kept, and a table with no pot says where it stops.
- `compare-layouts.js`: the fixed layouts and their written answers; `node tools/compare-plays.js` runs them all.
- `ai.test.js`: the computer player's geometry, search and driver.
- `ai-shots.test.js`: combinations, two-rail kicks and one-pocket position play, each with a control that turns it off.
- `ai-hangers.test.js`: a ball hanging in a pocket's jaws: potted when plain, dropped with another ball at every level, in the games where it counts.
- `ai-safety.test.js`: the computer player plays safe when that is worth more: the zero-sum table value, safeties among the finalists, a hard pot that loses to a safety, leaders judged on fresh strokes and close pot-or-safety calls struck again.
- `ai-patterns.test.js`: pattern play: where the cue ball can go after a pot, and the shape it leaves on the ball after.
- `ai-breakouts.test.js`: problem balls in 8-ball: which balls count, the credit for freeing one, and the break-out strokes tried.
- `ai-straight.test.js`: straight pool's break ball: which balls count, the break shot after a rerack, and the leave that keeps one.
- `ai-onepocket.test.js`: the computer player in one-pocket: the other player's banks and moves in the table value, moves weighed against safeties, the one-pocket break.
- `ai-realism.test.js`: the computer player chooses as a real player would: luck earns nothing, and shots are chosen under a real stroke error.

Input
- `input.test.js`: which tool the held keys select, the fine factor, the power drag gain.
- `bindings.test.js`: the bindings table is the one source of keys.
- `lessons.test.js`: the first-run lessons' hints come from the bindings table (every key named is bound to what it teaches, none on a touch screen, the strip lit in the right lessons), and the setup stepper's lengths.
- `lint.test.js`: each fault the linter (`.oxlintrc.json`) is there for, planted, the type-aware ones included.

The repo's own checks
- `boundaries.test.js`: which layer may import which.
- `css-architecture.test.js`: source coverage, selector analysis, component ownership and layer conventions.
- `css-motion.test.js`: the checkable rules of `.claude/rules/css-motion.md`, each with a planted fault.
- `tokens.test.js`: `tokens.json` against the `:root` rule and the chrome CSS.
- `social-preview.test.js`: the link preview image the page names exists, is the declared size, and is published by the Pages workflow.
- `site.test.js`: the Pages workflow's assembly step, run here, holds every file the design system pages name, with planted faults. Needs bash and tar.
- `page.test.js`: old section links go on to `doc.html`, ids are unique, and the real-table numbers under How we know are the write-up's.
- `charts.test.js`: plants a stale chart, an unknown chart and a broken series and checks `tools/charts.js` reports each; checks the measured ranges the charts draw against their sources, and that the figure check covers both pages.
- `check-context.test.js`: plants route, index, README and retired-label drift and checks `tools/check-context.js` reports each.
- `repo-context.test.js`: `CLAUDE.md` loads `AGENTS.md`; every skill has a name and a description.
- `pr-gate.test.js`: every case the merge gate holds back, and each way an approval is stale or unproven; and the scripts in `main-ci.yml` and `pages.yml`, run against a stand-in `gh` (needs `bash` and `jq`; a Kim path).
- `practice.test.js`: guided practice: the plan struck as meant is good at every step, what is set refuses every command, what a miss says, a safety's two places, leaving and coming back.

Shared
- `helpers.js`: shared physics helpers (`P`, `check`, `run`, `solo`, `hasEvent`) and `recordRefusal`, which guards the golden re-record (a Kim path).
- `builders.js`: the shot record, the match in progress and the rules around one, and a controller's shot played to rest, typed by `src/contracts.d.ts`; start a scripted match from these.
- `tsconfig.json`: which headless tests `npm run check` types (all but the `exclude` list).
- `fixtures/`: `physics-golden.json`, the recorded output the golden tests compare with (a Kim path).
- `browser/`: the Chromium suites (their own `INDEX.md`).
